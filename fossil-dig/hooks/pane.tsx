// The collection pane: the trophy case, the creatures in progress, and the detail of the one pressed.
//
// Width: the tier comes from the pane's placement and `bodyColumns`. In the session panel's rail, in a pane under 48
// columns and in the terminal it is one column of compact rows; in a dock pane it is cards, 2 a row under 70 columns,
// 3 under 110 and 4 from there. The rows are built here, not left to wrap, so the detail opens right under the row of
// the creature pressed.
// Order: the creatures ready to assemble, then the one being dug, then by the share of parts found (the newest find
// breaks a tie), and the ones not found yet folded into one row. The case: highest grade first, then the newest
// assembled, folded past two rows.
import { atom, read, update } from 'claude-code'
import type { EngineInterface } from 'claude-code'

import type { Collection, Rarity, Trophies, View } from '../types'
import { assembledOf, BIOMES, CREATURES, PARTS, PARTS_BY_CREATURE } from './catalog'
import type { Biome, Creature, Fossil, Part } from './catalog'
import { gradeOf, isSetDone, setGrade } from './dig'
import type { EN } from './register'
import { artSvg, slotSvg, wholeSvg } from './scene'
import { MUSEUM_SLOTS, museumFilled, museumOf, specimenOf } from './variants'

/** Memoized static SVGs so re-renders reuse identical pixel markup instead of rebuilding every chip and card. */
const SLOT_SVG = slotSvg()
const ART_SVG_CACHE = new Map<string, string>()
const WHOLE_SVG_CACHE = new Map<string, string>()
const WHOLE_CACHE_MAX = 128

