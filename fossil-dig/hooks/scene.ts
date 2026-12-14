// Top-down pixel-art museum courtyard, field camp, active excavation trench, composite 6x5 dig-grid SVG,
// composite two-floor museum gallery SVG, and collection cards/chips. Every color lives in PALETTE (night + moonlit).
import type { DigGrid, SiteId, ToolId } from '../types'
import { PROP_INKS, propSpriteFor, spriteFor, SPRITES } from './art'
import type { PropInkLetter } from './art'
import { MUSEUM_FLOORS, PARTS_BY_CREATURE, ROCK_LAYER, siteForCreature, toolTierOf } from './catalog'
import type { Creature, Fossil } from './catalog'
import { cellCoords, cellIndex, GRID_COLS, GRID_ROWS, isGridComplete, LAYERS } from './dig'
import { Canvas, FRAME, paint, seq } from './pixel'

/** Night first, and a moonlit daylight variant the backdrop takes in the app's light mode. */
export const PALETTE = {
  night: {
    sky: '#15141b',
    far: '#211f28',
    mid: '#2a2832',
    near: '#34313d',
    pit: '#0b0a0f',
    bone: '#e8e2d4',
    amber: '#c98a2b',
    grain: '#8d8798',
    stone: '#4e495e',
    moss: '#3f5c4e',
    carpet: '#6b3847',
  },
  moonlit: {
    sky: '#e6e2ec',
    far: '#d2ccd9',
    mid: '#b8b0c2',
    near: '#968ca3',
    pit: '#2c2735',
    bone: '#fbf7ee',
    amber: '#c98a2b',
    grain: '#7c7486',
    stone: '#837a91',
    moss: '#567867',
    carpet: '#8c4b5c',
  },
} as const

type Palette = (typeof PALETTE)['night'] | (typeof PALETTE)['moonlit']

/** Minimal 8-tone pixel CSS for compact collection chips/cards (`artSvg`, `wholeSvg`). */
const basePixelCss = (p: Palette): string =>
  `.qs{fill:${p.sky}}.qf{fill:${p.far}}.qm{fill:${p.mid}}.qn{fill:${p.near}}.qg{fill:${p.grain}}.qmo{fill:${p.bone}}.qp{fill:${p.pit}}.qa{fill:${p.amber}}` +
  `.qbo{fill:${p.pit}}.qbh{fill:${PALETTE.moonlit.bone}}.qbm{fill:${PALETTE.night.bone}}.qbs{fill:${PALETTE.night.grain}}.qbk{fill:${p.pit}}`

/** Full 11-tone pixel CSS adding museum masonry (`qst`), courtyard moss (`qms`), and gallery runner (`qcp`). */
const pixelCss = (p: Palette): string => `${basePixelCss(p)}.qst{fill:${p.stone}}.qms{fill:${p.moss}}.qcp{fill:${p.carpet}}`

const STYLE = `<style>${pixelCss(PALETTE.night)}@media (prefers-color-scheme: light){${pixelCss(PALETTE.moonlit)}}</style>`

/**
 * Styles for compact pixel collection chips, cards, and trophy plaques: anchored on night sand so dark outlines,
 * bone highlights, and amber morph accents read identically in light and dark modes.
 */
const CARD_STYLE =
  `<style>${basePixelCss(PALETTE.night)}.g{opacity:.18}` +
  `.mo .qbh{fill:${PALETTE.night.amber}}.mo .qbm{fill:${PALETTE.night.amber};fill-opacity:.8}.mo .qbs{fill:${PALETTE.night.amber};fill-opacity:.5}</style>`

/** Styles for composite pane boards (`digGridSvg`, `museumFloorSvg`, `toolSvg`) using the full architectural palette. */
const BOARD_STYLE = `<style>${pixelCss(PALETTE.night)}</style>`

/** Paints a validated prop/tool/visitor sprite onto `canvas` with top-left at `(x, y)`. */
function paintProp(canvas: Canvas, sprite: readonly string[], x: number, y: number): void {
  sprite.forEach((row, dy) =>
    [...row].forEach((ch, dx) => {
      if (ch !== '.') canvas.set(x + dx, y + dy, PROP_INKS[ch as PropInkLetter])
    }),
  )
}

/** Optional live expedition/museum state mirrored into the Desktop top-down backdrop. */
export type BackdropState = {
  site?: SiteId
  grid?: DigGrid
  pedestals?: readonly (string | null)[]
  floors?: number
  tool?: ToolId
}

/**
 * Continuous top-down museum courtyard and field-camp staging ground (`400x250`, `xMidYMid slice`):
 * architectural stone pavers fill every viewport shape quietly under the chat column, while the left-center field
 * camp (planter pockets, stone benches, survey canopy, crates) sits at `x 84..122` — clear of the 288 px left sidebar
 * (`x < 72`) and clear of the centered chat column (`x 140..332`).
 */
const COURTYARD_GROUND = (() => {
  const camp = new Canvas()
  const rng = seq(17)

  // Compact SVG rects for the two manicured courtyard planter beds + field survey canopy in the left-center gutter.
  let shapes = ''
  for (const [bx, by] of [[86, 40], [86, 178]] as const) {
    shapes +=
      `<rect class="qp" fill-opacity=".42" x="${bx - 1}" y="${by + 2}" width="32" height="24"/>` +
      `<rect class="qm" x="${bx}" y="${by}" width="32" height="24"/>` +
      `<rect class="qg" fill-opacity=".45" x="${bx}" y="${by}" width="32" height="1"/>` +
      `<rect class="qg" fill-opacity=".35" x="${bx + 31}" y="${by}" width="1" height="24"/>` +
      `<rect class="qms" fill-opacity=".82" x="${bx + 3}" y="${by + 3}" width="26" height="18"/>` +
      `<rect class="qn" x="${bx + 9}" y="${by + 10}" width="14" height="3"/>` +
      `<rect class="qg" fill-opacity=".6" x="${bx + 9}" y="${by + 10}" width="14" height="1"/>` +
      `<rect class="qp" fill-opacity=".45" x="${bx + 8}" y="${by + 13}" width="14" height="1"/>`
    for (let dy = 4; dy < 20; dy += 3) {
      for (let dx = 4; dx < 28; dx += 4) {
        if (dy >= 9 && dy <= 14 && dx >= 8 && dx <= 23) continue
        camp.set(bx + dx + (dy % 2), by + dy, 'ms')
      }
    }
  }

  // Top-down field survey canvas tent (`x 88..118, y 102..136`) + wooden specimen crates below.
  shapes +=
    '<rect class="qp" fill-opacity=".45" x="86" y="105" width="30" height="34"/>' +
    '<rect class="qn" x="88" y="102" width="15" height="34"/>' +
    '<rect class="qst" x="103" y="102" width="15" height="34"/>' +
    '<rect class="qg" fill-opacity=".75" x="102" y="102" width="2" height="34"/>' +
    '<rect class="qa" fill-opacity=".8" x="86" y="101" width="1" height="1"/>' +
    '<rect class="qa" fill-opacity=".8" x="119" y="101" width="1" height="1"/>' +
    '<rect class="qa" fill-opacity=".8" x="86" y="136" width="1" height="1"/>' +
    '<rect class="qa" fill-opacity=".8" x="119" y="136" width="1" height="1"/>'
  paintProp(camp, propSpriteFor('icon:crate'), 90, 141)
  paintProp(camp, propSpriteFor('icon:crate'), 105, 141)

  // Sparse weathered pebbles and moss tufts across the quiet courtyard pavers.
  for (let i = 0; i < 40; i++) {
    const x = 16 + Math.floor(rng() * 304)
    const y = 12 + Math.floor(rng() * 226)
    camp.set(x, y, rng() < 0.35 ? 'ms@.4' : 'n@.38')
  }

  return (
    `<svg width="100%" height="100%" viewBox="0 0 ${FRAME.w} ${FRAME.h}" preserveAspectRatio="xMidYMid slice" shape-rendering="crispEdges">` +
    '<defs><pattern id="fd-paver" width="24" height="16" patternUnits="userSpaceOnUse">' +
    '<rect class="qf" fill-opacity=".42" width="24" height="1"/><rect class="qf" fill-opacity=".35" width="1" height="8"/>' +
    '<rect class="qf" fill-opacity=".42" y="8" width="24" height="1"/><rect class="qf" fill-opacity=".35" x="12" y="8" width="1" height="8"/>' +
    '</pattern><pattern id="fd-checker" width="8" height="8" patternUnits="userSpaceOnUse">' +
    '<rect class="qm" width="8" height="8"/><rect class="qn" width="4" height="4"/><rect class="qn" x="4" y="4" width="4" height="4"/>' +
    '</pattern></defs>' +
    `<rect class="qs" width="${FRAME.w}" height="${FRAME.h}"/>` +
    `<rect fill="url(#fd-paver)" width="${FRAME.w}" height="${FRAME.h}"/>` +
    `<g id="fd-camp">${shapes}${camp.svg('q')}</g></svg>`
  )
})()

