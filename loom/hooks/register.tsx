// Loom: a loom behind the conversation in the desktop app. Each tool call lays one weft thread; when the turn ends the
// reed beats the turn's threads into the cloth; a compaction folds the cloth into its selvage. A press on a woven
// thread says which call laid it. The theme sounds once the person turns on the speaker in the session's title bar.
// The terminal draws no backdrop, so there the cloth is a status line in words.
import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register, ThemeResult, ThemeSetArgs } from 'claude-code'

import type { Loom, Prefs } from '../types'
import { clothSvg, countOf, fold, kindOf, layout, PITCH, placeOf, seedOf, threadAt, turnOf, VIEW_H } from './cloth'
import { colorsOf } from './colors'
import type { Kind, Woven } from './cloth'
import { soundFor, tierOf } from './sound'

const SCENE = 'loom'
/** The beat plays this long before the still takes the threads in. */
const BEAT_MS = 1200
/** Stored rows beyond this fold their oldest half into the selvage. */
const MAX_STORED = 3000
/** How many sessions keep their cloth in the store. */
const KEEP_SESSIONS = 30
const NOTE_MS = 8000
/** At most this many of a turn's threads lie loose under the fell at once, as many as the shader's `loose` holds. */
const LOOSE_MOST = 48

const DEFAULT_PREFS: Prefs = { isOn: true, motion: true, sound: true, colors: true, seed: null }
const EMPTY: Loom = { rows: '', folds: 0, loose: '', beat: 0 }

const loom = atom({ plugin: 'loom', key: 'loom' } as const, EMPTY, { shape: 'loom-1' })
const prefs = atom({ plugin: 'loom', key: 'prefs' } as const, DEFAULT_PREFS)
const seed = atom({ plugin: 'loom', key: 'seed' } as const, 0)
const lang = atom({ plugin: 'loom', key: 'lang' } as const, 'en' as string)
const isTerminal = atom({ plugin: 'loom', key: 'isTerminal' } as const, false)
const notes = atom({ plugin: 'loom', key: 'notes' } as const, 0)
const intro = atom({ plugin: 'loom', key: 'intro' } as const, 1 as 0 | 1)
const held = atom({ plugin: 'loom', key: 'held' } as const, 0)

/**
 * The cloth as the shader's still holds it, and the loose threads the shader draws over it. A window coming back to a
 * session starts a new shader, and Desktop shows the still alone for a second or more first: a still with the woven
 * cloth alone showed bare warp there, then the turn's threads all at once. So the
 * threads laid before the window came back are held in the still, parted as loose, and only later ones reach the shader.
 */
export function shownOf(l: Loom, kept: number): { woven: Woven; parted: number; loose: number } {
  const parted = Math.min(kept, l.loose.length)
  return { woven: { rows: l.rows + l.loose.slice(0, parted), folds: l.folds }, parted, loose: Math.min(l.loose.length - parted, LOOSE_MOST) }
}

