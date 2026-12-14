// Headless museum economy, coding-earned dig strokes, tool and biome upgrades, two-floor pedestal management,
// expedition orchestration, and zero-loss migration from 0.1.0/0.2.0 saves. Pure deterministic functions only.
import type { Collection, DigGrid, EconomyState, Parts, SiteId, ToolId, Trophies, Variant } from '../types'
import {
  BIOME_SET_BONUS,
  BIOMES,
  BOUNTY_BASE,
  buriedOf,
  CONDITION_BONUS,
  CREATURES,
  FIRST_PART,
  GRADE_RATE_SCALE,
  MAX_TOOL_LEVEL,
  MORPH_BOUNTY,
  MORPH_RATE_BONUS,
  MUSEUM_FLOORS,
  MUSEUM_RATE_BASE,
  partOf,
  PARTS_BY_CREATURE,
  PRISTINE_RATE_BONUS,
  SITE_IDS,
  siteForCreature,
  siteOf,
  TOOL_TIERS,
  TOTAL_PEDESTALS,
  WEIGHT,
} from './catalog'
import type { Fossil, ToolTier } from './catalog'
import {
  collectionOf,
  countsOf,
  createDigGrid,
  digOf,
  gradeOf,
  legacyDigOf,
  partsOf,
  rollSitePart,
  strikeTile,
  trophiesOf,
  withFind,
} from './dig'
import type { StrikeResult } from './dig'
import { specimenOf, variantOf } from './variants'

export const ECONOMY_VERSION = 1
/** Typed characters needed to earn one dig stroke. */
export const CHARS_PER_STROKE = 20
/** Starter strokes granted to a brand-new excavation save so the player can dig right away. */
export const STARTER_STROKES = 12
/** Maximum banked dig strokes held at once. */
export const MAX_STROKES = 200
/** Maximum hours of offline museum ticket income accrued in one collection window. */
export const MAX_ACCRUAL_HOURS = 24
export const MS_PER_HOUR = 3_600_000
export const MAX_ACCRUAL_MS = MAX_ACCRUAL_HOURS * MS_PER_HOUR

const VALID_TOOLS = new Set<string>(['shovel', 'pickaxe'])
const CREATURE_BY_ID = new Map(CREATURES.map(c => [c.id, c]))

/** Total unlocked museum pedestals across `floors` unlocked floors (4 for Floor 1, 10 for Floor 2). */
export function unlockedSlots(floors: number): number {
  const n = Number.isInteger(floors) ? Math.min(Math.max(floors, 1), MUSEUM_FLOORS.length) : 1
  let total = 0
  for (let i = 0; i < n; i++) total += MUSEUM_FLOORS[i]!.slots
  return total
}

/** Fresh economy state for a brand-new player. */
export function freshEconomy(now: number): EconomyState {
  const cleanNow = Number.isFinite(now) && now >= 0 ? now : 0
  return {
    version: ECONOMY_VERSION,
    coins: 0,
    strokes: STARTER_STROKES,
    charge: 0,
    tool: 'shovel',
    shovel: 1,
    pickaxe: 1,
    site: 'sea',
    unlockedSites: ['sea'],
    floors: 1,
    pedestals: Array.from({ length: TOTAL_PEDESTALS }, () => null),
    lastCollectedAt: cleanNow,
    coinCarry: 0,
    expeditionsDone: 0,
  }
}