/** Miniature exhibit sprite id for a creature id mounted in the backdrop museum wing. */
function miniForCreature(creatureId: string | null): string | undefined {
  if (!creatureId) return undefined
  const site = siteForCreature(creatureId)?.id
  if (site === 'sea') return 'mini:sea'
  if (site === 'sky') return 'mini:sky'
  if (site === 'land') return 'mini:land'
  return 'mini:relic'
}

/**
 * Right-margin top-down museum wing (`x 338..396, y 14..148`): strictly >= 338 so it clears the 288 px left sidebar,
 * the centered 900 px chat column across 16:10 / 4:3 / 21:9, and the shifted chat column when the sidebar is open.
 */
function museumWingSvg(pedestals: readonly (string | null)[] | undefined, floors: number, found: boolean): string {
  const mx0 = 340
  const my0 = 20
  const mw = 56
  const mh = 92
  const mx1 = mx0 + mw
  const my1 = my0 + mh
  const detail = new Canvas()

  let out =
    // Drop shadow falling down-left (matching upper-right light direction of all 85 fossil sprites), staying >= x 338.
    `<rect class="qp" fill-opacity=".45" x="${mx0 - 2}" y="${my0 + 2}" width="${mw}" height="${mh}"/>` +
    // North parapet planters (2 crisp moss boxes along the top cornice, safely inside x 342..394).
    `<rect class="qst" x="${mx0 + 4}" y="${my0 - 5}" width="18" height="5"/><rect class="qms" x="${mx0 + 5}" y="${my0 - 4}" width="16" height="3"/>` +
    `<rect class="qst" x="${mx1 - 22}" y="${my0 - 5}" width="18" height="5"/><rect class="qms" x="${mx1 - 21}" y="${my0 - 4}" width="16" height="3"/>` +
    // Masonry outer walls & checkered gallery floor.
    `<rect class="qst" x="${mx0}" y="${my0}" width="${mw}" height="${mh}"/>` +
    `<rect class="qg" fill-opacity=".75" x="${mx0}" y="${my0}" width="${mw}" height="1"/>` +
    `<rect class="qg" fill-opacity=".65" x="${mx1 - 1}" y="${my0}" width="1" height="${mh}"/>` +
    `<rect class="qp" fill-opacity=".75" x="${mx0}" y="${my1 - 1}" width="${mw}" height="1"/>` +
    `<rect class="qp" fill-opacity=".65" x="${mx0}" y="${my0}" width="1" height="${mh}"/>` +
    `<rect fill="url(#fd-checker)" x="${mx0 + 4}" y="${my0 + 4}" width="${mw - 8}" height="${mh - 8}"/>`

  // Upper-gallery skylight brass crown when Floor 2 is unlocked.
  if (floors >= 2) {
    out +=
      `<rect class="qa" fill-opacity=".85" x="${mx0 + 24}" y="${my0 - 4}" width="8" height="4"/>` +
      `<rect class="qmo" fill-opacity=".75" x="${mx0 + 26}" y="${my0 - 3}" width="4" height="2"/>`
  }

  // Crimson velvet gallery runner with brass piping leading out the south portico.
  out +=
    `<rect class="qm" x="361" y="${my1 - 4}" width="14" height="5"/>` +
    `<rect class="qcp" x="364" y="${my0 + 8}" width="8" height="${mh - 7}"/>` +
    `<rect class="qa" fill-opacity=".7" x="363" y="${my0 + 8}" width="1" height="${mh - 12}"/>` +
    `<rect class="qa" fill-opacity=".7" x="372" y="${my0 + 8}" width="1" height="${mh - 12}"/>`

  // 4 gallery plinths (2 west, 2 east); show real mounted pedestals if passed, else show curated sample state.
  const slots: (string | null)[] = pedestals
    ? [pedestals[0] ?? null, pedestals[1] ?? null, pedestals[2] ?? null, pedestals[3] ?? null]
    : found
      ? ['trilobite', 'raptor', 'pterosaur', null]
      : ['trilobite', 'pterosaur', null, null]

  const plinthCoords = [
    [347, 32],
    [376, 32],
    [347, 70],
    [376, 70],
  ] as const

  for (let i = 0; i < plinthCoords.length; i++) {
    const [px, py] = plinthCoords[i]!
    const mounted = slots[i] ?? null
    out +=
      `<rect class="qp" x="${px}" y="${py}" width="13" height="22"/>` +
      `<rect class="qa" fill-opacity="${mounted ? '.85' : '.4'}" x="${px}" y="${py}" width="13" height="1"/>` +
      `<rect class="qa" fill-opacity="${mounted ? '.85' : '.4'}" x="${px + 12}" y="${py}" width="1" height="22"/>` +
      `<rect class="qf" x="${px + 1}" y="${py + 1}" width="11" height="20"/>` +
      `<rect class="qp" x="${px + 2}" y="${py + 2}" width="9" height="18"/>`
    const miniId = miniForCreature(mounted)
    if (miniId) paintProp(detail, propSpriteFor(miniId), px + 2, py + 8)
  }

  // Stone walkway stairs connecting the museum portico down to the excavation pit (y 113..147),
  // flanked by compact moss planters and warm amber lantern bollards, all strictly >= x 342.
  out +=
    '<rect class="qm" x="357" y="113" width="22" height="34"/>' +
    '<rect class="qg" fill-opacity=".45" x="357" y="113" width="1" height="34"/>' +
    '<rect class="qg" fill-opacity=".45" x="378" y="113" width="1" height="34"/>'
  for (let sy = 118; sy <= 142; sy += 6) out += `<rect class="qf" x="358" y="${sy}" width="20" height="1"/>`
  // Flanking planters beside stairs (x 344..352 and x 383..391).
  for (const hx of [344, 383]) {
    out += `<rect class="qst" x="${hx}" y="124" width="8" height="12"/><rect class="qms" x="${hx + 1}" y="125" width="6" height="10"/>`
  }
  // 4 warm amber lantern bollards flanking the stairs.
  for (const [bx, by] of [[353, 120], [382, 120], [353, 140], [382, 140]] as const) {
    detail.set(bx, by, 'a')
    detail.set(bx - 1, by, 'a@.32')
    detail.set(bx + 1, by, 'a@.32')
    detail.set(bx, by - 1, 'a@.32')
    detail.set(bx, by + 1, 'a@.32')
  }

  return `<g id="fd-museum">${out}${detail.svg('q')}</g>`
}

