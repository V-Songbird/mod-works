// The rules of the dig, as plain functions of the stored values and the time, so tests can pin them.
import type { Collection, Dig } from '../types'
import { FOSSILS, fossilOf, NEED, RARITY_WEIGHT, SIZE_WEIGHT, SIZES } from './catalog'
import type { Fossil } from './catalog'

/** After this long without typing, the sand starts to cover the fossil again. */
export const GRACE_MS = 10 * 60_000
/** How long the sand takes to cover a whole fossil again, once it starts. */
export const BURY_MS = 8 * 60 * 60_000
/** One edit counts at most this many characters, so a long paste does not dig a whole fossil at once. */
export const MAX_PER_EDIT = 40
/** The backdrop redraws when the uncovered share crosses one of this many steps. */
export const STEPS = 40

/** How many characters one edit in the prompt box digs: what was typed or pasted in, capped. */
export const charsOf = (inputText: string): number => Math.min([...inputText].length, MAX_PER_EDIT)

const pick = <T>(items: readonly T[], weight: (t: T) => number, r: number): T => {
  const total = items.reduce((s, t) => s + weight(t), 0)
  let at = r * total
  for (const t of items) {
    at -= weight(t)
    if (at < 0) return t
  }
  return items[items.length - 1]!
}

/** A fossil to bury: a size by its weight, then a fossil of that size by its rarity's weight. `r1`, `r2` are in [0, 1). */
export function rollFossil(r1: number, r2: number): Fossil {
  const size = pick(SIZES, s => SIZE_WEIGHT[s], r1)
  return pick(FOSSILS.filter(f => f.size === size), f => RARITY_WEIGHT[f.rarity], r2)
}

/** A new dig with nothing uncovered yet. */
export const freshDig = (fossil: Fossil, now: number): Dig => ({ fossil: fossil.id, uncovered: 0, lastTypedAt: now })

/** A stored value as a dig this version can use, or undefined for anything else, such as an unknown fossil. */
export function digOf(v: unknown): Dig | undefined {
  if (!v || typeof v !== 'object') return undefined
  const d = v as Partial<Dig>
  if (typeof d.fossil !== 'string' || !fossilOf(d.fossil)) return undefined
  if (typeof d.uncovered !== 'number' || !Number.isFinite(d.uncovered) || d.uncovered < 0) return undefined
  if (typeof d.lastTypedAt !== 'number' || !Number.isFinite(d.lastTypedAt)) return undefined
  return { fossil: d.fossil, uncovered: d.uncovered, lastTypedAt: d.lastTypedAt }
}

/** A stored value as a collection, keeping only the entries this version knows. */
export function collectionOf(v: unknown): Collection {
  const out: Collection = {}
  if (!v || typeof v !== 'object') return out
  for (const [id, e] of Object.entries(v as Record<string, unknown>)) {
    if (!fossilOf(id) || !e || typeof e !== 'object') continue
    const { count, firstFoundAt } = e as { count?: unknown; firstFoundAt?: unknown }
    if (typeof count === 'number' && count > 0 && typeof firstFoundAt === 'number') out[id] = { count, firstFoundAt }
  }
  return out
}

export const needOf = (d: Dig): number => NEED[fossilOf(d.fossil)!.size]

/**
 * How many characters still uncover the fossil at `now`: after GRACE_MS without typing the sand covers it again at an
 * even pace, a whole fossil in BURY_MS, down to 0.
 */
export function uncoveredAt(d: Dig, now: number): number {
  const idle = Math.max(0, now - d.lastTypedAt - GRACE_MS)
  return Math.max(0, d.uncovered - (idle * needOf(d)) / BURY_MS)
}

/** The uncovered share at `now` with `pending` characters not yet stored, 0 to 1. */
export const shareAt = (d: Dig, pending: number, now: number): number => Math.min(1, (uncoveredAt(d, now) + pending) / needOf(d))

/** The step of the backdrop for a share, 0 to STEPS. */
export const stepOf = (share: number): number => Math.floor(share * STEPS)

/**
 * The dig after `chars` more typed characters at `now`. When they uncover the whole fossil it is `found`, and a new
 * fossil from `roll` is buried in its place; characters past the whole fossil are not carried over.
 */
export function dig(d: Dig, chars: number, now: number, roll: () => Fossil): { dig: Dig; found?: Fossil } {
  // With nothing typed the stored dig stands: the burial is always worked out from its own lastTypedAt.
  if (chars <= 0) return { dig: d }
  const total = uncoveredAt(d, now) + chars
  if (total >= needOf(d)) return { dig: freshDig(roll(), now), found: fossilOf(d.fossil)! }
  return { dig: { fossil: d.fossil, uncovered: total, lastTypedAt: now } }
}

/** The collection with one more of a fossil. */
export function collect(c: Collection, f: Fossil, now: number): Collection {
  const had = c[f.id]
  return { ...c, [f.id]: { count: (had?.count ?? 0) + 1, firstFoundAt: had?.firstFoundAt ?? now } }
}
