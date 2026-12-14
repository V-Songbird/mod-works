// The night dune behind the conversation, and the small drawings in the collection. Every color of both is in PALETTE:
// the detail (sky depth, ripples, dig tiles, spoil heap, moonlight) is drawn from those colors at an opacity.
import { spriteFor } from './art'
import { PARTS_BY_CREATURE } from './catalog'
import type { Creature, Fossil } from './catalog'
import { LAYERS } from './dig'
import { band, Canvas, FRAME, paint, seq } from './pixel'

/** Night first, and a moonlit variant the scene takes in the app's light mode. */
export const PALETTE = {
  night: { sky: '#15141b', far: '#211f28', mid: '#2a2832', near: '#34313d', pit: '#0b0a0f', bone: '#e8e2d4', amber: '#c98a2b', grain: '#8d8798' },
  moonlit: { sky: '#e6e2ec', far: '#d2ccd9', mid: '#b8b0c2', near: '#968ca3', pit: '#2c2735', bone: '#fbf7ee', amber: '#c98a2b', grain: '#7c7486' },
} as const

type Palette = (typeof PALETTE)['night'] | (typeof PALETTE)['moonlit']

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

/**
 * Styles for pixel collection chips, cards and trophy plaques: always on night sand so they read the same in light and
 * dark modes. `.g` fades missing parts in a creature's progress grid; `.mo` recolors a morph chip's bone in amber.
 */
const CARD_STYLE =
  `<style>${pixelCss(PALETTE.night)}.g{opacity:.18}` +
  `.mo .qbh{fill:${PALETTE.night.amber}}.mo .qbm{fill:${PALETTE.night.amber};fill-opacity:.8}.mo .qbs{fill:${PALETTE.night.amber};fill-opacity:.5}</style>`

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
