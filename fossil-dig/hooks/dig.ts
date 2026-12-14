// The rules of the dig, as plain functions of the stored values and the time, so tests can pin them.
import type { Collection, Dig, Parts, Sessions, Trophies } from '../types'
import { BIOMES, BOOST, buriedOf, CREATURES, GRADES, LEGACY, LEGACY_NEED, legacyOf, MIGRATED, MUSEUM_BOOST, NEED, PARTS, partOf, STARTER, WEIGHT } from './catalog'
import type { Biome, Fossil, Part } from './catalog'
import { museumNeeds } from './variants'

/** After this long without typing, the sand starts to cover the fossil again. */
export const GRACE_MS = 10 * 60_000
/** How long the sand takes to cover a whole fossil again, once it starts. */
export const BURY_MS = 8 * 60 * 60_000
/** One edit counts at most this many characters, so a long paste does not dig a whole fossil at once. */
export const MAX_PER_EDIT = 40
/** The backdrop redraws when the uncovered share crosses one of this many steps. */
export const STEPS = 40
/** A part is uncovered in this many layers; finished layers stay when the sand comes back. */
export const LAYERS = 10

/** How many characters one edit in the prompt box digs: what was typed or pasted in, capped. */
export const charsOf = (inputText: string): number => Math.min([...inputText].length, MAX_PER_EDIT)

/** A new dig with nothing uncovered yet. */
export const freshDig = (fossil: Fossil, now: number): Dig => ({ fossil: fossil.id, uncovered: 0, lastTypedAt: now })

const digWith = (v: unknown, known: (id: string) => Fossil | undefined): Dig | undefined => {
  if (!v || typeof v !== 'object') return undefined
  const d = v as Partial<Dig>
  if (typeof d.fossil !== 'string' || !known(d.fossil)) return undefined
  if (typeof d.uncovered !== 'number' || !Number.isFinite(d.uncovered) || d.uncovered < 0) return undefined
  if (typeof d.lastTypedAt !== 'number' || !Number.isFinite(d.lastTypedAt)) return undefined
  return { fossil: d.fossil, uncovered: d.uncovered, lastTypedAt: d.lastTypedAt }
}

/** A stored `dig-2` as a dig: a part, or a 0.1.0 fossil adopted from 0.1.0; undefined for anything else. */
export const digOf = (v: unknown): Dig | undefined => digWith(v, buriedOf)

/** A dig stored by 0.1.0 under `dig`: only a 0.1.0 fossil, as 0.1.0 reads it. */
export const legacyDigOf = (v: unknown): Dig | undefined => digWith(v, legacyOf)

/** A stored 0.1.0 collection, keeping only 0.1.0 fossils, as 0.1.0 reads it. */
export function collectionOf(v: unknown): Collection {
  const out: Collection = {}
  if (!v || typeof v !== 'object') return out
  for (const [id, e] of Object.entries(v as Record<string, unknown>)) {
    if (!legacyOf(id) || !e || typeof e !== 'object') continue
    const { count, firstFoundAt } = e as { count?: unknown; firstFoundAt?: unknown }
    if (typeof count === 'number' && count > 0 && typeof firstFoundAt === 'number') out[id] = { count, firstFoundAt }
  }
  return out
}

/**
 * The stored parts, read by shape only: an id this version does not know is kept, so a later version's part survives
 * this one's write-back.
 */
export function partsOf(v: unknown): Parts {
  const out: Parts = {}
  if (!v || typeof v !== 'object' || Array.isArray(v)) return out
  for (const [id, e] of Object.entries(v as Record<string, unknown>)) {
    if (!Array.isArray(e) || e.length !== 2) continue
    const [count, firstFoundAt] = e as unknown[]
    if (typeof count === 'number' && Number.isFinite(count) && count > 0 && typeof firstFoundAt === 'number' && Number.isFinite(firstFoundAt)) out[id] = [count, firstFoundAt]
  }
  return out
}

/** The parts with one more of `id`. */
export function collectPart(p: Parts, id: string, now: number): Parts {
  const had = p[id]
  return { ...p, [id]: [(had?.[0] ?? 0) + 1, had?.[1] ?? now] }
}

