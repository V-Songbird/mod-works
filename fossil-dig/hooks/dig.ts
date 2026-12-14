// The rules of the dig, as plain functions of the stored values and the time, so tests can pin them.
import type { Collection, Dig, DigBonus, DigGrid, Parts, Sessions, SiteId, Size, ToolId, Trophies } from '../types'
import { BIOMES, BOOST, buriedOf, CREATURES, GRADES, LEGACY, LEGACY_NEED, legacyOf, MIGRATED, MUSEUM_BOOST, NEED, PARTS, partOf, ROCK_LAYER, siteOf, STARTER, toolTierOf, WEIGHT } from './catalog'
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

/** How many characters one edit in the prompt box digs: what was typed or pasted in, capped in O(MAX_PER_EDIT) time. */
export function charsOf(inputText: string): number {
  if (!inputText) return 0
  let n = 0
  for (const _ of inputText) {
    if (++n >= MAX_PER_EDIT) return MAX_PER_EDIT
  }
  return n
}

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
  if (!v || typeof v !== 'object' || Array.isArray(v)) return out
  for (const [id, e] of Object.entries(v as Record<string, unknown>)) {
    if (!legacyOf(id) || !e || typeof e !== 'object') continue
    const { count, firstFoundAt } = e as { count?: unknown; firstFoundAt?: unknown }
    if (typeof count === 'number' && Number.isFinite(count) && count > 0 && typeof firstFoundAt === 'number' && Number.isFinite(firstFoundAt)) {
      out[id] = { count, firstFoundAt }
    }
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
  if (!Number.isFinite(now)) return d.uncovered
  const need = needOf(d)
  const idle = Math.max(0, now - d.lastTypedAt - GRACE_MS)
  const layer = need / LAYERS
  const floor = partOf(d.fossil) ? Math.floor((d.uncovered * LAYERS) / need + 1e-9) * layer : 0
  return Math.max(floor, d.uncovered - (idle * need) / BURY_MS)
}

/** The uncovered share at `now` with `pending` characters not yet stored, 0 to 1. */
export const shareAt = (d: Dig, pending: number, now: number): number => {
  const p = Number.isFinite(pending) && pending > 0 ? pending : 0
  return Math.min(1, Math.max(0, (uncoveredAt(d, now) + p) / needOf(d)))
}

/** The step of the backdrop for a share, 0 to STEPS. */
export const stepOf = (share: number): number => {
  const clamped = Number.isFinite(share) ? Math.min(1, Math.max(0, share)) : 0
  return Math.floor(clamped * STEPS)
}

/**
 * The dig after `chars` more typed characters at `now`. When they uncover the whole fossil it is `found`, and `roll`,
 * given the find, buries the next part in its place; characters past the whole fossil are not carried over.
 */
