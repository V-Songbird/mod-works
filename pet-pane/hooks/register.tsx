import { atom, read, update } from 'claude-code'
import type { ElementTable, EngineInterface, PluginOptions, Register } from 'claude-code'

import type { PetActivity, PetOnce } from '../types'
import { ANIMS, cellsOf, durationOf, svgOf } from './pet'
import type { Anim, Palette, Skin } from './pet'

// A 3D pet in the band above the prompt. It reacts to what the session does, read from event names alone
// (never a prompt's or a tool's content): it looks around while a turn runs, hops while a tool runs, spins when a
// subagent starts, squeezes while the context compacts, and bounces when the turn ends. The pointer over it makes
// it look that way; a click, Enter after a click, or the Pet button pets it.
//
// Drawing: the hooks render a low-poly mesh in software. On Desktop each
// animation becomes one Svg, its frames in a strip played by one CSS steps() animation, swapped only when the
// animation changes; a plain image Svg, with a Client laid over it for the pointer. In the terminal the same
// frames go to a Raster, repainted by $.ui.blit while an animation plays. At rest nothing runs.

const activity = atom({ plugin: 'pet-pane', key: 'activity' } as const, { isTurning: false, tools: 0, agents: [], isCompacting: false } as PetActivity)
const once = atom({ plugin: 'pet-pane', key: 'once' } as const, null as PetOnce)
const look = atom({ plugin: 'pet-pane', key: 'look' } as const, null as number | null)
const isMenuOpen = atom({ plugin: 'pet-pane', key: 'isMenuOpen' } as const, false)
const pets = atom({ plugin: 'pet-pane', key: 'pets' } as const, 0)
const lang = atom({ plugin: 'pet-pane', key: 'lang' } as const, 'en' as 'en' | 'es')

export const SKINS: readonly Skin[] = ['cat', 'fox', 'blob']
export const PALETTES: readonly Palette[] = ['theme', 'orange', 'slate', 'mint']
const SIZES = { small: { px: 48, rows: 4 }, medium: { px: 64, rows: 6 }, large: { px: 96, rows: 8 } } as const
type Size = keyof typeof SIZES
const REACTIONS = ['reactTurns', 'reactTools', 'reactAgents', 'reactCompact', 'reactPointer'] as const
type Reaction = (typeof REACTIONS)[number]

/** The person's choices, from the manifest's userConfig; anything unknown falls back to the default. */
export type Prefs = { skin: Skin; color: Palette; size: Size; place: 'band' | 'off'; reducedMotion: boolean } & Record<Reaction, boolean>
export function prefsOf(o: PluginOptions): Prefs {
  const pick = <T extends string>(v: unknown, all: readonly T[], d: T): T => (all.includes(v as T) ? (v as T) : d)
  const flag = (v: unknown) => v !== false
  return {
    skin: pick(o.skin, SKINS, 'cat'),
    color: pick(o.color, PALETTES, 'theme'),
    size: pick(o.size, Object.keys(SIZES) as Size[], 'medium'),
    place: pick(o.place, ['band', 'off'] as const, 'band'),
    reducedMotion: o.reducedMotion === true,
    reactTurns: flag(o.reactTurns),
    reactTools: flag(o.reactTools),
    reactAgents: flag(o.reactAgents),
    reactCompact: flag(o.reactCompact),
    reactPointer: flag(o.reactPointer),
  }
}

/** What the pet does now: a one-off first, then the steady state the session's activity gives. */
export function animOf(a: PetActivity, o: PetOnce, p: Prefs): Anim {
  if (a.isCompacting && p.reactCompact) return 'compact'
  if (o) return o.anim
  if (a.tools > 0 && p.reactTools) return 'work'
  if ((a.isTurning && p.reactTurns) || (a.agents.length > 0 && p.reactAgents)) return 'think'
  return 'rest'
}