/** Biome-specific strata ink palette (depth 1..5 -> top-down surface tone & subtle accent). */
function strataInk(site: SiteId, depth: number): { base: string; rim: string; fleck: string } {
  if (depth >= 5) return { base: 's', rim: 'g@.55', fleck: 'p' }
  if (depth === 4) return { base: 'f', rim: 'st', fleck: 'p@.7' }
  if (depth === 3) return { base: 'st', rim: 'g@.6', fleck: 'f' }
  if (site === 'sky') {
    return depth === 2
      ? { base: 'm', rim: 'a@.65', fleck: 'a@.4' }
      : { base: 'n', rim: 'g@.55', fleck: 'a@.35' }
  }
  if (site === 'land') {
    return depth === 2
      ? { base: 'cp', rim: 'g@.5', fleck: 'f@.7' }
      : { base: 'n', rim: 'cp@.75', fleck: 'm' }
  }
  return depth === 2
    ? { base: 'm', rim: 'ms@.6', fleck: 'f' }
    : { base: 'n', rim: 'g@.5', fleck: 'ms@.35' }
}

/**
 * Full top-down pixel museum and field camp backdrop (`sceneSvg`).
 * Continuous stone courtyard fills every window shape (`xMidYMid slice`), with the left-center staging camp in
 * `x 84..122` and the right-margin Museum Wing + Excavation Trench pinned strictly to `x 338..398` (`xMaxYMid meet`),
 * completely clear of the 288 px left sidebar and the centered 900 px chat column across 16:10, 4:3, and 21:9.
 */
export function sceneSvg(fossil: Fossil, share: number, found: boolean, state?: BackdropState): string {
  const sprite = spriteFor(fossil.id)
  const sw = sprite[0]!.length
  const sh = sprite.length
  const site: SiteId = state?.site ?? siteForCreature(fossil.id.split('.')[0] ?? '')?.id ?? 'sea'
  const shown = found ? 1 : Math.max(0, Math.min(1, share))

  // Excavation trench bounds: strictly inside x 338..396 (`x >= 338` clears sidebar + shifted chat column!).
  const px0 = 342
  const py0 = 154
  const pw = 52
  const ph = 52
  const px1 = px0 + pw
  const py1 = py0 + ph

  // Timber & masonry shoring frame + dark recessed pit floor using compact rects (never inflated per-pixel fills).
  let frame =
    `<rect class="qp" fill-opacity=".45" x="${px0 - 4}" y="${py0 - 1}" width="${pw + 4}" height="${ph + 5}"/>` +
    `<rect class="qst" x="${px0 - 2}" y="${py0 - 2}" width="${pw + 4}" height="${ph + 4}"/>` +
    `<rect class="qg" fill-opacity=".6" x="${px0 - 2}" y="${py0 - 2}" width="${pw + 4}" height="1"/>` +
    `<rect class="qg" fill-opacity=".5" x="${px1 + 1}" y="${py0 - 2}" width="1" height="${ph + 4}"/>` +
    `<rect class="qf" x="${px0 - 1}" y="${py0 - 1}" width="${pw + 2}" height="${ph + 2}"/>` +
    `<rect class="qp" x="${px0}" y="${py0}" width="${pw}" height="${ph}"/>` +
    // Four brass corner survey stakes.
    `<rect class="qa" x="${px0 - 2}" y="${py0 - 2}" width="2" height="2"/>` +
    `<rect class="qa" x="${px1}" y="${py0 - 2}" width="2" height="2"/>` +
    `<rect class="qa" x="${px0 - 2}" y="${py1}" width="2" height="2"/>` +
    `<rect class="qa" x="${px1}" y="${py1}" width="2" height="2"/>`

  const dig = new Canvas()

  // Paint the buried fossil centered inside the pit floor.
  paint(dig, sprite, px0 + Math.floor((pw - sw) / 2), py0 + Math.floor((ph - sh) / 2))

  // Four crisp moonlit glints frame a found fossil in the open trench.
  if (found) {
    for (const [gx, gy] of [[px0 + 4, py0 + 4], [px1 - 5, py0 + 4], [px0 + 4, py1 - 5], [px1 - 5, py1 - 5]] as const) {
      dig.set(gx, gy, 'mo@.9')
      dig.set(gx - 1, gy, 'mo@.32')
      dig.set(gx + 1, gy, 'mo@.32')
      dig.set(gx, gy - 1, 'mo@.32')
      dig.set(gx, gy + 1, 'mo@.32')
    }
  }

  let strataRects = ''
  if (state?.grid && !found) {
    // Live 6x5 DigGrid mirrored directly into the right-margin trench (48x40 centered at px0+2, py0+6).
    const g = state.grid
    const gx0 = px0 + 2
    const gy0 = py0 + 6
    const cw = 8
    const ch = 8
    for (let r = 0; r < GRID_ROWS; r++) {
      for (let c = 0; c < GRID_COLS; c++) {
        const depth = g.tiles[r * GRID_COLS + c]!
        if (depth <= 0) continue
        const x0 = gx0 + c * cw
        const y0 = gy0 + r * ch
        const tone = strataInk(g.site, depth)
        strataRects += `<rect class="q${tone.base}" x="${x0}" y="${y0}" width="${cw}" height="${ch}"/>`
        // Cut-ledge highlights where adjacent cells are lower.
        if (r === 0 || g.tiles[(r - 1) * GRID_COLS + c]! < depth) dig.set(x0 + 2, y0, tone.rim)
        if (c === GRID_COLS - 1 || g.tiles[r * GRID_COLS + c + 1]! < depth) dig.set(x0 + cw - 1, y0 + 2, tone.rim)
        if (r < GRID_ROWS - 1 && g.tiles[(r + 1) * GRID_COLS + c]! < depth) {
          for (let dx = 0; dx < cw; dx++) dig.set(x0 + dx, y0 + ch - 1, 'f')
        }
        if (c > 0 && g.tiles[r * GRID_COLS + c - 1]! < depth) {
          for (let dy = 0; dy < ch; dy++) dig.set(x0, y0 + dy, 'f')
        }
        dig.set(x0 + ((c * 3 + r) % 5) + 1, y0 + ((r * 5 + c) % 5) + 1, tone.fleck)
      }
    }
  } else {
    // Backwards-compatible layered 4x4 top-down sand-tile excavation grid (LAYERS layers clearing outward from center).
    const TILE = 4
    const cols = pw / TILE
    const rows = ph / TILE
    const rng = seq(23)
    type Cell = { r: number; c: number; score: number; state: 'clear' | 'active' | 'full' }
    const grid: Cell[][] = Array.from({ length: rows }, () => [])
    const cells: Cell[] = []
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const nx = (c + 0.5) / cols - 0.5
        const ny = (r + 0.5) / rows - 0.5
        const cell: Cell = { r, c, score: Math.hypot(nx, ny) + rng() * 0.18, state: 'full' }
        grid[r]![c] = cell
        cells.push(cell)
      }
    }
    cells.sort((a, b) => a.score - b.score)
    const total = cells.length
    const fullLayers = found ? LAYERS : Math.floor(shown * LAYERS)
    const layerFrac = found ? 0 : shown * LAYERS - fullLayers
    // At 0% a center tile is brushed open so a sliver of bone peeks through.
    const clearedFull = found ? total : Math.max(1, Math.floor((fullLayers / LAYERS) * total))
    const activeEnd = found ? total : Math.max(clearedFull, Math.floor(((fullLayers + 1) / LAYERS) * total))

    cells.forEach((t, idx) => {
      if (idx < clearedFull) t.state = 'clear'
      else if (idx < activeEnd && layerFrac > 0) t.state = 'active'
    })

    const isSolid = (r: number, c: number): boolean => {
      if (r < 0 || r >= rows || c < 0 || c >= cols) return true
      return grid[r]![c]!.state === 'full'
    }

    for (const t of cells) {
      if (t.state === 'clear') continue
      const x0 = px0 + t.c * TILE
      const y0 = py0 + t.r * TILE
      const openTop = !isSolid(t.r - 1, t.c)
      const openBot = !isSolid(t.r + 1, t.c)
      const openLeft = !isSolid(t.r, t.c - 1)
      const openRight = !isSolid(t.r, t.c + 1)
      if (t.state === 'full' && !openTop && !openBot && !openLeft && !openRight) {
        const cls = t.score > 0.45 ? 'qst' : 'qn'
        strataRects += `<rect class="${cls}" x="${x0}" y="${y0}" width="${TILE}" height="${TILE}"/>`
        if ((t.r * 7 + t.c * 13) % 11 === 0) dig.set(x0 + 1, y0 + 2, site === 'sky' ? 'a@.45' : 'm')
        continue
      }
      for (let dy = 0; dy < TILE; dy++) {
        for (let dx = 0; dx < TILE; dx++) {
          const x = x0 + dx
          const y = y0 + dy
          if (t.state === 'active') {
            if (layerFrac >= 0.66) {
              if ((x + y) % 2 !== 0 || x % 2 !== 0) continue
              dig.set(x, y, 'g@.4')
              continue
            }
            if (layerFrac >= 0.33 && (x + y) % 2 !== 0) continue
          }
          let ink = t.score > 0.45 ? 'st' : 'n'
          if ((openBot && dy === TILE - 1) || (openLeft && dx === 0)) ink = 'f'
          else if ((openTop && dy === 0) || (openRight && dx === TILE - 1)) ink = 'g@.52'
          else if (((x * 19) ^ (y * 43)) % 31 === 0) ink = 'm'
          dig.set(x, y, ink)
        }
      }
    }
  }

  // Specimen crate & warm glowing amber field lantern just south of the pit (y 213..226, x 342..392).
  paintProp(dig, propSpriteFor('icon:crate'), 344, 214)
  paintProp(dig, propSpriteFor('icon:lantern'), 361, 215)
  const lx = 364
  const ly = 218
  for (let dy = -5; dy <= 5; dy++) {
    for (let dx = -5; dx <= 5; dx++) {
      const d = Math.hypot(dx, dy)
      if (d > 3.2 && d <= 5 && (dx + dy) % 2 === 0) dig.set(lx + dx, ly + dy, 'a@.24')
    }
  }
  // Growing spoil pile beside the lantern as excavation progresses.
  const heapW = Math.round(5 + shown * 8)
  const heapH = Math.round(2 + shown * 5)
  for (let dy = 0; dy < heapH; dy++) {
    const span = Math.max(1, Math.round((heapW / 2) * (1 - dy / (heapH + 1))))
    for (let dx = -span; dx <= span; dx++) {
      dig.set(383 + dx, 222 - dy, dy === heapH - 1 ? 'g@.55' : dx > 0 ? 'n' : 'm')
    }
  }

  return (
    '<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%">' +
    STYLE +
    COURTYARD_GROUND +
    `<svg width="100%" height="100%" viewBox="0 0 ${FRAME.w} ${FRAME.h}" preserveAspectRatio="xMaxYMid meet" shape-rendering="crispEdges">` +
    museumWingSvg(state?.pedestals, state?.floors ?? 1, found) +
    `<g id="fd-dig">${frame}${strataRects}${dig.svg('q')}</g>` +
    '</svg></svg>'
  )
}