export function dig(d: Dig, chars: number, now: number, roll: (found: Fossil) => Fossil): { dig: Dig; found?: Fossil } {
  // With nothing typed the stored dig stands: the burial is always worked out from its own lastTypedAt.
  if (!Number.isFinite(chars) || chars <= 0) return { dig: d }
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

// --- Top-down layered excavation grid (6x5 matrix) ---

export const GRID_COLS = 6
export const GRID_ROWS = 5
export const GRID_SIZE = GRID_COLS * GRID_ROWS
export const MAX_DEPTH = 5

/** Fossil footprint `[width, height]` in grid cells by fossil size, all fitting within 6x5. */
export const FOOTPRINT_SIZE: Readonly<Record<Size, readonly [w: number, h: number]>> = {
  small: [2, 2],
  medium: [3, 2],
  large: [4, 2],
  colossal: [4, 3],
}

/** Flat index for `(col, row)` in the 6x5 grid, or `-1` if out of bounds or non-integer. */
export function cellIndex(col: number, row: number): number {
  if (!Number.isInteger(col) || !Number.isInteger(row)) return -1
  if (col < 0 || col >= GRID_COLS || row < 0 || row >= GRID_ROWS) return -1
  return row * GRID_COLS + col
}

/** `[col, row]` coordinates for a valid flat grid index. */
export const cellCoords = (index: number): [col: number, row: number] => [index % GRID_COLS, Math.floor(index / GRID_COLS)]

function gridRng(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

function mixSeed(seed: number, tag: string): number {
  let h = (0x811c9dc5 ^ (seed >>> 0)) >>> 0
  for (let i = 0; i < tag.length; i++) h = Math.imul(h ^ tag.charCodeAt(i), 0x01000193)
  return h >>> 0
}

/** Site-scoped drop weights for all parts buried in `siteId`, keeping the same boost, starter, and museum rules. */
export function weightsOfSite(counts: Collection, siteId: SiteId): { parts: readonly Part[]; weights: number[] } {
  const site = siteOf(siteId)
  if (!site) return { parts: [], weights: [] }
  const creatures = new Set(site.creatures)
  const siteParts = PARTS.filter(p => creatures.has(p.creature))
  const grades = site.creatures.map(id => gradeOf(counts, id))
  const siteGrade = Math.min(...grades)
  const noTrophy = siteId === 'sea' && CREATURES.every(c => gradeOf(counts, c.id) === 0)
  const first = CREATURES[0]!.id
  const museum = siteGrade >= GRADES ? museumNeeds(counts) : undefined
  const weights = siteParts.map(p => {
    const boost = museum ? (museum.has(p.id) ? MUSEUM_BOOST : 1) : (counts[p.id]?.count ?? 0) <= siteGrade ? BOOST : 1
    return WEIGHT[p.rarity] * boost * (noTrophy && p.creature === first ? STARTER : 1)
  })
  return { parts: siteParts, weights }
}

/** Rolls the next part buried in `siteId` from `r` in `[0, 1)`. */
export function rollSitePart(counts: Collection, siteId: SiteId, r: number): Part {
  const { parts, weights } = weightsOfSite(counts, siteId)
  if (parts.length === 0) return rollPart(counts, Number.isFinite(r) ? Math.min(Math.max(r, 0), 0.999999999999) : 0)
  const clamped = Number.isFinite(r) ? Math.min(Math.max(r, 0), 0.999999999999) : 0
  let at = clamped * weights.reduce((s, x) => s + x, 0)
  for (let i = 0; i < parts.length; i++) {
    at -= weights[i]!
    if (at < 0) return parts[i]!
  }
  return parts[parts.length - 1]!
}

/** Deterministically creates a 6x5 layered top-down excavation grid for `fossil` at `siteId`. */
export function createDigGrid(siteId: SiteId, fossil: Fossil, seed: number, now: number): DigGrid {
  const site = siteOf(siteId) ?? siteOf('sea')!
  const cleanSeed = Number.isFinite(seed) ? (Math.floor(seed) >>> 0) : 1
  const cleanNow = Number.isFinite(now) ? now : 0
  const rng = gridRng(mixSeed(cleanSeed, `${site.id}:${fossil.id}`))
  const [w, h] = FOOTPRINT_SIZE[fossil.size]
  const x = Math.floor(rng() * (GRID_COLS - w + 1))
  const y = Math.floor(rng() * (GRID_ROWS - h + 1))
  const cells: number[] = []
  for (let r = y; r < y + h; r++) {
    for (let c = x; c < x + w; c++) cells.push(r * GRID_COLS + c)
  }
  const footprintSet = new Set(cells)
  const cx = x + (w - 1) / 2
  const cy = y + (h - 1) / 2
  const minD = Math.max(1, site.minDepth)
  const maxD = Math.min(MAX_DEPTH, Math.max(minD, site.maxDepth))
  const span = maxD - minD
  const initial: number[] = new Array<number>(GRID_SIZE)
  for (let r = 0; r < GRID_ROWS; r++) {
    for (let c = 0; c < GRID_COLS; c++) {
      const dist = Math.hypot(c - cx, r - cy)
      const bias = Math.max(0, 1 - dist / 3.2)
      const d = minD + Math.round((0.35 * bias + 0.65 * rng()) * span)
      initial[r * GRID_COLS + c] = Math.min(maxD, Math.max(minD, d))
    }
  }
  const outside: number[] = []
  for (let i = 0; i < GRID_SIZE; i++) if (!footprintSet.has(i)) outside.push(i)
  const bonusCount = Math.min(2, outside.length)
  const picked: number[] = []
  for (let i = 0; i < bonusCount; i++) {
    const j = i + Math.floor(rng() * (outside.length - i))
    const tmp = outside[i]!
    outside[i] = outside[j]!
    outside[j] = tmp
    picked.push(outside[i]!)
  }
  picked.sort((a, b) => a - b)
  const bonuses: DigBonus[] = picked.map(cell => ({
    cell,
    coins: Math.max(1, Math.round((3 + Math.floor(rng() * 4)) * site.coinScale)),
    claimed: false,
  }))
  return {
    site: site.id,
    fossil: fossil.id,
    seed: cleanSeed,
    cols: GRID_COLS,
    rows: GRID_ROWS,
    tiles: [...initial],
    initial,
    footprint: { x, y, w, h, cells },
    bonuses,
    strokesUsed: 0,
    startedAt: cleanNow,
  }
}

/** Fail-closed parser/validator for a stored `expedition` DigGrid; returns undefined on any invariant violation. */
export function digGridOf(v: unknown): DigGrid | undefined {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined
  const g = v as Partial<DigGrid>
  if (typeof g.site !== 'string' || !siteOf(g.site)) return undefined
  if (typeof g.fossil !== 'string' || !buriedOf(g.fossil)) return undefined
  if (typeof g.seed !== 'number' || !Number.isFinite(g.seed) || !Number.isInteger(g.seed) || g.seed < 0) return undefined
  if (g.cols !== GRID_COLS || g.rows !== GRID_ROWS) return undefined
  if (typeof g.strokesUsed !== 'number' || !Number.isInteger(g.strokesUsed) || g.strokesUsed < 0) return undefined
  if (typeof g.startedAt !== 'number' || !Number.isFinite(g.startedAt)) return undefined
  if (!Array.isArray(g.tiles) || g.tiles.length !== GRID_SIZE) return undefined
  if (!Array.isArray(g.initial) || g.initial.length !== GRID_SIZE) return undefined
  const tiles: number[] = new Array<number>(GRID_SIZE)
  const initial: number[] = new Array<number>(GRID_SIZE)
  for (let i = 0; i < GRID_SIZE; i++) {
    const t = g.tiles[i]
    const init = g.initial[i]
    if (typeof init !== 'number' || !Number.isInteger(init) || init < 1 || init > MAX_DEPTH) return undefined
    if (typeof t !== 'number' || !Number.isInteger(t) || t < 0 || t > init) return undefined
    tiles[i] = t
    initial[i] = init
  }
  if (!g.footprint || typeof g.footprint !== 'object' || Array.isArray(g.footprint)) return undefined
  const { x, y, w, h, cells } = g.footprint
  if (!Number.isInteger(x) || !Number.isInteger(y) || !Number.isInteger(w) || !Number.isInteger(h)) return undefined
  if (w < 1 || h < 1 || x < 0 || y < 0 || x + w > GRID_COLS || y + h > GRID_ROWS) return undefined
  if (!Array.isArray(cells) || cells.length !== w * h) return undefined
  const expected: number[] = []
  for (let r = y; r < y + h; r++) {
    for (let c = x; c < x + w; c++) expected.push(r * GRID_COLS + c)
  }
  for (let i = 0; i < expected.length; i++) if (cells[i] !== expected[i]) return undefined
  const footprintSet = new Set(expected)
  if (!Array.isArray(g.bonuses)) return undefined
  const seenBonus = new Set<number>()
  const bonuses: DigBonus[] = []
  for (const b of g.bonuses) {
    if (!b || typeof b !== 'object' || Array.isArray(b)) return undefined
    if (typeof b.cell !== 'number' || !Number.isInteger(b.cell) || b.cell < 0 || b.cell >= GRID_SIZE) return undefined
    if (footprintSet.has(b.cell) || seenBonus.has(b.cell)) return undefined
    if (typeof b.coins !== 'number' || !Number.isInteger(b.coins) || b.coins <= 0) return undefined
    if (typeof b.claimed !== 'boolean') return undefined
    seenBonus.add(b.cell)
    bonuses.push({ cell: b.cell, coins: b.coins, claimed: b.claimed })
  }
  return {
    site: g.site as SiteId,
    fossil: g.fossil,
    seed: g.seed,
    cols: GRID_COLS,
    rows: GRID_ROWS,
    tiles,
    initial,
    footprint: { x, y, w, h, cells: [...expected] },
    bonuses,
    strokesUsed: g.strokesUsed,
    startedAt: g.startedAt,
  }
}

/** True when every cell of the buried fossil footprint has been cleared to depth 0. */
export const isGridComplete = (grid: DigGrid): boolean => grid.footprint.cells.every(i => grid.tiles[i] === 0)

/** Fraction `[0, 1]` of initial strata cleared across the buried fossil's footprint cells. */
export function gridProgress(grid: DigGrid): number {
  let total = 0
  let remaining = 0
  for (const i of grid.footprint.cells) {
    total += grid.initial[i]!
    remaining += grid.tiles[i]!
  }
  return total > 0 ? Math.min(1, Math.max(0, (total - remaining) / total)) : 1
}

/** Fossil footprint cell indices already cleared to pit floor (`depth === 0`). */
export const exposedCellsOf = (grid: DigGrid): number[] => grid.footprint.cells.filter(i => grid.tiles[i] === 0)

export type StrikeResult = {
  grid: DigGrid
  /** Tile indices whose depth decreased on this strike. */
  changed: number[]
  /** Tile indices cleared to depth 0 on this strike. */
  cleared: number[]
  /** 1 if at least one tile changed, 0 on no-op (invalid cell, completed pit, or no affected tile > 0). */
  strokesSpent: number
  /** Coins awarded from any buried bonus pockets uncovered to depth 0 on this strike. */
  bonusCoins: number
  /** Set when this strike finishes uncovering every cell of the buried fossil. */
  found?: Fossil
}

/**
 * Applies one pure deterministic strike of `tool` (at `level`) centered on `(col, row)`.
 * Never mutates `grid` and spends 0 strokes on out-of-bounds, completed, or already-cleared targets.
 */
export function strikeTile(grid: DigGrid, col: number, row: number, tool: ToolId, level: number): StrikeResult {
  if (cellIndex(col, row) < 0 || isGridComplete(grid)) {
    return { grid, changed: [], cleared: [], strokesSpent: 0, bonusCoins: 0 }
  }
  const tier = toolTierOf(tool, level)
  const nextTiles = [...grid.tiles]
  const changed: number[] = []
  const cleared: number[] = []
  for (const [dc, dr] of tier.pattern) {
    const idx = cellIndex(col + dc, row + dr)
    if (idx < 0) continue
    const depth = nextTiles[idx]!
    if (depth <= 0) continue
    const isCenter = dc === 0 && dr === 0
    const isRock = depth >= ROCK_LAYER
    const power = isCenter ? (isRock ? tier.rockPower : tier.softPower) : isRock ? tier.rockSplash : tier.softSplash
    if (power <= 0) continue
    const nextDepth = Math.max(0, depth - power)
    if (nextDepth === depth) continue
    nextTiles[idx] = nextDepth
    changed.push(idx)
    if (nextDepth === 0) cleared.push(idx)
  }
  if (changed.length === 0) {
    return { grid, changed: [], cleared: [], strokesSpent: 0, bonusCoins: 0 }
  }
  let bonusCoins = 0
  const nextBonuses = grid.bonuses.map(b => {
    if (!b.claimed && nextTiles[b.cell] === 0) {
      bonusCoins += b.coins
      return { ...b, claimed: true }
    }
    return b
  })
  const nextGrid: DigGrid = {
    ...grid,
    tiles: nextTiles,
    bonuses: nextBonuses,
    strokesUsed: grid.strokesUsed + 1,
  }
  const found = isGridComplete(nextGrid) ? buriedOf(nextGrid.fossil) : undefined
  return { grid: nextGrid, changed, cleared, strokesSpent: 1, bonusCoins, found }
}

/** Deterministic cache key covering every visual input consumed by `sceneSvg`. */
export function backdropCacheKey(
  fossilId: string,
  step: number,
  found: boolean,
  state?: {
    site?: SiteId
    grid?: Pick<DigGrid, 'site' | 'fossil' | 'tiles'>
    pedestals?: readonly (string | null)[]
    floors?: number
    tool?: ToolId
  },
): string {
  const safeStep = Number.isFinite(step) ? Math.floor(step) : 0
  const gridPart = state?.grid && !found ? `${state.grid.site}:${state.grid.fossil}:${state.grid.tiles.join('')}` : ''
  const pedPart = state?.pedestals ? state.pedestals.map(p => p ?? '').join(',') : ''
  return `${fossilId}|${found ? 'F' : safeStep}|${state?.site ?? ''}|${state?.floors ?? 1}|${state?.tool ?? ''}|${pedPart}|${gridPart}`
}
