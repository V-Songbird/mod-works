// Fossil dig: a night dune behind the conversation in the desktop app. What the person types in the prompt box
// uncovers a buried part of a creature, a bigger one taking longer; each part uncovered joins the collection, which
// /fossils (alias /fosiles) opens in a pane. The dig and the collection keep across sessions in the store; while nobody types, the sand
// slowly covers an unfinished part again. The dig is shared by every session, but each session uncovers at most one
// part: after its find it digs no more, and the next session goes on with the shared dig. Only counts are kept, never
// what was typed. The terminal draws no backdrop, so there the dig is a status line.
//
// Store keys: `dig-2` the dig, `parts` the parts found since 0.2.0, `collection` the 0.1.0 fossils (a dig adopted from
// 0.1.0 still ends in one, written there as 0.1.0 writes it), `trophies` the creatures assembled, `sessions` the
// sessions that have had their find, and `dig`, the 0.1.0 dig, read once and never written.
import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Collection, Condition, Dig, Parts, Rarity, Size, Trophies, View } from '../types'
import { assembledOf, buriedOf, CREATURES, FIRST_PART, partNameOf, partOf, PARTS } from './catalog'
import type { Biome, Creature, Fossil, Part } from './catalog'
import { assemble, biomeOf, charsOf, collect, collectionOf, collectPart, countsOf, dig, digOf, findOf, freshDig, isSetDone, legacyDigOf, partsOf, rollPart, sessionsOf, shareAt, shelfOf, STEPS, stepOf, trophiesOf, withFind, withSession } from './dig'
import { drawPane } from './pane'
import { sceneSvg } from './scene'
import { variantOf } from './variants'

const PLUGIN = 'fossil-dig'
const SCENE = 'dune'
const PANE = 'fossil-dig'
const COMMAND = 'fossils'
const ALIASES = ['fosiles'] as const
/** The store key of the dig since 0.2.0. */
const DIG = 'dig-2'
/** How often typed characters are added to the stored dig, and the burial looked at. */
const TICK_MS = 2000
/** How long an uncovered part lies whole on the sand before the next one is buried. */
const FOUND_MS = 8000
/** How many times a write that lost to another session's is tried again. */
const TRIES = 4

const EMPTY_VIEW: View = { dig: { fossil: FIRST_PART, uncovered: 0, lastTypedAt: 0 }, parts: {}, shelf: {} }

const lang = atom({ plugin: 'fossil-dig', key: 'lang' } as const, 'en' as string)
const isTerminal = atom({ plugin: 'fossil-dig', key: 'isTerminal' } as const, false)
const isOn = atom({ plugin: 'fossil-dig', key: 'isOn' } as const, true)
const pending = atom({ plugin: 'fossil-dig', key: 'pending' } as const, 0)
const view = atom({ plugin: 'fossil-dig', key: 'view' } as const, EMPTY_VIEW, { shape: 'view-2' })
const step = atom({ plugin: 'fossil-dig', key: 'step' } as const, -1)
const found = atom({ plugin: 'fossil-dig', key: 'found' } as const, '')
const trophies = atom({ plugin: 'fossil-dig', key: 'trophies' } as const, {} as Trophies, { shape: 'trophies-1' })
const assembled = atom({ plugin: 'fossil-dig', key: 'assembled' } as const, '')
const finds = atom({ plugin: 'fossil-dig', key: 'finds' } as const, 0)
const session = atom({ plugin: 'fossil-dig', key: 'session' } as const, '')
const sessionFind = atom({ plugin: 'fossil-dig', key: 'sessionFind' } as const, '')