// =========================================================================
// COMPOSITE PANE SVGs (Dig Grid, Museum Floor, Tool Icon)
// =========================================================================

export type DigGridSvgOptions = {
  /** Optional cell index `0..29` highlighted with the active tool's hit pattern. */
  selectedCell?: number
  /** Active excavation tool (`shovel` or `pickaxe`) used when `selectedCell` is set. */
  tool?: ToolId
  /** Tool tier `1..4` used when `selectedCell` is set. */
  toolLevel?: number
}

const PIT_PAD = 6
const PIT_CELL = 20
const PIT_W = PIT_PAD * 2 + GRID_COLS * PIT_CELL // 132
const PIT_H = PIT_PAD * 2 + GRID_ROWS * PIT_CELL // 112

/**
 * Composite 6x5 top-down excavation pit SVG for the Dig pane tab (`132x112` crisp logical pixels).
 * Renders biome-tuned strata depths (`0` pit floor, `1..2` soft sand/clay, `3..5` limestone/shale/bedrock),
 * strictly masks the buried fossil sprite behind unexcavated cells (zero spoilers), marks uncovered bonus coin
 * pockets, and optionally previews the active tool's blast footprint around `selectedCell`.
 */
export function digGridSvg(grid: DigGrid, opts?: DigGridSvgOptions): string {
  const sprite = spriteFor(grid.fossil)
  const sw = sprite[0]!.length
  const sh = sprite.length
  const fp = grid.footprint
  const fx0 = PIT_PAD + fp.x * PIT_CELL
  const fy0 = PIT_PAD + fp.y * PIT_CELL
  const fw = fp.w * PIT_CELL
  const fh = fp.h * PIT_CELL

  // Use clean integer 2x pixel scaling when a small sprite comfortably fits inside its footprint box, else 1x.
  const scale = sw * 2 <= fw - 4 && sh * 2 <= fh - 4 ? 2 : 1
  const ox = fx0 + Math.floor((fw - sw * scale) / 2)
  const oy = fy0 + Math.floor((fh - sh * scale) / 2)

  // Biome rim accent color along the timber shoring coping.
  const biomeAccent = grid.site === 'sky' ? 'qa' : grid.site === 'land' ? 'qcp' : 'qms'
  let base =
    `<rect class="qf" x="1" width="${PIT_W - 2}" height="${PIT_H}"/>` +
    `<rect class="qf" y="1" width="${PIT_W}" height="${PIT_H - 2}"/>` +
    `<rect class="qst" x="1" y="1" width="${PIT_W - 2}" height="${PIT_H - 2}"/>` +
    `<rect class="${biomeAccent}" fill-opacity=".85" x="2" y="1" width="${PIT_W - 4}" height="2"/>` +
    `<rect class="qg" fill-opacity=".35" x="2" y="3" width="${PIT_W - 4}" height="1"/>` +
    `<rect class="qp" fill-opacity=".6" x="2" y="${PIT_H - 3}" width="${PIT_W - 4}" height="2"/>` +
    // Brass corner stakes on the excavation frame.
    `<rect class="qa" x="2" y="2" width="3" height="3"/><rect class="qa" x="${PIT_W - 5}" y="2" width="3" height="3"/>` +
    `<rect class="qa" x="2" y="${PIT_H - 5}" width="3" height="3"/><rect class="qa" x="${PIT_W - 5}" y="${PIT_H - 5}" width="3" height="3"/>` +
    // Deep recessed pit floor across all 6x5 cells.
    `<rect class="qp" x="${PIT_PAD}" y="${PIT_PAD}" width="${GRID_COLS * PIT_CELL}" height="${GRID_ROWS * PIT_CELL}"/>`

  const detail = new Canvas(PIT_W, PIT_H)

  // Subtle floor grid seams & pebble dust on cleared cells.
  for (let c = 1; c < GRID_COLS; c++) {
    const gx = PIT_PAD + c * PIT_CELL
    base += `<rect class="qf" fill-opacity=".35" x="${gx}" y="${PIT_PAD}" width="1" height="${GRID_ROWS * PIT_CELL}"/>`
  }
  for (let r = 1; r < GRID_ROWS; r++) {
    const gy = PIT_PAD + r * PIT_CELL
    base += `<rect class="qf" fill-opacity=".35" x="${PIT_PAD}" y="${gy}" width="${GRID_COLS * PIT_CELL}" height="1"/>`
  }

  // Paint buried fossil strictly clipped to cells that have reached depth 0 (zero spoiler leakage).
  sprite.forEach((row, dy) => {
    for (let dx = 0; dx < row.length; dx++) {
      const ch = row[dx]!
      if (ch === '.') continue
      const ink = ch === 'o' ? 'bo' : ch === 'h' ? 'bh' : ch === 'm' ? 'bm' : ch === 's' ? 'bs' : 'bk'
      for (let sy = 0; sy < scale; sy++) {
        for (let sx = 0; sx < scale; sx++) {
          const px = ox + dx * scale + sx
          const py = oy + dy * scale + sy
          const col = Math.floor((px - PIT_PAD) / PIT_CELL)
          const rowIdx = Math.floor((py - PIT_PAD) / PIT_CELL)
          const idx = cellIndex(col, rowIdx)
          if (idx >= 0 && grid.tiles[idx] === 0) detail.set(px, py, ink)
        }
      }
    }
  })

  // Uncovered bonus coin pockets: draw crisp pixel coin on cleared bonus cells.
  const coinSprite = propSpriteFor('icon:coin')
  for (const bonus of grid.bonuses) {
    if (grid.tiles[bonus.cell] !== 0) continue
    const [bc, br] = cellCoords(bonus.cell)
    paintProp(detail, coinSprite, PIT_PAD + bc * PIT_CELL + 5, PIT_PAD + br * PIT_CELL + 5)
  }

  // Paint each unexcavated stratum cell (depth 1..5) with top-down relief, rock fractures, and cut-ledge shadows.
  let strata = ''
  let shShadow = ''
  let hiLit = ''
  let hiAmber = ''
  let hiMoss = ''
  let hiCarpet = ''
  const depthAt = (c: number, r: number): number => {
    const idx = cellIndex(c, r)
    return idx < 0 ? 5 : grid.tiles[idx]!
  }

  for (let r = 0; r < GRID_ROWS; r++) {
    for (let c = 0; c < GRID_COLS; c++) {
      const depth = grid.tiles[r * GRID_COLS + c]!
      const x0 = PIT_PAD + c * PIT_CELL
      const y0 = PIT_PAD + r * PIT_CELL
      if (depth <= 0) {
        // Cast shadow from taller upper/right neighbor onto the cleared floor.
        if (depthAt(c, r - 1) > 0) shShadow += `M${x0} ${y0}h${PIT_CELL}v2h-${PIT_CELL}z`
        if (depthAt(c + 1, r) > 0) shShadow += `M${x0 + PIT_CELL - 2} ${y0}h2v${PIT_CELL}h-2z`
        continue
      }
      const tone = strataInk(grid.site, depth)
      strata += `<rect class="q${tone.base}" x="${x0}" y="${y0}" width="${PIT_CELL}" height="${PIT_CELL}"/>`
      // Crisp 1px top/right highlight bevel + bottom/left shade bevel merged into per-ink paths.
      const rimBase = tone.rim.split('@')[0]!
      const topRight = `M${x0} ${y0}h${PIT_CELL}v1h-${PIT_CELL}zM${x0 + PIT_CELL - 1} ${y0}h1v${PIT_CELL}h-1z`
      if (rimBase === 'a') hiAmber += topRight
      else if (rimBase === 'ms') hiMoss += topRight
      else if (rimBase === 'cp') hiCarpet += topRight
      else hiLit += topRight
      shShadow += `M${x0} ${y0 + PIT_CELL - 1}h${PIT_CELL}v1h-${PIT_CELL}zM${x0} ${y0}h1v${PIT_CELL}h-1z`

      // Visual strata language: rock tiers (`>= ROCK_LAYER`) draw crisp stone cracks + corner blocks;
      // soft sand/clay tiers (`1..2`) draw lighter stippled sand ripples.
      const seed = (grid.seed ^ (r * 37 + c * 17)) >>> 0
      if (depth >= ROCK_LAYER) {
        // Stepped diagonal stone fracture signaling pickaxe territory.
        const fx = x0 + 4 + (seed % 4)
        const fy = y0 + 5 + ((seed >>> 2) % 3)
        for (let k = 0; k < 6; k++) detail.set(fx + k, fy + Math.floor(k / 2), 'p@.75')
        detail.set(fx + 2, fy + 2, 'g@.45')
        if (depth >= 4) {
          for (let k = 0; k < 5; k++) detail.set(x0 + 13 - k, y0 + 11 + Math.floor(k / 2), 'p@.85')
        }
        if (depth >= 5) {
          // Bedrock cross-seam + high-contrast rim studs.
          detail.set(x0 + 3, y0 + 3, 'g@.65')
          detail.set(x0 + 16, y0 + 16, 'g@.55')
        }
      } else {
        // Soft sand/clay ripples.
        const rx = x0 + 4 + (seed % 5)
        const ry = y0 + 6 + ((seed >>> 3) % 6)
        for (let k = 0; k < 5; k++) detail.set(rx + k, ry, tone.fleck)
        if (depth === 2) {
          for (let k = 0; k < 4; k++) detail.set(x0 + 5 + ((seed >>> 1) % 6) + k, y0 + 14, 'f@.75')
        }
      }
      // Subtle depth pips (1..5) tucked cleanly in bottom-right corner of each tile so depth is readable at a glance.
      for (let p = 0; p < depth; p++) {
        detail.set(x0 + PIT_CELL - 3 - p * 2, y0 + PIT_CELL - 3, depth >= ROCK_LAYER ? 'g@.75' : 'mo@.6')
      }
    }
  }

  if (hiLit) strata += `<path class="qg" fill-opacity=".55" d="${hiLit}"/>`
  if (hiAmber) strata += `<path class="qa" fill-opacity=".65" d="${hiAmber}"/>`
  if (hiMoss) strata += `<path class="qms" fill-opacity=".6" d="${hiMoss}"/>`
  if (hiCarpet) strata += `<path class="qcp" fill-opacity=".75" d="${hiCarpet}"/>`
  if (shShadow) strata += `<path class="qp" fill-opacity=".48" d="${shShadow}"/>`

  // Discovery glints when the buried fossil is completely uncovered.
  if (isGridComplete(grid)) {
    for (const [gx, gy] of [[fx0 + 3, fy0 + 3], [fx0 + fw - 4, fy0 + 3], [fx0 + 3, fy0 + fh - 4], [fx0 + fw - 4, fy0 + fh - 4]] as const) {
      detail.set(gx, gy, 'mo')
      detail.set(gx - 1, gy, 'a@.7')
      detail.set(gx + 1, gy, 'a@.7')
      detail.set(gx, gy - 1, 'a@.7')
      detail.set(gx, gy + 1, 'a@.7')
    }
  }

  // Optional tool hit-pattern preview overlay around `selectedCell`.
  let reticle = ''
  if (opts?.selectedCell !== undefined && Number.isInteger(opts.selectedCell) && opts.selectedCell >= 0 && opts.selectedCell < GRID_COLS * GRID_ROWS) {
    const [sc, sr] = cellCoords(opts.selectedCell)
    const tier = toolTierOf(opts.tool ?? 'shovel', opts.toolLevel ?? 1)
    let centerD = ''
    let splashD = ''
    for (const [dc, dr] of tier.pattern) {
      const idx = cellIndex(sc + dc, sr + dr)
      if (idx < 0) continue
      const cx0 = PIT_PAD + (sc + dc) * PIT_CELL
      const cy0 = PIT_PAD + (sr + dr) * PIT_CELL
      const d =
        `M${cx0 + 1} ${cy0 + 1}h4v1h-3v3h-1z` +
        `M${cx0 + PIT_CELL - 5} ${cy0 + 1}h4v4h-1v-3h-3z` +
        `M${cx0 + 1} ${cy0 + PIT_CELL - 5}h1v3h3v1h-4z` +
        `M${cx0 + PIT_CELL - 2} ${cy0 + PIT_CELL - 5}h1v4h-4v-1h3z`
      if (dc === 0 && dr === 0) centerD += d
      else splashD += d
    }
    if (splashD) reticle += `<path class="qa" fill-opacity=".65" d="${splashD}"/>`
    if (centerD) reticle += `<path class="qmo" fill-opacity=".9" d="${centerD}"/>`
  }

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${PIT_W} ${PIT_H}" shape-rendering="crispEdges">` +
    BOARD_STYLE +
    base +
    strata +
    detail.svg('q') +
    reticle +
    '</svg>'
  )
}

