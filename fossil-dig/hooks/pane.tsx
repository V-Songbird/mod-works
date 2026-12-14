// Interactive three-tab collection, excavation, and museum pane (`Dig`, `Museum`, `Gear`).
//
// Layout invariants:
// - Zero `Progress` elements: every progress bar uses native `Box` meters (6 px rounded pill on Desktop, 1-cell bar on Terminal).
// - Strict SVG and node caps: Dig renders 1 composite pit SVG + 2 tool icons (<= 3 SVGs); Museum renders 1 composite
//   museum floor SVG + at most 1 detail SVG (<= 2 SVGs); Gear renders 2 tool icons (<= 2 SVGs); Terminal renders 0 SVGs.
// - Responsive sizing from `e.surface`, `placement`, and `bodyColumns`: side-by-side workbench on wide dock (`>= 72`),
//   stacked compact layout in narrow dock, rail (`< 48`), and terminal.
import { atom, read, update } from 'claude-code'
import type { EngineInterface, ThemeKey } from 'claude-code'

import type { Collection, DigGrid, EconomyState, PaneTab, Rarity, SiteId, ToolId, Trophies, View } from '../types'
import {
  assembledOf,
  BIOMES,
  buriedOf,
  CREATURES,
  MAX_TOOL_LEVEL,
  MUSEUM_FLOORS,
  PARTS,
  PARTS_BY_CREATURE,
  SITES,
  siteOf,
  toolTierOf,
} from './catalog'
import type { Biome, Creature, Fossil, Part } from './catalog'
import { gradeOf, GRID_COLS, GRID_ROWS, gridProgress, isSetDone, setGrade } from './dig'
import {
  CHARS_PER_STROKE,
  MAX_STROKES,
  museumRatePerHour,
  nextToolUpgrade,
  pedestalsOnFloor,
  pendingMuseumIncome,
  storehouseOf,
  unlockedSlots,
} from './economy'
import type { EN } from './register'
import { artSvg, digGridSvg, museumFloorSvg, toolSvg, wholeSvg } from './scene'
import type { MuseumFloorSvgOptions } from './scene'
import { MUSEUM_SLOTS, museumFilled, museumOf, specimenOf } from './variants'

/** Bounded memoization caches for composite and detail pixel SVGs. */
const ART_SVG_CACHE = new Map<string, string>()
const WHOLE_SVG_CACHE = new Map<string, string>()
const PIT_SVG_CACHE = new Map<string, string>()
const FLOOR_SVG_CACHE = new Map<string, string>()
const TOOL_SVG_CACHE = new Map<string, string>()
const WHOLE_CACHE_MAX = 64
const PIT_CACHE_MAX = 32
const FLOOR_CACHE_MAX = 32

function memoArtSvg(fossil: Fossil): string {
  let cached = ART_SVG_CACHE.get(fossil.id)
  if (cached === undefined) {
    cached = artSvg(fossil, false, false)
    ART_SVG_CACHE.set(fossil.id, cached)
  }
  return cached
}

function memoWholeSvg(c: Creature, counts: Collection): string {
  const ps = PARTS_BY_CREATURE[c.id] ?? []
  const mask = ps.map(p => (counts[p.id] ? '1' : '0')).join('')
  const key = `${c.id}|${mask}`
  let cached = WHOLE_SVG_CACHE.get(key)
  if (cached === undefined) {
    if (WHOLE_SVG_CACHE.size >= WHOLE_CACHE_MAX) WHOLE_SVG_CACHE.clear()
    cached = wholeSvg(c, id => Boolean(counts[id]))
    WHOLE_SVG_CACHE.set(key, cached)
  }
  return cached
}

function memoDigGridSvg(grid: DigGrid): string {
  const bonuses = grid.bonuses.map(b => `${b.cell}:${b.claimed ? 1 : 0}`).join(',')
  const key = `${grid.site}|${grid.fossil}|${grid.seed}|${grid.tiles.join('')}|${bonuses}`
  let cached = PIT_SVG_CACHE.get(key)
  if (cached === undefined) {
    if (PIT_SVG_CACHE.size >= PIT_CACHE_MAX) PIT_SVG_CACHE.clear()
    cached = digGridSvg(grid)
    PIT_SVG_CACHE.set(key, cached)
  }
  return cached
}

function memoMuseumFloorSvg(floorIndex: number, pedestals: readonly (string | null)[], opts: MuseumFloorSvgOptions): string {
  const gradesKey = opts.grades
    ? Object.entries(opts.grades)
        .map(([k, v]) => `${k}:${v}`)
        .join(',')
    : ''
  const morphsKey = opts.morphs
    ? Object.entries(opts.morphs)
        .filter(([, v]) => v)
        .map(([k]) => k)
        .join(',')
    : ''
  const setsKey = (opts.activeSets ?? []).join(',')
  const key = `${floorIndex}|${pedestals.map(p => p ?? '').join(',')}|${gradesKey}|${morphsKey}|${opts.selectedSlot ?? -1}|${setsKey}|${opts.locked ? 1 : 0}`
  let cached = FLOOR_SVG_CACHE.get(key)
  if (cached === undefined) {
    if (FLOOR_SVG_CACHE.size >= FLOOR_CACHE_MAX) FLOOR_SVG_CACHE.clear()
    cached = museumFloorSvg(floorIndex, pedestals, opts)
    FLOOR_SVG_CACHE.set(key, cached)
  }
  return cached
}

function memoToolSvg(tool: ToolId, level: number): string {
  const key = `${tool}|${level}`
  let cached = TOOL_SVG_CACHE.get(key)
  if (cached === undefined) {
    cached = toolSvg(tool, level)
    TOOL_SVG_CACHE.set(key, cached)
  }
  return cached
}