/** Fail-closed parser/validator for a stored `economy` record; returns undefined on any invariant violation. */
export function economyOf(v: unknown): EconomyState | undefined {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined
  const s = v as Partial<EconomyState>
  if (s.version !== ECONOMY_VERSION) return undefined
  if (typeof s.coins !== 'number' || !Number.isInteger(s.coins) || s.coins < 0) return undefined
  if (typeof s.strokes !== 'number' || !Number.isInteger(s.strokes) || s.strokes < 0 || s.strokes > MAX_STROKES) return undefined
  if (typeof s.charge !== 'number' || !Number.isInteger(s.charge) || s.charge < 0 || s.charge >= CHARS_PER_STROKE) return undefined
  if (typeof s.tool !== 'string' || !VALID_TOOLS.has(s.tool)) return undefined
  if (typeof s.shovel !== 'number' || !Number.isInteger(s.shovel) || s.shovel < 1 || s.shovel > MAX_TOOL_LEVEL) return undefined
  if (typeof s.pickaxe !== 'number' || !Number.isInteger(s.pickaxe) || s.pickaxe < 1 || s.pickaxe > MAX_TOOL_LEVEL) return undefined
  if (typeof s.floors !== 'number' || !Number.isInteger(s.floors) || s.floors < 1 || s.floors > MUSEUM_FLOORS.length) return undefined
  if (typeof s.lastCollectedAt !== 'number' || !Number.isFinite(s.lastCollectedAt) || s.lastCollectedAt < 0) return undefined
  if (typeof s.coinCarry !== 'number' || !Number.isFinite(s.coinCarry) || s.coinCarry < 0 || s.coinCarry >= 1) return undefined
  if (typeof s.expeditionsDone !== 'number' || !Number.isInteger(s.expeditionsDone) || s.expeditionsDone < 0) return undefined
  if (!Array.isArray(s.unlockedSites) || s.unlockedSites.length === 0) return undefined
  const seenSites = new Set<SiteId>()
  for (const id of s.unlockedSites) {
    if (typeof id !== 'string' || !siteOf(id) || seenSites.has(id as SiteId)) return undefined
    seenSites.add(id as SiteId)
  }
  if (!seenSites.has('sea')) return undefined
  if (typeof s.site !== 'string' || !seenSites.has(s.site as SiteId)) return undefined
  const unlockedSites = SITE_IDS.filter(id => seenSites.has(id))
  if (!Array.isArray(s.pedestals) || s.pedestals.length !== TOTAL_PEDESTALS) return undefined
  const openSlots = unlockedSlots(s.floors)
  const seenMounted = new Set<string>()
  const pedestals: (string | null)[] = new Array<string | null>(TOTAL_PEDESTALS)
  for (let i = 0; i < TOTAL_PEDESTALS; i++) {
    const entry = s.pedestals[i]
    if (entry === null) {
      pedestals[i] = null
      continue
    }
    if (typeof entry !== 'string' || entry.length === 0 || i >= openSlots || seenMounted.has(entry)) return undefined
    seenMounted.add(entry)
    pedestals[i] = entry
  }
  return {
    version: ECONOMY_VERSION,
    coins: s.coins,
    strokes: s.strokes,
    charge: s.charge,
    tool: s.tool as ToolId,
    shovel: s.shovel,
    pickaxe: s.pickaxe,
    site: s.site as SiteId,
    unlockedSites,
    floors: s.floors,
    pedestals,
    lastCollectedAt: s.lastCollectedAt,
    coinCarry: s.coinCarry,
    expeditionsDone: s.expeditionsDone,
  }
}

/**
 * Converts typed characters into banked dig strokes (`CHARS_PER_STROKE` per stroke, capped at `MAX_STROKES`),
 * preserving exact fractional character carry while below the cap.
 */
export function earnStrokes(state: EconomyState, chars: number): { economy: EconomyState; earned: number } {
  if (!Number.isFinite(chars) || chars <= 0) return { economy: state, earned: 0 }
  const added = Math.floor(chars)
  if (added <= 0 || state.strokes >= MAX_STROKES) return { economy: state, earned: 0 }
  const total = state.charge + added
  const rawEarned = Math.floor(total / CHARS_PER_STROKE)
  const headroom = MAX_STROKES - state.strokes
  const earned = Math.min(rawEarned, headroom)
  const strokes = state.strokes + earned
  const charge = strokes >= MAX_STROKES ? 0 : total % CHARS_PER_STROKE
  if (strokes === state.strokes && charge === state.charge) return { economy: state, earned: 0 }
  return { economy: { ...state, strokes, charge }, earned }
}

/** Switches the active excavation tool (`shovel` or `pickaxe`). */
export function selectTool(state: EconomyState, tool: ToolId): EconomyState {
  if (!VALID_TOOLS.has(tool) || state.tool === tool) return state
  return { ...state, tool }
}

/** Returns the next upgrade tier for `tool`, or undefined when already at `MAX_TOOL_LEVEL`. */
export function nextToolUpgrade(state: EconomyState, tool: ToolId): ToolTier | undefined {
  if (!VALID_TOOLS.has(tool)) return undefined
  const level = state[tool]
  return TOOL_TIERS[tool][level]
}

export type UpgradeToolResult =
  | { ok: true; economy: EconomyState; level: number; spent: number }
  | { ok: false; economy: EconomyState; reason: 'max_level' | 'insufficient_coins' }