/** What the mod says, by language. English is the complete base. */
export const EN = {
  description: 'A loom behind the conversation: each tool call weaves a thread',
  alt: 'A loom: one woven thread for each tool call of this session, a turn to each band',
  kinds: { r: 'a read', e: 'an edit', x: 'a command', a: 'an agent', m: 'an external tool', o: 'another tool' } as Record<Kind, string>,
  many: { r: 'reads', e: 'edits', x: 'commands', a: 'agents', m: 'external tools', o: 'other tools' } as Record<Kind, string>,
  turn: (turn: number, count: number, kind: Kind, isAll: boolean): string =>
    count === 1
      ? `Turn ${turn}: one thread, ${EN.kinds[kind]}`
      : `Turn ${turn}: ${count} threads, ${isAll ? 'all' : 'mostly'} ${EN.many[kind]}`,
  cloth: (threads: number, turns: number, folds: number) =>
    `${threads} ${threads === 1 ? 'thread' : 'threads'} in ${turns} ${turns === 1 ? 'turn' : 'turns'}` + (folds ? `, ${folds} folded` : ''),
  on: 'The loom is on.',
  off: 'The loom is off: the app’s own look is back.',
  notDrawn: (reason: string) => `Saved. This window does not draw the backdrop: ${reason}`,
  motionOn: 'Motion on: threads run, the reed beats, a pressed thread ripples.',
  motionOff: 'Motion off: the cloth stays a still picture.',
  soundOn: 'Sound on: turn on the speaker in the session’s title bar to hear it.',
  soundOff: 'Sound off: the loom is silent.',
  soundRefused: 'The app did not take the theme’s sound, so the loom is silent.',
  colorsOn: 'Colors on: the app takes a hint of the cloth’s dyes.',
  colorsOff: 'Colors off: the cloth stays behind the conversation and the app keeps its own colors.',
  seedSet: (n: number) => `Seed ${n}: the cloth is redrawn from it.`,
  seedSession: 'Seed from this session again.',
  help: (state: string) =>
    `${state}\n/loom on · /loom off · /loom motion on|off · /loom sound on|off · /loom colors on|off · /loom seed <number>|session`,
  state: (p: Prefs) =>
    `Loom ${p.isOn ? 'on' : 'off'}; motion ${p.motion ? 'on' : 'off'}; sound ${p.sound ? 'on' : 'off'}; colors ${p.colors ? 'on' : 'off'}; seed ${p.seed ?? 'from the session'}.`,
  unknown: (arg: string) => `No such option: ${arg}.`,
}

export const ES: typeof EN = {
  description: 'Un telar detrás de la conversación: cada llamada a una herramienta teje un hilo',
  alt: 'Un telar: un hilo tejido por cada llamada a una herramienta de esta sesión, una franja por turno',
  kinds: { r: 'una lectura', e: 'una edición', x: 'un comando', a: 'un agente', m: 'una herramienta externa', o: 'otra herramienta' },
  many: { r: 'lecturas', e: 'ediciones', x: 'comandos', a: 'agentes', m: 'herramientas externas', o: 'otras herramientas' },
  turn: (turn, count, kind, isAll) =>
    count === 1
      ? `Turno ${turn}: un hilo, ${ES.kinds[kind]}`
      : `Turno ${turn}: ${count} hilos, ${isAll ? 'todos' : 'casi todos'} ${ES.many[kind]}`,
  cloth: (threads, turns, folds) =>
    `${threads} ${threads === 1 ? 'hilo' : 'hilos'} en ${turns} ${turns === 1 ? 'turno' : 'turnos'}` + (folds ? `, ${folds} plegados` : ''),
  on: 'El telar está encendido.',
  off: 'El telar está apagado: vuelve el aspecto propio de la app.',
  notDrawn: reason => `Guardado. Esta ventana no dibuja el fondo: ${reason}`,
  motionOn: 'Movimiento encendido: los hilos corren, el peine golpea, un hilo presionado ondula.',
  motionOff: 'Movimiento apagado: la tela queda como imagen fija.',
  soundOn: 'Sonido encendido: prende la bocina en la barra de título de la sesión para oírlo.',
  soundOff: 'Sonido apagado: el telar queda en silencio.',
  soundRefused: 'La app no aceptó el sonido del tema, así que el telar queda en silencio.',
  colorsOn: 'Colores encendidos: la app toma un toque de los tintes de la tela.',
  colorsOff: 'Colores apagados: la tela se queda detrás de la conversación y la app conserva sus colores.',
  seedSet: n => `Semilla ${n}: la tela se vuelve a dibujar con ella.`,
  seedSession: 'Semilla de esta sesión otra vez.',
  help: state =>
    `${state}\n/loom on · /loom off · /loom motion on|off · /loom sound on|off · /loom colors on|off · /loom seed <número>|session`,
  state: p =>
    `Telar ${p.isOn ? 'encendido' : 'apagado'}; movimiento ${p.motion ? 'encendido' : 'apagado'}; sonido ${p.sound ? 'encendido' : 'apagado'}; colores ${p.colors ? 'encendidos' : 'apagados'}; semilla ${p.seed ?? 'de la sesión'}.`,
  unknown: arg => `No existe esa opción: ${arg}.`,
}