export type MuseumFloorSvgOptions = {
  /** Trophy grade per creature id (`1` Bronze, `2` Silver, `3` Gold). */
  grades?: Readonly<Record<string, number>>
  /** Whether a mounted creature has at least one amber morph copy. */
  morphs?: Readonly<Record<string, boolean>>
  /** Local pedestal index (`0..3` on Ground hall, `0..5` on Upper gallery) currently selected. */
  selectedSlot?: number
  /** Active biome set ids (`sea`, `sky`, `land`) currently earning the set bonus. */
  activeSets?: readonly string[]
  /** When true, draws the gallery roped off and dimmed (used for locked Floor 2 preview). */
  locked?: boolean
}

const HALL_W = 216
const HALL_H = 124

/**
 * Composite top-down museum floor SVG for the Museum pane tab (`216x124` crisp logical pixels).
 * - Floor 0 (`Ground hall`): 4 generous 2x2 pedestal bays flanking a crimson velvet runner carpet and south entrance.
 * - Floor 1 (`Upper gallery`): 6 spacious 3x2 pedestal bays with skylight cornices and mezzanine balustrade.
 * Mounted creatures render at native 1:1 pixel scale (`trophy:<id>`), with Bronze/Silver/Gold brass trims, amber
 * morph badges, biome-set spotlights, and deterministic top-down pixel visitors admiring occupied displays.
 */