/** Purchases the next upgrade tier of `shovel` or `pickaxe` if affordable and below max level. */
export function upgradeTool(state: EconomyState, tool: ToolId): UpgradeToolResult {
  const next = nextToolUpgrade(state, tool)
  if (!next) return { ok: false, economy: state, reason: 'max_level' }
  if (state.coins < next.cost) return { ok: false, economy: state, reason: 'insufficient_coins' }
  return {
    ok: true,
    economy: { ...state, coins: state.coins - next.cost, [tool]: next.level },
    level: next.level,
    spent: next.cost,
  }
}

export type UnlockSiteResult =
  | { ok: true; economy: EconomyState; spent: number }
  | { ok: false; economy: EconomyState; reason: 'unknown_site' | 'already_unlocked' | 'insufficient_coins' }

/** Unlocks a tiered biome excavation site if valid, locked, and affordable. */
export function unlockSite(state: EconomyState, siteId: SiteId): UnlockSiteResult {
  const site = siteOf(siteId)
  if (!site) return { ok: false, economy: state, reason: 'unknown_site' }
  if (state.unlockedSites.includes(siteId)) return { ok: false, economy: state, reason: 'already_unlocked' }
  if (state.coins < site.unlockCost) return { ok: false, economy: state, reason: 'insufficient_coins' }
  const set = new Set<SiteId>([...state.unlockedSites, siteId])
  const unlockedSites = SITE_IDS.filter(id => set.has(id))
  return {
    ok: true,
    economy: { ...state, coins: state.coins - site.unlockCost, unlockedSites },
    spent: site.unlockCost,
  }
}

export type SelectSiteResult =
  | { ok: true; economy: EconomyState }
  | { ok: false; economy: EconomyState; reason: 'unknown_site' | 'locked' }

/** Sets the active excavation site when unlocked. */
export function selectSite(state: EconomyState, siteId: SiteId): SelectSiteResult {
  if (!siteOf(siteId)) return { ok: false, economy: state, reason: 'unknown_site' }
  if (!state.unlockedSites.includes(siteId)) return { ok: false, economy: state, reason: 'locked' }
  if (state.site === siteId) return { ok: true, economy: state }
  return { ok: true, economy: { ...state, site: siteId } }
}

export type UnlockFloorResult =
  | { ok: true; economy: EconomyState; floor: number; spent: number }
  | { ok: false; economy: EconomyState; reason: 'max_floors' | 'insufficient_coins' }

/** Unlocks the next museum floor (Floor 2 Upper gallery) when affordable. */
export function unlockFloor(state: EconomyState): UnlockFloorResult {
  const next = MUSEUM_FLOORS[state.floors]
  if (!next) return { ok: false, economy: state, reason: 'max_floors' }
  if (state.coins < next.unlockCost) return { ok: false, economy: state, reason: 'insufficient_coins' }
  return {
    ok: true,
    economy: { ...state, coins: state.coins - next.unlockCost, floors: state.floors + 1 },
    floor: state.floors + 1,
    spent: next.unlockCost,
  }
}

/** Pedestal contents belonging to `floorIndex` (`0` Ground hall, `1` Upper gallery). */
export function pedestalsOnFloor(state: EconomyState, floorIndex: number): (string | null)[] {
  const floor = MUSEUM_FLOORS[floorIndex]
  if (!floor) return []
  return state.pedestals.slice(floor.offset, floor.offset + floor.slots)
}

/** Assembled creatures currently held in the storehouse (not mounted on any museum pedestal). */
export function storehouseOf(state: EconomyState, trophies: Trophies): string[] {
  const mounted = new Set(state.pedestals.filter((x): x is string => x !== null))
  return CREATURES.filter(c => trophies[c.id] !== undefined && !mounted.has(c.id)).map(c => c.id)
}

export type MountResult =
  | { ok: true; economy: EconomyState; displaced: string | null }
  | { ok: false; economy: EconomyState; reason: 'invalid_slot' | 'floor_locked' | 'unknown_creature' | 'not_assembled' }

/**
 * Mounts an assembled creature onto pedestal `slot`. If `creatureId` is already mounted elsewhere, swaps the two
 * pedestals atomically; if it comes from the storehouse onto an occupied pedestal, returns the displaced occupant
 * to the storehouse. Guarantees each creature occupies at most one pedestal.
 */
