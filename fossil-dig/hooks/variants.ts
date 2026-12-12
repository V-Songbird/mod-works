// Variants of a part, and the museum they fill. Nothing here is stored: the condition and morph of each copy are a
// function of what `parts` already holds (the part's id, the copy's place among that part's copies, and the time the
// part was first found), so a later version can add rules over the same data and no stored result can be lost.
import type { Collection, Condition, Variant } from '../types'
import { CREATURES, MORPH, PARTS, PRISTINE, SOUND } from './catalog'

/** Copies looked at per part: past this many, a part without a pristine copy is a one-in-10^28 chance, and a stored count can be corrupt. */
const SEEN = 400

/** Murmur3's finalizer: every input bit moves every output bit. */
function mix(h: number): number {
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b)
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
  return (h ^ (h >>> 16)) >>> 0
}

/** The part of a copy's hash that depends on the part alone; `salt` makes the condition and the morph independent of each other. */
function idHash(id: string, salt: number): number {
  let h = (0x811c9dc5 ^ salt) >>> 0
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 0x01000193)
  return h
}

/** A copy's 32-bit hash, from its part's `idHash`, its place among the copies and the part's first-found time. */
function copyHash(h: number, n: number, seed: number): number {
  h = mix(h ^ Math.imul(n, 0x9e3779b1))
  h = mix(h ^ (seed >>> 0))
  return mix(h ^ Math.floor(seed / 4294967296))
}

const variantFrom = (c0: number, m0: number, n: number, seed: number): Variant => {
  const c = copyHash(c0, n, seed) / 4294967296
  const m = copyHash(m0, n, seed) / 4294967296
  return { condition: c < PRISTINE ? 'pristine' : c < PRISTINE + SOUND ? 'sound' : 'cracked', isMorph: m < MORPH }
}

/**
 * Copy `n` of part `id` (1 is the first found), in a collection that first found the part at `seed`. The same
 * arguments give the same variant in every version, so the figures of docs/knowledge/fossil-dig-design.md hold for
 * what a person sees.
 */
export const variantOf = (id: string, n: number, seed: number): Variant => variantFrom(idHash(id, 1), idHash(id, 2), n, seed)

const RANK: Record<Condition, number> = { cracked: 0, sound: 1, pristine: 2 }

export type Specimen = { readonly best: Condition; readonly isMorph: boolean }

const NONE: Specimen = { best: 'cracked', isMorph: false }

/**
 * What the first n copies of a part come to, for each n seen so far, by part and first-found time. A copy's variant
 * never changes, so a summary never goes stale and each copy is hashed once, however often the pane or the roll asks.
 */
const SEEN_BY = new Map<string, Specimen[]>()

/** The best condition among the copies of a part owned, and whether any of them is the morph; undefined with none. */
export function specimenOf(id: string, e: { count: number; firstFoundAt: number } | undefined): Specimen | undefined {
  if (!e) return undefined
  const key = `${id}@${e.firstFoundAt}`
  let list = SEEN_BY.get(key)
  if (!list) SEEN_BY.set(key, (list = []))
  const want = Math.min(Math.floor(e.count), SEEN)
  if (list.length < want) {
    const c0 = idHash(id, 1)
    const m0 = idHash(id, 2)
    while (list.length < want) {
      const v = variantFrom(c0, m0, list.length + 1, e.firstFoundAt)
      const was = list[list.length - 1] ?? NONE
      list.push({ best: RANK[v.condition] > RANK[was.best] ? v.condition : was.best, isMorph: was.isMorph || v.isMorph })
    }
  }
  return want > 0 ? list[want - 1]! : NONE
}

/** What fills the museum: a pristine copy of every part, and a morph of every creature (found in any of its parts). */
export const MUSEUM_SLOTS = PARTS.length + CREATURES.length

export type Museum = {
  /** The parts with a pristine copy. */
  pristine: ReadonlySet<string>
  /** The creatures with a morph copy. */
  morphs: ReadonlySet<string>
}

export function museumOf(counts: Collection): Museum {
  const pristine = new Set<string>()
  const morphs = new Set<string>()
  for (const p of PARTS) {
    const s = specimenOf(p.id, counts[p.id])
    if (s?.best === 'pristine') pristine.add(p.id)
    if (s?.isMorph) morphs.add(p.creature)
  }
  return { pristine, morphs }
}

/** How many of the museum's slots are filled. */
export const museumFilled = (m: Museum): number => m.pristine.size + m.morphs.size

/** The parts the museum still needs: one without a pristine copy, or one of a creature without a morph. */
export function museumNeeds(counts: Collection): Set<string> {
  const m = museumOf(counts)
  return new Set(PARTS.filter(p => !m.pristine.has(p.id) || !m.morphs.has(p.creature)).map(p => p.id))
}