/** The pointer's column over a region `cols` wide, as a look from -1 to 1 in five steps. */
export const lookAt = (x: number, cols: number): number => Math.max(-1, Math.min(1, Math.round((((x + 0.5) / Math.max(1, cols)) * 2 - 1) * 2) / 2))

/** The band's words, by interface language. English is the complete base. */
export const EN = {
  pet: 'Pet',
  settings: 'Settings',
  close: 'Done',
  hide: 'Hide',
  skin: { cat: 'Cat', fox: 'Fox', blob: 'Blob' } as Record<Skin, string>,
  color: { theme: 'Theme', orange: 'Orange', slate: 'Slate', mint: 'Mint' } as Record<Palette, string>,
  size: { small: 'Small', medium: 'Medium', large: 'Large' } as Record<Size, string>,
  skinLabel: 'Pet',
  colorLabel: 'Color',
  sizeLabel: 'Size',
  reaction: { reactTurns: 'Turns', reactTools: 'Tools', reactAgents: 'Subagents', reactCompact: 'Compaction', reactPointer: 'Pointer' } as Record<Reaction, string>,
  doing: { rest: 'resting', think: 'looking around during a turn', work: 'hopping while a tool runs', spawn: 'spinning: a subagent started', compact: 'squeezing while the context compacts', done: 'bouncing: the turn ended', shake: 'shaking its head: a tool failed', pet: 'being petted' } as Record<Anim, string>,
  alt: (skin: string, doing: string) => `A low-poly ${skin.toLowerCase()}, ${doing}`,
  tip: (n: number) => `Petted ${n} ${n === 1 ? 'time' : 'times'}. Point at it and it looks your way; click it to pet it.`,
  shown: 'The pet is back above the prompt.',
  hidden: 'The pet is hidden. Run /pet to bring it back.',
  command: 'Shows or hides the pet above the prompt.',
}
export const ES: typeof EN = {
  pet: 'Acariciar',
  settings: 'Ajustes',
  close: 'Listo',
  hide: 'Ocultar',
  skin: { cat: 'Gato', fox: 'Zorro', blob: 'Gota' },
  color: { theme: 'Tema', orange: 'Naranja', slate: 'Pizarra', mint: 'Menta' },
  size: { small: 'Chica', medium: 'Mediana', large: 'Grande' },
  skinLabel: 'Mascota',
  colorLabel: 'Color',
  sizeLabel: 'Tamaño',
  reaction: { reactTurns: 'Turnos', reactTools: 'Herramientas', reactAgents: 'Subagentes', reactCompact: 'Compactación', reactPointer: 'Puntero' },
  doing: { rest: 'en reposo', think: 'mirando alrededor durante un turno', work: 'saltando mientras corre una herramienta', spawn: 'girando: empezó un subagente', compact: 'encogiéndose mientras se compacta el contexto', done: 'rebotando: terminó el turno', shake: 'negando con la cabeza: falló una herramienta', pet: 'recibiendo caricias' },
  alt: (skin, doing) => `Una mascota low-poly (${skin.toLowerCase()}), ${doing}`,
  tip: n => `Acariciada ${n} ${n === 1 ? 'vez' : 'veces'}. Señálala y te mira; haz clic para acariciarla.`,
  shown: 'La mascota volvió encima del prompt.',
  hidden: 'La mascota está oculta. Ejecuta /pet para traerla de vuelta.',
  command: 'Muestra u oculta la mascota encima del prompt.',
}

/** Whether a language value names Spanish: a BCP 47 tag such as "es-419", or free text such as "Español". Same rule as usage-ribbon. */
export const isSpanish = (v: unknown): boolean => {
  if (typeof v !== 'string') return false
  const t = v.trim().toLowerCase()
  return /^es(?:$|[-_])/.test(t) || ['en', 'es'].some(d => t.startsWith(new Intl.DisplayNames([d], { type: 'language' }).of('es')!.toLowerCase()))
}

