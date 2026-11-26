import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { CacheFacts, EffortFacts, Window } from '../types'

// A text band above the prompt, in Desktop's interface language (English unless Spanish is set), on the app's own background. Shows how
// much of each usage window the plan reports is left, 7-day first, then 5-hour, then a
// gateway's spend window. Only reported windows show: a plan with no 5-hour window
// (Ultra, 2026-11-03) gets the 7-day meter alone. Each meter takes the app's own
// usage-meter scale: blue, orange from 75% used, red from 90%.
// Figures stay muted until the red step, as in the app.
//
// It also shows the prompt cache as a time only: -- before the first request, then the
// minutes left of its hour, orange and red on the same scale, then how long the
// session has been idle, in red once cold. Zero token cost: it reads the engine's own figures.
//
// Beside the cache sits one switch, off by default and kept across sessions: auto-compact. When on,
// an idle session whose context is over 100k tokens runs /compact 5 minutes before its cache goes
// cold, once per idle stretch, so the next prompt rewrites a summary instead of the whole context.
//
// The band opens with a Compact button, a ⇊ mark, dim and inert until the context passes 350k tokens. Then a
// press runs /compact now, with KEEP as its instructions, so the summary holds what resuming at the same step
// needs. Between turns only.
//
// At the band's right end sits the session's effort: a pill of five segments, filled up to the current level.
// A press on a segment jumps to its level; on Desktop a hover names it. Claude Code's own footer already names
// the level, so the band does not. The choice writes nothing to the chat: each main-loop request of this session
// goes out at that level. A typed /effort, or the session's level changing any other way, hands it back.

// Theme keys, so the band follows the app's light and dark themes.
const TEXT = 'text'
// The track: `subtle` is a muted text color that outlines a thin bar, so the neutral border key instead.
const EMPTY = 'promptBorder'
/** The app meter's own fill (`--cds-fill-accent`). */
const BLUE = 'rate_limit_fill'
// No theme key reaches the meter's warning and danger fills (`--cds-fill-warning`, `--cds-fill-danger`),
// which Desktop draws the same in light and dark; so their values, by the owner's leave (2026-11-02).
const ORANGE_FILL = '#fab219'
const RED_FILL = '#d03b3b'
const RED = 'error'

const CELLS = 10
/** The meter's height on graphical surfaces, in lines: 6 px on Desktop (0.3 of a 20 px line), seen on 5.11492.
 *  The session panel's native bar is 4 px; the owner kept 6 px as the standard (2026-11-14). */
const THIN = 0.3
const TIGHT_CELLS = 6
/** One row needs about 78 columns for two windows; under that, each window stacks. */
const WIDE_AT = 78
/** Under this the bars shrink and the cache gets its own row. */
const TIGHT_AT = 42
/** The prompt cache lives an hour after the last request that read or wrote it. */
const TTL_MIN = 60
const TTL_MS = TTL_MIN * 60 * 1000
/** How often the band redraws, so the countdown and the warm-to-cold flip stay current. */
const TICK_MS = 30_000
/** Auto-compact runs this long before the cache goes cold... */
const COMPACT_LEAD_MS = 5 * 60 * 1000
/** ...when the main loop's context holds more than this many tokens. */
export const COMPACT_ABOVE = 100_000
/**
 * What the band's Compact button tells the summarizer to keep, as the text after `/compact`: enough to resume
 * at the exact step with no re-reading, repeated mistakes or re-asked questions. The idle auto-compact sends none.
 */
export const KEEP =
  'Write this summary so work resumes at the exact step where it stopped, with no re-reading, repeated mistakes or re-asked questions. Keep, in this order: ' +
  "1) the user's goal and how they will know it is done; " +
  '2) the current step, and the next concrete action; ' +
  "3) every correction, preference and approval of the user's still in force, in their own words; " +
  '4) decisions made, each with its reason; ' +
  '5) each file read or changed: its path, the functions and line numbers that matter, what was learned or changed, and whether the change is saved, tested or committed; ' +
  '6) commands and tests run, with their exact results; ' +
  '7) approaches that failed, and why; ' +
  '8) exact error messages, identifiers, paths and values still needed. ' +
  'Leave out what reloads on its own (CLAUDE.md, memory, tool and skill descriptions), greetings, replaced plans and raw tool output. ' +
  'Point to code by path and line instead of copying it, except the few lines being edited now. Label assumptions, never invent a result, and copy no secrets.'