export function mountCreature(state: EconomyState, trophies: Trophies, slot: number, creatureId: string): MountResult {
  if (!Number.isInteger(slot) || slot < 0 || slot >= TOTAL_PEDESTALS) {
    return { ok: false, economy: state, reason: 'invalid_slot' }
  }
  if (slot >= unlockedSlots(state.floors)) {
    return { ok: false, economy: state, reason: 'floor_locked' }
  }
  if (!CREATURE_BY_ID.has(creatureId)) {
    return { ok: false, economy: state, reason: 'unknown_creature' }
  }
  if (trophies[creatureId] === undefined) {
    return { ok: false, economy: state, reason: 'not_assembled' }
  }
  const prevAtSlot = state.pedestals[slot]!
  if (prevAtSlot === creatureId) return { ok: true, economy: state, displaced: null }
  const nextPedestals = [...state.pedestals]
  const existingSlot = nextPedestals.indexOf(creatureId)
  if (existingSlot >= 0) {
    nextPedestals[slot] = creatureId
    nextPedestals[existingSlot] = prevAtSlot
    return { ok: true, economy: { ...state, pedestals: nextPedestals }, displaced: null }
  }
  nextPedestals[slot] = creatureId
  return { ok: true, economy: { ...state, pedestals: nextPedestals }, displaced: prevAtSlot }
}

export type UnmountResult =
  | { ok: true; economy: EconomyState; removed: string | null }
  | { ok: false; economy: EconomyState; reason: 'invalid_slot' | 'floor_locked' }

/** Clears pedestal `slot`, returning any mounted creature to the storehouse. */
export function unmountPedestal(state: EconomyState, slot: number): UnmountResult {
  if (!Number.isInteger(slot) || slot < 0 || slot >= TOTAL_PEDESTALS) {
    return { ok: false, economy: state, reason: 'invalid_slot' }
  }
  if (slot >= unlockedSlots(state.floors)) {
    return { ok: false, economy: state, reason: 'floor_locked' }
  }
  const removed = state.pedestals[slot]!
  if (removed === null) return { ok: true, economy: state, removed: null }
  const nextPedestals = [...state.pedestals]
  nextPedestals[slot] = null
  return { ok: true, economy: { ...state, pedestals: nextPedestals }, removed }
}

/** Deterministic excavation coin bounty awarded when uncovering `fossil`. */
export function bountyFor(fossil: Fossil, variant?: Variant, siteId?: SiteId): number {
  const base = BOUNTY_BASE[fossil.rarity]
  const condScale = variant ? CONDITION_BONUS[variant.condition] : 1
  const morphAdd = variant?.isMorph ? MORPH_BOUNTY : 0
  const siteScale = siteId ? (siteOf(siteId)?.coinScale ?? 1) : 1
  return Math.max(1, Math.round((base * condScale + morphAdd) * siteScale))
}

/** Biome ids whose complete creature set is currently mounted on unlocked museum pedestals. */
export function mountedBiomeSets(state: EconomyState): Set<string> {
  const open = unlockedSlots(state.floors)
  const mounted = new Set<string>()
  for (let i = 0; i < open; i++) {
    const id = state.pedestals[i]
    if (id) mounted.add(id)
  }
  const done = new Set<string>()
  for (const b of BIOMES) if (b.creatures.every(id => mounted.has(id))) done.add(b.id)
  return done
}

/** Hourly ticket coin yield for one mounted creature based on rarity, grade, specimens, and biome set bonus. */
export function creatureIncomePerHour(creatureId: string, counts: Collection, trophies: Trophies, hasSetBonus: boolean): number {
  const c = CREATURE_BY_ID.get(creatureId)
  if (!c || trophies[creatureId] === undefined) return 0
  const grade = Math.max(1, gradeOf(counts, creatureId))
  const parts = PARTS_BY_CREATURE[creatureId] ?? []
  let pristine = 0
  let hasMorph = false
  for (const p of parts) {
    const s = specimenOf(p.id, counts[p.id])
    if (s?.best === 'pristine') pristine++
    if (s?.isMorph) hasMorph = true
  }
  const raw = MUSEUM_RATE_BASE[c.rarity] * (GRADE_RATE_SCALE[grade] ?? 1) + pristine * PRISTINE_RATE_BONUS + (hasMorph ? MORPH_RATE_BONUS : 0)
  return hasSetBonus ? raw * (1 + BIOME_SET_BONUS) : raw
}