export function museumFloorSvg(floorIndex: number, pedestals: readonly (string | null)[], opts?: MuseumFloorSvgOptions): string {
  const floor = MUSEUM_FLOORS[floorIndex] ?? MUSEUM_FLOORS[0]!
  const isUpper = floor.index === 1
  const locked = Boolean(opts?.locked)
  const activeSetIds = new Set(opts?.activeSets ?? [])

  let out =
    '<defs><pattern id="fd-hall-tile" width="12" height="12" patternUnits="userSpaceOnUse">' +
    '<rect class="qm" width="12" height="12"/><rect class="qn" width="6" height="6"/><rect class="qn" x="6" y="6" width="6" height="6"/>' +
    '</pattern></defs>' +
    // Masonry hall walls & checkered stone floor.
    `<rect class="qst" width="${HALL_W}" height="${HALL_H}"/>` +
    `<rect class="qg" fill-opacity=".65" width="${HALL_W}" height="1"/>` +
    `<rect class="qg" fill-opacity=".55" x="${HALL_W - 1}" width="1" height="${HALL_H}"/>` +
    `<rect class="qp" fill-opacity=".8" y="${HALL_H - 1}" width="${HALL_W}" height="1"/>` +
    `<rect class="qp" fill-opacity=".7" width="1" height="${HALL_H}"/>` +
    `<rect fill="url(#fd-hall-tile)" x="6" y="6" width="${HALL_W - 12}" height="${HALL_H - 12}"/>` +
    // Subtle north skylight mullions.
    '<rect class="qa" fill-opacity=".5" x="28" y="2" width="44" height="2"/>' +
    '<rect class="qa" fill-opacity=".5" x="86" y="2" width="44" height="2"/>' +
    '<rect class="qa" fill-opacity=".5" x="144" y="2" width="44" height="2"/>'

  if (!isUpper) {
    // Ground hall: grand central crimson runner carpet & south entrance doorway.
    out +=
      `<rect class="qm" x="96" y="${HALL_H - 6}" width="24" height="6"/>` +
      `<rect class="qcp" x="100" y="10" width="16" height="${HALL_H - 10}"/>` +
      `<rect class="qa" fill-opacity=".75" x="99" y="10" width="1" height="${HALL_H - 16}"/>` +
      `<rect class="qa" fill-opacity=".75" x="116" y="10" width="1" height="${HALL_H - 16}"/>`
  } else {
    // Upper gallery: north stairwell landing & central horizontal crimson gallery runner.
    out +=
      '<rect class="qf" x="98" y="6" width="20" height="8"/>' +
      '<rect class="qg" fill-opacity=".45" x="100" y="8" width="16" height="1"/>' +
      '<rect class="qg" fill-opacity=".45" x="100" y="11" width="16" height="1"/>' +
      `<rect class="qcp" x="10" y="57" width="${HALL_W - 20}" height="10"/>` +
      `<rect class="qa" fill-opacity=".7" x="10" y="56" width="${HALL_W - 20}" height="1"/>` +
      `<rect class="qa" fill-opacity=".7" x="10" y="67" width="${HALL_W - 20}" height="1"/>`
  }

  // Pedestal bay geometry: generous enough for every 50x25 trophy sprite at crisp 1:1 logical pixels!
  const bays: readonly (readonly [x: number, y: number, w: number, h: number])[] = isUpper
    ? [
        [10, 14, 62, 38],
        [77, 14, 62, 38],
        [144, 14, 62, 38],
        [10, 72, 62, 38],
        [77, 72, 62, 38],
        [144, 72, 62, 38],
      ]
    : [
        [14, 14, 78, 42],
        [124, 14, 78, 42],
        [14, 68, 78, 42],
        [124, 68, 78, 42],
      ]

  const detail = new Canvas(HALL_W, HALL_H)
  let mountedCount = 0

  for (let i = 0; i < bays.length; i++) {
    const [bx, by, bw, bh] = bays[i]!
    const creatureId = pedestals[i] ?? null
    const grade = creatureId ? (opts?.grades?.[creatureId] ?? 1) : 0
    const hasMorph = Boolean(creatureId && opts?.morphs?.[creatureId])
    const siteId = creatureId ? siteForCreature(creatureId)?.id : undefined
    const hasSet = Boolean(siteId && activeSetIds.has(siteId))
    const selected = opts?.selectedSlot === i

    // Optional warm spotlight halo behind pedestal when part of an active mounted biome set.
    if (hasSet && !locked) {
      out += `<rect class="qa" fill-opacity=".16" x="${bx - 2}" y="${by - 2}" width="${bw + 4}" height="${bh + 4}"/>`
    }

    // Stepped stone plinth & recessed dark velvet display bed.
    const rimClass = grade >= 3 ? 'qa' : grade === 2 ? 'qmo' : grade === 1 ? 'qa' : 'qf'
    const rimOpacity = grade >= 3 ? '1' : grade === 2 ? '.78' : grade === 1 ? '.55' : '.8'
    out +=
      `<rect class="qp" fill-opacity=".55" x="${bx - 1}" y="${by + 2}" width="${bw}" height="${bh}"/>` +
      `<rect class="${rimClass}" fill-opacity="${rimOpacity}" x="${bx}" y="${by}" width="${bw}" height="${bh}"/>` +
      `<rect class="qf" x="${bx + 1}" y="${by + 1}" width="${bw - 2}" height="${bh - 2}"/>` +
      `<rect class="qp" x="${bx + 2}" y="${by + 2}" width="${bw - 4}" height="${bh - 6}"/>` +
      // Brass nameplate plaque centered along the south plinth rim.
      `<rect class="qa" fill-opacity="${creatureId ? '.85' : '.28'}" x="${bx + Math.floor(bw / 2) - 8}" y="${by + bh - 3}" width="16" height="2"/>`

    // Gold/Silver corner glints & amber morph jewel on the nameplate.
    if (grade >= 2 && creatureId) {
      detail.set(bx + bw - 4, by + 3, 'mo')
      detail.set(bx + bw - 5, by + 3, 'mo@.35')
      detail.set(bx + bw - 4, by + 4, 'mo@.35')
      if (grade >= 3) {
        detail.set(bx + 3, by + 3, 'a')
        detail.set(bx + 4, by + 3, 'a@.4')
        detail.set(bx + 3, by + 4, 'a@.4')
      }
    }
    if (hasMorph) {
      detail.set(bx + Math.floor(bw / 2) + 10, by + bh - 3, 'a')
      detail.set(bx + Math.floor(bw / 2) + 10, by + bh - 2, 'mo@.8')
    }

    // Paint mounted trophy skeleton centered at 1:1 native pixels, or empty dashed mount pad.
    const trophyKey = creatureId ? `trophy:${creatureId}` : ''
    if (creatureId && trophyKey in SPRITES) {
      mountedCount++
      const sprite = spriteFor(trophyKey)
      const sw = sprite[0]!.length
      const sh = sprite.length
      const sx = bx + Math.floor((bw - sw) / 2)
      const sy = by + 2 + Math.floor((bh - 8 - sh) / 2)
      paint(detail, sprite, sx, sy)
    } else {
      // Crisp dashed velvet pad + tiny '+' mount target in empty pedestal.
      for (let x = bx + 5; x < bx + bw - 5; x += 4) {
        detail.set(x, by + 4, 'g@.3')
        detail.set(x + 1, by + 4, 'g@.3')
        detail.set(x, by + bh - 7, 'g@.3')
        detail.set(x + 1, by + bh - 7, 'g@.3')
      }
      const cx = bx + Math.floor(bw / 2)
      const cy = by + Math.floor((bh - 4) / 2)
      for (let k = -2; k <= 2; k++) {
        detail.set(cx + k, cy, 'g@.45')
        detail.set(cx, cy + k, 'g@.45')
      }
    }

    // Selection corner brackets when this pedestal slot is picked for mounting/swapping.
    if (selected) {
      out +=
        `<path class="qmo" d="M${bx - 2} ${by - 2}h6v1h-5v5h-1z` +
        `M${bx + bw - 4} ${by - 2}h6v6h-1v-5h-5z` +
        `M${bx - 2} ${by + bh - 4}h1v5h5v1h-6z` +
        `M${bx + bw + 1} ${by + bh - 4}h1v6h-6v-1h5z"/>`
    }
  }

  // Deterministic top-down pixel museum visitors admiring occupied exhibits (0 when empty or locked).
  if (!locked && mountedCount > 0) {
    const spots: readonly (readonly [x: number, y: number, kind: 'icon:visitor-a' | 'icon:visitor-b'])[] = isUpper
      ? [
          [42, 57, 'icon:visitor-a'],
          [106, 57, 'icon:visitor-b'],
          [170, 57, 'icon:visitor-a'],
          [138, 57, 'icon:visitor-b'],
        ]
      : [
          [104, 28, 'icon:visitor-a'],
          [105, 82, 'icon:visitor-b'],
          [94, 56, 'icon:visitor-b'],
          [115, 56, 'icon:visitor-a'],
        ]
    const nVisitors = Math.min(spots.length, mountedCount)
    for (let i = 0; i < nVisitors; i++) {
      const [vx, vy, kind] = spots[i]!
      paintProp(detail, propSpriteFor(kind), vx, vy)
    }
  }

  // Locked gallery veil & crimson velvet stanchion rope across the stairwell.
  let lockOverlay = ''
  if (locked) {
    lockOverlay =
      `<rect class="qp" fill-opacity=".48" x="6" y="6" width="${HALL_W - 12}" height="${HALL_H - 12}"/>` +
      '<rect class="qa" x="92" y="12" width="3" height="5"/><rect class="qa" x="121" y="12" width="3" height="5"/>' +
      '<rect class="qcp" x="95" y="14" width="26" height="2"/>'
  }

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${HALL_W} ${HALL_H}" shape-rendering="crispEdges">` +
    BOARD_STYLE +
    out +
    detail.svg('q') +
    lockOverlay +
    '</svg>'
  )
}