/** The Compact button wakes when the main loop's context holds more than this many tokens; dim and inert below. */
export const COMPACT_BUTTON_ABOVE = 350_000
/** The Compact button's mark: two arrows pressing down, with no emoji form. */
const COMPACT_MARK = '⇊'
/** The switch: a radio mark, its shape the state, so it reads on Desktop, whose native button takes no
 *  ink of ours. Neither has an emoji form (a snowflake, U+2744, drew as a blue emoji in the terminal). */
const AUTO_OFF = '○'
const AUTO_ON = '◉'
/** The terminal's extra cue: blue while on. `suggestion` is a typed text key; `rate_limit_fill` is an untyped
 *  fill key, allowed in this file for the meter fill (`scripts/mod-colors.allow.json`), and draws as a fill (OBS, 2026-11-04). */
const AUTO_BLUE = 'suggestion'

const windows = atom({ plugin: 'usage-ribbon', key: 'windows' } as const, [] as Window[])
const cache = atom({ plugin: 'usage-ribbon', key: 'cache' } as const, null as CacheFacts | null)
const autoCompact = atom({ plugin: 'usage-ribbon', key: 'autoCompact' } as const, false)

/** Every level `/effort` names; the session's model may take fewer, which its command hint then lists. */
export const LEVELS = ['low', 'medium', 'high', 'xhigh', 'max']
const effort = atom({ plugin: 'usage-ribbon', key: 'effort' } as const, { level: null, levels: LEVELS } as EffortFacts)
/** The segment pill's width in columns, as wide as a usage meter; on the terminal each segment is two cells. */
const SEG_CELLS = 10
const SEG_GAP = 0.15

/** The levels in `/effort`'s hint, such as `[low|medium|high|auto]`, without `auto` and its other words. */
export const parseLevels = (hint: string | undefined): string[] | null => {
  const found = (hint ?? '').replace(/[[\]<>]/g, ' ').split(/[|\s]+/).filter(w => LEVELS.includes(w))
  return found.length > 0 ? found : null
}

/**
 * Windows turns Alt+1..Alt+5 into the old console glyphs 1..5 before Desktop sees them, with no key attached
 * (observed 2026-11-07); a terminal that sends Alt as meta gives the digit itself.
 */
const ALT_GLYPHS = ['☺', '☻', '♥', '♦', '♣']

/** The level Alt+1..Alt+5 names, low to max, or null for any other edit. */
export const shortcutLevel = (key: { key: string; meta?: true; ctrl?: true } | undefined, input: string): string | null => {
  const n = key?.meta && !key.ctrl && /^[1-5]$/.test(key.key) ? Number(key.key) - 1 : ALT_GLYPHS.indexOf(input)
  return LEVELS[n] ?? null
}

/** Whether an idle session should compact now: in the last minutes of a warm cache, with a large context. */
export const isCompactDue = (c: CacheFacts | null, now: number, tokens: number | undefined): boolean => {
  if (!c || c.lastAt <= 0 || tokens === undefined || tokens <= COMPACT_ABOVE) return false
  const warmMs = TTL_MS - (now - c.lastAt)
  return warmMs > 0 && warmMs <= COMPACT_LEAD_MS
}

const NAMES: Record<string, string> = { seven_day: '7D', five_hour: '5H' }
const ORDER: Record<string, number> = { seven_day: 0, five_hour: 1 }
/** The app's usage-meter steps, as percent left: warning from 75% used, danger from 90%. */
const WARN_LEFT = 25
const CRIT_LEFT = 10
const barFor = (left: number): string => (left <= CRIT_LEFT ? RED_FILL : left <= WARN_LEFT ? ORANGE_FILL : BLUE)
/** Figures stay muted (undefined) until the danger step. */
const textFor = (left: number): string | undefined => (left <= CRIT_LEFT ? RED : undefined)
const tone = (col: string | undefined) => (col ? { color: col } : { dimColor: true })

/** The reported windows, 7-day first; a window the engine leaves out is not the plan's, so it never shows. */
export const clean = (list: readonly Window[]): Window[] =>
  list.map(w => ({ kind: w.kind, percentUsed: w.percentUsed, resetsAt: w.resetsAt })).sort((a, b) => (ORDER[a.kind] ?? 9) - (ORDER[b.kind] ?? 9))

