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

import type { Collection, Condition, Dig, DigGrid, EconomyState, Parts, Rarity, SiteId, Size, ToolId, Trophies, View } from '../types'
import { assembledOf, buriedOf, CREATURES, FIRST_PART, partNameOf, partOf, PARTS } from './catalog'
import type { Biome, Creature, Fossil, MuseumFloor, Part, Site } from './catalog'
import { assemble, backdropCacheKey, biomeOf, charsOf, collect, collectionOf, collectPart, countsOf, createDigGrid, dig, digGridOf, digOf, findOf, freshDig, isSetDone, legacyDigOf, partsOf, rollPart, sessionsOf, shareAt, shelfOf, STEPS, stepOf, trophiesOf, withFind, withSession } from './dig'
import { collectMuseumIncome, earnStrokes, economyOf, excavateTile, freshEconomy, migrateFromLegacy, mountCreature, selectTool, startSiteExpedition, unlockFloor, unlockSite, unmountPedestal, upgradeTool } from './economy'
import type { ExcavateResult, MountResult, StartExpeditionResult, UnlockFloorResult, UnlockSiteResult, UnmountResult, UpgradeToolResult } from './economy'
import { drawPane } from './pane'
import { sceneSvg } from './scene'
import type { BackdropState } from './scene'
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
const EMPTY_ECONOMY: EconomyState = freshEconomy(0)
const EMPTY_EXPEDITION: DigGrid = createDigGrid('sea', partOf(FIRST_PART)!, 1, 0)

const lang = atom({ plugin: 'fossil-dig', key: 'lang' } as const, 'en' as string)
const isTerminal = atom({ plugin: 'fossil-dig', key: 'isTerminal' } as const, false)
const isOn = atom({ plugin: 'fossil-dig', key: 'isOn' } as const, true)
const isOpen = atom({ plugin: 'fossil-dig', key: 'isOpen' } as const, false)
const pending = atom({ plugin: 'fossil-dig', key: 'pending' } as const, 0)
const view = atom({ plugin: 'fossil-dig', key: 'view' } as const, EMPTY_VIEW, { shape: 'view-2' })
const step = atom({ plugin: 'fossil-dig', key: 'step' } as const, -1)
const found = atom({ plugin: 'fossil-dig', key: 'found' } as const, '')
const trophies = atom({ plugin: 'fossil-dig', key: 'trophies' } as const, {} as Trophies, { shape: 'trophies-1' })
const assembled = atom({ plugin: 'fossil-dig', key: 'assembled' } as const, '')
const finds = atom({ plugin: 'fossil-dig', key: 'finds' } as const, 0)
const session = atom({ plugin: 'fossil-dig', key: 'session' } as const, '')
const sessionFind = atom({ plugin: 'fossil-dig', key: 'sessionFind' } as const, '')
const economy = atom({ plugin: 'fossil-dig', key: 'economy' } as const, EMPTY_ECONOMY, { shape: 'economy-1' })
const expedition = atom({ plugin: 'fossil-dig', key: 'expedition' } as const, EMPTY_EXPEDITION, { shape: 'expedition-1' })

/** What the mod says, by language. English is the complete base. */
export const EN = {
  description: 'Open your fossil collection; on or off shows or hides the museum and dig site',
  title: 'Fossils',
  alt: (size: string, pct: number) => `A museum and dig site with a ${size} fossil, ${pct}% uncovered`,
  altFound: (name: string) => `A museum and dig site with a fossil just uncovered: ${name}`,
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
  openFailed: (reason: string) => `Couldn’t open your fossil collection (${reason}).`,
  paneError: 'Couldn’t load your fossil collection. Refresh to try again.',
  retry: 'Refresh',
  on: 'The museum and dig site are back behind the conversation.',
  off: 'The museum and dig site are hidden and the app’s own look is back. Your dig goes on.',
  notDrawn: (reason: string) => `Saved. This window does not draw the backdrop: ${reason}`,
  unknownArg: (arg: string) => `No such option: ${arg}. Use /fossils, /fossils on or /fossils off.`,
  assemble: 'Assemble',
  case: 'Trophy case',
  grade: ['Assembled', 'Bronze', 'Silver', 'Gold'] as readonly string[],
  assembledToast: (name: string) => `Assembled: ${name}. It is in your trophy case.`,
  altAssembled: (name: string) => `A museum and dig site with a creature just assembled: ${name}`,
  altDone: (name: string) => `A museum and dig site with this session’s find: ${name}. A new session brings a new dig.`,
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
  tabDig: 'Dig',
  tabMuseum: 'Museum',
  tabGear: 'Gear',
  strokesCount: (n: number) => `${n} strokes`,
  coinsCount: (n: number) => `${n} coins`,
  siteLabel: (name: string, tier: number) => `${name} · Tier ${tier}`,
  strokesLabel: 'Dig strokes',
  strokeMeter: (strokes: number, max: number, charge: number, per: number) => `${strokes}/${max} · +${charge}/${per}`,
  noStrokes: 'Type in the prompt box to earn dig strokes.',
  digPitAlt: (site: string, pct: number) => `Top-down excavation pit at ${site}, ${pct}% uncovered`,
  digLegend: '1–2 sand · 3–5 rock · ◆ bone · ✦ coin',
  toolAlt: (name: string, level: number) => `${name}, level ${level}`,
  toolStats: (pattern: string, soft: number, rock: number) => `${pattern} · soft ${soft} · rock ${rock}`,
  patternName: (count: number): string => (count === 1 ? '1 tile' : count === 3 ? '3-tile' : count === 5 ? 'Cross (5)' : '3×3 (9)'),
  levelOf: (level: number, max: number) => `Lv.${level}/${max}`,
  toolLabel: (name: string, level: number) => `${name} Lv.${level}`,
  toolName: (name: { en: string; es: string }): string => name.en,
  floorName: (f: MuseumFloor): string => f.en,
  floorTab: (name: string, slots: number, locked: boolean) => (locked ? `${name} · locked` : `${name} (${slots})`),
  museumFloorAlt: (name: string, mounted: number, slots: number, locked: boolean) =>
    locked ? `${name}, locked museum floor preview` : `${name}, ${mounted} of ${slots} pedestals mounted`,
  ratePerHour: (n: number) => `${Math.round(n * 10) / 10} coins/hr`,
  setBonusActive: (n: number) => `+25% set (${n})`,
  pendingIncome: (n: number) => (n > 0 ? `Tickets ready: ${n} coins` : 'No tickets ready yet'),
  mountHint: 'Mount assembled creatures on pedestals to earn coins.',
  collectCoins: (n: number) => `Collect ${n} coins`,
  unlockFloor: (cost: number) => `Unlock for ${cost} coins`,
  pedestalSlot: (n: number, name?: string) => (name ? `${n}: ${name}` : `${n}: Empty`),
  pedestalTitle: (n: number, name?: string) => (name ? `Pedestal ${n} · ${name}` : `Pedestal ${n} · Empty`),
  unmount: 'Move to storehouse',
  mountCreature: (name: string) => `Mount ${name}`,
  swapCreature: (name: string) => `Swap with ${name}`,
  storehouseEmpty: 'Assemble a creature below to mount it here.',
  mountedAt: (n: number) => `Pedestal ${n}`,
  inStorehouse: 'Storehouse',
  toolsHead: 'Excavation tools',
  sitesHead: 'Dig sites',
  expansionHead: 'Museum expansion',
  siteName: (s: Site): string => s.en,
  siteMeta: (tier: number, minD: number, maxD: number, scale: number) => `Tier ${tier} · depth ${minD}–${maxD} · ${scale}× coins`,
  equipped: 'Equipped',
  equip: 'Equip',
  upgradeTo: (name: string, cost: number) => `Upgrade to ${name} · ${cost} coins`,
  maxLevel: 'Max level reached',
  activeSite: 'Active site',
  travelSite: 'Dig here',
  unlockCost: (cost: number) => `Unlock · ${cost} coins`,
  unlocked: 'Unlocked',
  upperGalleryDesc: (slots: number) => `${slots} more pedestals for complete biome sets.`,
}