/**
 * Every language the loom speaks, by its ISO 639-1 code. English is the complete base. To add a language, write its
 * table beside ES, typed `typeof EN` so a missing key fails the type check, and add it here; nothing else changes.
 */
export const STRINGS: Record<string, typeof EN> = { en: EN, es: ES }

const bare = (s: string): string => s.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase()

/**
 * The code in STRINGS a language value names: a BCP 47 tag such as "es-419", or its name in English or in any language
 * of STRINGS, such as "Español", "Spanish" or "inglés", accents optional.
 */
export const languageCodeOf = (v: unknown): string | undefined => {
  if (typeof v !== 'string') return undefined
  const t = bare(v)
  const codes = Object.keys(STRINGS)
  return codes.find(c => new RegExp(`^${c}(?:$|[-_])`).test(t) || [...codes, c].some(d => t.startsWith(bare(new Intl.DisplayNames([d], { type: 'language' }).of(c)!))))
}

/**
 * Desktop's interface language (`locale` in its config.json) outside the terminal, else the `language` setting; English
 * by default. Desktop starts its sessions through the SDK, whose `surface` is null, so only the terminal is ruled out.
 */
async function languageOf($: EngineInterface, surface: string | null): Promise<string> {
  try {
    if (surface === 'terminal') throw new Error('in the terminal')
    const appData = await $.env.get('APPDATA')
    const home = await $.env.get('HOME')
    const config = appData ? `${appData}/Claude/config.json` : home ? `${home}/Library/Application Support/Claude/config.json` : ''
    const locale: unknown = config && JSON.parse(String(await $.fs.read(config))).locale
    if (typeof locale === 'string' && locale.trim()) return languageCodeOf(locale) ?? 'en'
  } catch {}
  try {
    return languageCodeOf(await $.settings.read({ key: 'language' })) ?? 'en'
  } catch {
    return 'en'
  }
}

async function stringsOf($: EngineInterface): Promise<typeof EN> {
  return STRINGS[await read($, lang)] ?? EN
}

const message = (err: unknown): string => (err instanceof Error ? err.message : String(err))

/** The scene's markup, built once per cloth: the Backdrop hook answers from it. */
export function createSceneCache(render: typeof clothSvg = clothSvg) {
  let cached = { key: '', svg: '' }
  return (s: number, w: Woven, title: string, loose: number): string => {
    // Turn marks change no row: without them a turn with no thread leaves the source, and the running shader, alone.
    const key = `${s}|${w.folds}|${w.rows.replaceAll('|', '')}|${title}|${loose}`
    if (cached.key !== key) cached = { key, svg: render(s, w, title, loose) }
    return cached.svg
  }
}

/** What one registration keeps in memory, never at module scope, so tests and reloads stay apart. */
type Runtime = {
  sceneOf: ReturnType<typeof createSceneCache>
  /** Whether the session's one theme is the loom's: false once another mod sets or clears it. */
  isThemeOurs: boolean
}

/**
 * Sets the whole theme: the loom's backdrop, and its sound where the person keeps it on and the build takes it. Also
 * says whether the sound was refused, so `/loom sound on` never promises a sound that will not play. With `isOwnOnly`,
 * for a change nobody asked for, it stops as soon as another mod's theme stands.
 */