export type MuseumRate = {
  total: number
  byFloor: [number, number]
  activeSets: string[]
}

/** Current hourly coin yield across both museum floors and active mounted biome sets. */
export function museumRatePerHour(state: EconomyState, counts: Collection, trophies: Trophies): MuseumRate {
  const sets = mountedBiomeSets(state)
  const open = unlockedSlots(state.floors)
  const byFloor: [number, number] = [0, 0]
  const floor1End = MUSEUM_FLOORS[0]!.slots
  for (let i = 0; i < open; i++) {
    const id = state.pedestals[i]
    if (!id) continue
    const site = siteForCreature(id)
    const rate = creatureIncomePerHour(id, counts, trophies, Boolean(site && sets.has(site.id)))
    if (i < floor1End) byFloor[0] += rate
    else byFloor[1] += rate
  }
  return { total: byFloor[0] + byFloor[1], byFloor, activeSets: [...sets] }
}

export type PendingIncome = {
  coins: number
  nextCarry: number
  elapsedMs: number
  ratePerHour: number
}

/** Pure preview of museum ticket coins accrued between `state.lastCollectedAt` and `now` (capped at 24 hours). */
export function pendingMuseumIncome(state: EconomyState, counts: Collection, trophies: Trophies, now: number): PendingIncome {
  const { total: ratePerHour } = museumRatePerHour(state, counts, trophies)
  if (!Number.isFinite(now) || now <= state.lastCollectedAt) {
    return { coins: 0, nextCarry: state.coinCarry, elapsedMs: 0, ratePerHour }
  }
  const elapsedMs = Math.min(now - state.lastCollectedAt, MAX_ACCRUAL_MS)
  if (ratePerHour <= 0) {
    return { coins: 0, nextCarry: state.coinCarry, elapsedMs, ratePerHour: 0 }
  }
  const raw = state.coinCarry + (ratePerHour * elapsedMs) / MS_PER_HOUR
  const coins = Math.floor(raw + 1e-12)
  const rem = Math.max(0, raw - coins)
  const nextCarry = rem >= 1 ? 0 : rem
  return { coins, nextCarry, elapsedMs, ratePerHour }
}

/** Collects accrued museum ticket coins up to `now` (fail-closed on clock skew). */
export function collectMuseumIncome(state: EconomyState, counts: Collection, trophies: Trophies, now: number): { economy: EconomyState; collected: number } {
  if (!Number.isFinite(now) || now <= state.lastCollectedAt) return { economy: state, collected: 0 }
  const { coins, nextCarry } = pendingMuseumIncome(state, counts, trophies, now)
  return {
    economy: {
      ...state,
      coins: state.coins + coins,
      coinCarry: nextCarry,
      lastCollectedAt: now,
    },
    collected: coins,
  }
}

function unitFromSeed(seed: number): number {
  let a = (seed + 0x6d2b79f5) >>> 0
  a = Math.imul(a ^ (a >>> 15), a | 1)
  a ^= a + Math.imul(a ^ (a >>> 7), a | 61)
  return ((a ^ (a >>> 14)) >>> 0) / 4294967296
}

function siteSeedOf(siteId: SiteId, counts: Collection, expeditionsDone: number): number {
  const site = siteOf(siteId)
  let h = (0x811c9dc5 ^ (expeditionsDone >>> 0)) >>> 0
  for (let i = 0; i < siteId.length; i++) h = Math.imul(h ^ siteId.charCodeAt(i), 0x01000193)
  if (site) {
    const creatures = new Set(site.creatures)
    for (const [id, entry] of Object.entries(counts)) {
      const p = partOf(id)
      if (p && creatures.has(p.creature)) h = Math.imul(h ^ (entry.count >>> 0), 0x01000193)
    }
  }
  return (h >>> 0) || 1
}

export type StartExpeditionResult =
  | { ok: true; economy: EconomyState; expedition: DigGrid }
  | { ok: false; economy: EconomyState; reason: 'unknown_site' | 'locked' }

/**
 * Switches to an unlocked biome site and creates its deterministic top-down excavation grid.
 * Uses a seed derived from `(siteId, siteOwnedCounts, expeditionsDone)` so site switching cannot reroll fossils for free.
 */