/** Crisp pixel-art icon SVG for the shovel or pickaxe tool (with optional tier pips 1..4). */
export function toolSvg(tool: ToolId, level = 1): string {
  const vw = 18
  const vh = 18
  const c = new Canvas(vw, vh)
  paintProp(c, propSpriteFor(tool === 'pickaxe' ? 'tool:pickaxe' : 'tool:shovel'), 3, 2)
  const pips = Math.max(1, Math.min(4, Math.floor(level)))
  for (let i = 0; i < pips; i++) {
    c.set(3 + i * 3, 15, 'a')
    c.set(4 + i * 3, 15, 'a')
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${vw} ${vh}" shape-rendering="crispEdges">` +
    BOARD_STYLE +
    `<rect class="qf" x="1" width="${vw - 2}" height="${vh}"/><rect class="qf" y="1" width="${vw}" height="${vh - 2}"/>` +
    `<rect class="qm" x="1" y="1" width="${vw - 2}" height="${vh - 2}"/>` +
    `<rect class="qp" x="2" y="2" width="${vw - 4}" height="${vh - 4}"/>` +
    c.svg('q') +
    '</svg>'
  )
}

// =========================================================================
// COLLECTION CHIPS, CARDS, IN-PROGRESS GRIDS & EMPTY SLOTS (preserved API)
// =========================================================================