/** A duration the way the band writes it: 18m, 2h 5m, 3d 9h. */
const fmtMins = (mins: number): string => {
  if (mins < 60) return `${mins}m`
  const hours = Math.floor(mins / 60)
  if (hours < 24) return `${hours}h ${mins % 60}m`
  return `${Math.floor(hours / 24)}d ${hours % 24}h`
}

/** What the band says, by language. English is the complete base. */
export const EN = {
  left: (n: number) => `${n}% left`,
  resetsIn: (t: string) => `resets in ${t}`,
  resetting: 'resetting',
  usage: 'Usage',
  waiting: 'waiting for the first reply',
  cache: 'Cache',
  spend: 'Spend',
  autoOn: 'Auto-compact on: over 100k tokens, compacts 5 min before the cache goes cold',
  autoOff: 'Auto-compact off',
  autoTip: (isOn: boolean) =>
    `Auto-compact (${isOn ? 'on' : 'off'}): when a session over 100k tokens has been idle 55 min, runs /compact once, 5 min before the cache goes cold. Press to turn it ${isOn ? 'off' : 'on'}.`,
  compacted: (k: number) => `Compacted at ${k}k tokens before the cache went cold`,
  compactTip: (isOn: boolean) =>
    `Compact (${isOn ? 'on' : 'off until the context passes 350k tokens'}): runs /compact now, telling the summary to keep the goal, the current step, decisions, files, test results and exact errors, so work resumes where it stopped without re-reading.`,
  compactedNow: (k: number) => `Compacted at ${k}k tokens`,
  compactIdle: 'Compact turns on once the context passes 350k tokens',
  compactRefused: 'Compact waits for the current turn to end',
  effort: 'Effort',
  level: { low: 'low', medium: 'medium', high: 'high', xhigh: 'extra high', max: 'max' } as Record<string, string>,
}
export const ES: typeof EN = {
  left: n => `${n}% restante`,
  resetsIn: t => `reinicia en ${t}`,
  resetting: 'reiniciando',
  usage: 'Uso',
  waiting: 'esperando la primera respuesta',
  cache: 'Caché',
  spend: 'Gasto',
  autoOn: 'Autocompactar activado: con más de 100k tokens, compacta 5 min antes de que se enfríe la caché',
  autoOff: 'Autocompactar desactivado',
  autoTip: isOn =>
    `Autocompactar (${isOn ? 'activado' : 'desactivado'}): si una sesión con más de 100k tokens lleva 55 min inactiva, ejecuta /compact una vez, 5 min antes de que se enfríe la caché. Pulsa para ${isOn ? 'desactivarlo' : 'activarlo'}.`,
  compacted: k => `Compactado a ${k}k tokens antes de que la caché se enfriara`,
  compactTip: isOn =>
    `Compactar (${isOn ? 'activado' : 'desactivado hasta que el contexto pase de 350k tokens'}): ejecuta /compact ahora y le pide al resumen conservar el objetivo, el paso actual, las decisiones, los archivos, los resultados de pruebas y los errores exactos, para seguir donde se quedó sin releer.`,
  compactedNow: k => `Compactado a ${k}k tokens`,
  compactIdle: 'Compactar se activa cuando el contexto pasa de 350k tokens',
  compactRefused: 'Compactar espera a que termine el turno en curso',
  effort: 'Esfuerzo',
  level: { low: 'bajo', medium: 'medio', high: 'alto', xhigh: 'muy alto', max: 'máximo' },
}

/**
 * Every language the band speaks, by its ISO 639-1 code. English is the complete base. To add a language, write its
 * table beside ES, typed `typeof EN` so a missing key fails the type check, and add it here; nothing else changes.
 */
export const STRINGS: Record<string, typeof EN> = { en: EN, es: ES }

const bare = (s: string): string => s.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase()

/**
 * The code in STRINGS a language value names: a BCP 47 tag such as "es-419", or its name in English or in any language
 * of STRINGS, such as "Español", "Spanish" or "inglés", accents optional.
 */