async function setTheme($: EngineInterface, rt: Runtime, isOwnOnly = false): Promise<[ThemeResult, boolean]> {
  const put = async (theme: ThemeSetArgs): Promise<ThemeResult> => {
    const wasOurs = rt.isThemeOurs
    if (isOwnOnly && !wasOurs) return { isDrawn: false, reason: 'another mod set the theme' }
    // Claimed before the call, so another mod's set that lands during it is the one that counts.
    rt.isThemeOurs = true
    try {
      const r = await $.theme.set(theme)
      // With a request id the theme stands for a window yet to attach; without one it does not stand.
      if (!r.isDrawn && !r.requestId) rt.isThemeOurs &&= wasOurs
      return r
    } catch (err) {
      rt.isThemeOurs &&= wasOurs
      throw err
    }
  }
  const p = await read($, prefs)
  const l = await read($, loom)
  // A nearly sharp, mostly opaque glass: the shader keeps every figure out of the conversation's column, so there is
  // little to blur, and a wide blur softened the glass's edge into a pale strip over the cloth beside it. Desktop shows
  // the still picture alone for a second or more before the shader starts, with the cloth whole under the column; a
  // glass at 0.45 showed it there as a blurred band, so the glass is thick enough to all but hide it. The panel keeps its
  // own color, so it suits light and dark alike. The app's own colors come from the same dyes, where Desktop paints them.
  const colors = p.colors ? colorsOf(await read($, seed)) : undefined
  // The glass lets the cloth show through only faintly. At 0.92 the column read as flat dark, with no
  // thread behind it, so it went to 0.8, then to 0.87 for a darker column. A loom with no glass,
  // woven only beside the column, was tried and dropped. Under a theme's glass Desktop 6.28899 draws a reply's links in
  // the text's color.
  const base: ThemeSetArgs = { backdrop: { scene: SCENE, glass: { blur: 6, opacity: 0.87 } }, ...(colors ? { colors } : {}) }
  if (p.sound) {
    const withSound: ThemeSetArgs = { ...base, sound: soundFor(tierOf(countOf(l).turns + l.folds)) }
    try {
      return [await put(withSound), false]
    } catch (err) {
      $.ui.log(`loom: theme set without sound: ${message(err)}`, { to: 'debug' })
    }
  }
  return [await put(base), p.sound]
}

/** Keeps the session's cloth in the store, and only the last sessions' cloths. */
async function persist($: EngineInterface, l: Loom): Promise<void> {
  const id = await $.session.id()
  await $.store.set(`cloth:${id}`, { rows: l.rows, folds: l.folds })
  const ids: unknown = await $.store.get('sessions')
  const list = (Array.isArray(ids) ? ids.filter((x): x is string => typeof x === 'string' && x !== id) : []).concat(id)
  for (const old of list.slice(0, Math.max(0, list.length - KEEP_SESSIONS))) await $.store.delete(`cloth:${old}`)
  await $.store.set('sessions', list.slice(-KEEP_SESSIONS))
}

/** The terminal's whole view of the cloth; on Desktop the backdrop says it, so nothing is pinned there. */
async function showCount($: EngineInterface): Promise<void> {
  if (!(await read($, isTerminal))) return
  const l = await read($, loom)
  if (!(await read($, prefs)).isOn) return $.ui.status(undefined)
  const c = countOf(l)
  $.ui.status((await stringsOf($)).cloth(c.threads + l.loose.length, c.turns, l.folds))
}

async function start($: EngineInterface, rt: Runtime, surface: string | null): Promise<void> {
  const language = await languageOf($, surface)
  await update($, lang, () => language)
  await update($, isTerminal, () => surface === 'terminal')
  await update($, intro, () => 1 as const)
  await update($, held, () => 0)
  const saved: unknown = await $.store.get('prefs')
  const p: Prefs = { ...DEFAULT_PREFS, ...(saved && typeof saved === 'object' ? (saved as Partial<Prefs>) : {}) }
  await update($, prefs, () => p)
  const id = await $.session.id()
  await update($, seed, () => p.seed ?? seedOf(id))
  const stored: unknown = await $.store.get(`cloth:${id}`)
  if (stored && typeof stored === 'object') {
    const w = stored as Partial<Woven>
    if (typeof w.rows === 'string' && typeof w.folds === 'number') await update($, loom, () => ({ ...EMPTY, rows: w.rows!, folds: w.folds! }))
  }
  if (p.isOn) await setTheme($, rt)
  await showCount($)
}

