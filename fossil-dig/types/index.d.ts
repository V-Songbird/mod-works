/** How rare a fossil is: the rarer, the less often it is buried. */
export type Rarity = 'common' | 'rare' | 'epic' | 'legendary' | 'absurd'

/** How big a fossil is: the bigger, the more characters it takes to uncover. */
export type Size = 'small' | 'medium' | 'large' | 'colossal'

/**
 * The dig, kept across sessions under the store key `dig-2`: what is buried now (a part's `<creature>.<part>` id, or a
 * 0.1.0 fossil's id while a dig adopted from 0.1.0 runs), how many typed characters had uncovered it when the person
 * last typed, and when that was, from which the sand that has covered it again since is worked out.
 */
export type Dig = { fossil: string; uncovered: number; lastTypedAt: number }

/** The 0.1.0 collection, under the store key `collection`: how many of each 0.1.0 fossil, by id, and when first found. */
export type Collection = Record<string, { count: number; firstFoundAt: number }>

/** The parts found since 0.2.0, under the store key `parts`: `[count, firstFoundAt]` by part id. */
export type Parts = Record<string, [number, number]>

/**
 * The trophy case, under the store key `trophies`: when each creature was assembled, by creature id. Assembling keeps
 * the parts, and the roll never reads this key.
 */
export type Trophies = Record<string, number>

/**
 * The sessions that have uncovered their one part, under the store key `sessions`: `[sessionId, foundId]` pairs, oldest
 * first, the newest 64 kept. A session in it digs no more; the next session goes on with the shared dig.
 */
export type Sessions = [string, string][]

/** How well a copy of a part came out of the sand, worst to best. */
export type Condition = 'cracked' | 'sound' | 'pristine'

/**
 * What one copy of a part is: its condition, and whether it is the amber morph. Never stored: it is worked out from the
 * part's id, the copy's place among that part's copies (1 is the first found) and the part's first-found time, all of
 * which `parts` already holds.
 */
export type Variant = { condition: Condition; isMorph: boolean }

/**
 * What this session last read from the store: the dig, every part's count with the 0.1.0 fossils that became parts
 * added in, and the 0.1.0 fossils that did not (the first-season shelf).
 */
export type View = { dig: Dig; parts: Collection; shelf: Collection }

/** Excavation tool used on the top-down layered dig grid. */
export type ToolId = 'shovel' | 'pickaxe'

/** Tiered excavation site, one per biome in the catalog. */
export type SiteId = 'sea' | 'sky' | 'land'

/** Active tab of the interactive excavation and museum pane. */
export type PaneTab = 'dig' | 'museum' | 'gear'

/** A buried coin pocket inside a non-fossil cell of a dig grid. */
export type DigBonus = { cell: number; coins: number; claimed: boolean }

/** Bounding box and tile indices occupied by the buried fossil on a 6x5 dig grid. */
export type DigFootprint = { x: number; y: number; w: number; h: number; cells: number[] }

/**
 * The top-down layered excavation grid, stored under `expedition`: a 6x5 matrix of remaining terrain depths
 * (`0` cleared to pit floor, `1..5` increasingly dense strata), initial depths for exact progress calculation,
 * the buried fossil footprint, deterministic coin pockets, and stroke telemetry.
 */
export type DigGrid = {
  site: SiteId
  fossil: string
  seed: number
  cols: number
  rows: number
  tiles: number[]
  initial: number[]
  footprint: DigFootprint
  bonuses: DigBonus[]
  strokesUsed: number
  startedAt: number
}

/**
 * Persistent expedition and museum economy state, stored under `economy`: coins, coding-earned dig strokes and
 * character carry, active tool and upgrade levels, unlocked biome sites, two-floor museum unlock and pedestal
 * mounts (`null` when empty; slots 0..3 are Floor 1, slots 4..9 are Floor 2), and bounded museum accrual.
 */
export type EconomyState = {
  version: 1
  coins: number
  strokes: number
  charge: number
  tool: ToolId
  shovel: number
  pickaxe: number
  site: SiteId
  unlockedSites: SiteId[]
  floors: number
  pedestals: (string | null)[]
  lastCollectedAt: number
  coinCarry: number
  expeditionsDone: number
}

declare module 'claude-code' {
  interface PluginState {
    'fossil-dig': {
      /** The interface language's code in the mod's strings (`en`, `es`). */
      lang: string
      /** True where the session's surface is the terminal, which draws no backdrop. */
      isTerminal: boolean
      /** Whether the dune is shown, as the person last chose with `/fosiles on|off`. */
      isOn: boolean
      /** Characters typed in this session and not yet added to the stored dig. */
      pending: number
      /** The dig and the collection as last read from or written to the store. */
      view: Shaped<View>
      /** The backdrop's step (0 to 40) as last drawn, so typing redraws it only when the step moves. */
      step: number
      /** The part or fossil just uncovered, shown whole for a few seconds, or ''. */
      found: string
      /** The trophy case as last read from or written to the store. */
      trophies: Shaped<Trophies>
      /** The creature just assembled, shown whole on the dune for a few seconds, or ''. */
      assembled: string
      /** How many finds and assemblies this session has shown, so only the newest one's timer takes it back. */
      finds: number
      /** This session's id, or '' where the engine gives none. */
      session: string
      /** The part or fossil this session uncovered, or '' while it still digs: one find per session. */
      sessionFind: string
      /** The creature whose detail the pane shows, pressed in this window: '' the pane's choice, '-' none. */
      picked: string
      /** Whether the pane shows the whole trophy case, past its first two rows. */
      isCaseOpen: boolean
      /** Whether the pane lists the creatures not found yet one by one. */
      isUnfoundOpen: boolean
      /** Persistent museum economy, tool upgrades, unlocked sites, and coding-earned strokes. */
      economy: Shaped<EconomyState>
      /** Active top-down 6x5 layered excavation grid. */
      expedition: Shaped<DigGrid>
      /** Active tab of the interactive pane (`dig`, `museum`, `gear`). */
      tab: PaneTab
      /** Active museum floor shown in the pane (`0` Ground hall, `1` Upper gallery). */
      museumFloor: number
      /** Selected pedestal index for mounting or storehouse swapping, or `-1` when none. */
      selectedPedestal: number
      /** Whether the fossil collection pane is currently open, synced with the SessionMode footer chip. */
      isOpen: boolean
    }
  }
}