/** Integer 11:6 logical pixel box around a `w` by `h` subject with `pad` pixels of breathing room on every side. */
function pixelBox(w: number, h: number, pad: number): [number, number] {
  const minW = w + pad * 2
  const minH = h + pad * 2
  const vw = Math.max(minW, Math.ceil((minH * 11) / 6))
  const vh = Math.max(minH, Math.ceil((vw * 6) / 11))
  return [vw, vh]
}

/**
 * Pixel-stepped specimen tray: a 1-pixel chamfered frame with a moonlit top/right bevel, shaded bottom/left bevel, and
 * recessed bed. Trophy cards (`!chip`) deepen the bed and add a sand plinth with a moonlit corner glint.
 */
function tray(vw: number, vh: number, chip: boolean, isMorph: boolean): string {
  const rim = chip && isMorph ? 'qa" fill-opacity=".7' : 'qf'
  const bed = chip ? 'qm' : 'qf'
  let out =
    `<rect class="${rim}" x="1" width="${vw - 2}" height="${vh}"/><rect class="${rim}" y="1" width="${vw}" height="${vh - 2}"/>` +
    `<rect class="qn" x="1" y="1" width="${vw - 2}" height="${vh - 2}"/>` +
    `<rect class="qg" fill-opacity=".28" x="2" y="1" width="${vw - 3}" height="1"/><rect class="qg" fill-opacity=".2" x="${vw - 2}" y="2" width="1" height="${vh - 3}"/>` +
    `<rect class="qp" fill-opacity=".45" x="1" y="${vh - 2}" width="${vw - 3}" height="1"/><rect class="qp" fill-opacity=".35" x="1" y="2" width="1" height="${vh - 3}"/>` +
    `<rect class="${bed}" x="2" y="2" width="${vw - 4}" height="${vh - 4}"/>`
  if (!chip) {
    out +=
      `<rect class="qp" fill-opacity=".5" x="2" y="2" width="${vw - 4}" height="1"/><rect class="qp" fill-opacity=".4" x="2" y="3" width="1" height="${vh - 5}"/>` +
      `<rect class="qn" fill-opacity=".45" x="2" y="${vh - 5}" width="${vw - 4}" height="3"/>` +
      `<rect class="qg" fill-opacity=".35" x="3" y="${vh - 5}" width="${vw - 6}" height="1"/>` +
      `<rect class="qmo" fill-opacity=".45" x="${vw - 5}" y="4" width="1" height="1"/><rect class="qmo" fill-opacity=".22" x="${vw - 6}" y="4" width="1" height="1"/><rect class="qmo" fill-opacity=".22" x="${vw - 5}" y="5" width="1" height="1"/>`
  }
  return out
}

/**
 * A pixel fossil in a night-sand specimen tray, for the collection: reads the same in light and dark modes with crisp
 * pixel edges and no SVG filters. A `chip` renders compactly (and recolors amber morphs via `.mo`); a trophy card
 * (`!chip`) adds a deeper plaque, sand plinth and moonlit corner glint.
 */
export function artSvg(fossil: Fossil, chip = false, isMorph = false): string {
  const sprite = spriteFor(fossil.id)
  const sw = sprite[0]!.length
  const sh = sprite.length
  const [vw, vh] = pixelBox(sw, sh, chip ? 4 : 6)
  const ox = Math.floor((vw - sw) / 2)
  const oy = chip ? Math.floor((vh - sh) / 2) : Math.max(3, Math.floor((vh - 3 - sh) / 2))
  const c = new Canvas(vw, vh)
  paint(c, sprite, ox, oy)
  const morph = chip && isMorph
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${vw} ${vh}" shape-rendering="crispEdges">` +
    CARD_STYLE +
    tray(vw, vh, chip, morph) +
    (morph ? `<g class="mo">${c.svg('q')}</g>` : c.svg('q')) +
    '</svg>'
  )
}

/**
 * A creature still being collected: its parts' pixel sprites packed cleanly in centered rows inside one night-sand
 * tray. Parts that `has` marks unowned are wrapped in `<g class="g">` so they draw faint.
 */
export function wholeSvg(creature: Creature, has?: (partId: string) => boolean): string {
  const ps = PARTS_BY_CREATURE[creature.id] ?? []
  const sprites = ps.map(p => spriteFor(p.id))
  const cols = ps.length <= 3 ? ps.length : Math.ceil(ps.length / 2)
  const rows = Math.ceil(ps.length / cols)
  const gap = 3
  const rowList: { indices: number[]; w: number; h: number }[] = []
  for (let r = 0; r < rows; r++) {
    const indices: number[] = []
    let w = 0
    let h = 0
    for (let i = r * cols; i < Math.min(ps.length, (r + 1) * cols); i++) {
      const s = sprites[i]!
      indices.push(i)
      w += s[0]!.length + (indices.length > 1 ? gap : 0)
      h = Math.max(h, s.length)
    }
    rowList.push({ indices, w, h })
  }
  const gridW = Math.max(...rowList.map(r => r.w))
  const gridH = rowList.reduce((s, r) => s + r.h, 0) + (rows - 1) * gap
  const [vw, vh] = pixelBox(gridW, gridH, 3)
  let y = Math.floor((vh - gridH) / 2)
  const owned = new Canvas(vw, vh)
  let missing = ''
  for (const row of rowList) {
    let x = Math.floor((vw - row.w) / 2)
    for (const i of row.indices) {
      const p = ps[i]!
      const sprite = sprites[i]!
      const sy = y + Math.floor((row.h - sprite.length) / 2)
      if (has && !has(p.id)) {
        const ghost = new Canvas(vw, vh)
        paint(ghost, sprite, x, sy)
        missing += `<g class="g">${ghost.svg('q')}</g>`
      } else {
        paint(owned, sprite, x, sy)
      }
      x += sprite[0]!.length + gap
    }
    y += row.h + gap
  }
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${vw} ${vh}" shape-rendering="crispEdges">` +
    CARD_STYLE +
    tray(vw, vh, true, false) +
    owned.svg('q') +
    missing +
    '</svg>'
  )
}

const SLOT_SVG = (() => {
  const w = 36
  const h = 20
  const dash = new Canvas(w, h)
  for (let x = 2; x < w - 2; x++) if (x % 4 < 2) (dash.set(x, 1, 'd'), dash.set(x, h - 2, 'd'))
  for (let y = 2; y < h - 2; y++) if (y % 4 < 2) (dash.set(1, y, 'd'), dash.set(w - 2, y, 'd'))
  const q = new Canvas(w, h)
  const glyph = ['.###.', '#...#', '....#', '..##.', '..#..', '.....', '..#..']
  glyph.forEach((row, dy) => [...row].forEach((ch, dx) => ch === '#' && q.set(15 + dx, 6 + dy, 'q')))
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" shape-rendering="crispEdges">` +
    '<style>.sd{fill:currentColor;fill-opacity:.28}.sq{fill:currentColor;fill-opacity:.38}.sb{fill:currentColor;fill-opacity:.04}</style>' +
    `<rect class="sb" x="2" y="2" width="${w - 4}" height="${h - 4}"/>` +
    dash.svg('s') +
    q.svg('s') +
    '</svg>'
  )
})()

/** An empty part slot in the collection: a pixel-dashed outline and pixel "?" in the text's own ink, so it reads in both modes. */
export const slotSvg = (): string => SLOT_SVG