const capital = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1)

export const ES: typeof EN = {
  description: 'Abre tu colección de fósiles; on u off muestra u oculta el museo y la excavación',
  title: 'Fósiles',
  alt: (size, pct) => `Un museo y una excavación con un fósil ${size}, ${pct}% descubierto`,
  altFound: name => `Un museo y una excavación con un fósil recién descubierto: ${name}`,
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
  openFailed: reason => `No se pudo abrir tu colección de fósiles (${reason}).`,
  paneError: 'No se pudo cargar tu colección de fósiles. Actualiza para intentarlo de nuevo.',
  retry: 'Actualizar',
  on: 'El museo y la excavación volvieron detrás de la conversación.',
  off: 'El museo y la excavación están ocultos y vuelve el aspecto propio de la app. Sigues excavando igual.',
  notDrawn: reason => `Guardado. Esta ventana no dibuja el fondo: ${reason}`,
  unknownArg: arg => `No existe esa opción: ${arg}. Usa /fosiles, /fosiles on o /fosiles off.`,
  assemble: 'Armar',
  case: 'Vitrina de trofeos',
  grade: ['Armado', 'Bronce', 'Plata', 'Oro'],
  assembledToast: name => `Armaste: ${name}. Ya está en tu vitrina de trofeos.`,
  altAssembled: name => `Un museo y una excavación con una criatura recién armada: ${name}`,
  altDone: name => `Un museo y una excavación con el hallazgo de esta sesión: ${name}. Una sesión nueva trae una nueva excavación.`,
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
  tabDig: 'Excavar',
  tabMuseum: 'Museo',
  tabGear: 'Equipo',
  strokesCount: n => `${n} golpes`,
  coinsCount: n => `${n} monedas`,
  siteLabel: (name, tier) => `${name} · Nivel ${tier}`,
  strokesLabel: 'Golpes de excavación',
  strokeMeter: (strokes, max, charge, per) => `${strokes}/${max} · +${charge}/${per}`,
  noStrokes: 'Escribe en el cuadro de mensaje para ganar golpes de excavación.',
  digPitAlt: (site, pct) => `Fosa de excavación en ${site}, ${pct}% descubierta`,
  digLegend: '1–2 arena · 3–5 roca · ◆ hueso · ✦ moneda',
  toolAlt: (name, level) => `${name}, nivel ${level}`,
  toolStats: (pattern, soft, rock) => `${pattern} · arena ${soft} · roca ${rock}`,
  patternName: count => (count === 1 ? '1 casilla' : count === 3 ? '3 casillas' : count === 5 ? 'Cruz (5)' : '3×3 (9)'),
  levelOf: (level, max) => `Nv.${level}/${max}`,
  toolLabel: (name, level) => `${name} Nv.${level}`,
  toolName: name => name.es,
  floorName: f => f.es,
  floorTab: (name, slots, locked) => (locked ? `${name} · bloqueada` : `${name} (${slots})`),
  museumFloorAlt: (name, mounted, slots, locked) =>
    locked ? `${name}, vista previa bloqueada del museo` : `${name}, ${mounted} de ${slots} pedestales ocupados`,
  ratePerHour: n => `${Math.round(n * 10) / 10} monedas/h`,
  setBonusActive: n => `+25% conjunto (${n})`,
  pendingIncome: n => (n > 0 ? `Boletos listos: ${n} monedas` : 'Sin boletos listos aún'),
  mountHint: 'Monta criaturas armadas en pedestales para ganar monedas.',
  collectCoins: n => `Cobrar ${n} monedas`,
  unlockFloor: cost => `Desbloquear por ${cost} monedas`,
  pedestalSlot: (n, name) => (name ? `${n}: ${name}` : `${n}: Vacío`),
  pedestalTitle: (n, name) => (name ? `Pedestal ${n} · ${name}` : `Pedestal ${n} · Vacío`),
  unmount: 'Mover al almacén',
  mountCreature: name => `Montar ${name}`,
  swapCreature: name => `Cambiar por ${name}`,
  storehouseEmpty: 'Arma una criatura abajo para montarla aquí.',
  mountedAt: n => `Pedestal ${n}`,
  inStorehouse: 'Almacén',
  toolsHead: 'Herramientas',
  sitesHead: 'Sitios de excavación',
  expansionHead: 'Ampliación del museo',
  siteName: s => s.es,
  siteMeta: (tier, minD, maxD, scale) => `Nivel ${tier} · profundidad ${minD}–${maxD} · ${scale}× monedas`,
  equipped: 'Equipada',
  equip: 'Equipar',
  upgradeTo: (name, cost) => `Mejorar a ${name} · ${cost} monedas`,
  maxLevel: 'Nivel máximo alcanzado',
  activeSite: 'Sitio activo',
  travelSite: 'Excavar aquí',
  unlockCost: cost => `Desbloquear · ${cost} monedas`,
  unlocked: 'Desbloqueada',
  upperGalleryDesc: slots => `${slots} pedestales más para completar conjuntos.`,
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
 * time, so a write that lost is read and tried again, and `change` runs once per try.
 */
async function change<T>($: EngineInterface, key: string, parse: (v: unknown) => T, fn: (v: T) => T | Promise<T>): Promise<T> {
  for (let i = 0; i < TRIES; i++) {
    const { value, version } = await $.store.get(key, { isVersioned: true })
    const next = await fn(parse(value))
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

/** FIFO promise queue that serializes state and store mutations; a rejection never poisons subsequent tasks. */
export function createSerialQueue() {
  let tail: Promise<void> = Promise.resolve()
  const run = <T,>(fn: () => Promise<T>): Promise<T> => {
    const next = tail.then(fn, fn)
    tail = next.then(
      () => undefined,
      () => undefined,
    )
    return next
  }
  return { run, idle: (): Promise<void> => tail }
}

/** Bounded per-instance backdrop SVG cache keyed by `backdropCacheKey`. */
export function createBackdropCache(
  render: (fossil: Fossil, share: number, found: boolean, state?: BackdropState) => string = sceneSvg,
  maxEntries = 8,
) {
  const limit = Math.max(1, Math.floor(maxEntries))
  const entries = new Map<string, string>()
  return {
    get(fossil: Fossil, atStep: number, isFound: boolean, state?: BackdropState): string {
      const key = backdropCacheKey(fossil.id, atStep, isFound, state)
      const hit = entries.get(key)
      if (hit !== undefined) return hit
      const svg = render(fossil, isFound ? 1 : atStep / STEPS, isFound, state)
      if (entries.size >= limit) {
        const oldest = entries.keys().next().value
        if (oldest !== undefined) entries.delete(oldest)
      }
      entries.set(key, svg)
      return svg
    },
    clear(): void {
      entries.clear()
    },
    size(): number {
      return entries.size
    },
  }
}

/** Per-registration mutable runtime state (never stored at module scope so tests and reloads stay isolated). */
export type ModRuntime = {
  queue: ReturnType<typeof createSerialQueue>
  backdrop: ReturnType<typeof createBackdropCache>
  /** Characters typed and not dug yet. */
  bufferedChars: number
  /** Characters dug whose strokes a failed write kept out of `economy`. */
  unbankedChars: number
  /** Finds the stored dig has moved past and no write has credited yet, with the conversation that made each. */
  owedFinds: { fossil: Fossil; id: string; epoch: number; isCredited: boolean }[]
  sessionEpoch: number
  isFlushScheduled: boolean
}

export function createModRuntime(
  renderBackdrop: (fossil: Fossil, share: number, found: boolean, state?: BackdropState) => string = sceneSvg,
): ModRuntime {
  return {
    queue: createSerialQueue(),
    backdrop: createBackdropCache(renderBackdrop),
    bufferedChars: 0,
    unbankedChars: 0,
    owedFinds: [],
    sessionEpoch: 0,
    isFlushScheduled: false,
  }
}

/** Reads the store and hydrates `economy` and `expedition` via pure migration when absent. */
async function readBundle($: EngineInterface, now: number): Promise<{
  parts: Parts
  collection: Collection
  trophies: Trophies
  dig2: Dig | undefined
  legacyDig: Dig | undefined
  economy: EconomyState
  expedition: DigGrid
}> {
  const [rawParts, rawCollection, rawTrophies, rawDig2, rawLegacy, rawEcon, rawExp] = await Promise.all([
    $.store.get('parts'),
    $.store.get('collection'),
    $.store.get('trophies'),
    $.store.get(DIG),
    $.store.get('dig'),
    $.store.get('economy'),
    $.store.get('expedition'),
  ])
  const parts = partsOf(rawParts)
  const collection = collectionOf(rawCollection)
  const t = trophiesOf(rawTrophies)
  const dig2 = digOf(rawDig2)
  const legacyDig = legacyDigOf(rawLegacy)
  const storedEcon = economyOf(rawEcon)
  const storedExp = digGridOf(rawExp)
  const migrated =
    !storedEcon || !storedExp
      ? migrateFromLegacy({ parts, collection, trophies: t, dig2, legacyDig, now })
      : undefined
  return {
    parts,
    collection,
    trophies: t,
    dig2,
    legacyDig,
    economy: storedEcon ?? migrated!.economy,
    expedition: storedExp ?? migrated!.expedition,
  }
}

/**
 * Reads the dig and the collection from the store. With no `dig-2` yet, it adopts the 0.1.0 dig, or buries a first
 * part, inside the versioned write, so a `dig-2` another window wrote meanwhile wins.
 */
async function loadUnlocked($: EngineInterface): Promise<View> {
  const now = await $.clock.now()
  const [rawParts, rawCollection, rawTrophies, rawDig, rawLegacy, rawEcon, rawExp, rawSessions, id] = await Promise.all([
    $.store.get('parts'),
    $.store.get('collection'),
    $.store.get('trophies'),
    $.store.get(DIG),
    $.store.get('dig'),
    $.store.get('economy'),
    $.store.get('expedition'),
    $.store.get('sessions'),
    sessionIdOf($),
  ])
  const parts = partsOf(rawParts)
  const collection = collectionOf(rawCollection)
  const legacy = legacyDigOf(rawLegacy)
  const d = digOf(rawDig) ?? (await change($, DIG, v => digOf(v) ?? legacy ?? firstDig(now, parts, collection), x => x))
  const t = trophiesOf(rawTrophies)
  await update($, trophies, () => t)
  const storedEcon = economyOf(rawEcon)
  const storedExp = digGridOf(rawExp)
  const migrated =
    !storedEcon || !storedExp
      ? migrateFromLegacy({ parts, collection, trophies: t, dig2: d, legacyDig: legacy, now })
      : undefined
  await update($, economy, () => storedEcon ?? migrated!.economy)
  await update($, expedition, () => storedExp ?? migrated!.expedition)
  // A find this session made stands even when writing it to `sessions` failed.
  const had = findOf(sessionsOf(rawSessions), id)
  await update($, sessionFind, was => had ?? was)
  const v = viewOf(d, parts, collection)
  return await update($, view, () => v)
}

/** The terminal's whole view of the dig; on Desktop the dune says it. */
async function showStatusUnlocked($: EngineInterface): Promise<void> {
  if (!(await read($, isTerminal))) return
  const S = await stringsOf($)
  const [v, p, mine] = await Promise.all([read($, view), read($, pending), read($, sessionFind)])
  const had = mine ? buriedOf(mine) : undefined
  if (had) return $.ui.status(S.statusDone(S.name(had), Object.keys(v.parts).length, PARTS.length))
  const f = buriedOf(v.dig.fossil) ?? partOf(FIRST_PART)!
  const digSafe = buriedOf(v.dig.fossil) ? v.dig : freshDig(f, 0)
  const pct = Math.floor(shareAt(digSafe, p, await $.clock.now()) * 100)
  $.ui.status(S.status(S.size[f.size], pct, Object.keys(v.parts).length, PARTS.length))
}

/** Redraws the backdrop and the terminal's line when the uncovered share has moved a step. */
async function redrawUnlocked($: EngineInterface, force = false): Promise<void> {
  const [v, p, s] = await Promise.all([read($, view), read($, pending), read($, step)])
  const now = await $.clock.now()
  const f = buriedOf(v.dig.fossil) ?? partOf(FIRST_PART)!
  const digSafe = buriedOf(v.dig.fossil) ? v.dig : freshDig(f, 0)
  const next = stepOf(shareAt(digSafe, p, now))
  if (!force && next === s) return
  await update($, step, () => next)
  $.ui.invalidate('ui.render')
  await showStatusUnlocked($)
}

/** Shows a find or an assembled creature on the dune for FOUND_MS; a newer moment replaces it and outlives its timer. */
async function momentUnlocked($: EngineInterface, rt: ModRuntime, fossil: string, creature: string): Promise<void> {
  const id = await update($, finds, n => n + 1)
  await update($, found, () => fossil)
  await update($, assembled, () => creature)
  $.ui.invalidate('ui.render')
  $.clock.after(FOUND_MS, () => {
    rt.queue
      .run(async () => {
        if ((await read($, finds)) !== id) return
        await update($, found, () => '')
        await update($, assembled, () => '')
        $.ui.invalidate('ui.render')
      })
      .catch(log($))
  })
}

/**
 * A part just uncovered: a toast that names the copy's condition and morph, and the part lying whole on the sand for a
 * few seconds. `copy` is the part's count with this find in it, which says which copy this is.
 */
async function showUnlocked($: EngineInterface, rt: ModRuntime, f: Fossil, copy?: { count: number; firstFoundAt: number }): Promise<void> {
  const S = await stringsOf($)
  const v = copy && partOf(f.id) ? variantOf(f.id, copy.count, copy.firstFoundAt) : undefined
  $.ui.toast(
    v
      ? S.toastPart(S.name(f), S.rarity[f.rarity], S.condition[v.condition], v.isMorph ? S.morph : '')
      : S.toast(S.name(f), S.rarity[f.rarity]),
  )
  await momentUnlocked($, rt, f.id, '')
}

/** A creature just assembled: a toast (that also says so when it completed its biome's set), and the whole creature on the sand for a few seconds. */
async function showAssembledUnlocked($: EngineInterface, rt: ModRuntime, c: Creature, completed?: Biome): Promise<void> {
  const S = await stringsOf($)
  $.ui.toast(completed ? `${S.assembledToast(S.creature(c))} ${S.setToast(S.biome(completed))}` : S.assembledToast(S.creature(c)))
  await momentUnlocked($, rt, '', c.id)
}

/**
 * Credits the finds the dig has moved past, oldest first, and returns the last one of this conversation to show. One
 * that cannot be written stays owed for the next tick, and keeps neither the dig nor the strokes waiting.
 */
async function creditOwedUnlocked($: EngineInterface, rt: ModRuntime, now: number): Promise<Fossil | undefined> {
  let shown: Fossil | undefined
  try {
    for (let owed = rt.owedFinds[0]; owed; owed = rt.owedFinds[0]) {
      const { fossil: f, id, epoch } = owed
      // Persist the find before locking this session: a failure here must not lock the session out without crediting it.
      // A part goes to `parts`; a 0.1.0 fossil to the 0.1.0 collection, as 0.1.0 writes it.
      if (!owed.isCredited) {
        if (partOf(f.id)) await change($, 'parts', partsOf, was => collectPart(was, f.id, now))
        else await change($, 'collection', collectionOf, was => collect(was, f, now))
        owed.isCredited = true
      }
      if (epoch === rt.sessionEpoch) {
        await update($, sessionFind, () => f.id)
        shown = f
      }
      if (id) await change($, 'sessions', sessionsOf, was => withSession(was, id, f.id)).catch(log($))
      // Off the list only once the conversation is locked, so a failed lock is tried again without a second credit.
      rt.owedFinds.shift()
    }
  } catch (err) {
    log($)(err)
  }
  return shown
}

/**
 * Digs the typed characters and banks them as strokes. The two are stored apart, so what a failed write leaves undone
 * goes back to the runtime for the next tick: characters not dug yet, characters dug but not banked yet, and finds.
 */
async function flushOnceUnlocked($: EngineInterface, rt: ModRuntime): Promise<void> {
  const epoch = rt.sessionEpoch
  const priorPending = await read($, pending)
  // Emptied before it is counted: were this to fail, the characters are still in `pending` and nowhere else.
  if (priorPending > 0) await update($, pending, () => 0)
  let undug = rt.bufferedChars + priorPending
  let unbanked = undug + rt.unbankedChars
  if (unbanked <= 0 && rt.owedFinds.length === 0) return
  rt.bufferedChars = 0
  rt.unbankedChars = 0
  let uncovered: Fossil | undefined
  let copy: { count: number; firstFoundAt: number } | undefined
  try {
    const now = await $.clock.now()
    let dug: View | undefined
    if (undug > 0 && !(await read($, sessionFind))) {
      const chars = undug
      const id = await sessionIdOf($)
      const collection = collectionOf(await $.store.get('collection'))
      const parts = partsOf(await $.store.get('parts'))
      // A find still owed is this conversation's one find: the sand moves on under it, but uncovers nothing more.
      const hasOwed = rt.owedFinds.some(o => o.epoch === epoch)
      let found: Fossil | undefined
      const d = await change($, DIG, v => digOf(v) ?? firstDig(now, parts, collection), was => {
        const r = dig(was, chars, now, rollAt(now, parts, collection))
        found = hasOwed ? undefined : r.found
        return hasOwed && r.found ? was : r.dig
      })
      undug = 0
      dug = viewOf(d, parts, collection)
      if (found) rt.owedFinds.push({ fossil: found, id, epoch, isCredited: false })
    }
    undug = 0
    const hadOwed = rt.owedFinds.length > 0
    uncovered = await creditOwedUnlocked($, rt, now)
    if (hadOwed) {
      const [rawParts, rawCollection] = await Promise.all([$.store.get('parts'), $.store.get('collection')])
      const [parts, collection] = [partsOf(rawParts), collectionOf(rawCollection)]
      if (uncovered) copy = countsOf(parts, collection)[uncovered.id]
      dug = viewOf((dug ?? (await read($, view))).dig, parts, collection)
    }
    if (dug) {
      const v = dug
      await update($, view, () => v)
    }
    const curEcon = await read($, economy)
    const typed = unbanked
    if (earnStrokes(curEcon, typed).economy !== curEcon) {
      try {
        const savedEcon = await change($, 'economy', v => economyOf(v) ?? curEcon, was => earnStrokes(was, typed).economy)
        unbanked = 0
        await update($, economy, () => savedEcon)
      } catch (err) {
        log($)(err)
      }
    } else unbanked = 0
  } finally {
    // A `/clear` meanwhile drops what the old conversation had not dug; strokes belong to no conversation.
    const isSame = epoch === rt.sessionEpoch
    if (isSame) rt.bufferedChars += undug
    rt.unbankedChars += isSame ? unbanked - undug : unbanked
  }
  if (uncovered && epoch === rt.sessionEpoch) await showUnlocked($, rt, uncovered, copy)
  await redrawUnlocked($, Boolean(uncovered))
}

/** Serialized flush triggered by the periodic tick; deduplicates overlapping ticks during slow store writes. */
function scheduleFlush($: EngineInterface, rt: ModRuntime): Promise<void> {
  if (rt.isFlushScheduled) return rt.queue.idle()
  rt.isFlushScheduled = true
  return rt.queue.run(async () => {
    try {
      await flushOnceUnlocked($, rt)
      await redrawUnlocked($)
    } finally {
      rt.isFlushScheduled = false
    }
  })
}

async function setTheme($: EngineInterface) {
  // A thick glass keeps the conversation readable over the dark sand; the panels keep their own color.
  return await $.theme.set({ backdrop: { scene: SCENE, glass: { blur: 8, opacity: 0.85 } } })
}

function start($: EngineInterface, rt: ModRuntime, surface: string | null): Promise<void> {
  return rt.queue.run(async () => {
    const language = await languageOf($, surface)
    await update($, lang, () => language)
    const id = await $.session.id().catch(err => (log($)(err), ''))
    await update($, session, () => (typeof id === 'string' ? id : ''))
    await update($, isTerminal, () => surface === 'terminal')
    const prefs: unknown = await $.store.get('prefs')
    const on = !(prefs && typeof prefs === 'object' && (prefs as { isOn?: unknown }).isOn === false)
    await update($, isOn, () => on)
    await loadUnlocked($)
    if (on) await setTheme($)
    await redrawUnlocked($, true)
  })
}

function attach($: EngineInterface, rt: ModRuntime, surface: string | null): Promise<void> {
  return rt.queue.run(async () => {
    if (surface !== 'desktop') return
    const language = await languageOf($, surface)
    await update($, lang, () => language)
    // Another window may have dug meanwhile: the dune shows the dig as it is stored now.
    await loadUnlocked($)
    await redrawUnlocked($, true)
    if (await read($, isOn)) await setTheme($)
  })
}

function reload($: EngineInterface, rt: ModRuntime): Promise<void> {
  return rt.queue.run(async () => {
    rt.backdrop.clear()
    await loadUnlocked($)
    await redrawUnlocked($, true)
  })
}

/**
 * Hardened `/clear`: synchronously bumps `sessionEpoch` and drops buffered keystrokes so any in-flight flush
 * cannot re-lock the new conversation, then clears all per-session atoms in queue order.
 */
function clearSession($: EngineInterface, rt: ModRuntime): Promise<void> {
  rt.sessionEpoch++
  rt.bufferedChars = 0
  rt.backdrop.clear()
  return rt.queue.run(async () => {
    await update($, session, () => '')
    await update($, sessionFind, () => '')
    await update($, found, () => '')
    await update($, assembled, () => '')
    await update($, pending, () => 0)
    await update($, finds, n => n + 1)
    await redrawUnlocked($, true)
  })
}

/**
 * Assembles a creature into the trophy case, judged on the parts the store holds now. Written with a versioned write,
 * so two windows pressing at once make one trophy, and only the press that made it shows the moment.
 */
function assembleCreature($: EngineInterface, rt: ModRuntime, id: string): Promise<void> {
  return rt.queue.run(async () => {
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
    if (isMade && c) await showAssembledUnlocked($, rt, c, set && isSetDone(t, set) ? set : undefined)
    else $.ui.invalidate('ui.render')
  })
}

/** Takes back one copy of a find that this window credited and another window won. */
async function uncredit($: EngineInterface, id: string): Promise<void> {
  if (partOf(id))
    await change($, 'parts', partsOf, was => {
      const { [id]: had, ...rest } = was
      return had && had[0] > 1 ? { ...was, [id]: [had[0] - 1, had[1]] as [number, number] } : rest
    })
  else
    await change($, 'collection', collectionOf, was => {
      const { [id]: had, ...rest } = was
      return had && had.count > 1 ? { ...was, [id]: { ...had, count: had.count - 1 } } : rest
    })
}

/** Whether two grids are one pit, whatever has been cleared in it. */
const isSamePit = (a: DigGrid, b: DigGrid): boolean =>
  a.site === b.site && a.fossil === b.fossil && a.seed === b.seed && a.startedAt === b.startedAt

/**
 * Strikes `(col, row)` on the top-down excavation grid. When the strike uncovers the buried fossil, persists
 * `parts` / `collection` BEFORE advancing `expedition` and `economy` so a store failure can never lose a find.
 */
export function excavate($: EngineInterface, rt: ModRuntime, col: number, row: number): Promise<ExcavateResult> {
  return rt.queue.run(async () => {
    const now = await $.clock.now()
    const b = await readBundle($, now)
    let res = excavateTile(b.economy, b.expedition, col, row, b.parts, b.collection, now)
    if (!res.ok) {
      await update($, economy, () => b.economy)
      await update($, expedition, () => b.expedition)
      return res
    }
    let nextParts = b.parts
    let nextCollection = b.collection
    let isCredited = false
    // Gives back a find credited on the way to a grid write that then did not stand.
    const takeBack = async (): Promise<void> => {
      if (isCredited) await uncredit($, b.expedition.fossil)
      isCredited = false
      nextParts = b.parts
      nextCollection = b.collection
    }
    let before = b.expedition
    // Struck again on the pit the store holds at each try, so tiles another window cleared meanwhile stay cleared.
    const savedGrid = await change($, 'expedition', v => digGridOf(v) ?? b.expedition, async was => {
      before = was
      if (!isSamePit(was, b.expedition)) {
        // Another window finished or left this pit, so this press lost: the new pit is not what was pressed, and a find
        // credited on the way to that write is the winner's to credit.
        await takeBack()
        res = { ok: false, reason: 'no_op', economy: b.economy, grid: was, strike: { grid: was, changed: [], cleared: [], strokesSpent: 0, bonusCoins: 0 }, bountyCoins: 0, totalCoins: 0 }
        return was
      }
      // The strokes as they are now: another window may have spent the last one.
      const econ = economyOf(await $.store.get('economy')) ?? b.economy
      res = excavateTile(econ, was, col, row, b.parts, b.collection, now)
      const f = res.strike.found
      if (!f) await takeBack()
      else if (!isCredited) {
        if (partOf(f.id)) nextParts = await change($, 'parts', partsOf, p => collectPart(p, f.id, now))
        else nextCollection = await change($, 'collection', collectionOf, c => collect(c, f, now))
        isCredited = true
      }
      return res.nextGrid ?? res.grid
    }).catch(async err => {
      await takeBack().catch(log($))
      throw err
    })
    if (!res.ok) {
      await update($, expedition, () => savedGrid)
      $.ui.invalidate('ui.render')
      return res
    }
    const { totalCoins, strike } = res
    // Undoes a strike that was not paid for, unless another one came on top of it.
    const undo = async (): Promise<DigGrid> => {
      let isUndone = false
      const grid = await change($, 'expedition', v => digGridOf(v) ?? savedGrid, was => {
        isUndone = isSamePit(was, savedGrid) && was.strokesUsed === savedGrid.strokesUsed
        return isUndone ? before : was
      })
      if (isUndone) await takeBack()
      return grid
    }
    let isPaid = true
    const savedEcon = await change($, 'economy', v => economyOf(v) ?? b.economy, was => {
      isPaid = was.strokes >= 1
      if (!isPaid) return was
      return { ...was, strokes: was.strokes - 1, coins: was.coins + totalCoins, expeditionsDone: was.expeditionsDone + (strike.found ? 1 : 0) }
    }).catch(async err => {
      await undo().catch(log($))
      throw err
    })
    if (!isPaid) {
      // Another window spent the last stroke after this grid was written.
      const grid = await undo()
      await update($, expedition, () => grid)
      await update($, economy, () => savedEcon)
      $.ui.invalidate('ui.render')
      return { ok: false, reason: 'no_strokes', economy: savedEcon, grid, strike: { grid, changed: [], cleared: [], strokesSpent: 0, bonusCoins: 0 }, bountyCoins: 0, totalCoins: 0 }
    }
    res = { ...res, economy: savedEcon }
    await update($, expedition, () => savedGrid)
    await update($, economy, () => savedEcon)
    if (res.strike.found) {
      const curDig = b.dig2 ?? b.legacyDig ?? firstDig(now, nextParts, nextCollection)
      await update($, view, () => viewOf(curDig, nextParts, nextCollection))
      await showUnlocked($, rt, res.strike.found, countsOf(nextParts, nextCollection)[res.strike.found.id])
      await redrawUnlocked($, true)
    } else {
      $.ui.invalidate('ui.render')
    }
    return res
  })
}

export function selectExpeditionTool($: EngineInterface, rt: ModRuntime, tool: ToolId): Promise<EconomyState> {
  return rt.queue.run(async () => {
    const now = await $.clock.now()
    const b = await readBundle($, now)
    const next = selectTool(b.economy, tool)
    if (next === b.economy) {
      await update($, economy, () => b.economy)
      return b.economy
    }
    const saved = await change($, 'economy', v => economyOf(v) ?? b.economy, was => selectTool(was, tool))
    await update($, economy, () => saved)
    $.ui.invalidate('ui.render')
    return saved
  })
}

export function upgradeExpeditionTool($: EngineInterface, rt: ModRuntime, tool: ToolId): Promise<UpgradeToolResult> {
  return rt.queue.run(async () => {
    const now = await $.clock.now()
    const b = await readBundle($, now)
    let outcome: UpgradeToolResult = { ok: false, economy: b.economy, reason: 'insufficient_coins' }
    const saved = await change($, 'economy', v => economyOf(v) ?? b.economy, was => {
      outcome = upgradeTool(was, tool)
      return outcome.economy
    })
    await update($, economy, () => saved)
    if (outcome.ok) $.ui.invalidate('ui.render')
    return outcome
  })
}

export function unlockExpeditionSite($: EngineInterface, rt: ModRuntime, siteId: SiteId): Promise<UnlockSiteResult> {
  return rt.queue.run(async () => {
    const now = await $.clock.now()
    const b = await readBundle($, now)
    let outcome: UnlockSiteResult = { ok: false, economy: b.economy, reason: 'insufficient_coins' }
    const saved = await change($, 'economy', v => economyOf(v) ?? b.economy, was => {
      outcome = unlockSite(was, siteId)
      return outcome.economy
    })
    await update($, economy, () => saved)
    if (outcome.ok) $.ui.invalidate('ui.render')
    return outcome
  })
}

export function switchExpeditionSite($: EngineInterface, rt: ModRuntime, siteId: SiteId): Promise<StartExpeditionResult | { ok: false; economy: EconomyState; reason: 'overtaken' }> {
  return rt.queue.run(async () => {
    const now = await $.clock.now()
    const b = await readBundle($, now)
    let siteBefore = b.economy.site
    let outcome = startSiteExpedition(b.economy, siteId, b.parts, b.collection, now)
    if (!outcome.ok) return outcome
    const savedEcon = await change($, 'economy', v => economyOf(v) ?? b.economy, was => {
      siteBefore = was.site
      outcome = startSiteExpedition(was, siteId, b.parts, b.collection, now)
      return outcome.economy
    })
    if (!outcome.ok) return outcome
    const { expedition: fresh } = outcome
    let latest: EconomyState = savedEcon
    let isOvertaken = false
    let savedGrid: DigGrid
    try {
      savedGrid = await change($, 'expedition', v => digGridOf(v) ?? b.expedition, async was => {
        // Read between this write's read and its set: a window that chose another site since then opens its own pit.
        latest = economyOf(await $.store.get('economy')) ?? savedEcon
        isOvertaken = latest.site !== siteId
        if (isOvertaken) return was
        // A pit another window opened at this site meanwhile stands, with what it has dug there.
        return was.site === siteId && !isSamePit(was, b.expedition) ? was : fresh
      })
    } catch (err) {
      // No pit was opened, so the site goes back too, unless another window has opened its own pit there.
      await change($, 'economy', v => economyOf(v) ?? savedEcon, async was => {
        const at = digGridOf(await $.store.get('expedition'))?.site
        return was.site === siteId && at !== siteId ? { ...was, site: siteBefore } : was
      }).catch(log($))
      throw err
    }
    await update($, expedition, () => savedGrid)
    await update($, economy, () => latest)
    $.ui.invalidate('ui.render')
    return isOvertaken ? { ok: false, economy: latest, reason: 'overtaken' } : { ok: true, economy: latest, expedition: savedGrid }
  })
}

export function unlockMuseumFloor($: EngineInterface, rt: ModRuntime): Promise<UnlockFloorResult> {
  return rt.queue.run(async () => {
    const now = await $.clock.now()
    const b = await readBundle($, now)
    let outcome: UnlockFloorResult = { ok: false, economy: b.economy, reason: 'insufficient_coins' }
    const saved = await change($, 'economy', v => economyOf(v) ?? b.economy, was => {
      outcome = unlockFloor(was)
      return outcome.economy
    })
    await update($, economy, () => saved)
    if (outcome.ok) $.ui.invalidate('ui.render')
    return outcome
  })
}

export function mountTrophy($: EngineInterface, rt: ModRuntime, slot: number, creatureId: string): Promise<MountResult> {
  return rt.queue.run(async () => {
    const now = await $.clock.now()
    const b = await readBundle($, now)
    let outcome: MountResult = { ok: false, economy: b.economy, reason: 'invalid_slot' }
    const saved = await change($, 'economy', v => economyOf(v) ?? b.economy, was => {
      outcome = mountCreature(was, b.trophies, slot, creatureId)
      return outcome.economy
    })
    await update($, economy, () => saved)
    if (outcome.ok) $.ui.invalidate('ui.render')
    return outcome
  })
}

export function unmountTrophy($: EngineInterface, rt: ModRuntime, slot: number): Promise<UnmountResult> {
  return rt.queue.run(async () => {
    const now = await $.clock.now()
    const b = await readBundle($, now)
    let outcome: UnmountResult = { ok: false, economy: b.economy, reason: 'invalid_slot' }
    const saved = await change($, 'economy', v => economyOf(v) ?? b.economy, was => {
      outcome = unmountPedestal(was, slot)
      return outcome.economy
    })
    await update($, economy, () => saved)
    if (outcome.ok) $.ui.invalidate('ui.render')
    return outcome
  })
}

export function collectIncome($: EngineInterface, rt: ModRuntime): Promise<{ economy: EconomyState; collected: number }> {
  return rt.queue.run(async () => {
    const now = await $.clock.now()
    const b = await readBundle($, now)
    const counts = countsOf(b.parts, b.collection)
    let collected = 0
    const saved = await change($, 'economy', v => economyOf(v) ?? b.economy, was => {
      const next = collectMuseumIncome(was, counts, b.trophies, now)
      collected = next.collected
      return next.economy
    })
    await update($, economy, () => saved)
    if (collected > 0) $.ui.invalidate('ui.render')
    return { economy: saved, collected }
  })
}

/** Opens the collection pane from the footer chip; reports refusal or no-room via toast without throwing. */
async function openPane($: EngineInterface): Promise<void> {
  const S = await stringsOf($)
  try {
    const res = await $.ui.open({ id: PANE, title: S.title })
    if (res && res.isPlaced) {
      await update($, isOpen, () => true)
    } else {
      await update($, isOpen, () => false)
      $.ui.toast(S.notPlaced)
    }
  } catch (err) {
    log($)(err)
    await update($, isOpen, () => false).catch(log($))
    $.ui.toast(S.openFailed(message(err)))
  }
}

/** Closes the collection pane from the footer chip; runs outside the write queue so `ui.close` cannot deadlock. */
async function closePane($: EngineInterface): Promise<void> {
  try {
    await $.ui.close({ id: PANE })
  } finally {
    await update($, isOpen, () => false).catch(log($))
  }
}

async function command($: EngineInterface, rt: ModRuntime, args: string): Promise<string> {
  const S = await stringsOf($)
  const word = args.trim().toLowerCase()
  if (word === '') {
    const { isPlaced } = await $.ui.open({ id: PANE, title: S.title })
    await update($, isOpen, () => Boolean(isPlaced))
    return isPlaced ? S.opened : S.notPlaced
  }
  if (word === 'on' || word === 'off') {
    return await rt.queue.run(async () => {
      const on = word === 'on'
      await update($, isOn, () => on)
      await $.store.set('prefs', { isOn: on })
      if (!on) {
        await $.theme.clear()
        return S.off
      }
      const r = await setTheme($)
      return r.isDrawn ? S.on : S.notDrawn(r.reason)
    })
  }
  return S.unknownArg(args.trim())
}

export const register: Register = on => {
  const rt = createModRuntime()

  on('session.start', async ($, e, next) => {
    const r = await next(e)
    try {
      await start($, rt, e.surface)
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
      scheduleFlush($, rt).catch(log($))
    })
    return r
  })

  // A window that attaches later gets the theme that stands; setting it again there covers an engine that does not hand it on.
  on('session.attach', async ($, e, next) => {
    const r = await next(e)
    try {
      await attach($, rt, e.surface)
    } catch (err) {
      log($)(err)
    }
    return r
  })

  // A `/clear` starts a fresh conversation in the same process without firing `session.start`: clear the prior find
  // so the new conversation can dig again, and drop the cached session id so the next read picks up the new one.
  on('session.end', async ($, e, next) => {
    if (e.reason === 'clear') {
      try {
        await clearSession($, rt)
      } catch (err) {
        log($)(err)
      }
    }
    return next(e)
  })

  // Zero-IPC hot path: count characters synchronously in memory; the next tick drains them through the write queue.
  on('prompt.edit', (_, e, next) => {
    const n = charsOf(e.inputText)
    if (n > 0) rt.bufferedChars += n
    return next(e)
  })

  on('ui.render', { component: 'SessionMode' }, async ($, e, next) => {
    const r = await next(e)
    const { Box, Button } = $.ui.resolve(e)
    const [up, S] = await Promise.all([read($, isOpen), stringsOf($)])
    return (
      <Box flexDirection="row" gap={1}>
        {r}
        <Button key="fossils-toggle" plain dimColor={!up} onPress={() => void (up ? closePane($) : openPane($)).catch(log($))}>
          {S.title}
        </Button>
      </Box>
    )
  }).catch(($, e, next) => next(e))

  on('ui.close', async ($, e, next) => {
    const r = await next(e)
    if (e.id === PANE) await update($, isOpen, () => false)
    return r
  }).catch(($, e, next) => next(e))

  on('ui.render', { component: 'Backdrop' }, async ($, e, next) => {
    if (e.surface !== 'desktop' && e.surface !== 'mobile') return next(e)
    if (e.props.plugin !== PLUGIN || e.props.scene !== SCENE) return next(e)
    const ui = $.ui.resolve(e)
    if (!('Svg' in ui)) return next(e)
    const [rawV, p, justFound, justMade, mineId, econ, exp, S] = await Promise.all([
      read($, view),
      read($, pending),
      read($, found),
      read($, assembled),
      read($, sessionFind),
      read($, economy),
      read($, expedition),
      stringsOf($),
    ])
    const v = rawV && rawV.dig && typeof rawV.dig.fossil === 'string' ? rawV : EMPTY_VIEW
    const baseState: BackdropState = {
      site: econ.site,
      pedestals: econ.pedestals,
      floors: econ.floors,
      tool: econ.tool,
    }
    const made = CREATURES.find(c => c.id === justMade)
    if (made) {
      const whole = assembledOf(made)
      return <ui.Svg source={rt.backdrop.get(whole, STEPS, true, baseState)} alt={S.altAssembled(S.name(whole))} />
    }
    const shown = justFound ? buriedOf(justFound) : undefined
    if (shown) return <ui.Svg source={rt.backdrop.get(shown, STEPS, true, baseState)} alt={S.altFound(S.name(shown))} />
    // A session that has had its find keeps it on the sand, whole.
    const mine = mineId ? buriedOf(mineId) : undefined
    if (mine) return <ui.Svg source={rt.backdrop.get(mine, STEPS, true, baseState)} alt={S.altDone(S.name(mine))} />
    const f = buriedOf(v.dig.fossil) ?? partOf(FIRST_PART)!
    const digSafe: Dig = buriedOf(v.dig.fossil) ? v.dig : freshDig(f, 0)
    const share = shareAt(digSafe, p, await $.clock.now())
    // Drawn at the step, so the picture changes only when the step moves.
    const atStep = stepOf(share)
    const digState: BackdropState = exp.strokesUsed > 0 ? { ...baseState, grid: exp } : baseState
    return <ui.Svg source={rt.backdrop.get(f, atStep, false, digState)} alt={S.alt(S.size[f.size], Math.floor(share * 100))} />
  }).catch(($, e, next) => next(e))

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    let S = EN
    try {
      S = await stringsOf($)
      const [rawV, p, t, mine, rawEcon, rawExp] = await Promise.all([
        read($, view),
        read($, pending),
        read($, trophies),
        read($, sessionFind),
        read($, economy),
        read($, expedition),
      ])
      const now = await $.clock.now()
      const v = rawV && rawV.dig && typeof rawV.dig.fossil === 'string' ? rawV : EMPTY_VIEW
      const f = buriedOf(v.dig.fossil) ?? partOf(FIRST_PART)!
      const digSafe: Dig = buriedOf(v.dig.fossil) ? v.dig : freshDig(f, 0)
      const pct = Math.floor(shareAt(digSafe, p, now) * 100)
      const had = mine ? buriedOf(mine) : undefined
      const econ = economyOf(rawEcon) ?? EMPTY_ECONOMY
      const exp = digGridOf(rawExp) ?? EMPTY_EXPEDITION
      return await drawPane($, e, {
        S,
        v: digSafe === v.dig ? v : { ...v, dig: digSafe },
        t,
        econ,
        exp,
        now,
        had,
        f,
        pct,
        assemble: id => void assembleCreature($, rt, id).catch(log($)),
        excavate: (col, row) => void excavate($, rt, col, row).catch(log($)),
        selectTool: tool => void selectExpeditionTool($, rt, tool).catch(log($)),
        upgradeTool: tool => void upgradeExpeditionTool($, rt, tool).catch(log($)),
        unlockSite: siteId => void unlockExpeditionSite($, rt, siteId).catch(log($)),
        switchSite: siteId => void switchExpeditionSite($, rt, siteId).catch(log($)),
        unlockFloor: () => void unlockMuseumFloor($, rt).catch(log($)),
        mount: (slot, creatureId) => void mountTrophy($, rt, slot, creatureId).catch(log($)),
        unmount: slot => void unmountTrophy($, rt, slot).catch(log($)),
        collectIncome: () => void collectIncome($, rt).catch(log($)),
      })
    } catch (err) {
      log($)(err)
      const { Box, Text, Button } = $.ui.resolve(e)
      return (
        <Box flexDirection="column" gap="sm">
          <Text>{S.paneError}</Text>
          <Box key="pane-error-actions" flexDirection="row">
            <Button key="pane-retry" variant="secondary" label={S.retry} onPress={() => void reload($, rt).catch(log($))} />
          </Box>
        </Box>
      )
    }
  }).catch(($, e, next) => next(e))

  on('command.run', { command: COMMAND }, async ($, e) => {
    try {
      return { text: await command($, rt, e.args) }
    } catch (err) {
      return { text: message(err) }
    }
  })
}