/** The theme key each rarity is written in. */
const RARITY_COLOR: Record<Rarity, 'subtle' | 'suggestion' | 'merged' | 'warning' | 'success'> = {
  common: 'subtle',
  rare: 'suggestion',
  epic: 'merged',
  legendary: 'warning',
  absurd: 'success',
}
/** Highest grade a trophy reaches. */
const TOP = 3
/** Thin Desktop bar height in lines (6 px, matching native mod meter recipe). */
const THIN = 0.3

const picked = atom({ plugin: 'fossil-dig', key: 'picked' } as const, '')
const isCaseOpen = atom({ plugin: 'fossil-dig', key: 'isCaseOpen' } as const, false)
const isUnfoundOpen = atom({ plugin: 'fossil-dig', key: 'isUnfoundOpen' } as const, false)
const tab = atom({ plugin: 'fossil-dig', key: 'tab' } as const, 'dig' as PaneTab)
const museumFloor = atom({ plugin: 'fossil-dig', key: 'museumFloor' } as const, 0)
const selectedPedestal = atom({ plugin: 'fossil-dig', key: 'selectedPedestal' } as const, -1)

const CREATURE_BY_ID = new Map(CREATURES.map(c => [c.id, c]))

export type PaneData = {
  S: typeof EN
  v: View
  t: Trophies
  econ: EconomyState
  exp: DigGrid
  now: number
  /** The find this session made, which ends its background typing dig. */
  had?: Fossil
  /** What is buried in the background typing dig. */
  f: Fossil
  /** How much of the background typing dig is uncovered, in whole percent. */
  pct: number
  assemble: (id: string) => void
  excavate: (col: number, row: number) => void
  selectTool: (tool: ToolId) => void
  upgradeTool: (tool: ToolId) => void
  unlockSite: (siteId: SiteId) => void
  switchSite: (siteId: SiteId) => void
  unlockFloor: () => void
  mount: (slot: number, creatureId: string) => void
  unmount: (slot: number) => void
  collectIncome: () => void
}