export const languageOf = (v: unknown): string | undefined => {
  if (typeof v !== 'string') return undefined
  const t = bare(v)
  const codes = Object.keys(STRINGS)
  return codes.find(c => new RegExp(`^${c}(?:$|[-_])`).test(t) || [...codes, c].some(d => t.startsWith(bare(new Intl.DisplayNames([d], { type: 'language' }).of(c)!))))
}

/**
 * The band's strings in Desktop's interface language, `locale` in its `config.json`, when the session draws on Desktop; a
 * locale with no catalog gets English. Elsewhere, such as the terminal, or with no locale to read, the `language` setting (the
 * reply language) decides; English when that is unset or unreadable too.
 */
async function stringsOf($: EngineInterface): Promise<typeof EN> {
  try {
    if (!(await $.session.surfaces()).includes('desktop')) throw new Error('not on Desktop')
    const appData = await $.env.get('APPDATA')
    const home = await $.env.get('HOME')
    const config = appData ? `${appData}/Claude/config.json` : home ? `${home}/Library/Application Support/Claude/config.json` : ''
    const locale: unknown = config && JSON.parse(String(await $.fs.read(config))).locale
    if (typeof locale === 'string' && locale.trim()) return STRINGS[languageOf(locale) ?? 'en'] ?? EN
  } catch {}
  try {
    return STRINGS[languageOf(await $.settings.read({ key: 'language' })) ?? 'en'] ?? EN
  } catch {
    return EN
  }
}

const fmtReset = (iso: string | undefined, now: number, s: typeof EN): string => {
  if (!iso) return ''
  const ms = Date.parse(iso) - now
  if (Number.isNaN(ms)) return ''
  if (ms <= 0) return s.resetting
  return fmtMins(Math.round(ms / 60000))
}

/** The cache's time and its colour (undefined: muted), or null until the first request. */
export const cacheText = (c: CacheFacts | null, now: number): { col: string | undefined; time: string } | null => {
  if (!c || c.lastAt <= 0) return null
  const idleMs = Math.max(0, now - c.lastAt)
  const idleMin = Math.floor(idleMs / 60000)
  const leftMin = Math.max(0, TTL_MIN - idleMin)
  const left = (leftMin / TTL_MIN) * 100
  return idleMs >= TTL_MS
    ? { col: RED, time: fmtMins(idleMin) }
    : { col: left <= CRIT_LEFT ? RED : left <= WARN_LEFT ? 'warning' : undefined, time: `${leftMin}m` }
}

const pull = async ($: EngineInterface): Promise<void> => {
  const u = await $.session.usage()
  await update($, windows, () => clean(u.rateLimits))
}

type Guard = {
  /** A main-loop turn is running: a long tool call or subagent leaves the cache's clock stale, not idle. */
  isTurning: boolean
  /** The `lastAt` the last compaction tried, so one idle stretch compacts at most once. */
  triedFor: number
}

/** Runs `/compact` when the switch is on, no turn runs, and the cache and context make it due. */
async function maybeCompact($: EngineInterface, guard: Guard): Promise<void> {
  if (guard.isTurning || !(await read($, autoCompact))) return
  const c = await read($, cache)
  if (!c || c.lastAt === guard.triedFor) return
  const now = await $.clock.now()
  const { tokens } = (await $.session.usage()).context
  if (!isCompactDue(c, now, tokens)) return
  guard.triedFor = c.lastAt
  const s = await stringsOf($)
  // `/compact` rather than `$.session.compact`, which Desktop and SDK sessions refuse (found by the former boundary-compact mod, kept in this repository's history).
  await $.command
    .run({ command: 'compact' })
    .then(() => $.ui.toast(s.compacted(Math.round((tokens ?? 0) / 1000))))
    .catch(() => {}) // a turn started first, or compaction failed: the cache's next idle stretch tries again
}

/** Whether the Compact button is awake: the context is over COMPACT_BUTTON_ABOVE. */
export const isCompactReady = (tokens: number | undefined): boolean => (tokens ?? 0) > COMPACT_BUTTON_ABOVE

/** The Compact button: `/compact` with KEEP, between turns only, over COMPACT_BUTTON_ABOVE only. */
async function compactNow($: EngineInterface, guard: Guard): Promise<void> {
  const s = await stringsOf($)
  const { tokens } = (await $.session.usage()).context
  if (!isCompactReady(tokens)) return $.ui.toast(s.compactIdle)
  if (guard.isTurning) return $.ui.toast(s.compactRefused)
  await $.command
    .run({ command: 'compact', args: KEEP })
    .then(() => $.ui.toast(s.compactedNow(Math.round((tokens ?? 0) / 1000))))
    .catch(() => $.ui.toast(s.compactRefused))
}