/** What the mod says, by language. English is the complete base. */
export const EN = {
  description: 'Open your fossil collection; on or off shows or hides the dune',
  title: 'Fossils',
  alt: (size: string, pct: number) => `A night dune with a ${size} fossil, ${pct}% uncovered`,
  altFound: (name: string) => `A night dune with a fossil just uncovered: ${name}`,
  size: { small: 'small', medium: 'medium', large: 'large', colossal: 'colossal' } as Record<Size, string>,
  rarity: { common: 'Common', rare: 'Rare', epic: 'Epic', legendary: 'Legendary', absurd: 'Absurd' } as Record<Rarity, string>,
  name: (f: Fossil): string => f.en,
  creature: (c: Creature): string => c.en,
  partName: (p: Part): string => partNameOf(p).en,
  partsFound: 'Parts found',
  of: (n: number, total: number) => `${n} of ${total}`,
  partsOf: (n: number, total: number) => `${n} of ${total} parts`,
  digLabel: (size: string) => `Digging a ${size} fossil`,
  digPill: 'Digging',
  hint: 'Type in the prompt box to dig. Each part you uncover lands here.',
  inProgress: 'In progress',
  readyCount: (n: number) => `${n} ready to assemble`,
  showAll: (n: number) => `Show all ${n} ▾`,
  showFewer: 'Show fewer ▴',
  notFound: (n: number) => `Not found yet · ${n} ▾`,
  hideNotFound: 'Hide the ones not found ▴',
  allCased: 'Every creature is in your case. Duplicates raise each grade, up to Gold.',
  missing: (names: string) => `Missing: ${names}`,
  missingAlt: (part: string) => `Missing: ${part}`,
  partsAlt: (name: string, n: number, total: number) => `${name}, ${n} of ${total} parts`,
  assembledAlt: (name: string) => `${name}, assembled`,
  assembledGrade: (grade: string) => `Assembled · ${grade}`,
  extras: (list: string) => `Extras toward the next grade: ${list}`,
  nextGrade: 'Find a second set to reach the next grade.',
  topGrade: 'Gold is the top grade.',
  allFound: 'Every part found.',
  status: (size: string, pct: number, found: number, total: number) => `Digging a ${size} fossil, ${pct}% · ${found}/${total} parts`,
  toast: (name: string, rarity: string) => `You uncovered a fossil: ${name} (${rarity}).`,
  opened: 'Your fossil collection is open.',
  notPlaced: 'Your fossil collection is ready, but this window has no room for a pane.',
  on: 'The dune is back behind the conversation.',
  off: 'The dune is hidden and the app’s own look is back. Your dig goes on.',
  notDrawn: (reason: string) => `Saved. This window does not draw the backdrop: ${reason}`,
  unknownArg: (arg: string) => `No such option: ${arg}. Use /fossils, /fossils on or /fossils off.`,
  assemble: 'Assemble',
  case: 'Trophy case',
  grade: ['Assembled', 'Bronze', 'Silver', 'Gold'] as readonly string[],
  assembledToast: (name: string) => `Assembled: ${name}. It is in your trophy case.`,
  altAssembled: (name: string) => `A night dune with a creature just assembled: ${name}`,
  altDone: (name: string) => `A night dune with this session’s find: ${name}. A new session brings a new dig.`,
  done: (name: string) => `This session found: ${name}. A new session brings a new dig.`,
  statusDone: (name: string, found: number, total: number) => `Found ${name} · ${found}/${total} parts · a new session brings a new dig`,
  toastPart: (name: string, rarity: string, condition: string, morph: string) => `You uncovered a fossil: ${name} (${rarity}), ${condition}${morph ? `, ${morph}` : ''}.`,
  condition: { cracked: 'cracked', sound: 'sound', pristine: 'pristine' } as Record<Condition, string>,
  morph: 'amber morph',
  museum: 'Museum',
  museumLine: (pristine: number, total: number, hasMorph: boolean) => `${pristine} of ${total} parts pristine · ${hasMorph ? 'amber morph found' : 'no amber morph yet'}`,
  sets: 'Sets',
  biome: (b: Biome): string => b.en,
  setComplete: (grade: string) => `Complete · ${grade}`,
  setToast: (name: string) => `Set complete: ${name}.`,
}

const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1)