export async function drawPane(
  $: EngineInterface,
  e: { surface: string | null; props: { bodyColumns?: number; placement?: string } },
  d: PaneData,
) {
  const ui = $.ui.resolve(e as never) as any
  const { Box, Text, Button } = ui
  const { S, v, t, econ, exp, now } = d
  const [pick, caseOpen, unfoundOpen, rawTab, rawFloor, rawPedestal] = await Promise.all([
    read($, picked),
    read($, isCaseOpen),
    read($, isUnfoundOpen),
    read($, tab),
    read($, museumFloor),
    read($, selectedPedestal),
  ])

  const activeTab: PaneTab = rawTab === 'museum' || rawTab === 'gear' ? rawTab : 'dig'
  const activeFloor = rawFloor === 1 ? 1 : 0
  const term = e.surface === 'terminal'
  const svg = !term && 'Svg' in ui
  const cols = e.props.bodyColumns ?? (term || e.props.placement === 'rail' ? 40 : 80)
  const isRail = term || e.props.placement === 'rail' || cols < 48
  const isWide = !isRail && cols >= 58

  const counts: Collection = v.parts
  const owned = Object.keys(counts).length
  const partsOf = (id: string): readonly Part[] => PARTS_BY_CREATURE[id] ?? []
  const haveBy = new Map<string, number>()
  const lastBy = new Map<string, number>()
  for (const c of CREATURES) {
    const ps = partsOf(c.id)
    let have = 0
    let last = -1
    for (const p of ps) {
      const entry = counts[p.id]
      if (entry) {
        have++
        if (entry.firstFoundAt > last) last = entry.firstFoundAt
      }
    }
    haveBy.set(c.id, have)
    lastBy.set(c.id, last)
  }
  const haveOf = (id: string) => haveBy.get(id) ?? 0
  const lastOf = (id: string) => lastBy.get(id) ?? -1
  const isCased = (c: Creature) => t[c.id] !== undefined
  const isReady = (c: Creature) => !isCased(c) && haveOf(c.id) === partsOf(c.id).length

  const redraw = () => $.ui.invalidate('ui.render')
  const setTab = (next: PaneTab) => () => void update($, tab, () => next).then(redraw)
  const setFloor = (idx: number) => () =>
    void Promise.all([update($, museumFloor, () => idx), update($, selectedPedestal, () => -1)]).then(redraw)
  const togglePedestal = (slot: number) => () =>
    void update($, selectedPedestal, cur => (cur === slot ? -1 : slot)).then(redraw)

  const card = { borderStyle: 'round', paddingX: 1, paddingY: term ? 0 : 0.5 } as const
  const pillBorder = (key: ThemeKey) => ({ borderStyle: 'round' as const, borderColor: key, padding: 0 as const, overflow: 'hidden' as const })

  /** Thin native Box bar (without label row): 6 px rounded pill on Desktop, 1-cell bar on Terminal. */
  const bar = (key: string, value: number, max: number, fillKey: ThemeKey = 'suggestion') => {
    const pct = max > 0 ? Math.max(0, Math.min(100, Math.round((value / max) * 100))) : 0
    const fillW = `${Math.max(8, pct)}%`
    return term ? (
      <Box key={`${key}-track`} width="100%" height={1} backgroundColor="promptBorder">
        {pct > 0 ? <Box key={`${key}-fill`} width={fillW} height={1} backgroundColor={fillKey} /> : null}
      </Box>
    ) : (
      <Box key={`${key}-track`} width="100%" height={THIN} position="relative">
        <Box position="absolute" top={0} left={0} right={0} bottom={0} {...pillBorder('promptBorder')}>
          <Box width="100%" height="100%" backgroundColor="promptBorder" />
        </Box>
        {pct > 0 ? (
          <Box position="absolute" top={0} left={0} bottom={0} width={fillW} backgroundColor={fillKey} {...pillBorder(fillKey)} />
        ) : null}
      </Box>
    )
  }

  /** Native Box progress meter (replaces `Progress`): label + tabular value over `bar`. */
  const meter = (key: string, label: string, valueText: string, value: number, max: number, fillKey: ThemeKey = 'suggestion') => (
    <Box key={key} flexDirection="column" gap="xs">
      <Box flexDirection="row" justifyContent="space-between" alignItems="center" columnGap={1}>
        <Text size="footnote" weight="medium" wrap="truncate-end">{label}</Text>
        <Text size="footnote" color="subtle" tabular>{valueText}</Text>
      </Box>
      {bar(key, value, max, fillKey)}
    </Box>
  )

  const statePill = (text: string, color: ThemeKey) => (
    <Box flexShrink={0}>
      <Text size="footnote" weight="medium" color={color}>{`● ${text}`}</Text>
    </Box>
  )

  const textAction = (key: string, label: string, onPress: () => void) => (
    <Box key={`${key}-row`} flexDirection="row">
      <Button key={key} plain dimColor hover={{ underline: true }} label={label} onPress={onPress} />
    </Box>
  )

  const tabButton = (id: PaneTab, label: string) => {
    const active = activeTab === id
    return (
      <Button
        key={`tab-${id}`}
        variant={active ? 'primary' : 'secondary'}
        dimColor={!active}
        label={term && active ? `● ${label}` : label}
        onPress={setTab(id)}
      />
    )
  }

  // Shared top bar: 3 interactive tabs + compact tabular strokes and coins readout.
  const header = (
    <Box key="pane-head" flexDirection="row" flexWrap="wrap" justifyContent="space-between" alignItems="center" columnGap={1} rowGap="xs">
      <Box key="pane-tabs" flexDirection="row" columnGap={term ? 1 : 0.5}>
        {tabButton('dig', S.tabDig)}
        {tabButton('museum', S.tabMuseum)}
        {tabButton('gear', S.tabGear)}
      </Box>
      <Box key="pane-econ" flexDirection="row" columnGap={1} alignItems="center">
        <Text key="econ-strokes" size="footnote" weight="medium" color={econ.strokes === 0 ? 'warning' : undefined} tabular>
          {S.strokesCount(econ.strokes)}
        </Text>
        <Text key="econ-sep" size="footnote" color="subtle">·</Text>
        <Text key="econ-coins" size="footnote" weight="medium" tabular>
          {S.coinsCount(econ.coins)}
        </Text>
      </Box>
    </Box>
  )

  // =========================================================================
  // TAB 1: DIG (Composite 6x5 Pit SVG + 6x5 Button Matrix + Tool Switcher)
  // =========================================================================
  if (activeTab === 'dig') {
    const activeSite = siteOf(exp.site) ?? siteOf(econ.site) ?? SITES[0]!
    const pitPct = Math.floor(gridProgress(exp) * 100)
    const buried = buriedOf(exp.fossil) ?? d.f
    const footprintSet = new Set(exp.footprint.cells)
    const bonusSet = new Set(exp.bonuses.map(b => b.cell))
    const activeTier = toolTierOf(econ.tool, econ[econ.tool])
    const ready = CREATURES.filter(isReady)

    const toolControl = (tool: ToolId) => {
      const level = econ[tool]
      const tier = toolTierOf(tool, level)
      const active = econ.tool === tool
      const label = `${active ? '● ' : '○ '}${S.toolLabel(S.toolName(tier), level)}`
      return (
        <Box key={`dig-tool-${tool}`} flexDirection="row" alignItems="center" columnGap={0.5}>
          {svg ? (
            <ui.Svg key={`tool-svg-${tool}`} source={memoToolSvg(tool, level)} alt={S.toolAlt(S.toolName(tier), level)} width={20} height={20} />
          ) : null}
          <Button
            key={`tool-${tool}`}
            variant="secondary"
            dimColor={!active}
            label={label}
            onPress={() => d.selectTool(tool)}
          />
        </Box>
      )
    }

    const matrix = (
      <Box key="dig-matrix" flexDirection="column" gap={term ? 0 : 0.4}>
        {Array.from({ length: GRID_ROWS }, (_, r) => (
          <Box key={`dig-row-${r}`} flexDirection="row" columnGap={term ? 1 : 0.4}>
            {Array.from({ length: GRID_COLS }, (__, c) => {
              const idx = r * GRID_COLS + c
              const depth = exp.tiles[idx] ?? 0
              const isExposed = depth === 0 && footprintSet.has(idx)
              const isBonus = depth === 0 && bonusSet.has(idx)
              const glyph = depth > 0 ? String(depth) : isExposed ? '◆' : isBonus ? '✦' : '·'
              const dim = depth === 0 && !isExposed && !isBonus
              return (
                <Button
                  key={`dig-${c}-${r}`}
                  variant="secondary"
                  dimColor={dim}
                  label={glyph}
                  onPress={() => d.excavate(c, r)}
                />
              )
            })}
          </Box>
        ))}
        <Text key="dig-legend" size="footnote" color="subtle">{S.digLegend}</Text>
      </Box>
    )

    const pitW = isRail ? 198 : cols >= 72 ? 264 : 220
    const pitH = isRail ? 168 : cols >= 72 ? 224 : 187
    const pitSvgNode = svg ? (
      <Box key="dig-pit-wrap" flexShrink={0}>
        <ui.Svg
          key="dig-pit-svg"
          source={memoDigGridSvg(exp)}
          alt={S.digPitAlt(S.siteName(activeSite), pitPct)}
          width={pitW}
          height={pitH}
        />
      </Box>
    ) : null

    return (
      <Box flexDirection="column" gap="sm">
        {header}
        <Box key="dig-status-card" {...card} borderColor="promptBorder" flexDirection="column" gap="xs">
          <Box flexDirection="row" flexWrap="wrap" justifyContent="space-between" alignItems="center" columnGap={1} rowGap="xs">
            <Text weight="semibold" wrap="truncate-end">{S.siteLabel(S.siteName(activeSite), activeSite.tier)}</Text>
            {econ.unlockedSites.length > 1 ? (
              <Box key="dig-site-bar" flexDirection="row" columnGap={1}>
                {econ.unlockedSites.map(sid => {
                  const s = siteOf(sid)!
                  const current = sid === econ.site
                  return (
                    <Button
                      key={`dig-site-${sid}`}
                      plain
                      dimColor={!current}
                      hover={{ underline: true }}
                      label={current ? `● ${S.siteName(s)}` : S.siteName(s)}
                      onPress={() => d.switchSite(sid)}
                    />
                  )
                })}
              </Box>
            ) : null}
          </Box>
          {meter('pit-meter', S.digLabel(S.size[buried.size]), `${pitPct}%`, pitPct, 100, 'merged')}
          {meter(
            'stroke-meter',
            S.strokesLabel,
            S.strokeMeter(econ.strokes, MAX_STROKES, econ.charge, CHARS_PER_STROKE),
            econ.strokes,
            MAX_STROKES,
            econ.strokes === 0 ? 'warning' : 'suggestion',
          )}
          {econ.strokes === 0 ? <Text key="no-strokes" size="footnote" color="warning">{S.noStrokes}</Text> : null}
          {d.had ? <Text key="session-done" size="footnote" color="subtle">{S.done(S.name(d.had))}</Text> : null}
        </Box>

        <Box key="dig-tools-card" {...card} borderColor="promptBorder" flexDirection="column" gap="xs">
          <Box key="dig-tool-row" flexDirection="row" flexWrap="wrap" alignItems="center" columnGap={1} rowGap="xs">
            {toolControl('shovel')}
            {toolControl('pickaxe')}
          </Box>
          <Text key="dig-tool-stats" size="footnote" color="subtle">
            {S.toolStats(S.patternName(activeTier.pattern.length), activeTier.softPower, activeTier.rockPower)}
          </Text>
        </Box>

        <Box key="dig-board-card" {...card} borderColor="promptBorder" flexDirection={isWide ? 'row' : 'column'} alignItems="flex-start" gap="sm">
          {pitSvgNode}
          {matrix}
        </Box>

        <Box key="dig-summary-card" {...card} borderColor="promptBorder" flexDirection="column" gap="xs">
          {meter('parts-meter', S.partsFound, S.of(owned, PARTS.length), owned, PARTS.length, 'success')}
          {owned === 0 ? <Text key="dig-hint" size="footnote" color="subtle">{S.hint}</Text> : null}
          {ready.length > 0 ? (
            <Box key="dig-ready-row" flexDirection="row" flexWrap="wrap" justifyContent="space-between" alignItems="center" columnGap={1} rowGap="xs">
              <Text size="footnote" color="success" weight="medium">{S.readyCount(ready.length)}</Text>
              <Button key={`assemble-${ready[0]!.id}`} variant="primary" label={`${S.assemble}: ${S.creature(ready[0]!)}`} onPress={() => d.assemble(ready[0]!.id)} />
            </Box>
          ) : null}
        </Box>
      </Box>
    )
  }

  // =========================================================================
  // TAB 3: GEAR (Tool Upgrades, Tiered Biome Sites, Museum Floor Expansion)
  // =========================================================================
  if (activeTab === 'gear') {
    const upperFloor = MUSEUM_FLOORS[1]!
    const hasUpper = econ.floors >= MUSEUM_FLOORS.length
    const canUnlockUpper = econ.coins >= upperFloor.unlockCost

    const toolCard = (tool: ToolId) => {
      const level = econ[tool]
      const tier = toolTierOf(tool, level)
      const nextTier = nextToolUpgrade(econ, tool)
      const isEquipped = econ.tool === tool
      const canAfford = Boolean(nextTier && econ.coins >= nextTier.cost)
      return (
        <Box key={`gear-tool-${tool}`} {...card} borderColor={isEquipped ? 'text' : 'promptBorder'} flexGrow={1} width={isWide ? 0 : undefined} flexDirection="column" gap="xs">
          <Box flexDirection="row" justifyContent="space-between" alignItems="center" columnGap={1}>
            <Box flexDirection="row" alignItems="center" columnGap={0.5} minWidth={0} flexShrink={1}>
              {svg ? (
                <ui.Svg key={`gear-svg-${tool}`} source={memoToolSvg(tool, level)} alt={S.toolAlt(S.toolName(tier), level)} width={24} height={24} />
              ) : null}
              <Text weight="semibold" wrap="truncate-end">{S.toolName(tier)}</Text>
            </Box>
            <Text size="footnote" color="subtle" tabular>{S.levelOf(level, MAX_TOOL_LEVEL)}</Text>
          </Box>
          <Text size="footnote" color="subtle">
            {S.toolStats(S.patternName(tier.pattern.length), tier.softPower, tier.rockPower)}
          </Text>
          {bar(`gear-lv-${tool}`, level, MAX_TOOL_LEVEL, 'suggestion')}
          <Box key={`gear-act-${tool}`} flexDirection="row" flexWrap="wrap" alignItems="center" columnGap={1} rowGap="xs">
            {isEquipped ? (
              statePill(S.equipped, 'suggestion')
            ) : (
              <Button key={`equip-${tool}`} variant="secondary" label={S.equip} onPress={() => d.selectTool(tool)} />
            )}
            {nextTier ? (
              <Button
                key={`upgrade-${tool}`}
                variant={canAfford ? 'primary' : 'secondary'}
                dimColor={!canAfford}
                label={S.upgradeTo(S.toolName(nextTier), nextTier.cost)}
                onPress={() => d.upgradeTool(tool)}
              />
            ) : (
              <Text size="footnote" color="subtle">{S.maxLevel}</Text>
            )}
          </Box>
        </Box>
      )
    }

    return (
      <Box flexDirection="column" gap="md">
        {header}
        <Box key="gear-tools-sec" flexDirection="column" gap="xs">
          <Text weight="semibold">{S.toolsHead}</Text>
          <Box flexDirection={isWide ? 'row' : 'column'} gap={isWide ? 1 : 'xs'}>
            {toolCard('shovel')}
            {toolCard('pickaxe')}
          </Box>
        </Box>

        <Box key="gear-sites-sec" flexDirection="column" gap="xs">
          <Box flexDirection="row" justifyContent="space-between" alignItems="center" columnGap={1}>
            <Text weight="semibold">{S.sitesHead}</Text>
            <Text size="footnote" color="subtle" tabular>{S.of(econ.unlockedSites.length, SITES.length)}</Text>
          </Box>
          {SITES.map(site => {
            const isUnlocked = econ.unlockedSites.includes(site.id)
            const isCurrent = econ.site === site.id
            const canAfford = econ.coins >= site.unlockCost
            const roster = site.creatures.map(id => S.creature(CREATURE_BY_ID.get(id)!)).join(' · ')
            return (
              <Box key={`site-${site.id}`} {...card} borderColor={isCurrent ? 'text' : 'promptBorder'} flexDirection="column" gap="xs">
                <Box flexDirection="row" flexWrap="wrap" justifyContent="space-between" alignItems="center" columnGap={1} rowGap="xs">
                  <Box flexDirection="column" flexShrink={1} minWidth={0}>
                    <Text weight="semibold" wrap="truncate-end">{S.siteName(site)}</Text>
                    <Text size="footnote" color="subtle">{S.siteMeta(site.tier, site.minDepth, site.maxDepth, site.coinScale)}</Text>
                  </Box>
                  {isCurrent ? (
                    statePill(S.activeSite, 'suggestion')
                  ) : isUnlocked ? (
                    <Button
                      key={`switch-site-${site.id}`}
                      variant="secondary"
                      label={S.travelSite}
                      onPress={() => {
                        d.switchSite(site.id)
                        void update($, tab, () => 'dig').then(redraw)
                      }}
                    />
                  ) : (
                    <Button
                      key={`unlock-site-${site.id}`}
                      variant={canAfford ? 'primary' : 'secondary'}
                      dimColor={!canAfford}
                      label={S.unlockCost(site.unlockCost)}
                      onPress={() => d.unlockSite(site.id)}
                    />
                  )}
                </Box>
                <Text size="footnote" color="subtle" wrap="truncate-end">{roster}</Text>
              </Box>
            )
          })}
        </Box>

        <Box key="gear-floor-sec" flexDirection="column" gap="xs">
          <Text weight="semibold">{S.expansionHead}</Text>
          <Box key="gear-floor-card" {...card} borderColor="promptBorder" flexDirection="row" flexWrap="wrap" justifyContent="space-between" alignItems="center" columnGap={1} rowGap="xs">
            <Box flexDirection="column" flexShrink={1} minWidth={0}>
              <Text weight="semibold">{S.floorName(upperFloor)}</Text>
              <Text size="footnote" color="subtle">{S.upperGalleryDesc(upperFloor.slots)}</Text>
            </Box>
            {hasUpper ? (
              statePill(S.unlocked, 'success')
            ) : (
              <Button
                key="gear-unlock-floor"
                variant={canUnlockUpper ? 'primary' : 'secondary'}
                dimColor={!canUnlockUpper}
                label={S.unlockCost(upperFloor.unlockCost)}
                onPress={d.unlockFloor}
              />
            )}
          </Box>
        </Box>
      </Box>
    )
  }

  // =========================================================================
  // TAB 2: MUSEUM (Two-Floor Gallery SVG, Pedestals, Storehouse, Collection)
  // =========================================================================
  const spec = new Map(PARTS.map(x => [x.id, specimenOf(x.id, counts[x.id])]))
  const museum = museumOf(counts)
  const floor = MUSEUM_FLOORS[activeFloor] ?? MUSEUM_FLOORS[0]!
  const floorLocked = activeFloor >= econ.floors
  const canUnlockFloor = econ.coins >= floor.unlockCost
  const floorPedestals = pedestalsOnFloor(econ, activeFloor)
  const mountedCount = floorPedestals.filter(x => x !== null).length
  const rate = museumRatePerHour(econ, counts, t)
  const pendingInc = pendingMuseumIncome(econ, counts, t, now)
  const openSlotLimit = unlockedSlots(econ.floors)
  const selSlot =
    !floorLocked && Number.isInteger(rawPedestal) && rawPedestal >= floor.offset && rawPedestal < floor.offset + floor.slots
      ? rawPedestal
      : -1
  const localSel = selSlot >= 0 ? selSlot - floor.offset : -1

  // Map mounted creature id -> 1-based global pedestal number.
  const mountedAtMap = new Map<string, number>()
  for (let i = 0; i < openSlotLimit; i++) {
    const cid = econ.pedestals[i]
    if (cid) mountedAtMap.set(cid, i + 1)
  }

  // Build grade and morph lookup maps for mounted creatures on the active floor.
  const floorGrades: Record<string, number> = {}
  const floorMorphs: Record<string, boolean> = {}
  for (const cid of floorPedestals) {
    if (!cid) continue
    floorGrades[cid] = Math.max(1, gradeOf(counts, cid))
    floorMorphs[cid] = museum.morphs.has(cid)
  }

  const digId = d.had ? '' : (CREATURES.find(c => d.f.id.startsWith(`${c.id}.`))?.id ?? '')
  const open = CREATURES.filter(c => !isCased(c))
  const ready = open.filter(isReady)
  const dig = open.filter(c => c.id === digId && !isReady(c))
  const going = open
    .filter(c => !isReady(c) && c.id !== digId && haveOf(c.id) > 0)
    .sort((a, b) => haveOf(b.id) / partsOf(b.id).length - haveOf(a.id) / partsOf(a.id).length || lastOf(b.id) - lastOf(a.id))
  const unfound = open.filter(c => c.id !== digId && haveOf(c.id) === 0)
  const cased = CREATURES.filter(isCased).sort((a, b) => gradeOf(counts, b.id) - gradeOf(counts, a.id) || t[b.id]! - t[a.id]!)
  const caseCap = 4
  const caseShown = caseOpen ? cased : cased.slice(0, caseCap)
  const list = [...ready, ...dig, ...going, ...(unfoundOpen ? unfound : [])]
  const shown = CREATURES.find(c => c.id === pick && (caseShown.includes(c) || list.includes(c)))
  const sel = pick === '-' ? undefined : (shown ?? ready[0] ?? dig[0] ?? going[0])
  const pressCreature = (id: string) => () => void update($, picked, () => (sel?.id === id ? '-' : id)).then(redraw)
  const storehouse = storehouseOf(econ, t)

  const assembleButton = (c: Creature) => (
    <Button key={`assemble-${c.id}`} variant="primary" label={S.assemble} onPress={() => d.assemble(c.id)} />
  )

  const creatureRow = (c: Creature, keyPrefix: string) => {
    const ps = partsOf(c.id)
    const inCase = isCased(c)
    const slotNum = mountedAtMap.get(c.id)
    const isSel = sel?.id === c.id
    const trail = inCase
      ? `${S.grade[gradeOf(counts, c.id)]!}${slotNum ? ` · ${S.mountedAt(slotNum)}` : ` · ${S.inStorehouse}`}`
      : `${haveOf(c.id)}/${ps.length} · ${S.rarity[c.rarity]}`
    return (
      <Box key={`${keyPrefix}-${c.id}`} flexDirection="row" justifyContent="space-between" alignItems="center" columnGap={1}>
        <Box minWidth={0} flexShrink={1}>
          <Button key={`pick-${c.id}`} plain onPress={pressCreature(c.id)}>
            <Text weight="semibold" wrap="truncate-end">{`${S.creature(c)} ${isSel ? '▾' : '▸'}`}</Text>
          </Button>
        </Box>
        <Box flexDirection="row" alignItems="center" columnGap={1} flexShrink={0}>
          {isReady(c) && !isSel ? assembleButton(c) : <Text size="footnote" color={inCase ? RARITY_COLOR[c.rarity] : 'subtle'} tabular>{trail}</Text>}
        </Box>
      </Box>
    )
  }

  const detailCard = (c: Creature) => {
    const ps = partsOf(c.id)
    const have = ps.filter(x => counts[x.id])
    const lack = ps.filter(x => !counts[x.id])
    const inCase = isCased(c)
    const grade = gradeOf(counts, c.id)
    const extras = have.filter(x => counts[x.id]!.count > grade)
    const note = lack.length
      ? S.missing(lack.map(x => S.partName(x)).join(', '))
      : !inCase
        ? S.allFound
        : grade >= TOP
          ? S.topGrade
          : extras.length
            ? S.extras(extras.map(x => `${S.partName(x)} ×${counts[x.id]!.count}`).join(', '))
            : S.nextGrade
    return (
      <Box key={`detail-${c.id}`} {...card} borderColor="text" flexDirection="column" gap="xs">
        <Box flexDirection="row" justifyContent="space-between" alignItems="center" columnGap={1}>
          <Text weight="semibold" wrap="truncate-end">{S.creature(c)}</Text>
          <Text size="footnote" color="subtle" tabular>{inCase ? S.assembledGrade(S.grade[grade]!) : S.partsOf(have.length, ps.length)}</Text>
        </Box>
        {inCase ? (
          svg ? (
            <ui.Svg key={`detail-svg-${c.id}`} source={memoArtSvg(assembledOf(c))} alt={S.assembledAlt(S.creature(c))} width={isRail ? 180 : 220} height={isRail ? 98 : 120} />
          ) : null
        ) : (
          <Box flexDirection={isWide ? 'row' : 'column'} columnGap={1} rowGap="xs" alignItems="flex-start">
            {svg ? (
              <ui.Svg key={`detail-svg-${c.id}`} source={memoWholeSvg(c, counts)} alt={S.partsAlt(S.creature(c), have.length, ps.length)} width={isRail ? 140 : 165} height={isRail ? 76 : 90} />
            ) : null}
            <Box flexDirection="row" flexWrap="wrap" columnGap={1} rowGap="xs" flexGrow={1} minWidth={0}>
              {ps.map(x => {
                const s = spec.get(x.id)
                const cond = s ? ` (${S.condition[s.best]}${s.isMorph ? ' ✦' : ''})` : ''
                return (
                  <Text key={x.id} size="footnote" color={s ? undefined : 'subtle'}>
                    {`${s ? '✓' : '○'} ${S.partName(x)}${cond}`}
                  </Text>
                )
              })}
            </Box>
          </Box>
        )}
        {inCase ? (
          <Text size="footnote" color="subtle">{S.museumLine(ps.filter(x => museum.pristine.has(x.id)).length, ps.length, museum.morphs.has(c.id))}</Text>
        ) : null}
        <Box flexDirection="row" flexWrap="wrap" justifyContent="space-between" alignItems="center" columnGap={2} rowGap="xs">
          <Text size="footnote" color={lack.length ? 'warning' : 'subtle'} wrap="truncate-end">{lack.length ? `● ${note}` : note}</Text>
          {isReady(c) ? assembleButton(c) : null}
        </Box>
      </Box>
    )
  }

  const setRow = (b: Biome) => {
    const done = isSetDone(t, b)
    const bonusOn = rate.activeSets.includes(b.id)
    return (
      <Box key={`set-${b.id}`} flexDirection="row" justifyContent="space-between" columnGap={1}>
        <Text wrap="truncate-end">{`${S.biome(b)}${bonusOn ? ' · +25%' : ''}`}</Text>
        <Text size="footnote" weight={done ? 'medium' : undefined} color={done ? undefined : 'subtle'} tabular>
          {done ? S.setComplete(S.grade[setGrade(counts, b)]!) : S.of(b.creatures.filter(id => t[id] !== undefined).length, b.creatures.length)}
        </Text>
      </Box>
    )
  }

  // Pedestal mounting / storehouse swap drawer when a pedestal slot is selected.
  const pedestalDrawer = (() => {
    if (selSlot < 0) return null
    const occupantId = econ.pedestals[selSlot] ?? null
    const occupant = occupantId ? CREATURE_BY_ID.get(occupantId) : undefined
    const otherMounted = econ.pedestals
      .slice(0, openSlotLimit)
      .map((cid, idx) => ({ cid, idx }))
      .filter((x): x is { cid: string; idx: number } => x.cid !== null && x.idx !== selSlot)
    return (
      <Box key={`pedestal-drawer-${selSlot}`} {...card} borderColor="text" flexDirection="column" gap="xs">
        <Box flexDirection="row" flexWrap="wrap" justifyContent="space-between" alignItems="center" columnGap={1} rowGap="xs">
          <Text weight="semibold">{S.pedestalTitle(selSlot + 1, occupant ? S.creature(occupant) : undefined)}</Text>
          {occupant ? (
            <Button key={`unmount-${selSlot}`} variant="secondary" label={S.unmount} onPress={() => d.unmount(selSlot)} />
          ) : null}
        </Box>
        {storehouse.length > 0 ? (
          <Box key="storehouse-actions" flexDirection="row" flexWrap="wrap" columnGap={1} rowGap="xs">
            {storehouse.map(cid => {
              const c = CREATURE_BY_ID.get(cid)
              if (!c) return null
              return (
                <Button
                  key={`mount-${selSlot}-${cid}`}
                  variant="primary"
                  label={occupant ? S.swapCreature(S.creature(c)) : S.mountCreature(S.creature(c))}
                  onPress={() => {
                    d.mount(selSlot, cid)
                    void update($, selectedPedestal, () => -1).then(redraw)
                  }}
                />
              )
            })}
          </Box>
        ) : null}
        {otherMounted.length > 0 ? (
          <Box key="swap-mounted-actions" flexDirection="row" flexWrap="wrap" columnGap={1} rowGap="xs">
            {otherMounted.map(({ cid, idx }) => {
              const c = CREATURE_BY_ID.get(cid)
              if (!c) return null
              return (
                <Button
                  key={`swap-${selSlot}-${cid}`}
                  variant="secondary"
                  label={`${S.swapCreature(S.creature(c))} (#${idx + 1})`}
                  onPress={() => {
                    d.mount(selSlot, cid)
                    void update($, selectedPedestal, () => -1).then(redraw)
                  }}
                />
              )
            })}
          </Box>
        ) : null}
        {storehouse.length === 0 && otherMounted.length === 0 && !occupant ? (
          <Text size="footnote" color="subtle">{S.storehouseEmpty}</Text>
        ) : null}
      </Box>
    )
  })()

  return (
    <Box flexDirection="column" gap="sm">
      {header}

      <Box key="museum-gallery-card" {...card} borderColor="promptBorder" flexDirection="column" gap="xs">
        <Box key="museum-floor-head" flexDirection="row" flexWrap="wrap" justifyContent="space-between" alignItems="center" columnGap={1} rowGap="xs">
          <Box key="floor-tabs" flexDirection="row" columnGap={1}>
            {MUSEUM_FLOORS.map(fl => {
              const locked = fl.index >= econ.floors
              const active = fl.index === activeFloor
              return (
                <Button
                  key={`floor-${fl.index}`}
                  variant="secondary"
                  dimColor={!active}
                  label={`${active ? '● ' : '○ '}${S.floorTab(S.floorName(fl), fl.slots, locked)}`}
                  onPress={setFloor(fl.index)}
                />
              )
            })}
          </Box>
          <Box key="museum-rate" flexDirection="row" columnGap={1} alignItems="center">
            <Text size="footnote" color="subtle" tabular>{S.ratePerHour(rate.total)}</Text>
            {rate.activeSets.length > 0 ? <Text size="footnote" color="success" tabular>{S.setBonusActive(rate.activeSets.length)}</Text> : null}
          </Box>
        </Box>

        {svg ? (
          <ui.Svg
            key="museum-floor-svg"
            source={memoMuseumFloorSvg(activeFloor, floorPedestals, {
              grades: floorGrades,
              morphs: floorMorphs,
              selectedSlot: localSel >= 0 ? localSel : undefined,
              activeSets: rate.activeSets,
              locked: floorLocked,
            })}
            alt={S.museumFloorAlt(S.floorName(floor), mountedCount, floor.slots, floorLocked)}
            width={isRail ? 216 : isWide ? 432 : 324}
            height={isRail ? 124 : isWide ? 248 : 186}
          />
        ) : null}

        {floorLocked ? (
          <Box key="floor-locked-row" flexDirection="row" flexWrap="wrap" justifyContent="space-between" alignItems="center" columnGap={1} rowGap="xs">
            <Text size="footnote" color="subtle">{S.upperGalleryDesc(floor.slots)}</Text>
            <Button
              key="unlock-floor"
              variant={canUnlockFloor ? 'primary' : 'secondary'}
              dimColor={!canUnlockFloor}
              label={S.unlockFloor(floor.unlockCost)}
              onPress={d.unlockFloor}
            />
          </Box>
        ) : (
          <Box key="pedestal-strip" flexDirection="row" flexWrap="wrap" columnGap={1} rowGap="xs">
            {floorPedestals.map((cid, localIdx) => {
              const globalSlot = floor.offset + localIdx
              const c = cid ? CREATURE_BY_ID.get(cid) : undefined
              const isSelected = selSlot === globalSlot
              const lbl = `${isSelected ? '● ' : ''}${S.pedestalSlot(globalSlot + 1, c ? S.creature(c) : undefined)}`
              return (
                <Button
                  key={`pedestal-${globalSlot}`}
                  variant="secondary"
                  dimColor={!cid && !isSelected}
                  label={lbl}
                  onPress={togglePedestal(globalSlot)}
                />
              )
            })}
          </Box>
        )}

        {pedestalDrawer}

        <Box key="income-row" flexDirection="row" flexWrap="wrap" justifyContent="space-between" alignItems="center" columnGap={1} rowGap="xs">
          <Text size="footnote" color="subtle" tabular>
            {rate.total > 0 ? S.pendingIncome(pendingInc.coins) : S.mountHint}
          </Text>
          {pendingInc.coins > 0 ? (
            <Button key="collect-income" variant="primary" label={S.collectCoins(pendingInc.coins)} onPress={d.collectIncome} />
          ) : null}
        </Box>
      </Box>

      {cased.length > 0 ? (
        <Box key="museum-case-sec" {...card} borderColor="promptBorder" flexDirection="column" gap="xs">
          <Box flexDirection="row" justifyContent="space-between" columnGap={1}>
            <Text weight="semibold">{S.case}</Text>
            <Text size="footnote" color="subtle" tabular>{S.of(cased.length, CREATURES.length)}</Text>
          </Box>
          {caseShown.map(c => (
            <Box key={`case-item-${c.id}`} flexDirection="column" gap="xs">
              {creatureRow(c, 'case')}
              {sel?.id === c.id ? detailCard(c) : null}
            </Box>
          ))}
          {cased.length > caseCap
            ? textAction('case-more', caseOpen ? S.showFewer : S.showAll(cased.length), () => void update($, isCaseOpen, x => !x).then(redraw))
            : null}
        </Box>
      ) : null}

      {cased.length > 0 ? (
        <Box key="museum-sets-sec" {...card} borderColor="promptBorder" flexDirection="column" gap="xs">
          <Box flexDirection="row" justifyContent="space-between" columnGap={1}>
            <Text weight="semibold">{S.sets}</Text>
            <Text size="footnote" color="subtle" tabular>{S.of(BIOMES.filter(b => isSetDone(t, b)).length, BIOMES.length)}</Text>
          </Box>
          {BIOMES.map(setRow)}
          {meter('museum-meter', S.museum, S.of(museumFilled(museum), MUSEUM_SLOTS), museumFilled(museum), MUSEUM_SLOTS, 'merged')}
        </Box>
      ) : null}

      {open.length > 0 ? (
        <Box key="museum-open-sec" {...card} borderColor="promptBorder" flexDirection="column" gap="xs">
          <Box flexDirection="row" justifyContent="space-between" columnGap={1}>
            <Text weight="semibold">{S.inProgress}</Text>
            {ready.length > 1 ? <Text size="footnote" color="subtle">{S.readyCount(ready.length)}</Text> : null}
          </Box>
          {list.map(c => (
            <Box key={`open-item-${c.id}`} flexDirection="column" gap="xs">
              {creatureRow(c, 'open')}
              {sel?.id === c.id ? detailCard(c) : null}
            </Box>
          ))}
          {unfound.length > 0 ? (
            <Box key="unfound-wrap" flexDirection="column">
              {textAction('unfound', unfoundOpen ? S.hideNotFound : S.notFound(unfound.length), () => void update($, isUnfoundOpen, x => !x).then(redraw))}
              {unfoundOpen ? null : <Text size="footnote" color="subtle" wrap="truncate-end">{unfound.map(c => S.creature(c)).join(' · ')}</Text>}
            </Box>
          ) : null}
        </Box>
      ) : (
        <Text size="footnote" color="subtle">{S.allCased}</Text>
      )}
    </Box>
  )
}