function memoArtSvg(fossil: Fossil, chip = false, isMorph = false): string {
  const key = `${fossil.id}|${chip ? 1 : 0}|${chip && isMorph ? 1 : 0}`
  let cached = ART_SVG_CACHE.get(key)
  if (cached === undefined) {
    cached = artSvg(fossil, chip, isMorph)
    ART_SVG_CACHE.set(key, cached)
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

const picked = atom({ plugin: 'fossil-dig', key: 'picked' } as const, '')
const isCaseOpen = atom({ plugin: 'fossil-dig', key: 'isCaseOpen' } as const, false)
const isUnfoundOpen = atom({ plugin: 'fossil-dig', key: 'isUnfoundOpen' } as const, false)

export type PaneData = {
  S: typeof EN
  v: View
  t: Trophies
  /** The find this session made, which ends its digging. */
  had?: Fossil
  /** What is buried now. */
  f: Fossil
  /** How much of it is uncovered, in whole percent. */
  pct: number
  assemble: (id: string) => void
}

export async function drawPane($: EngineInterface, e: { surface: string | null; props: { bodyColumns?: number; placement?: string } }, d: PaneData) {
  const ui = $.ui.resolve(e as never) as any
  const { Box, Text, Button, Progress } = ui
  const { S, v, t } = d
  const [pick, caseOpen, unfoundOpen] = await Promise.all([read($, picked), read($, isCaseOpen), read($, isUnfoundOpen)])
  const term = e.surface === 'terminal'
  const svg = !term && 'Svg' in ui
  const cols = e.props.bodyColumns ?? 40
  const isRail = term || e.props.placement === 'rail' || cols < 48
  const per = isRail ? 1 : cols >= 110 ? 4 : cols >= 70 ? 3 : 2
  const casePer = isRail ? 2 : per
  const counts: Collection = v.parts
  const owned = Object.keys(counts).length
  // The best condition and the morph of every part owned, worked out from the counts, never stored.
  const spec = new Map(PARTS.map(x => [x.id, specimenOf(x.id, counts[x.id])]))
  const museum = museumOf(counts)
  const partsOf = (id: string): readonly Part[] => PARTS_BY_CREATURE[id] ?? []
  const haveBy = new Map<string, number>()
  const lastBy = new Map<string, number>()
  for (const c of CREATURES) {
    const ps = partsOf(c.id)
    let have = 0
    let last = -1
    for (const p of ps) {
      const e = counts[p.id]
      if (e) {
        have++
        if (e.firstFoundAt > last) last = e.firstFoundAt
      }
    }
    haveBy.set(c.id, have)
    lastBy.set(c.id, last)
  }
  const haveOf = (id: string) => haveBy.get(id) ?? 0
  const lastOf = (id: string) => lastBy.get(id) ?? -1
  const digId = d.had ? '' : (CREATURES.find(c => d.f.id.startsWith(`${c.id}.`))?.id ?? '')
  const isCased = (c: Creature) => t[c.id] !== undefined
  const isReady = (c: Creature) => !isCased(c) && haveOf(c.id) === partsOf(c.id).length
  const open = CREATURES.filter(c => !isCased(c))
  const ready = open.filter(isReady)
  const dig = open.filter(c => c.id === digId && !isReady(c))
  const going = open
    .filter(c => !isReady(c) && c.id !== digId && haveOf(c.id) > 0)
    .sort((a, b) => haveOf(b.id) / partsOf(b.id).length - haveOf(a.id) / partsOf(a.id).length || lastOf(b.id) - lastOf(a.id))
  const unfound = open.filter(c => c.id !== digId && haveOf(c.id) === 0)
  const cased = CREATURES.filter(isCased).sort((a, b) => gradeOf(counts, b.id) - gradeOf(counts, a.id) || t[b.id]! - t[a.id]!)
  const caseShown = caseOpen ? cased : cased.slice(0, casePer * 2)
  const list = [...ready, ...dig, ...going, ...(unfoundOpen ? unfound : [])]
  // The pane's own choice, until a press or when the one pressed is folded away: what can be assembled, else what is
  // being dug, else the nearest to done.
  const shown = CREATURES.find(c => c.id === pick && (caseShown.includes(c) || list.includes(c)))
  const sel = pick === '-' ? undefined : (shown ?? ready[0] ?? dig[0] ?? going[0])
  const redraw = () => $.ui.invalidate('ui.render')
  const press = (id: string) => () => void update($, picked, () => (sel?.id === id ? '-' : id)).then(redraw)
  const card = { borderStyle: 'round', paddingX: 1, paddingY: term ? 0 : 0.5 } as const

  const pill = (text: string, color: string) => (
    <Box flexShrink={0}>
      <Text size="footnote" weight="medium" color={color}>{`● ${text}`}</Text>
    </Box>
  )
  // A creature's name presses open its detail; ▾ marks the one open, so the state is in the text, not only the border.
  const name = (c: Creature) => (
    <Box minWidth={0} flexShrink={1}>
      <Button key={`pick-${c.id}`} plain onPress={press(c.id)}>
        <Text weight="semibold" wrap="truncate-end">{`${S.creature(c)} ${sel?.id === c.id ? '▾' : '▸'}`}</Text>
      </Button>
    </Box>
  )
  const assembleButton = (c: Creature) => <Button key={`assemble-${c.id}`} variant="primary" label={S.assemble} onPress={() => d.assemble(c.id)} />
  // Assemble shows once: in the detail when it is open, else on the card.
  const state = (c: Creature) => (c.id === digId ? pill(S.digPill, 'suggestion') : isReady(c) && sel?.id !== c.id ? assembleButton(c) : null)
  const marks = (c: Creature) => partsOf(c.id).map(x => (counts[x.id] ? '■' : '□')).join('')
  // A part owned is drawn in amber when one of its copies is the morph.
  const partSvg = (x: Part, width: number, height: number) => {
    const s = spec.get(x.id)
    return s ? (
      <ui.Svg key={x.id} source={memoArtSvg(x, true, s.isMorph)} alt={s.isMorph ? `${S.name(x)}, ${S.morph}` : S.name(x)} width={width} height={height} />
    ) : (
      <ui.Svg key={x.id} source={SLOT_SVG} alt={S.missingAlt(S.partName(x))} width={width} height={height} />
    )
  }

  const tile = (c: Creature) => {
    const ps = partsOf(c.id)
    if (isRail)
      return (
        <Box key={c.id} flexDirection="column" paddingY={term ? 0 : 0.3}>
          <Box flexDirection="row" justifyContent="space-between" alignItems="center" columnGap={1}>
            {name(c)}
            {state(c) ?? <Text size="footnote" color="subtle" tabular>{`${haveOf(c.id)}/${ps.length}`}</Text>}
          </Box>
          <Text size="footnote" color={RARITY_COLOR[c.rarity]}>{`${marks(c)}  ${S.rarity[c.rarity]}`}</Text>
        </Box>
      )
    return (
      <Box key={c.id} {...card} borderColor={sel?.id === c.id ? 'text' : 'promptBorder'} flexGrow={1} width={0} flexDirection="column" gap="xs">
        <Box flexDirection="row" justifyContent="space-between" alignItems="center" columnGap={1}>
          {name(c)}
          {pill(S.rarity[c.rarity], RARITY_COLOR[c.rarity])}
        </Box>
        <Box flexDirection="row" justifyContent="space-between" alignItems="center" columnGap={1}>
          <Text size="footnote" color="subtle" tabular>{`${haveOf(c.id)}/${ps.length}`}</Text>
          {state(c)}
        </Box>
        {svg ? (
          <Box flexDirection="row" flexWrap="wrap" columnGap={0.3} rowGap={0.3}>
            {ps.map(x => partSvg(x, 36, 20))}
          </Box>
        ) : null}
      </Box>
    )
  }

  // A creature in the case, drawn assembled; its border in its rarity's color.
  const trophy = (c: Creature) => {
    const whole = assembledOf(c)
    return (
      <Box key={`case-${c.id}`} {...card} borderColor={sel?.id === c.id ? 'text' : c.rarity === 'common' ? 'promptBorder' : RARITY_COLOR[c.rarity]} flexGrow={1} width={0} flexDirection="column" alignItems="center" gap="xs">
        <Box flexDirection={isRail ? 'column' : 'row'} justifyContent="space-between" alignItems={isRail ? 'flex-start' : 'center'} columnGap={1} width="100%">
          {name(c)}
          {pill(S.grade[gradeOf(counts, c.id)]!, RARITY_COLOR[c.rarity])}
        </Box>
        {svg ? <ui.Svg source={memoArtSvg(whole)} alt={S.assembledAlt(S.creature(c))} width={isRail ? 110 : 180} height={isRail ? 60 : 98} /> : null}
      </Box>
    )
  }

  const detail = (c: Creature) => {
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
      <Box key={`detail-${c.id}`} {...card} borderColor="text" flexDirection="column" gap="sm">
        <Box flexDirection="row" justifyContent="space-between" alignItems="center" columnGap={1}>
          <Text weight="semibold" wrap="truncate-end">{S.creature(c)}</Text>
          <Text size="footnote" color="subtle" tabular>{inCase ? S.assembledGrade(S.grade[grade]!) : S.partsOf(have.length, ps.length)}</Text>
        </Box>
        {inCase ? (
          svg ? <ui.Svg source={memoArtSvg(assembledOf(c))} alt={S.assembledAlt(S.creature(c))} width={isRail ? 220 : 300} height={isRail ? 120 : 164} /> : null
        ) : (
          <Box flexDirection="row" columnGap={1} alignItems="flex-start">
            <Box flexDirection="row" flexWrap="wrap" columnGap={term ? 1 : 0.6} rowGap="xs" flexGrow={1} width={0}>
              {ps.map(x => (
                <Box key={x.id} flexDirection="column" alignItems="center">
                  {svg ? partSvg(x, isRail ? 48 : 64, isRail ? 26 : 35) : null}
                  <Text size="footnote" color={counts[x.id] ? undefined : 'subtle'}>{`${counts[x.id] ? '✓' : '○'} ${S.partName(x)}`}</Text>
                  {spec.get(x.id) ? <Text size="footnote" color="subtle">{`${S.condition[spec.get(x.id)!.best]}${spec.get(x.id)!.isMorph ? ' ✦' : ''}`}</Text> : null}
                </Box>
              ))}
            </Box>
            {svg && !isRail ? (
              <ui.Svg source={memoWholeSvg(c, counts)} alt={S.partsAlt(S.creature(c), have.length, ps.length)} width={110} height={60} />
            ) : null}
          </Box>
        )}
        {inCase ? <Text size="footnote" color="subtle">{S.museumLine(ps.filter(x => museum.pristine.has(x.id)).length, ps.length, museum.morphs.has(c.id))}</Text> : null}
        <Box flexDirection="row" flexWrap="wrap" justifyContent="space-between" alignItems="center" columnGap={2} rowGap="sm">
          <Text size="footnote" color={lack.length ? 'warning' : 'subtle'} wrap="truncate-end">{lack.length ? `● ${note}` : note}</Text>
          {isReady(c) ? assembleButton(c) : null}
        </Box>
      </Box>
    )
  }

  // Lays `items` in rows of `n`, padding a short last row so the cards keep their width, and opens the detail right
  // under the row that holds the creature pressed.
  const rows = (items: Creature[], n: number, draw: (c: Creature) => unknown, key: string) => {
    const out: unknown[] = []
    for (let i = 0; i < items.length; i += n) {
      const row = items.slice(i, i + n)
      out.push(
        n === 1 ? (
          draw(row[0]!)
        ) : (
          <Box key={`${key}-${i}`} flexDirection="row" columnGap={1}>
            {row.map(draw)}
            {Array.from({ length: n - row.length }, (_, k) => <Box key={`${key}-pad-${i}-${k}`} flexGrow={1} width={0} />)}
          </Box>
        ),
      )
      if (sel && row.includes(sel)) out.push(detail(sel))
    }
    return out
  }

  const stat = (key: string, child: unknown) => (
    <Box key={key} {...card} borderColor="promptBorder" flexGrow={1} width={isRail ? undefined : 0} flexDirection="column">
      {child}
    </Box>
  )
  // A set is every creature of a biome in the case: its count while open, its lowest grade once complete.
  const setRow = (b: Biome) => {
    const done = isSetDone(t, b)
    return (
      <Box key={`set-${b.id}`} flexDirection="row" justifyContent="space-between" columnGap={1}>
        <Text wrap="truncate-end">{S.biome(b)}</Text>
        <Text size="footnote" weight={done ? 'medium' : undefined} color={done ? undefined : 'subtle'} tabular>
          {done ? S.setComplete(S.grade[setGrade(counts, b)]!) : S.of(b.creatures.filter(id => t[id] !== undefined).length, b.creatures.length)}
        </Text>
      </Box>
    )
  }
  const textAction = (key: string, label: string, onPress: () => void) => (
    <Box key={`${key}-row`} flexDirection="row">
      <Button key={key} plain dimColor hover={{ underline: true }} label={label} onPress={onPress} />
    </Box>
  )
  return (
    <Box flexDirection="column" gap="md">
      <Box flexDirection={isRail ? 'column' : 'row'} gap={isRail ? 'xs' : 1}>
        {stat('found', <Progress label={S.partsFound} value={owned} max={PARTS.length} valueText={S.of(owned, PARTS.length)} />)}
        {stat('dig', d.had ? <Text size="footnote" color="subtle">{S.done(S.name(d.had))}</Text> : <Progress label={S.digLabel(S.size[d.f.size])} value={d.pct} max={100} valueText={`${d.pct}%`} color="merged" />)}
      </Box>
      {owned === 0 ? <Text size="footnote" color="subtle">{S.hint}</Text> : null}
      {cased.length ? (
        <Box flexDirection="column" gap="xs">
          <Box flexDirection="row" justifyContent="space-between" columnGap={1}>
            <Text weight="semibold">{S.case}</Text>
            <Text size="footnote" color="subtle" tabular>{S.of(cased.length, CREATURES.length)}</Text>
          </Box>
          <Box flexDirection="column" gap="sm">{rows(caseShown, casePer, trophy, 'case')}</Box>
          {cased.length > casePer * 2 ? textAction('case-more', caseOpen ? S.showFewer : S.showAll(cased.length), () => void update($, isCaseOpen, x => !x).then(redraw)) : null}
        </Box>
      ) : null}
      {cased.length ? (
        <Box flexDirection="column" gap="xs">
          <Box flexDirection="row" justifyContent="space-between" columnGap={1}>
            <Text weight="semibold">{S.sets}</Text>
            <Text size="footnote" color="subtle" tabular>{S.of(BIOMES.filter(b => isSetDone(t, b)).length, BIOMES.length)}</Text>
          </Box>
          {BIOMES.map(setRow)}
          <Box {...card} borderColor="promptBorder" flexDirection="column">
            <Progress label={S.museum} value={museumFilled(museum)} max={MUSEUM_SLOTS} valueText={S.of(museumFilled(museum), MUSEUM_SLOTS)} />
          </Box>
        </Box>
      ) : null}
      {open.length ? (
        <Box flexDirection="column" gap="xs">
          <Box flexDirection="row" justifyContent="space-between" columnGap={1}>
            <Text weight="semibold">{S.inProgress}</Text>
            {ready.length > 1 ? <Text size="footnote" color="subtle">{S.readyCount(ready.length)}</Text> : null}
          </Box>
          <Box flexDirection="column" gap={isRail ? 0 : 'sm'}>{rows(list, per, tile, 'open')}</Box>
          {unfound.length ? (
            <Box flexDirection="column">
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
