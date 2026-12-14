// The night dune behind the conversation, and the small drawings in the collection. Every color of both is in PALETTE:
// the detail (sky depth, ripples, dig tiles, spoil heap, moonlight) is drawn from those colors at an opacity.
import { spriteFor } from './art'
import type { Fossil } from './catalog'
import { LAYERS } from './dig'
import { band, Canvas, FRAME, paint, seq } from './pixel'

/** Night first, and a moonlit variant the scene takes in the app's light mode. */
export const PALETTE = {
  night: { sky: '#15141b', far: '#211f28', mid: '#2a2832', near: '#34313d', pit: '#0b0a0f', bone: '#e8e2d4', amber: '#c98a2b', grain: '#8d8798' },
  moonlit: { sky: '#e6e2ec', far: '#d2ccd9', mid: '#b8b0c2', near: '#968ca3', pit: '#2c2735', bone: '#fbf7ee', amber: '#c98a2b', grain: '#7c7486' },
} as const

type Palette = (typeof PALETTE)['night'] | (typeof PALETTE)['moonlit']

const css = (p: Palette): string =>
  `.sky{fill:${p.sky}}.far{fill:${p.far}}.mid{fill:${p.mid}}.near{fill:${p.near}}.pit{fill:${p.pit}}` +
  `.b,.t{fill:none;stroke:${p.bone};stroke-width:5;stroke-linecap:round;stroke-linejoin:round}.t{stroke-width:3}.f{fill:${p.bone}}` +
  `.a{fill:${p.amber};opacity:.85}.grain{fill:${p.grain}}.spoil{fill:${p.grain};opacity:.35}.glow{fill:${p.bone}}`

/**
 * The light's colors, for a drawing that is shaded: a bone lit toward the moon at the upper right, the night's grain on
 * its far side (the moonlit grain is as dark as the pit, so the far edge of a bone would sink into it).
 */
const lightCss = (p: Palette): string =>
  `.vh{stop-color:${PALETTE.moonlit.bone}}.vm{stop-color:${PALETTE.night.bone}}.vs{stop-color:${PALETTE.night.grain}}` +
  `.fl-sh{flood-color:${p.pit}}.fl-lit{flood-color:${PALETTE.moonlit.bone}}.lt{lighting-color:${PALETTE.moonlit.bone}}`

/** A bone's volume as a gradient for each filled shape: brightest toward the moon, darkening to the far edge. */
const VOLUME =
  '<radialGradient id="fd-vol" cx=".5" cy=".45" r=".72" fx=".68" fy=".24">' +
  '<stop class="vh" offset="0"/><stop class="vm" offset=".5"/><stop class="vs" offset="1"/></radialGradient>'

/**
 * The bone's soft shadow for collection cards; the dune itself is drawn in pixel art without SVG filters.
 */
const SHADE =
  '<filter id="fd-shade" x="-10%" y="-15%" width="120%" height="130%">' +
  '<feFlood class="fl-sh"/><feComposite in2="SourceAlpha" operator="in"/><feGaussianBlur stdDeviation="3.4"/></filter>'

/**
 * The pixel sky's, dunes', dig's and sprites' inks (`q` and the canvas's class): a tone of the palette, its shades at
 * an opacity. The zenith darkens with the pit at night and with the far sand in light mode; the stars go out in light
 * mode. Bone keeps the night grain for its shadow in both modes so it stays clear against the pit floor.
 */
const pixelCss = (p: Palette): string =>
  `.qs{fill:${p.sky}}.qf{fill:${p.far}}.qm{fill:${p.mid}}.qn{fill:${p.near}}.qg{fill:${p.grain}}.qmo{fill:${p.bone}}.qp{fill:${p.pit}}.qa{fill:${p.amber}}` +
  `.qbo{fill:${p.pit}}.qbh{fill:${PALETTE.moonlit.bone}}.qbm{fill:${PALETTE.night.bone}}.qbs{fill:${PALETTE.night.grain}}.qbk{fill:${p.pit}}`
const PIXEL_NIGHT =
  `${pixelCss(PALETTE.night)}.qst{fill:${PALETTE.night.bone}}.qz{fill:${PALETTE.night.pit};fill-opacity:.8}` +
  `.qsh{fill:${PALETTE.night.pit};fill-opacity:.4}.qlip{fill:${PALETTE.night.grain};fill-opacity:.45}`