export function startSiteExpedition(
  state: EconomyState,
  siteId: SiteId,
  parts: Parts,
  collection: Collection,
  now: number,
  seedOverride?: number,
): StartExpeditionResult {
  const switched = selectSite(state, siteId)
  if (!switched.ok) return switched
  const counts = countsOf(parts, collection)
  const seed = seedOverride !== undefined && Number.isFinite(seedOverride) ? (Math.floor(seedOverride) >>> 0) : siteSeedOf(siteId, counts, switched.economy.expeditionsDone)
  const isFresh = Object.keys(parts).length === 0 && Object.keys(collection).length === 0 && switched.economy.expeditionsDone === 0 && siteId === 'sea'
  const fossil: Fossil = isFresh ? partOf(FIRST_PART)! : rollSitePart(counts, siteId, unitFromSeed(seed))
  return {
    ok: true,
    economy: switched.economy,
    expedition: createDigGrid(siteId, fossil, seed, now),
  }
}

export type ExcavateResult = {
  ok: boolean
  reason?: 'no_strokes' | 'no_op'
  economy: EconomyState
  grid: DigGrid
  strike: StrikeResult
  bountyCoins: number
  totalCoins: number
  variant?: Variant
  /** Deterministic next pit to activate AFTER the caller persists `strike.found` to the store. */
  nextGrid?: DigGrid
}

const NOOP_STRIKE = (grid: DigGrid): StrikeResult => ({ grid, changed: [], cleared: [], strokesSpent: 0, bonusCoins: 0 })

/**
 * Executes one coding-stroke excavation action on `(col, row)` with the active tool.
 * When `strike.found` is set, returns both the completed `grid` and `nextGrid` so the host can persist the find
 * before advancing expedition state.
 */
export function excavateTile(
  state: EconomyState,
  grid: DigGrid,
  col: number,
  row: number,
  parts: Parts,
  collection: Collection,
  now: number,
): ExcavateResult {
  if (state.strokes < 1) {
    return { ok: false, reason: 'no_strokes', economy: state, grid, strike: NOOP_STRIKE(grid), bountyCoins: 0, totalCoins: 0 }
  }
  const level = state[state.tool]
  const strike = strikeTile(grid, col, row, state.tool, level)
  if (strike.strokesSpent === 0) {
    return { ok: false, reason: 'no_op', economy: state, grid, strike, bountyCoins: 0, totalCoins: 0 }
  }
  if (!strike.found) {
    return {
      ok: true,
      economy: { ...state, strokes: state.strokes - 1, coins: state.coins + strike.bonusCoins },
      grid: strike.grid,
      strike,
      bountyCoins: 0,
      totalCoins: strike.bonusCoins,
    }
  }
  const cleanNow = Number.isFinite(now) ? now : 0
  const after = withFind(parts, collection, strike.found, cleanNow)
  const afterCounts = countsOf(after.parts, after.collection)
  const copy = afterCounts[strike.found.id]
  const variant = copy && partOf(strike.found.id) ? variantOf(strike.found.id, copy.count, copy.firstFoundAt) : undefined
  const bountyCoins = bountyFor(strike.found, variant, grid.site)
  const totalCoins = strike.bonusCoins + bountyCoins
  const nextEconomy: EconomyState = {
    ...state,
    strokes: state.strokes - 1,
    coins: state.coins + totalCoins,
    expeditionsDone: state.expeditionsDone + 1,
  }
  const nextSeed = siteSeedOf(nextEconomy.site, afterCounts, nextEconomy.expeditionsDone)
  const nextFossil = rollSitePart(afterCounts, nextEconomy.site, unitFromSeed(nextSeed))
  const nextGrid = createDigGrid(nextEconomy.site, nextFossil, nextSeed, cleanNow)
  return {
    ok: true,
    economy: nextEconomy,
    grid: strike.grid,
    strike,
    bountyCoins,
    totalCoins,
    variant,
    nextGrid,
  }
}

export type LegacySnapshot = {
  parts?: unknown
  collection?: unknown
  trophies?: unknown
  dig2?: unknown
  legacyDig?: unknown
  now: number
}

export type MigrationSummary = {
  source: 'fresh' | '0.1.0' | '0.2.0'
  preservedFossil: string
  migratedStrokes: number
  migratedCharge: number
  retroactiveCoins: number
  unlockedSites: SiteId[]
  mountedTrophies: string[]
  floorsUnlocked: number
}