export const ES: typeof EN = {
  description: 'Abre tu colección de fósiles; on u off muestra u oculta la duna',
  title: 'Fósiles',
  alt: (size, pct) => `Una duna de noche con un fósil ${size}, ${pct}% descubierto`,
  altFound: name => `Una duna de noche con un fósil recién descubierto: ${name}`,
  size: { small: 'chico', medium: 'mediano', large: 'grande', colossal: 'colosal' },
  rarity: { common: 'Común', rare: 'Raro', epic: 'Épico', legendary: 'Legendario', absurd: 'Absurdo' },
  name: f => f.es,
  creature: c => capital(c.es),
  partName: p => partNameOf(p).es.toLowerCase(),
  partsFound: 'Partes encontradas',
  of: (n, total) => `${n} de ${total}`,
  partsOf: (n, total) => `${n} de ${total} partes`,
  digLabel: size => `Excavando un fósil ${size}`,
  digPill: 'Excavando',
  hint: 'Escribe en el cuadro de mensaje para excavar. Cada parte que descubras aparece aquí.',
  inProgress: 'En progreso',
  readyCount: n => `${n} listas para armar`,
  showAll: n => `Mostrar las ${n} ▾`,
  showFewer: 'Mostrar menos ▴',
  notFound: n => `Sin encontrar · ${n} ▾`,
  hideNotFound: 'Ocultar las que no has encontrado ▴',
  allCased: 'Todas las criaturas están en tu vitrina. Los duplicados suben cada grado, hasta Oro.',
  missing: names => `Faltan: ${names}`,
  missingAlt: part => `Falta: ${part}`,
  partsAlt: (name, n, total) => `${name}, ${n} de ${total} partes`,
  assembledAlt: name => `${name}, armado`,
  assembledGrade: grade => `Armado · ${grade}`,
  extras: list => `Extras para el siguiente grado: ${list}`,
  nextGrade: 'Encuentra otro juego completo para subir de grado.',
  topGrade: 'Oro es el grado más alto.',
  allFound: 'Tienes todas las partes.',
  status: (size, pct, found, total) => `Excavando un fósil ${size}, ${pct}% · ${found}/${total} partes`,
  toast: (name, rarity) => `Descubriste un fósil: ${name} (${rarity}).`,
  opened: 'Tu colección de fósiles está abierta.',
  notPlaced: 'Tu colección de fósiles está lista, pero esta ventana no tiene lugar para un panel.',
  on: 'La duna volvió detrás de la conversación.',
  off: 'La duna está oculta y vuelve el aspecto propio de la app. Tu excavación sigue.',
  notDrawn: reason => `Guardado. Esta ventana no dibuja el fondo: ${reason}`,
  unknownArg: arg => `No existe esa opción: ${arg}. Usa /fosiles, /fosiles on o /fosiles off.`,
  assemble: 'Armar',
  case: 'Vitrina de trofeos',
  grade: ['Armado', 'Bronce', 'Plata', 'Oro'],
  assembledToast: name => `Armaste: ${name}. Ya está en tu vitrina de trofeos.`,
  altAssembled: name => `Una duna de noche con una criatura recién armada: ${name}`,
  altDone: name => `Una duna de noche con el hallazgo de esta sesión: ${name}. Una sesión nueva trae una nueva excavación.`,
  done: name => `Esta sesión encontró: ${name}. Una sesión nueva trae una nueva excavación.`,
  statusDone: (name, found, total) => `Encontraste ${name} · ${found}/${total} partes · una sesión nueva trae una nueva excavación`,
  toastPart: (name, rarity, condition, morph) => `Descubriste un fósil: ${name} (${rarity}), ${condition}${morph ? `, ${morph}` : ''}.`,
  condition: { cracked: 'con grietas', sound: 'en buen estado', pristine: 'impecable' },
  morph: 'variante ámbar',
  museum: 'Museo',
  museumLine: (pristine, total, hasMorph) => `${pristine} de ${total} partes impecables · ${hasMorph ? 'variante ámbar encontrada' : 'aún sin variante ámbar'}`,
  sets: 'Conjuntos',
  biome: b => b.es,
  setComplete: grade => `Completo · ${grade}`,
  setToast: name => `Conjunto completo: ${name}.`,
}

/**
 * Every language the mod speaks, by its ISO 639-1 code. To add one, write its table beside ES, typed `typeof EN`, and
 * add it here.
 */