/** The 0.1.0 collection with one more of a 0.1.0 fossil. */
export function collect(c: Collection, f: Fossil, now: number): Collection {
  const had = c[f.id]
  return { ...c, [f.id]: { count: (had?.count ?? 0) + 1, firstFoundAt: had?.firstFoundAt ?? now } }
}

/**
 * Every part owned: its count in `parts` plus the count of the 0.1.0 fossil that became it, read live from the 0.1.0
 * collection and never copied, so 0.1.0 and this version can share the store.
 */
export function countsOf(parts: Parts, c: Collection): Collection {
  const out: Collection = {}
  const add = (id: string, count: number, at: number) => {
    const had = out[id]
    out[id] = { count: (had?.count ?? 0) + count, firstFoundAt: had ? Math.min(had.firstFoundAt, at) : at }
  }
  for (const p of PARTS) {
    const e = parts[p.id]
    if (e) add(p.id, e[0], e[1])
  }
  for (const [old, id] of Object.entries(MIGRATED)) {
    const e = c[old]
    if (e) add(id, e.count, e.firstFoundAt)
  }
  return out
}

/** The 0.1.0 fossils that did not become parts: the first-season shelf. */
export function shelfOf(c: Collection): Collection {
  const out: Collection = {}
  for (const f of LEGACY) if (!MIGRATED[f.id] && c[f.id]) out[f.id] = c[f.id]!
  return out
}

/** A creature's grade: how many full sets of its parts are owned, up to GRADES. */
export function gradeOf(counts: Collection, creature: string): number {
  const c = CREATURES.find(x => x.id === creature)!
  return Math.min(GRADES, ...c.parts.map(p => counts[`${c.id}.${p.id}`]?.count ?? 0))
}

/** The stored trophy case, read by shape only, so a later version's creature survives this one's write-back. */
export function trophiesOf(v: unknown): Trophies {
  const out: Trophies = {}
  if (!v || typeof v !== 'object' || Array.isArray(v)) return out
  for (const [id, at] of Object.entries(v as Record<string, unknown>)) if (typeof at === 'number' && Number.isFinite(at)) out[id] = at
  return out
}

/**
 * The case with `creature` assembled at `now`: the same case when the creature is already in it or not every one of
 * its parts is owned. Nothing is consumed.
 */
export const assemble = (t: Trophies, counts: Collection, creature: string, now: number): Trophies =>
  t[creature] !== undefined || !CREATURES.some(c => c.id === creature) || gradeOf(counts, creature) < 1 ? t : { ...t, [creature]: now }

/** The biome a creature belongs to. */
export const biomeOf = (creature: string): Biome | undefined => BIOMES.find(b => b.creatures.includes(creature))

/** A set is complete when every creature of its biome is in the trophy case. */
export const isSetDone = (t: Trophies, b: Biome): boolean => b.creatures.every(id => t[id] !== undefined)

/** A set's grade: the lowest grade among its creatures, so a gold set is a gold case for its biome. */
export const setGrade = (counts: Collection, b: Biome): number => Math.min(...b.creatures.map(id => gradeOf(counts, id)))

/**
 * Each part's weight in the next roll, in PARTS order: its creature's rarity weight, BOOST times while the case needs
 * it for its next grade, and STARTER times for the first creature's parts until any creature is complete. Once the
 * case is gold the grades have nothing left to need, and MUSEUM_BOOST times goes to the parts the museum still needs.
 */
export function weightsOf(counts: Collection): number[] {
  const grades = CREATURES.map(c => gradeOf(counts, c.id))
  const caseGrade = Math.min(...grades)
  const noTrophy = grades.every(g => g === 0)
  const first = CREATURES[0]!.id
  const museum = caseGrade >= GRADES ? museumNeeds(counts) : undefined
  return PARTS.map(p => {
    const boost = museum ? (museum.has(p.id) ? MUSEUM_BOOST : 1) : (counts[p.id]?.count ?? 0) <= caseGrade ? BOOST : 1
    return WEIGHT[p.rarity] * boost * (noTrophy && p.creature === first ? STARTER : 1)
  })
}