export type MigrationResult = {
  economy: EconomyState
  expedition: DigGrid
  migrated: MigrationSummary
}

/**
 * Pure zero-loss migration from 0.1.0 (`collection`, `dig`) and/or 0.2.0 (`parts`, `trophies`, `dig-2`) store state
 * into the top-down expedition grid and two-floor museum economy. Never mutates or drops legacy entries.
 */
export function migrateFromLegacy(snapshot: LegacySnapshot): MigrationResult {
  const cleanNow = Number.isFinite(snapshot.now) && snapshot.now >= 0 ? snapshot.now : 0
  const parts = partsOf(snapshot.parts)
  const collection = collectionOf(snapshot.collection)
  const trophies = trophiesOf(snapshot.trophies)
  const dig2 = digOf(snapshot.dig2)
  const legacyDig = legacyDigOf(snapshot.legacyDig)
  const counts = countsOf(parts, collection)

  const has020 = Object.keys(parts).length > 0 || Object.keys(trophies).length > 0 || dig2 !== undefined
  const has010 = Object.keys(collection).length > 0 || legacyDig !== undefined
  const source: 'fresh' | '0.1.0' | '0.2.0' = has020 ? '0.2.0' : has010 ? '0.1.0' : 'fresh'

  const activeDig = dig2 ?? legacyDig
  const siteSet = new Set<SiteId>(['sea'])
  for (const id of Object.keys(counts)) {
    const p = partOf(id)
    const s = p ? siteForCreature(p.creature) : undefined
    if (s) siteSet.add(s.id)
  }
  const knownTrophies = CREATURES.filter(c => trophies[c.id] !== undefined)
  for (const c of knownTrophies) {
    const s = siteForCreature(c.id)
    if (s) siteSet.add(s.id)
  }

  let preservedFossil: Fossil
  let activeSite: SiteId = 'sea'
  if (activeDig) {
    preservedFossil = buriedOf(activeDig.fossil)!
    const p = partOf(preservedFossil.id)
    const s = p ? siteForCreature(p.creature) : undefined
    if (s) {
      activeSite = s.id
      siteSet.add(s.id)
    }
  } else if (source === 'fresh') {
    preservedFossil = partOf(FIRST_PART)!
  } else {
    const seed = siteSeedOf('sea', counts, 0)
    preservedFossil = rollSitePart(counts, 'sea', unitFromSeed(seed))
  }

  const unlockedSites = SITE_IDS.filter(id => siteSet.has(id))
  const uncovered = activeDig ? Math.max(0, Math.floor(activeDig.uncovered)) : 0
  const base = freshEconomy(cleanNow)
  const credited = earnStrokes(base, uncovered)

  // Auto-mount existing trophies (rarest first, then highest grade, then earliest assembled).
  const sortedTrophies = [...knownTrophies].sort(
    (a, b) => WEIGHT[a.rarity] - WEIGHT[b.rarity] || gradeOf(counts, b.id) - gradeOf(counts, a.id) || trophies[a.id]! - trophies[b.id]!,
  )
  const floors = sortedTrophies.length > MUSEUM_FLOORS[0]!.slots ? MUSEUM_FLOORS.length : 1
  const open = unlockedSlots(floors)
  const pedestals: (string | null)[] = Array.from({ length: TOTAL_PEDESTALS }, () => null)
  const mountedTrophies: string[] = []
  for (let i = 0; i < Math.min(sortedTrophies.length, open); i++) {
    const id = sortedTrophies[i]!.id
    pedestals[i] = id
    mountedTrophies.push(id)
  }

  const retroactiveCoins = source === 'fresh' ? 0 : Object.keys(counts).length * 4 + sortedTrophies.length * 15
  const economy: EconomyState = {
    ...credited.economy,
    coins: retroactiveCoins,
    site: activeSite,
    unlockedSites,
    floors,
    pedestals,
    lastCollectedAt: cleanNow,
  }
  const seed = siteSeedOf(activeSite, counts, 0)
  const expedition = createDigGrid(activeSite, preservedFossil, seed, cleanNow)
  return {
    economy,
    expedition,
    migrated: {
      source,
      preservedFossil: preservedFossil.id,
      migratedStrokes: credited.earned,
      migratedCharge: economy.charge,
      retroactiveCoins,
      unlockedSites,
      mountedTrophies,
      floorsUnlocked: floors,
    },
  }
}