export const STRINGS: Record<string, typeof EN> = { en: EN, es: ES }

const bare = (s: string): string => s.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase()

/** The code in STRINGS a language value names: a BCP 47 tag such as "es-419", or a language's name, accents optional. */
export const languageCodeOf = (v: unknown): string | undefined => {
  if (typeof v !== 'string') return undefined
  const t = bare(v)
  const codes = Object.keys(STRINGS)
  return codes.find(c => new RegExp(`^${c}(?:$|[-_])`).test(t) || [...codes, c].some(d => t.startsWith(bare(new Intl.DisplayNames([d], { type: 'language' }).of(c)!))))
}

/** Desktop's interface language (`locale` in its config.json) outside the terminal, else the `language` setting; English by default. */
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

const stringsOf = async ($: EngineInterface): Promise<typeof EN> => STRINGS[await read($, lang)] ?? EN
const message = (err: unknown): string => (err instanceof Error ? err.message : String(err))
const log = ($: EngineInterface) => (err: unknown) => $.ui.log(`${PLUGIN}: ${message(err)}`, { to: 'debug' })

/** A small seeded generator, so which part is buried next follows the clock and tests can pin it. */
function randomFrom(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const seedOf = (now: number, parts: Parts, c: Collection): number =>
  now + Object.values(parts).reduce((s, e) => s + e[0], 0) + Object.values(c).reduce((s, e) => s + e.count, 0)

/** The next part after a find, weighed on the counts with that find in them. */
const rollAt = (now: number, parts: Parts, c: Collection): ((f: Fossil) => Fossil) => {
  const r = randomFrom(seedOf(now, parts, c))
  return f => {
    const after = withFind(parts, c, f, now)
    return rollPart(countsOf(after.parts, after.collection), r())
  }
}

/** The dig of a store with none: the first part for a new collection, else a roll on what is owned. */
const firstDig = (now: number, parts: Parts, c: Collection): Dig =>
  Object.keys(parts).length === 0 && Object.keys(c).length === 0
    ? freshDig(partOf(FIRST_PART)!, now)
    : freshDig(rollPart(countsOf(parts, c), randomFrom(seedOf(now, parts, c))()), now)

const viewOf = (d: Dig, parts: Parts, c: Collection): View => ({ dig: d, parts: countsOf(parts, c), shelf: shelfOf(c) })

/**
 * Changes one stored value with `change`, from what the store holds now: another session may write it at the same
 * time, so a write that lost is read and tried again.
 */
async function change<T>($: EngineInterface, key: string, parse: (v: unknown) => T, fn: (v: T) => T): Promise<T> {
  for (let i = 0; i < TRIES; i++) {
    const { value, version } = await $.store.get(key, { isVersioned: true })
    const next = fn(parse(value))
    const { isSet } = await $.store.set(key, next, { ifVersion: version })
    if (isSet) return next
  }
  throw new Error(`${key}: another session kept writing it`)
}

/** The current session's id, refreshed lazily after a `/clear` empties the cached atom. */
async function sessionIdOf($: EngineInterface): Promise<string> {
  const cur = await read($, session)
  if (cur) return cur
  const id = await $.session.id().catch(err => (log($)(err), ''))
  const next = typeof id === 'string' ? id : ''
  if (next) await update($, session, () => next)
  return next
}

/**
 * Reads the dig and the collection from the store. With no `dig-2` yet, it adopts the 0.1.0 dig, or buries a first
 * part, inside the versioned write, so a `dig-2` another window wrote meanwhile wins.
 */
async function load($: EngineInterface): Promise<View> {
  const now = await $.clock.now()
  const collection = collectionOf(await $.store.get('collection'))
  const parts = partsOf(await $.store.get('parts'))
  let d = digOf(await $.store.get(DIG))
  if (!d) {
    const legacy = legacyDigOf(await $.store.get('dig'))
    d = await change($, DIG, v => digOf(v) ?? legacy ?? firstDig(now, parts, collection), x => x)
  }
  const t = trophiesOf(await $.store.get('trophies'))
  await update($, trophies, () => t)
  // A find this session made stands even when writing it to `sessions` failed.
  const had = findOf(sessionsOf(await $.store.get('sessions')), await sessionIdOf($))
  await update($, sessionFind, was => had ?? was)
  const v = viewOf(d, parts, collection)
  return await update($, view, () => v)
}

/**
 * Assembles a creature into the trophy case, judged on the parts the store holds now. Written with a versioned write,
 * so two windows pressing at once make one trophy, and only the press that made it shows the moment.
 */
async function assembleCreature($: EngineInterface, id: string): Promise<void> {
  const now = await $.clock.now()
  const counts = countsOf(partsOf(await $.store.get('parts')), collectionOf(await $.store.get('collection')))
  let isMade = false
  const t = await change($, 'trophies', trophiesOf, was => {
    const next = assemble(was, counts, id, now)
    isMade = next !== was
    return next
  })
  await update($, trophies, () => t)
  const c = CREATURES.find(x => x.id === id)
  const set = biomeOf(id)
  if (isMade && c) await showAssembled($, c, set && isSetDone(t, set) ? set : undefined)
  else $.ui.invalidate('ui.render')
}

/** A creature just assembled: a toast (that also says so when it completed its biome's set), and the whole creature on the sand for a few seconds. */
async function showAssembled($: EngineInterface, c: Creature, completed?: Biome): Promise<void> {
  const S = await stringsOf($)
  $.ui.toast(completed ? `${S.assembledToast(S.creature(c))} ${S.setToast(S.biome(completed))}` : S.assembledToast(S.creature(c)))
  await moment($, '', c.id)
}

/** Redraws the backdrop and the terminal's line when the uncovered share has moved a step. */
async function redraw($: EngineInterface, force = false): Promise<void> {
  const [v, p, s] = await Promise.all([read($, view), read($, pending), read($, step)])
  const now = await $.clock.now()
  const next = stepOf(shareAt(v.dig, p, now))
  if (!force && next === s) return
  await update($, step, () => next)
  $.ui.invalidate('ui.render')
  await showStatus($)
}

/** The terminal's whole view of the dig; on Desktop the dune says it. */
async function showStatus($: EngineInterface): Promise<void> {
  if (!(await read($, isTerminal))) return
  const S = await stringsOf($)
  const [v, p, mine] = await Promise.all([read($, view), read($, pending), read($, sessionFind)])
  const had = mine ? buriedOf(mine) : undefined
  if (had) return $.ui.status(S.statusDone(S.name(had), Object.keys(v.parts).length, PARTS.length))
  const f = buriedOf(v.dig.fossil)!
  const pct = Math.floor(shareAt(v.dig, p, await $.clock.now()) * 100)
  $.ui.status(S.status(S.size[f.size], pct, Object.keys(v.parts).length, PARTS.length))
}

/** Characters typed in this session: kept until the next tick adds them to the stored dig. */
async function typed($: EngineInterface, n: number): Promise<void> {
  // A session that has had its find digs no more.
  if (await read($, sessionFind)) return
  await update($, pending, p => p + n)
  await redraw($)
}

/** True while a flush runs: a tick that comes during a slow store write must not add the same characters twice. */
let isFlushing = false
/** Bumped on `/clear` so an in-flight flush from before the clear cannot re-lock the new conversation. */
let sessionEpoch = 0

/** Adds this session's typed characters to the stored dig; what they uncover joins the collection. */
async function flush($: EngineInterface): Promise<void> {
  if (isFlushing) return
  isFlushing = true
  try {
    await flushOnce($)
  } finally {
    isFlushing = false
  }
}

async function flushOnce($: EngineInterface): Promise<void> {
  const epoch = sessionEpoch
  const chars = await read($, pending)
  if (chars <= 0) return
  if (await read($, sessionFind)) return void (await update($, pending, () => 0))
  const now = await $.clock.now()
  const id = await sessionIdOf($)
  const collection = collectionOf(await $.store.get('collection'))
  const parts = partsOf(await $.store.get('parts'))
  let uncovered: Fossil | undefined
  const d = await change($, DIG, v => digOf(v) ?? firstDig(now, parts, collection), was => {
    const r = dig(was, chars, now, rollAt(now, parts, collection))
    uncovered = r.found
    return r.dig
  })
  await update($, pending, p => Math.max(0, p - chars))
  let p = parts
  let c = collection
  if (uncovered) {
    const f = uncovered
    // Persist the find before locking this session: a failure here must not lock the session out without crediting it.
    // A part goes to `parts`; a 0.1.0 fossil to the 0.1.0 collection, as 0.1.0 writes it.
    if (partOf(f.id)) p = await change($, 'parts', partsOf, was => collectPart(was, f.id, now))
    else c = await change($, 'collection', collectionOf, was => collect(was, f, now))
    if (epoch === sessionEpoch) await update($, sessionFind, () => f.id)
    if (id) await change($, 'sessions', sessionsOf, was => withSession(was, id, f.id)).catch(log($))
  }
  const v = viewOf(d, p, c)
  await update($, view, () => v)
  if (uncovered && epoch === sessionEpoch) await show($, uncovered, countsOf(p, c)[uncovered.id])
  await redraw($, Boolean(uncovered))
}

/**
 * A part just uncovered: a toast that names the copy's condition and morph, and the part lying whole on the sand for a
 * few seconds. `copy` is the part's count with this find in it, which says which copy this is.
 */
async function show($: EngineInterface, f: Fossil, copy?: { count: number; firstFoundAt: number }): Promise<void> {
  const S = await stringsOf($)
  const v = copy && partOf(f.id) ? variantOf(f.id, copy.count, copy.firstFoundAt) : undefined
  $.ui.toast(v ? S.toastPart(S.name(f), S.rarity[f.rarity], S.condition[v.condition], v.isMorph ? S.morph : '') : S.toast(S.name(f), S.rarity[f.rarity]))
  await moment($, f.id, '')
}

/** Shows a find or an assembled creature on the dune for FOUND_MS; a newer moment replaces it and outlives its timer. */
async function moment($: EngineInterface, fossil: string, creature: string): Promise<void> {
  const id = await update($, finds, n => n + 1)
  await update($, found, () => fossil)
  await update($, assembled, () => creature)
  $.ui.invalidate('ui.render')
  $.clock.after(FOUND_MS, () => {
    read($, finds)
      .then(async n => {
        if (n !== id) return
        await update($, found, () => '')
        await update($, assembled, () => '')
        $.ui.invalidate('ui.render')
      })
      .catch(log($))
  })
}

async function setTheme($: EngineInterface) {
  // A thick glass keeps the conversation readable over the dark sand; the panels keep their own color.
  return await $.theme.set({ backdrop: { scene: SCENE, glass: { blur: 8, opacity: 0.85 } } })
}

async function start($: EngineInterface, surface: string | null): Promise<void> {
  const language = await languageOf($, surface)
  await update($, lang, () => language)
  const id = await $.session.id().catch(err => (log($)(err), ''))
  await update($, session, () => (typeof id === 'string' ? id : ''))
  await update($, isTerminal, () => surface === 'terminal')
  const prefs: unknown = await $.store.get('prefs')
  const on = !(prefs && typeof prefs === 'object' && (prefs as { isOn?: unknown }).isOn === false)
  await update($, isOn, () => on)
  await load($)
  if (on) await setTheme($)
  await redraw($, true)
}

async function command($: EngineInterface, args: string): Promise<string> {
  const S = await stringsOf($)
  const word = args.trim().toLowerCase()
  if (word === '') {
    const { isPlaced } = await $.ui.open({ id: PANE, title: S.title })
    return isPlaced ? S.opened : S.notPlaced
  }
  if (word === 'on' || word === 'off') {
    const on = word === 'on'
    await update($, isOn, () => on)
    await $.store.set('prefs', { isOn: on })
    if (!on) {
      await $.theme.clear()
      return S.off
    }
    const r = await setTheme($)
    return r.isDrawn ? S.on : S.notDrawn(r.reason)
  }
  return S.unknownArg(args.trim())
}

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    const r = await next(e)
    try {
      await start($, e.surface)
    } catch (err) {
      log($)(err)
    }
    // On its own, so a fault in the start still leaves the person `/fossils off`.
    try {
      const S = await stringsOf($)
      await $.command.register({ name: COMMAND, aliases: ALIASES, description: S.description, argumentHint: 'on|off' })
    } catch (err) {
      log($)(err)
    }
    $.clock.every(TICK_MS, () => {
      flush($)
        .then(() => redraw($))
        .catch(log($))
    })
    return r
  })

  // A window that attaches later gets the theme that stands; setting it again there covers an engine that does not hand it on.
  on('session.attach', async ($, e, next) => {
    const r = await next(e)
    try {
      if (e.surface !== 'desktop') return r
      const language = await languageOf($, e.surface)
      await update($, lang, () => language)
      // Another window may have dug meanwhile: the dune shows the dig as it is stored now.
      await load($)
      await redraw($, true)
      if (await read($, isOn)) await setTheme($)
    } catch (err) {
      log($)(err)
    }
    return r
  })

  // A `/clear` starts a fresh conversation in the same process without firing `session.start`: clear the prior find
  // so the new conversation can dig again, and drop the cached session id so the next read picks up the new one.
  on('session.end', async ($, e, next) => {
    if (e.reason === 'clear') {
      sessionEpoch++
      try {
        await update($, session, () => '')
        await update($, sessionFind, () => '')
        await update($, found, () => '')
        await update($, finds, n => n + 1)
        await redraw($, true)
      } catch (err) {
        log($)(err)
      }
    }
    return next(e)
  })

  // The count is taken beside the edit, never in its way: the key lands at once.
  on('prompt.edit', ($, e, next) => {
    const n = charsOf(e.inputText)
    if (n > 0) void typed($, n).catch(log($))
    return next(e)
  })

  on('ui.render', { component: 'Backdrop' }, async ($, e, next) => {
    if (e.surface !== 'desktop' && e.surface !== 'mobile') return next(e)
    if (e.props.plugin !== PLUGIN || e.props.scene !== SCENE) return next(e)
    const ui = $.ui.resolve(e)
    if (!('Svg' in ui)) return next(e)
    const [v, p, justFound, justMade, S] = await Promise.all([read($, view), read($, pending), read($, found), read($, assembled), stringsOf($)])
    const made = CREATURES.find(c => c.id === justMade)
    if (made) {
      const whole = assembledOf(made)
      return <ui.Svg source={sceneSvg(whole, 1, true)} alt={S.altAssembled(S.name(whole))} />
    }
    const shown = justFound ? buriedOf(justFound) : undefined
    if (shown) return <ui.Svg source={sceneSvg(shown, 1, true)} alt={S.altFound(S.name(shown))} />
    // A session that has had its find keeps it on the sand, whole.
    const mine = buriedOf(await read($, sessionFind))
    if (mine) return <ui.Svg source={sceneSvg(mine, 1, true)} alt={S.altDone(S.name(mine))} />
    const f = buriedOf(v.dig.fossil)!
    const share = shareAt(v.dig, p, await $.clock.now())
    // Drawn at the step, so the picture changes only when the step moves.
    const at = stepOf(share) / STEPS
    return <ui.Svg source={sceneSvg(f, at, false)} alt={S.alt(S.size[f.size], Math.floor(share * 100))} />
  }).catch(($, e, next) => next(e))

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const S = await stringsOf($)
    const [v, p, t, mine] = await Promise.all([read($, view), read($, pending), read($, trophies), read($, sessionFind)])
    const pct = Math.floor(shareAt(v.dig, p, await $.clock.now()) * 100)
    const had = mine ? buriedOf(mine) : undefined
    return await drawPane($, e, { S, v, t, had, f: buriedOf(v.dig.fossil)!, pct, assemble: id => void assembleCreature($, id).catch(log($)) })
  })

  on('command.run', { command: COMMAND }, async ($, e) => {
    try {
      return { text: await command($, e.args) }
    } catch (err) {
      return { text: message(err) }
    }
  })
}