/** The next part to bury, by the weights of `counts`; `r` is in [0, 1). */
export function rollPart(counts: Collection, r: number): Part {
  const w = weightsOf(counts)
  let at = r * w.reduce((s, x) => s + x, 0)
  for (let i = 0; i < PARTS.length; i++) {
    at -= w[i]!
    if (at < 0) return PARTS[i]!
  }
  return PARTS[PARTS.length - 1]!
}

/** Characters that uncover what a dig holds: a 0.1.0 fossil keeps its 0.1.0 need. */
export const needOf = (d: Dig): number => (partOf(d.fossil) ? NEED[partOf(d.fossil)!.size] : LEGACY_NEED[legacyOf(d.fossil)!.size])

/**
 * How many characters still uncover the fossil at `now`: after GRACE_MS without typing the sand covers it again at an
 * even pace, a whole fossil in BURY_MS. A part is uncovered in LAYERS layers and finished layers stay; a 0.1.0 fossil
 * keeps the old rule down to 0.
 */
export function uncoveredAt(d: Dig, now: number): number {
  const need = needOf(d)
  const idle = Math.max(0, now - d.lastTypedAt - GRACE_MS)
  const layer = need / LAYERS
  const floor = partOf(d.fossil) ? Math.floor((d.uncovered * LAYERS) / need + 1e-9) * layer : 0
  return Math.max(floor, d.uncovered - (idle * need) / BURY_MS)
}

/** The uncovered share at `now` with `pending` characters not yet stored, 0 to 1. */
export const shareAt = (d: Dig, pending: number, now: number): number => Math.min(1, (uncoveredAt(d, now) + pending) / needOf(d))

/** The step of the backdrop for a share, 0 to STEPS. */
export const stepOf = (share: number): number => Math.floor(share * STEPS)

/**
 * The dig after `chars` more typed characters at `now`. When they uncover the whole fossil it is `found`, and `roll`,
 * given the find, buries the next part in its place; characters past the whole fossil are not carried over.
 */
export function dig(d: Dig, chars: number, now: number, roll: (found: Fossil) => Fossil): { dig: Dig; found?: Fossil } {
  // With nothing typed the stored dig stands: the burial is always worked out from its own lastTypedAt.
  if (chars <= 0) return { dig: d }
  const total = uncoveredAt(d, now) + chars
  if (total < needOf(d)) return { dig: { fossil: d.fossil, uncovered: total, lastTypedAt: now } }
  const found = buriedOf(d.fossil)!
  return { dig: freshDig(roll(found), now), found }
}

/** How many finished sessions the store remembers: the oldest drop off. */
export const SESSIONS_KEPT = 64

/** The stored finished sessions, read by shape: `[sessionId, foundId]` pairs, oldest first. */
export function sessionsOf(v: unknown): Sessions {
  if (!Array.isArray(v)) return []
  return v.filter((e): e is [string, string] => Array.isArray(e) && e.length === 2 && typeof e[0] === 'string' && e[0] !== '' && typeof e[1] === 'string')
}

/** What session `id` found, or undefined while it still digs. */
export const findOf = (s: Sessions, id: string): string | undefined => (id ? s.find(e => e[0] === id)?.[1] : undefined)

/** The finished sessions with `id` finished on `found`: kept as it was when `id` already found, else the newest SESSIONS_KEPT. */
export const withSession = (s: Sessions, id: string, found: string): Sessions =>
  !id || findOf(s, id) !== undefined ? s : [...s, [id, found] as [string, string]].slice(-SESSIONS_KEPT)

/** The stored parts and 0.1.0 collection with one find added where it belongs: a part to `parts`, a 0.1.0 fossil to the collection. */
export const withFind = (parts: Parts, c: Collection, f: Fossil, now: number): { parts: Parts; collection: Collection } =>
  partOf(f.id) ? { parts: collectPart(parts, f.id, now), collection: c } : { parts, collection: collect(c, f, now) }