const PIXEL_MOONLIT =
  `${pixelCss(PALETTE.moonlit)}.qst{fill-opacity:0}.qz{fill:${PALETTE.moonlit.far};fill-opacity:.55}` +
  `.qsh{fill:${PALETTE.moonlit.pit};fill-opacity:.2}.qlip{fill:${PALETTE.moonlit.bone};fill-opacity:.6}`

const STYLE = `<style>${PIXEL_NIGHT}@media (prefers-color-scheme: light){${PIXEL_MOONLIT}}</style>`

/** A dune's crest: its height in logical pixels at each column, two waves so no two crests repeat. */
const crest =
  (base: number, a: number, f: number, ph: number) =>
  (x: number): number =>
    Math.round(base + a * Math.sin(x * f + ph) + (a / 3) * Math.sin(x * f * 2.3 + ph * 2))

/** Far, middle and near dunes, back to front. */
const DUNES: readonly (readonly [string, (x: number) => number])[] = [
  ['f', crest(148, 16, 0.034, 0.5)],
  ['m', crest(180, 13, 0.029, 2.1)],
  ['n', crest(212, 10, 0.024, 4.0)],
]

/** The runs of columns from 0 to the frame's width where `on` holds, as [from, to) pairs. */
function runs(on: (x: number) => boolean): [number, number][] {
  const out: [number, number][] = []
  for (let x = 0; x < FRAME.w; x++) {
    if (!on(x)) continue
    const last = out[out.length - 1]
    if (last && last[1] === x) last[1] = x + 1
    else out.push([x, x + 1])
  }
  return out
}

/**
 * The sky and the dunes, the same in every scene: pixel art in the 400 by 250 frame, cropped to fill the window. Flat
 * areas are shapes, the zenith's dithers are patterns, and the detail is one path of runs per ink. The sky's detail (stars,
 * the moon and its halo) stays inside x 37 to 363 and y 42 to 208, which every window from 4:3 to 21:9 shows.
 */
const GROUND = (() => {
  const sky = new Canvas()
  const next = seq(5)
  for (let i = 0; i < 40; i++) {
    const x = 38 + Math.floor(next() * 324)
    const y = 43 + Math.floor(next() * next() * 95)
    sky.set(x, y, 'st@.7')
    if (next() < 0.15) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) sky.set(x + dx, y + dy, 'st@.35')
  }
  // The moon at the upper right: a stepped disc with two craters, and a dithered halo that thins outward.
  const mx = 325
  const my = 62
  const mr = 10
  for (let y = -mr - 8; y <= mr + 8; y++)
    for (let x = -mr - 8; x <= mr + 8; x++) {
      const d = Math.hypot(x, y)
      if (d <= mr) sky.set(mx + x, my + y, Math.hypot(x + 3, y + 2) < 2.6 || Math.hypot(x - 4, y - 3) < 2 ? 'g@.6' : 'mo')
      else if (d <= mr + 8 && (x + y) % 2 === 0 && next() < 1.1 - (d - mr) / 8) sky.set(mx + x, my + y, 'mo@.12')
    }
  let dunes = ''
  for (const [ink, t] of DUNES) {
    // The moon lights the faces that fall toward the right; a face that rises toward it is shaded under its crest, deeper
    // where it is steeper, and only a lit face has a lit lip.
    const slope = (x: number): number => t(Math.min(FRAME.w - 1, x + 10)) - t(Math.max(0, x - 10))
    const depth = (x: number): number => t(x) + Math.min(12, 1 + Math.round(-slope(x) * 0.6))
    const lip = (x: number): number => t(x) + 1
    dunes +=
      `<path class="q${ink}" d="${band(0, FRAME.w, t, () => FRAME.h)}"/>` +
      `<path class="qsh" d="${runs(x => slope(x) < 0).map(([a, b]) => band(a, b, t, depth)).join('')}"/>` +
      `<path class="qlip" d="${runs(x => slope(x) >= 0).map(([a, b]) => band(a, b, t, lip)).join('')}"/>`
    // Short wind ripples on the dune's face, each a few pixels with a one-pixel rise in its middle.
    const sand = new Canvas()
    for (let i = 0; i < 18; i++) {
      const x = Math.floor(next() * 390)
      const y = t(x) + 5 + Math.floor(next() * 14)
      const len = 4 + Math.floor(next() * 4)
      for (let k = 0; k < len; k++) sand.set(x + k, y - (k === 0 || k === len - 1 ? 0 : 1), 'g@.3')
    }
    dunes += sand.svg('q')
  }
  return (
    `<svg width="100%" height="100%" viewBox="0 0 ${FRAME.w} ${FRAME.h}" preserveAspectRatio="xMidYMid slice" shape-rendering="crispEdges">` +
    '<defs><pattern id="fd-d2" width="2" height="2" patternUnits="userSpaceOnUse"><rect class="qz" width="1" height="1"/><rect class="qz" x="1" y="1" width="1" height="1"/></pattern>' +
    '<pattern id="fd-d4" width="4" height="4" patternUnits="userSpaceOnUse"><rect class="qz" width="1" height="1"/><rect class="qz" x="2" y="2" width="1" height="1"/></pattern></defs>' +
    `<rect class="qs" width="${FRAME.w}" height="${FRAME.h}"/><rect class="qz" width="${FRAME.w}" height="38"/>` +
    `<rect fill="url(#fd-d2)" y="38" width="${FRAME.w}" height="28"/><rect fill="url(#fd-d4)" y="66" width="${FRAME.w}" height="28"/>` +
    `<g id="fd-sky">${sky.svg('q')}</g>${dunes}</svg>`
  )
})()