/** One thread laid for one tool call; the first of a turn lifts the last turn's beat. */
async function weave($: EngineInterface, k: Kind): Promise<void> {
  await update($, loom, (l): Loom => ({ ...l, loose: l.loose + k, beat: 0 }))
  $.ui.invalidate('ui.render')
  await showCount($)
}

/** The turn ends: the reed beats this turn's threads in, then the still takes them into the cloth. */
async function beat($: EngineInterface, rt: Runtime): Promise<void> {
  const l = await read($, loom)
  if (!l.loose) return
  await update($, loom, (x): Loom => ({ ...x, beat: 1 }))
  $.ui.invalidate('ui.render')
  // Only this turn's threads: a call of the next turn that lands during the beat stays loose for its own turn.
  const count = l.loose.length
  $.clock.after(BEAT_MS, () => {
    absorb($, rt, count).catch(err => $.ui.log(`loom: ${message(err)}`, { to: 'debug' }))
  })
}

async function absorb($: EngineInterface, rt: Runtime, count: number): Promise<void> {
  const before = await read($, loom)
  if (!before.loose) return
  const tierBefore = tierOf(countOf(before).turns + before.folds)
  const l = await update($, loom, (x): Loom => {
    const rest = x.loose.slice(count)
    let rows = x.rows + x.loose.slice(0, count) + '|'
    let folds = x.folds
    if (rows.length > MAX_STORED) {
      const cut = rows.indexOf('|', Math.floor(rows.length / 2))
      folds += (rows.slice(0, cut + 1).match(/\|/g) ?? []).length
      rows = rows.slice(cut + 1)
    }
    return { rows, folds, loose: rest, beat: rest ? 0 : 1 }
  })
  await persist($, l)
  // The still changes now, and Desktop starts a new shader for it: that one opens its frame at once.
  await update($, intro, () => 0 as const)
  await update($, held, () => 0)
  $.ui.invalidate('ui.render')
  const p = await read($, prefs)
  // The sound grows with the cloth, but never by taking the theme back from another mod.
  if (p.isOn && p.sound && tierOf(countOf(l).turns + l.folds) !== tierBefore) await setTheme($, rt, true)
  await showCount($)
}

/** A turn's note, pinned for a few seconds and then taken back; a newer note keeps its own full time. */
async function note($: EngineInterface, text: string): Promise<void> {
  const id = await update($, notes, n => n + 1)
  $.ui.status(text)
  $.clock.after(NOTE_MS, () => {
    read($, notes)
      .then(async n => {
        if (n !== id) return
        if (await read($, isTerminal)) await showCount($)
        else $.ui.status(undefined)
      })
      .catch(() => {})
  })
}