/** Desktop's interface language when the session draws on Desktop, else the `language` setting; English otherwise. Same order as usage-ribbon. */
async function langOf($: EngineInterface): Promise<'en' | 'es'> {
  try {
    if (!(await $.session.surfaces()).includes('desktop')) throw new Error('not on Desktop')
    const appData = await $.env.get('APPDATA')
    const home = await $.env.get('HOME')
    const config = appData ? `${appData}/Claude/config.json` : home ? `${home}/Library/Application Support/Claude/config.json` : ''
    const locale: unknown = config && JSON.parse(String(await $.fs.read(config))).locale
    if (typeof locale === 'string' && locale.trim()) return isSpanish(locale) ? 'es' : 'en'
  } catch {}
  try {
    return isSpanish(await $.settings.read({ key: 'language' })) ? 'es' : 'en'
  } catch {
    return 'en'
  }
}

// The terminal's repaint loop. A module variable is right here: a reload drops timers anyway, and
// session.start, which a reload runs again, starts it over.
let ticker: { cancel: () => void } | null = null
let tickingFor = ''
let bandId: string | null = null
let bandRows = 0
let onceKey = 0
/** After the last tool ends, the hop holds this long, so quick tool calls in a row do not flicker the pet. */
export const WORK_HOLD_MS = 800

/** Plays a one-off over the steady state and clears it when it ends, unless a newer one took its place. */
async function playOnce($: EngineInterface, p: Prefs, anim: NonNullable<PetOnce>['anim']): Promise<void> {
  const key = ++onceKey
  await update($, once, () => ({ anim, key }))
  await refresh($, p)
  $.clock.after(durationOf(anim) + 50, async () => {
    await update($, once, o => (o?.key === key ? null : o))
    await refresh($, p)
  })
}

/** Starts or stops the terminal's repaint loop for what the pet does now. Desktop needs nothing: CSS plays it. */
async function refresh($: EngineInterface, p: Prefs): Promise<void> {
  const anim = animOf(await read($, activity), await read($, once), p)
  const pointer = await read($, look)
  const id = `${anim}:${pointer ?? ''}:${bandRows}`
  if (id === tickingFor) return
  tickingFor = id
  ticker?.cancel()
  ticker = null
  const a = ANIMS[anim]
  if (!bandId || bandRows === 0 || a.frames === 1 || p.reducedMotion || pointer !== null) return
  if (!(await $.session.surfaces()).includes('terminal')) return
  const requestId = bandId, rows = bandRows
  let i = 0
  ticker = $.clock.every(Math.round(1000 / a.fps), () => {
    i += 1
    if (!a.loops && i >= a.frames) return ticker?.cancel()
    void $.ui.blit({ requestId, key: 'pet', cells: cellsOf(p.skin, p.color, anim, i, rows) }).catch(() => {})
  })
}

async function pet($: EngineInterface, p: Prefs): Promise<void> {
  const n = (await read($, pets)) + 1
  await update($, pets, () => n)
  await $.store.set('pets', n)
  await playOnce($, p, 'pet')
}

const setPref = ($: EngineInterface, field: keyof Prefs, value: string | boolean) => $.config.set({ key: `pet-pane.${field}`, value }).catch(() => {})