/**
 * Sets the session's effort through /effort, so Claude Code's own footer, picker and spinner agree with the band.
 * The command leaves its one line in the chat; that line says where the level came from.
 */
const setEffort = ($: EngineInterface, level: string) =>
  $.command
    .run({ command: 'effort', args: level })
    .then(() => update($, effort, f => ({ ...f, level })))
    .catch(() => {}) // a turn running refuses it; the pill stays

export const register: Register = on => {
  const guard: Guard = { isTurning: false, triedFor: 0 }

  // Alt+1..Alt+5 picks the effort, as a press on a segment does, and types nothing.
  on('prompt.edit', async ($, e, next) => {
    const level = shortcutLevel(e.key, e.inputText)
    if (!level || !(await read($, effort)).levels.includes(level)) return next(e)
    void setEffort($, level)
    return { text: e.text, cursor: e.cursor }
  })

  on('session.start', async ($, e, next) => {
    await pull($)
    const saved = await $.store.get('autoCompact')
    await update($, autoCompact, () => saved === true)
    // A level kept in the settings; unset (the model's default) or `auto` stays unknown until a request shows it.
    const set = await $.settings.read({ key: 'effortLevel' }).catch(() => undefined)
    if (typeof set === 'string' && LEVELS.includes(set)) await update($, effort, f => ({ ...f, level: set }))
    $.clock.every(TICK_MS, async () => {
      $.ui.invalidate('ui.render')
      void maybeCompact($, guard).catch(() => {})
    })
    return next(e)
  })

  on('turn.start', async ($, e, next) => {
    if (!e.agentId) guard.isTurning = true
    return next(e)
  })

  on('session.measure', async ($, e, next) => {
    if (e.changed.includes('rateLimits')) {
      await update($, windows, () => clean(e.rateLimits))
    }
    return next(e)
  })

  // A resumed or forked session knows how long it was away.
  on('classic.SessionStart', async ($, e, next) => {
    const r = await next(e)
    if (e.source === 'clear' || e.source === 'compact') {
      await update($, cache, () => null)
    } else if ((e.source === 'resume' || e.source === 'fork') && typeof e.seconds_since_last_response === 'number') {
      const now = await $.clock.now()
      const lastAt = now - e.seconds_since_last_response * 1000
      await update($, cache, () => ({ lastAt }))
    }
    return r
  }).catch(($, e, next) => next(e)) // a band that fails to seed never holds up the session

  // The levels the session's model takes, as /effort's hint lists them for the typeahead.
  on('command.describe', { command: 'effort' }, async ($, e, next) => {
    const r = await next(e)
    const levels = parseLevels(r.argumentHint)
    if (levels) await update($, effort, f => ({ ...f, level: f.level && levels.includes(f.level) ? f.level : null, levels }))
    return r
  })

  // Any /effort, typed or run by the band, sets the session's level; the band shows it.
  on('command.run', { command: 'effort' }, async ($, e, next) => {
    const r = await next(e)
    const arg = e.args.trim().toLowerCase()
    if (arg === 'auto' || LEVELS.includes(arg)) {
      const level = arg === 'auto' ? null : arg
      await update($, effort, f => ({ ...f, level })).catch(() => {})
    }
    return r
  }).catch(($, e, next) => (next.called ? { text: '' } : next(e))) // the band never stands between a person and /effort

  // Each main-thread request reads or writes the cache, so its start resets the hour. It also carries the
  // session's effort, however it was last set (Desktop's picker, a setting), which the band then shows.
  on('turn.step', async function* ($, e, next) {
    if (e.agentId) return yield* next(e)
    const now = await $.clock.now()
    await update($, cache, () => ({ lastAt: now }))
    const level = e.effort
    if (typeof level === 'string') await update($, effort, f => (f.level === level ? f : { ...f, level }))
    return yield* next(e)
  })

  on('turn.complete', async ($, e, next) => {
    const r = await next(e)
    if (e.agentId) return r
    guard.isTurning = false
    const now = await $.clock.now()
    const c = await read($, cache)
    // turn.step stamps the exact request time; when no step of this turn did, the turn's end is the floor.
    const lastAt = !c || now - c.lastAt > e.durationMs ? now : c.lastAt
    await update($, cache, () => ({ lastAt }))
    return r
  })

  // The band sits on top of whatever comes after it (other mods, the built-in band), never in its place.
  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (e.props.hasSurvey) return next(e)
    const { Box, Text, Button } = $.ui.resolve(e)
    return (
      <Box flexDirection="column">
        {await band()}
        {await next(e)}
      </Box>
    )

  async function band() {
    const list = await read($, windows)
    const now = await $.clock.now()
    const s = await stringsOf($)
    const c = cacheText(await read($, cache), now)

    // Desktop's real width is not the column count it reports (2026-11-08: a band about 60 columns wide stacked
    // as if under 42), so there one wrapping row lets the surface's own layout move each block to the next line
    // only when it does not fit. The terminal's count is exact, so it keeps its stacked shapes.
    const columns = e.props.bodyColumns ?? e.viewport?.columns ?? 100
    const isTerminal = e.surface === 'terminal'
    const isWide = !isTerminal || columns >= WIDE_AT
    const isTight = isTerminal && columns < TIGHT_AT
    const cells = isTight ? TIGHT_CELLS : CELLS

    const parts = (w: Window) => {
      const left = Math.max(0, Math.round((100 - w.percentUsed) * 10) / 10)
      return {
        left,
        col: barFor(left),
        text: textFor(left),
        name: w.kind === 'spend_limit' ? s.spend : NAMES[w.kind] ?? w.kind,
        reset: fmtReset(w.resetsAt, now, s),
      }
    }

    // A thin meter like the app's usage meter: a pill track with a pill fill laid flush over it.
    // Desktop takes a fraction of a line; the terminal draws whole cells only.
    // Desktop rounds a Box only through a `round` border (1px). The track's key is translucent, so its
    // border sits on no background of its own (no darker rim) and an inner Box paints the inside; the
    // fill is a second layer at the track's edges, so no track shows around it.
    const fillWidth = (left: number) => `${Math.max(8, Math.round(Math.min(100, left)))}%`
    const pill = (key: string) => ({ borderStyle: 'round' as const, borderColor: key, padding: 0 as const, overflow: 'hidden' as const })
    const meter = (left: number, col: string) =>
      e.surface === 'terminal' ? (
        <Box width={cells} height={1} backgroundColor={EMPTY} marginX={1}>
          {left > 0 && <Box width={fillWidth(left)} backgroundColor={col} />}
        </Box>
      ) : (
        <Box width={cells} height={THIN} marginX={1} alignSelf="center" position="relative">
          <Box position="absolute" top={0} left={0} right={0} bottom={0} {...pill(EMPTY)}>
            <Box width="100%" height="100%" backgroundColor={EMPTY} />
          </Box>
          {left > 0 && <Box position="absolute" top={0} left={0} bottom={0} width={fillWidth(left)} backgroundColor={col} {...pill(col)} />}
        </Box>
      )

    // Wide: every window on one row. Narrow: each window is a block of three
    // lines (name and meter, percent left, reset time) so nothing wraps or clips.
    const wide = (w: Window, i: number) => {
      const p = parts(w)
      return (
        <Box key={`w-${i}`} flexDirection="row" flexShrink={0} marginRight={3}>
          <Text dimColor>{p.name}</Text>
          {meter(p.left, p.col)}
          {/* The meter already says it is what is left, so one row drops the word. */}
          <Text {...tone(p.text)} tabular>{`${p.left}%`}</Text>
          {p.reset ? <Text dimColor tabular> · {p.reset}</Text> : null}
        </Box>
      )
    }

    const stacked = (w: Window, i: number) => {
      const p = parts(w)
      return (
        <Box key={`w-${i}`} flexDirection="column" flexShrink={0} marginRight={3}>
          <Box flexDirection="row">
            <Text dimColor>{p.name}</Text>
            {meter(p.left, p.col)}
          </Box>
          <Box flexDirection="row">
            <Text {...tone(p.text)} tabular>{s.left(p.left)}</Text>
          </Box>
          {p.reset ? <Text dimColor tabular>{s.resetsIn(p.reset)}</Text> : null}
        </Box>
      )
    }

    // Only the stacked blocks take this label; one row reads 7D and 5H on their own.
    const label = (
      <Box key="label" flexShrink={0} marginRight={3}>
        <Text color={TEXT} weight="semibold">{s.usage}</Text>
      </Box>
    )
    const usage = list.length > 0
      ? list.map(isWide ? wide : stacked)
      : [<Box key="wait" flexShrink={0} marginRight={3}><Text dimColor>{s.waiting}</Text></Box>]

    // Always there: -- until a request has started the cache's hour.
    const time = <Text {...tone(c?.col)} tabular>{c ? c.time : '--'}</Text>
    // The auto-compact switch: blue when on, dim when off (the owner's choice, 2026-11-04). No `label`:
    // Desktop draws a label in place of the children. Desktop's native button also ignores the Text
    // child's color, so there the Button's own `dimColor` is the state cue: dim off, full ink on.
    const isAuto = await read($, autoCompact)
    const toggle = async () => {
      const isOn = !(await read($, autoCompact))
      await update($, autoCompact, () => isOn)
      await $.store.set('autoCompact', isOn)
      $.ui.toast(isOn ? s.autoOn : s.autoOff)
    }
    const timeRow = (
      <Box flexDirection="row">
        {time}
        <Text> </Text>
        {/* On Desktop a keyed Box around the switch reveals a card saying what it does (the hover legend). */}
        <Box key="auto-compact-tip" position="relative">
          {e.surface !== 'terminal' && (
            <Box position="absolute" top={0} left={0} width={44} display="none" hover={{ display: 'flex' }} borderStyle="round" borderColor={EMPTY} paddingX={1}>
              <Text color={TEXT}>{s.autoTip(isAuto)}</Text>
            </Box>
          )}
          <Button key="auto-compact" plain dimColor={!isAuto} onPress={toggle}>
            {/* The terminal's press area is the label's cells: a space each side widens it to three. */}
            <Text {...(isAuto ? { color: AUTO_BLUE } : { dimColor: true })}>{e.surface === 'terminal' ? ` ${isAuto ? AUTO_ON : AUTO_OFF} ` : isAuto ? AUTO_ON : AUTO_OFF}</Text>
          </Button>
        </Box>
      </Box>
    )
    // On one row, or the same three-line shape as 7D and 5H when they stack.
    const cacheBox = isWide || isTight ? (
      <Box key="cache" flexDirection="row" flexShrink={0}>
        <Text color={TEXT} weight="semibold">{`${s.cache} `}</Text>
        {timeRow}
      </Box>
    ) : (
      <Box key="cache" flexDirection="column" flexShrink={0}>
        <Text color={TEXT} weight="semibold">{s.cache}</Text>
        {timeRow}
      </Box>
    )

    // The Compact button opens the band: dim and inert until the context passes 350k tokens, then full ink
    // (blue in the terminal). On Desktop a hover over it says its state and what the summary keeps.
    const isReady = isCompactReady((await $.session.usage()).context.tokens)
    const compactBox = (
      <Box key="compact-tip" position="relative" flexShrink={0} marginRight={1}>
        {e.surface !== 'terminal' && (
          <Box position="absolute" top={0} left={0} width={44} display="none" hover={{ display: 'flex' }} borderStyle="round" borderColor={EMPTY} paddingX={1}>
            <Text color={TEXT}>{s.compactTip(isReady)}</Text>
          </Box>
        )}
        <Button key="compact" plain dimColor={!isReady} onPress={() => compactNow($, guard)}>
          <Text {...(isReady ? { color: AUTO_BLUE } : { dimColor: true })}>{e.surface === 'terminal' ? ` ${COMPACT_MARK} ` : COMPACT_MARK}</Text>
        </Button>
      </Box>
    )

    const effortBox = await effortControl()
    // At the right end of the row when it fits there, else wrapped to a row of its own, still at the right.
    // The surface's own layout decides: a column count guessed here missed Desktop's real width (2026-11-07).
    const effortRow = (
      <Box key="effort-row" flexDirection="row" flexGrow={1} justifyContent="flex-end">
        {effortBox}
      </Box>
    )

    // Narrow: the cache gets its own row under the usage blocks.
    return isTight ? (
      <Box flexDirection="column" paddingX={1}>
        {compactBox}
        <Box flexDirection="row">
          {label}
          {usage}
        </Box>
        {cacheBox}
        {effortRow}
      </Box>
    ) : isWide ? (
      <Box flexDirection="row" flexWrap="wrap" paddingX={1} rowGap="xs">
        {compactBox}
        {usage}
        {cacheBox}
        {effortRow}
      </Box>
    ) : (
      <Box flexDirection="column" paddingX={1}>
        <Box flexDirection="row">
          {compactBox}
          {label}
          {usage}
          {cacheBox}
        </Box>
        {effortRow}
      </Box>
    )
  }

  // The effort: its name, then a pill of one segment per level, filled in the meter's blue up to the current one
  // (rule 11, segmented bar). Each segment is a press target that jumps straight to its level through /effort.
  // A Button holds text only (rule 10), so on Desktop each segment's Button is blank, named by its level, and sits
  // in a clear layer over the drawn pill; a hover over a segment shows its level's name left of the pill. The
  // terminal has no hover and draws cells, so there each segment is a Button whose text is two painted cells.
  async function effortControl() {
    const { Box, Text, Button } = $.ui.resolve(e)
    const s = await stringsOf($)
    const f = await read($, effort)
    const isTerminal = e.surface === 'terminal'
    const at = f.level ? f.levels.indexOf(f.level) : -1
    const fill = (i: number) => (i <= at ? BLUE : EMPTY)
    const choose = (level: string) => async () => {
      if (level !== f.level) await setEffort($, level)
    }
    const label = <Text color={TEXT} weight="semibold">{`${s.effort} `}</Text>

    if (isTerminal) {
      return (
        <Box key="effort" flexDirection="row" flexShrink={0}>
          {label}
          {/* gap 0, on purpose: the segments of one meter touch (rule 11a). */}
          <Box key="effort-bars" flexDirection="row" height={1} gap={0}>
            {f.levels.map((l, i) => (
              <Button key={`effort-${l}`} plain onPress={choose(l)}>
                <Text backgroundColor={fill(i)}>{'  '}</Text>
              </Button>
            ))}
          </Box>
        </Box>
      )
    }

    // Each segment's hit area is a keyed Box, so the pointer over it reveals the tooltip it holds: an unkeyed,
    // absolutely placed Box drawn hidden (the hover legend git-pane proved on Desktop), on a bordered card with the
    // text's own ink (an inverted chip lost its text on Desktop's card), naming that segment's level. Desktop
    // anchors each card to its segment and fades it out late, so a pointer run across the segments leaves a stair
    // of cards; the owner keeps that over one card listing every level (2026-11-08), since a hover `scope` reveals
    // nothing in the band and one card cannot follow the pointer. A desktop draws every Button as its native
    // button, so each Button is clipped to its own segment: the buttons cannot overlap, and the native hover
    // shade covers one segment only.
    const names = f.levels.map(l => s.level[l] ?? l)
    const pill = { borderStyle: 'round' as const, borderColor: EMPTY, padding: 0 as const, overflow: 'hidden' as const }
    return (
      <Box key="effort" flexDirection="row" flexShrink={0} alignItems="center">
        {label}
        <Box key="effort-bars" width={SEG_CELLS} height={1} position="relative" alignItems="center">
          <Box width="100%" height={THIN} flexDirection="row" columnGap={SEG_GAP} {...pill}>
            {f.levels.map((l, i) => (
              <Box key={`seg-${l}`} flexGrow={1} height="100%" backgroundColor={fill(i)} />
            ))}
          </Box>
          <Box position="absolute" top={0} left={0} right={0} bottom={0} flexDirection="row" columnGap={SEG_GAP}>
            {f.levels.map((l, i) => (
              <Box key={`hit-${l}`} flexGrow={1} width={0} height={1}>
                <Box position="absolute" top={0} left={0} display="none" hover={{ display: 'flex' }} borderStyle="round" borderColor={EMPTY} paddingX={1}>
                  <Text color={TEXT} wrap="truncate-end">{names[i]}</Text>
                </Box>
                <Box width="100%" height={1} overflow="hidden">
                  <Button key={`effort-${l}`} label={names[i]} plain onPress={choose(l)}>
                    <Text>{'  '}</Text>
                  </Button>
                </Box>
              </Box>
            ))}
          </Box>
        </Box>
      </Box>
    )
  }
  })
}