/** Tile size of the pixel dig grid, in logical pixels. */
const TILE = 4

/**
 * The whole scene: the pixel dune, and the pixel excavation pit at the foot of the left side, uncovered across LAYERS
 * layers of pixel sand tiles by `share` (0 to 1). Finished layers clear away completely while the active unfinished
 * layer dithers at the cut ledge; a `found` fossil lies whole in the open pit with moonlit glints. The dig sits in its
 * own 400 by 250 pixel frame pinned to the lower left, away from the conversation's column and the prompt box:
 * everything of the dig after `<g id="fd-dig">` stays left of x 82 (328 px at 1600 wide).
 */
export function sceneSvg(fossil: Fossil, share: number, found: boolean): string {
  const sprite = spriteFor(fossil.id)
  const sw = sprite[0]!.length
  const sh = sprite.length
  const cx = 41
  const cy = 198
  const cols = Math.min(16, Math.max(8, Math.ceil((sw + 8) / TILE)))
  const rows = Math.min(9, Math.max(5, Math.ceil((sh + 6) / TILE)))
  const pw = cols * TILE
  const ph = rows * TILE
  const px0 = Math.max(5, Math.min(79 - pw, Math.round(cx - pw / 2)))
  const py0 = Math.round(cy - ph / 2)
  const px1 = px0 + pw
  const py1 = py0 + ph
  const shown = found ? 1 : Math.max(0, Math.min(1, share))

  // Organic squircle footprint for the excavation pit so the rim hugs the sprite cleanly.
  const inPit = (x: number, y: number, pad = 0): boolean => {
    const rx = (x - (px0 + pw / 2 - 0.5)) / (pw / 2 + pad)
    const ry = (y - (py0 + ph / 2 - 0.5)) / (ph / 2 + pad)
    return Math.abs(rx) ** 3 + Math.abs(ry) ** 3 <= 1
  }

  // The mound under the dig sits ahead of `<g id="fd-dig">` so it blends into the near dune while the dig stays bounded.
  const moundTop = (x: number): number => Math.round(py0 - 8 + ((x - cx) / 54) ** 2 * 28)
  const moundEnd = Math.min(FRAME.w, px1 + 32)
  const mound =
    `<path class="qn" d="${band(0, moundEnd, moundTop, () => FRAME.h)}"/>` +
    `<path class="qlip" d="${band(cx, moundEnd, moundTop, x => moundTop(x) + 1)}"/>`

  // Compact stepped pit floor path.
  const pitCols: [number, number, number][] = []
  for (let x = px0 - 1; x <= px1; x++) {
    let top = Infinity
    let bot = -Infinity
    for (let y = py0 - 1; y <= py1; y++) {
      if (inPit(x, y, 0.4)) {
        if (y < top) top = y
        if (y > bot) bot = y
      }
    }
    if (top <= bot) pitCols.push([x, top, bot + 1])
  }
  const pitA = pitCols[0]![0]
  const pitB = pitCols[pitCols.length - 1]![0] + 1
  const pitFloor = `<path class="qp" d="${band(pitA, pitB, x => pitCols[x - pitA]![1], x => pitCols[x - pitA]![2])}"/>`

  const dig = new Canvas()

  // The spoil heap piles up behind the pit's upper-right rim as sand is cleared, with a pixel trowel once underway.
  const heapW = Math.round(9 + shown * 13)
  const heapH = Math.round(3 + shown * 8)
  const hx = Math.min(78 - Math.floor(heapW / 2), px1 - 4)
  const hb = py0 - 3
  for (let dy = 0; dy < heapH; dy++) {
    const span = Math.round((heapW / 2) * (1 - dy / (heapH + 1)))
    for (let dx = -span; dx <= span; dx++) {
      const x = hx + dx
      const y = hb - dy
      if (x < 2 || x > 80) continue
      dig.set(x, y, dy === heapH - 1 ? 'g@.5' : dx === span ? 'g@.45' : dx > 0 ? 'n' : 'm')
    }
  }
  if (shown > 0.1) {
    dig.set(Math.max(2, hx - 2), hb, 'a@.75')
    dig.set(Math.min(80, hx + 2), hb - 1, 'a@.65')
  }
  if (shown > 0.25) {
    const tx = Math.min(76, hx + 2)
    const ty = hb - heapH + 1
    for (let i = 0; i < 6; i++) dig.set(tx + Math.floor(i / 2), ty - i, i === 5 ? 'mo@.85' : 'a@.85')
    dig.set(tx - 1, ty + 1, 'g@.85')
    dig.set(tx, ty + 1, 'mo@.75')
    dig.set(tx - 1, ty + 2, 'g@.65')
  }

  // Pit rim: shaded far wall away from the moon, moonlit lower-left edge facing it.
  for (let y = py0 - 3; y <= py1 + 2; y++) {
    for (let x = px0 - 3; x <= px1 + 2; x++) {
      if (inPit(x, y, 0.4)) {
        if (!inPit(x + 1, y - 1, 0.4)) dig.set(x, y, 'p')
        else if (found && (!inPit(x - 1, y, 0.4) || !inPit(x + 1, y, 0.4) || !inPit(x, y - 1, 0.4) || !inPit(x, y + 1, 0.4))) {
          dig.set(x, y, 'mo@.25')
        }
      } else if (inPit(x, y, 1.7)) {
        dig.set(x, y, y > cy + 2 || x < cx - 8 ? 'g@.48' : 'f')
      }
    }
  }

  // Four crisp moonlit glints frame a found fossil in the open pit.
  if (found) {
    for (const [gx, gy] of [[px0 + 4, py0 + 3], [px1 - 5, py0 + 3], [px0 + 5, py1 - 4], [px1 - 5, py1 - 4]] as const) {
      dig.set(gx, gy, 'mo@.9')
      dig.set(gx - 1, gy, 'mo@.3')
      dig.set(gx + 1, gy, 'mo@.3')
      dig.set(gx, gy - 1, 'mo@.3')
      dig.set(gx, gy + 1, 'mo@.3')
    }
  }

  // Paint the hand-drawn pixel sprite centered on the pit floor.
  paint(dig, sprite, px0 + Math.floor((pw - sw) / 2), py0 + Math.floor((ph - sh) / 2))

  // Layer-clearing pixel sand tiles: ordered organically from the moonlit center outward across LAYERS layers.
  // Completed layers are clear; the unfinished layer dithers away along the excavation ledge.
  const rng = seq(23)
  type Tile = { r: number; c: number; score: number; state: 'clear' | 'active' | 'full' }
  const grid: (Tile | null)[][] = Array.from({ length: rows }, () => Array<Tile | null>(cols).fill(null))
  const tiles: Tile[] = []
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (!inPit(px0 + c * TILE + TILE / 2, py0 + r * TILE + TILE / 2, 0.9)) continue
      const nx = (c + 0.5) / cols - 0.55
      const ny = (r + 0.5) / rows - 0.44
      const t: Tile = { r, c, score: Math.hypot(nx * 1.15, ny) + rng() * 0.2, state: 'full' }
      tiles.push(t)
      grid[r]![c] = t
    }
  }
  tiles.sort((a, b) => a.score - b.score)
  const total = tiles.length
  const fullLayers = found ? LAYERS : Math.floor(shown * LAYERS)
  const layerFrac = found ? 0 : shown * LAYERS - fullLayers
  // At 0 a center tile is brushed open so a sliver of bone shows where to dig.
  const clearedFull = found ? total : Math.max(1, Math.floor((fullLayers / LAYERS) * total))
  const activeEnd = found ? total : Math.max(clearedFull, Math.floor(((fullLayers + 1) / LAYERS) * total))

  tiles.forEach((t, idx) => {
    if (idx < clearedFull) t.state = 'clear'
    else if (idx < activeEnd && layerFrac > 0) t.state = 'active'
  })

  const isSand = (r: number, c: number): boolean => {
    if (r < 0 || r >= rows || c < 0 || c >= cols) return true
    const t = grid[r]![c]
    return !t || t.state === 'full'
  }

  for (const t of tiles) {
    if (t.state === 'clear') continue
    const x0 = px0 + t.c * TILE
    const y0 = py0 + t.r * TILE
    const openTop = !isSand(t.r - 1, t.c)
    const openBot = !isSand(t.r + 1, t.c)
    const openLeft = !isSand(t.r, t.c - 1)
    const openRight = !isSand(t.r, t.c + 1)
    for (let dy = 0; dy < TILE; dy++) {
      for (let dx = 0; dx < TILE; dx++) {
        const x = x0 + dx
        const y = y0 + dy
        if (!inPit(x, y, 0.4)) continue
        if (t.state === 'active') {
          if (layerFrac >= 0.66) {
            if ((x + y) % 2 !== 0 || x % 2 !== 0) continue
            dig.set(x, y, 'g@.4')
            continue
          }
          if (layerFrac >= 0.33 && (x + y) % 2 !== 0) continue
        }
        // Exposed cut ledges catch moonlight on top/right rims and cast shadow on bottom/left cut faces.
        let ink = 'n'
        if ((openBot && dy === TILE - 1) || (openLeft && dx === 0)) ink = 'f'
        else if ((openTop && dy === 0) || (openRight && dx === TILE - 1)) ink = 'g@.48'
        else if (((x * 19) ^ (y * 43)) % 37 === 0) ink = 'g@.3'
        else if ((t.r * 7 + t.c * 13) % 17 === 0 && dx === 1 && dy === 2) ink = 'a@.45'
        else if (((x * 37) ^ (y * 17)) % 23 === 0) ink = 'm'
        dig.set(x, y, ink)
      }
    }
  }

  return (
    // Two 400 by 250 pixel frames side by side in the window's box: the dune is cropped to fill it, while the dig keeps
    // its scale and stays pinned to the lower left so it clears the conversation column in every window shape.
    '<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%">' +
    STYLE +
    GROUND +
    `<svg width="100%" height="100%" viewBox="0 0 ${FRAME.w} ${FRAME.h}" preserveAspectRatio="xMinYMax meet" shape-rendering="crispEdges">${mound}<g id="fd-dig">${pitFloor}${dig.svg('q')}</g></svg>` +
    '</svg>'
  )
}