export const register: Register = (on, options) => {
  const p = prefsOf(options)

  on('session.start', async ($, e, next) => {
    const l = await langOf($)
    await update($, lang, () => l)
    const stored = await $.store.get('pets')
    await update($, pets, () => (typeof stored === 'number' ? stored : 0))
    await $.command.register({ name: 'pet', description: EN.command }).catch(() => {})
    tickingFor = ''
    await refresh($, p)
    return next(e)
  })

  on('command.run', { command: 'pet' }, async $ => {
    const s = (await read($, lang)) === 'es' ? ES : EN
    const isShown = p.place !== 'off'
    await setPref($, 'place', isShown ? 'off' : 'band')
    return { text: isShown ? s.hidden : s.shown }
  })

  // A subagent runs one turn per wake and can outlive the main turn: it counts as running from its spawn or
  // its turn's start until that turn ends, by id, so a start or an end heard alone never skews the count.
  on('turn.start', async ($, e, next) => {
    const id = e.agentId
    await update($, activity, a => (id ? { ...a, agents: a.agents.includes(id) ? a.agents : [...a.agents, id] } : { ...a, isTurning: true }))
    await refresh($, p)
    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    const r = await next(e)
    const id = e.agentId
    await update($, activity, a => (id ? { ...a, agents: a.agents.filter(x => x !== id) } : { ...a, isTurning: false }))
    if (!e.agentId && p.reactTurns) await playOnce($, p, 'done')
    else await refresh($, p)
    return r
  })

  on('tool.call', async ($, e, next) => {
    await update($, activity, a => ({ ...a, tools: a.tools + 1 }))
    await refresh($, p)
    let isError = false
    try {
      const r = await next(e)
      isError = 'isError' in r && r.isError === true
      return r
    } finally {
      // Hold the hop a moment: the next tool call often starts right after, and counts up before this counts down.
      $.clock.after(WORK_HOLD_MS, async () => {
        await update($, activity, a => ({ ...a, tools: Math.max(0, a.tools - 1) }))
        await refresh($, p)
      })
      if (isError && p.reactTools) await playOnce($, p, 'shake')
    }
  })

  on('agent.spawn', async ($, e, next) => {
    const r = await next(e)
    const id = r.deny === undefined ? r.agentId : undefined
    if (id) {
      await update($, activity, a => ({ ...a, agents: a.agents.includes(id) ? a.agents : [...a.agents, id] }))
      if (p.reactAgents) await playOnce($, p, 'spawn')
    }
    return r
  })

  on('session.compact', async ($, e, next) => {
    if (e.agentId) return next(e)
    await update($, activity, a => ({ ...a, isCompacting: true }))
    await refresh($, p)
    try {
      return await next(e)
    } finally {
      await update($, activity, a => ({ ...a, isCompacting: false }))
      if (p.reactCompact) await playOnce($, p, 'done')
      else await refresh($, p)
    }
  })

  // The overlay's pointer and keys.
  on('ui.message', async ($, e, next) => {
    const d = e.data as { kind?: string; type?: string; x?: number; cols?: number; key?: string }
    if (d.kind === 'key' && (d.key === 'return' || d.key === ' ')) await pet($, p)
    else if (d.kind === 'key' && (d.key === 'left' || d.key === 'right') && p.reactPointer) {
      await update($, look, l => Math.max(-1, Math.min(1, (l ?? 0) + (d.key === 'left' ? -0.5 : 0.5))))
    } else if (d.kind === 'pointer' && p.reactPointer) {
      if (d.type === 'leave') await update($, look, () => null)
      else if (d.type === 'down') await pet($, p)
      else if (d.type === 'move' || d.type === 'enter') {
        const at = lookAt(d.x ?? 0, d.cols ?? 1)
        await update($, look, l => (l === at ? l : at))
      }
    }
    await refresh($, p)
    return next(e)
  })

  on('ui.render', { component: 'AbovePrompt' }, async ($, e, next) => {
    if (p.place === 'off' || e.props.hasSurvey) return next(e)
    const s = (await read($, lang)) === 'es' ? ES : EN
    const anim = animOf(await read($, activity), await read($, once), p)
    // The pointer turns the pet only while it is not busy with something the session did.
    const pointer = anim === 'rest' || anim === 'think' ? await read($, look) : null
    const isTerminal = e.surface === 'terminal'
    const { Box, Button, Client, Select, Text } = $.ui.resolve(e) as ElementTable<'desktop'>
    const size = SIZES[p.size]
    // In the terminal the band may hold only maxRows rows for every plugin together: leave room for the others.
    const rows = isTerminal ? Math.min(size.rows, Math.max(3, e.props.maxRows - 4)) : Math.ceil(size.px / 20)
    const cols = isTerminal ? rows * 2 : Math.ceil(size.px / 7.5)
    const alt = s.alt(s.skin[p.skin], s.doing[pointer !== null ? 'rest' : anim])
    const count = await read($, pets)

    let picture
    if (isTerminal) {
      const { Raster } = $.ui.resolve(e) as ElementTable<'terminal'>
      if (bandId !== e.requestId || bandRows !== rows) {
        bandId = e.requestId
        bandRows = rows
      }
      picture = <Raster key="pet" columns={cols} rows={rows} cells={cellsOf(p.skin, p.color, anim, 0, rows, pointer ?? undefined)} />
    } else {
      const { Svg } = $.ui.resolve(e) as ElementTable<'desktop'>
      picture = <Svg source={svgOf(p.skin, p.color, anim, size.px, p.reducedMotion, pointer ?? undefined)} alt={alt} width={size.px} height={size.px} />
    }

    const toggle = (r: Reaction) => (
      <Button key={`react-${r}`} plain dimColor={!p[r]} hover={{ underline: true }} onPress={() => setPref($, r, !p[r])}>
        {`${p[r] ? '◉' : '○'} ${s.reaction[r]}`}
      </Button>
    )
    const menu = (await read($, isMenuOpen)) ? (
      <Box key="pet-menu" flexDirection="row" flexWrap="wrap" columnGap={1} rowGap="xs" alignItems="center">
        <Select key="pet-skin" label={`${s.skinLabel} `} value={p.skin} options={SKINS.map(v => ({ value: v, label: s.skin[v] }))} onSelect={v => setPref($, 'skin', v)} />
        <Select key="pet-color" label={`${s.colorLabel} `} value={p.color} options={PALETTES.map(v => ({ value: v, label: s.color[v] }))} onSelect={v => setPref($, 'color', v)} />
        <Select key="pet-size" label={`${s.sizeLabel} `} value={p.size} options={(Object.keys(SIZES) as Size[]).map(v => ({ value: v, label: s.size[v] }))} onSelect={v => setPref($, 'size', v)} />
        {REACTIONS.map(toggle)}
        <Button key="pet-hide" plain dimColor hover={{ underline: true }} onPress={async () => {
          // Hiding takes the band, and this menu with it, off the screen: say where the way back is.
          await setPref($, 'place', 'off')
          await $.ui.toast(s.hidden)
        }}>{s.hide}</Button>
      </Box>
    ) : null

    // Before 2.1.325 the band was one tree: what is beneath (other mods' rows) goes on after the pet, as usage-ribbon does.
    return (
      <Box key="pet-band" flexDirection="column">
      <Box key="pet-zone" flexDirection="row" flexWrap="wrap" alignItems="center" columnGap={1} rowGap="xs" paddingX={1}>
        <Box key="pet-box" position="relative" width={cols} height={rows} flexShrink={0}>
          {picture}
          {!isTerminal && (
            <Box position="absolute" top={0} left={0} width={40} display="none" hover={{ display: 'flex' }}>
              <Text>{s.tip(count)}</Text>
            </Box>
          )}
          {Client ? (
            <Box position="absolute" top={0} left={0}>
              <Client key="hit" module="./overlay.tsx" props={{ cols, rows }} width={cols} height={rows} />
            </Box>
          ) : null}
        </Box>
        <Button key="pet-press" plain hover={{ underline: true }} onPress={() => pet($, p)}>{s.pet}</Button>
        <Button key="pet-settings" plain dimColor hover={{ underline: true }} onPress={() => update($, isMenuOpen, o => !o)}>
          {(await read($, isMenuOpen)) ? s.close : s.settings}
        </Button>
        {menu}
      </Box>
      {await next(e)}
      </Box>
    )
  })
}