async function command($: EngineInterface, rt: Runtime, args: string): Promise<string> {
  const S = await stringsOf($)
  const [word = '', value = ''] = args.trim().toLowerCase().split(/\s+/)
  const save = async (change: Partial<Prefs>): Promise<Prefs> => {
    const p = await update($, prefs, x => ({ ...x, ...change }))
    await $.store.set('prefs', p)
    return p as Prefs
  }
  if (word === '' || word === 'help') return S.help(S.state(await read($, prefs)))
  if (word === 'on') {
    await save({ isOn: true })
    const [r] = await setTheme($, rt)
    await showCount($)
    return r.isDrawn ? S.on : S.notDrawn(r.reason)
  }
  if (word === 'off') {
    await save({ isOn: false })
    await $.theme.clear()
    await showCount($)
    return S.off
  }
  if (word === 'motion' && (value === 'on' || value === 'off')) {
    await save({ motion: value === 'on' })
    $.ui.invalidate('ui.render')
    return value === 'on' ? S.motionOn : S.motionOff
  }
  if (word === 'sound' && (value === 'on' || value === 'off')) {
    const p = await save({ sound: value === 'on' })
    const [, isRefused] = p.isOn ? await setTheme($, rt) : [undefined, false]
    return value === 'off' ? S.soundOff : isRefused ? S.soundRefused : S.soundOn
  }
  if (word === 'colors' && (value === 'on' || value === 'off')) {
    const p = await save({ colors: value === 'on' })
    if (p.isOn) await setTheme($, rt)
    return value === 'on' ? S.colorsOn : S.colorsOff
  }
  if (word === 'seed' && value) {
    const n = value === 'session' ? null : Number.parseInt(value, 10)
    if (n !== null && !(Number.isFinite(n) && n >= 0)) return S.unknown(`${word} ${value}`)
    await save({ seed: n })
    const id = await $.session.id()
    await update($, seed, () => n ?? seedOf(id))
    $.ui.invalidate('ui.render')
    // A new seed brings new dyes, so the app's colors follow.
    if ((await read($, prefs)).isOn) await setTheme($, rt)
    return n === null ? S.seedSession : S.seedSet(n)
  }
  return S.unknown(args.trim())
}