/**
 * A fossil on a small patch of night sand, for the collection: it reads the same in the app's light and dark modes. A
 * `chip` is drawn flat, since shading turns to mud at a few pixels; a card gives the bone its volume and a shadow, with
 * no filter, since the pane draws many at once.
 */
export function artSvg(fossil: Fossil, chip = false, isMorph = false): string {
  const p = PALETTE.night
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 120">' +
    // `.g` is a part not found yet, drawn faint inside a creature drawn whole; `.mo` is the amber morph, a chip's bone
    // drawn in the palette's amber.
    `<style>${css(p)}.g{opacity:.16}` +
    (chip
      ? `${isMorph ? `.mo .b,.mo .t{stroke:${p.amber}}.mo .f{fill:${p.amber}}` : ''}</style><rect class="near" width="220" height="120" rx="16"/><g${isMorph ? ' class="mo"' : ''} transform="translate(10 10)">${fossil.art}</g>`
      : `${lightCss(p)}.f{fill:url(#fd-vol)}.sh{opacity:.5}</style>` +
        `<defs><g id="fd-art">${fossil.art}</g>${VOLUME}${SHADE}</defs><rect class="near" width="220" height="120" rx="16"/>` +
        '<g class="sh" transform="translate(7 13)"><use href="#fd-art" filter="url(#fd-shade)"/></g><use href="#fd-art" transform="translate(10 10)"/>') +
    '</svg>'
  )
}

/** An empty part slot in the collection: a dashed outline and a "?" in the text's own ink, so it reads in both modes. */
export const slotSvg = (): string =>
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 120">' +
  '<rect x="3" y="3" width="214" height="114" rx="16" fill="currentColor" fill-opacity=".04" stroke="currentColor" stroke-opacity=".28" stroke-width="4" stroke-dasharray="12 10"/>' +
  '<text x="110" y="78" text-anchor="middle" font-size="52" font-family="system-ui,sans-serif" fill="currentColor" fill-opacity=".35">?</text></svg>'