export const register: Register = on => {
  const rt: Runtime = { sceneOf: createSceneCache(), isThemeOurs: false }

  // These hear the loom's own calls too, so who called decides.
  on('theme.set', async (_, e, next) => {
    const r = await next(e)
    // Refused and with no request id, that theme does not stand.
    if (next.origin.plugin !== 'loom' && (r.value?.isDrawn || r.value?.requestId)) rt.isThemeOurs = false
    return r
  }).catch(($, e, next) => next(e))

  on('theme.clear', async (_, e, next) => {
    const r = await next(e)
    rt.isThemeOurs = false
    return r
  }).catch(($, e, next) => next(e))

  on('session.start', async ($, e, next) => {
    const r = await next(e)
    try {
      await start($, rt, e.surface)
    } catch (err) {
      $.ui.log(`loom: ${message(err)}`, { to: 'debug' })
    }
    // On its own, so a fault in the start still leaves the person `/loom off`.
    try {
      const S = await stringsOf($)
      await $.command.register({ name: 'loom', description: S.description, argumentHint: 'on|off|motion|sound|colors|seed' })
    } catch (err) {
      $.ui.log(`loom: ${message(err)}`, { to: 'debug' })
    }
    return r
  })

  // A window that attaches later gets the theme that stands; setting it again there costs nothing and covers an
  // engine that does not hand it on.
  on('session.attach', async ($, e, next) => {
    const r = await next(e)
    try {
      if (e.surface !== 'desktop') return r
      // The window starts a new shader anyway, so the still can take this turn's threads now at no cost.
      const { loose } = await read($, loom)
      await update($, held, () => loose.length)
      $.ui.invalidate('ui.render')
      const language = await languageOf($, e.surface)
      await update($, lang, () => language)
      if ((await read($, prefs)).isOn) await setTheme($, rt)
    } catch (err) {
      $.ui.log(`loom: ${message(err)}`, { to: 'debug' })
    }
    return r
  })

  // The thread is laid beside the call, never in its way: the tool runs at once.
  on('tool.call', async ($, e, next) => {
    if (!e.agentId) void weave($, kindOf(e.tool)).catch(err => $.ui.log(`loom: ${message(err)}`, { to: 'debug' }))
    return next(e)
  }).catch(($, e, next) => next(e))

  on('turn.complete', async ($, e, next) => {
    const r = await next(e)
    if (!e.agentId) await beat($, rt).catch(err => $.ui.log(`loom: ${message(err)}`, { to: 'debug' }))
    return r
  }).catch(($, e, next) => next(e))

  on('session.compact', async ($, e, next) => {
    const r = await next(e)
    if (e.agentId || e.trigger === 'precompute') return r
    try {
      const l = await update($, loom, (x): Loom => ({ ...fold(x), loose: '', beat: 0 }))
      await persist($, l)
      await update($, held, () => 0)
      $.ui.invalidate('ui.render')
      await showCount($)
    } catch (err) {
      $.ui.log(`loom: ${message(err)}`, { to: 'debug' })
    }
    return r
  }).catch(($, e, next) => next(e))

  on('ui.render', { component: 'Backdrop' }, async ($, e, next) => {
    if (e.surface !== 'desktop' && e.surface !== 'mobile') return next(e)
    if (e.props.plugin !== 'loom' || e.props.scene !== SCENE) return next(e)
    const ui = $.ui.resolve(e)
    if (!('Svg' in ui)) return next(e)
    // One wait for all four, so the answer comes back as soon as it can.
    const [l, p, s, S, isIntro, kept] = await Promise.all([read($, loom), read($, prefs), read($, seed), stringsOf($), read($, intro), read($, held)])
    if (!p.motion || !('Shader' in ui)) {
      // With no shader the still is the whole view: it draws this turn's threads in the rows they will become, each set
      // apart from the next by bare warp, so they read as loose while the turn runs (a still that showed them woven
      // looked finished).
      const spun: Woven = { rows: l.rows + l.loose, folds: l.folds }
      const loose = Math.min(l.loose.length, LOOSE_MOST, layout(spun).threads.length)
      return <ui.Svg source={rt.sceneOf(s, spun, S.alt, loose)} alt={S.alt} />
    }
    // Under the shader the still holds the woven cloth alone, so it changes only when a turn's rows are woven in.
    // Desktop 6.28899 stops the shader on every new Svg source and starts another after a second or more of the Svg
    // alone; a still that changed with each tool call kept the loom frozen through a working turn. A turn's threads,
    // and the cloth rolling up to make room for them, reach the running shader as `values`.
    const { Shader } = ui
    const { woven, parted, loose } = shownOf(l, kept)
    const place = placeOf(layout(woven), loose)
    return (
      <Shader
        module="./loom.ts"
        values={{ fell: place.fell / VIEW_H, lift: (place.lift * PITCH) / VIEW_H, shift: place.shift / VIEW_H, loose, parted: Math.min(parted, LOOSE_MOST), beat: l.beat, intro: isIntro }}
      >
        <ui.Svg source={rt.sceneOf(s, woven, S.alt, parted)} alt={S.alt} />
      </Shader>
    )
  }).catch(($, e, next) => next(e))

  on('ui.pointer', async ($, e, next) => {
    if (e.scene !== SCENE) return next(e)
    try {
      const [l, p, kept] = await Promise.all([read($, loom), read($, prefs), read($, held)])
      // As the Backdrop hook lays it out: under the shader the still's cloth, lifted to make room for the loose threads.
      const shown = shownOf(l, kept)
      const at = layout(p.motion ? shown.woven : { rows: l.rows + l.loose, folds: l.folds })
      const t = p.motion ? threadAt(at, e.y, shown.loose) : threadAt(at, e.y)
      if (t) {
        const c = turnOf(at, t.turn)
        await note($, (await stringsOf($)).turn(t.turn, c.count, c.kind, c.isAll))
      }
    } catch (err) {
      $.ui.log(`loom: ${message(err)}`, { to: 'debug' })
    }
    return next(e)
  }).catch(($, e, next) => next(e))

  on('command.run', { command: 'loom' }, async ($, e) => {
    try {
      return { text: await command($, rt, e.args) }
    } catch (err) {
      return { text: message(err) }
    }
  })
}
