// The night dune behind the conversation, and the small drawings in the collection. Every color of both is in PALETTE:
// the detail (sky depth, ripples, strata, the spoil heap, moonlight) is drawn from those colors at an opacity.
import { SCALE } from './catalog'
import type { Fossil } from './catalog'
import { band, Canvas, FRAME, seq } from './pixel'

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
 * The bone's surface on the dune, as filters on its one drawing: a soft shadow in the pit's color; the moonlit edge;
 * and relief, its height the drawing's own edge softened plus fine noise for a pitted, porous bone, lit by the moon
 * from the upper right with a diffuse light that shades it and a specular one for its highlights.
 */
const SHADE =
  '<filter id="fd-shade" x="-10%" y="-15%" width="120%" height="130%">' +
  '<feFlood class="fl-sh"/><feComposite in2="SourceAlpha" operator="in"/><feGaussianBlur stdDeviation="3.4"/></filter>'
const SURFACE =
  SHADE +
  '<filter id="fd-moon"><feFlood class="fl-lit"/><feComposite in2="SourceAlpha" operator="in"/></filter>' +
  '<filter id="fd-relief" x="-3%" y="-6%" width="106%" height="112%" color-interpolation-filters="sRGB">' +
  '<feGaussianBlur in="SourceAlpha" stdDeviation="1.3" result="edge"/>' +
  '<feTurbulence type="fractalNoise" baseFrequency=".5" numOctaves="2" seed="7" result="noise"/>' +
  // The edge rises to .86 at most, so the noise still pits the bone's middle instead of clipping at full height.
  '<feComposite in="noise" in2="edge" operator="arithmetic" k2=".13" k3=".86" result="height"/>' +
  '<feDiffuseLighting in="height" class="lt" surfaceScale="3" diffuseConstant="1.12" result="shade"><feDistantLight azimuth="-45" elevation="55"/></feDiffuseLighting>' +
  '<feSpecularLighting in="height" class="lt" surfaceScale="3" specularConstant=".6" specularExponent="20" result="shine"><feDistantLight azimuth="-45" elevation="35"/></feSpecularLighting>' +
  '<feComposite in="SourceGraphic" in2="shade" operator="arithmetic" k1="1.04" result="body"/>' +
  '<feComposite in="shine" in2="SourceAlpha" operator="in" result="gloss"/>' +
  '<feComposite in="gloss" in2="body" operator="arithmetic" k2=".55" k3="1"/></filter>'

/** The dig's own classes: the sand's lines and marks, the strata and the tool, each from a palette color. */
const sceneCss = (p: Palette): string =>
  lightCss(p) +
  `.rip{fill:none;stroke:${p.grain};stroke-width:2;stroke-linecap:round}` +
  `.dot{fill:${p.grain}}.cap{fill:${p.grain}}.clump{fill:${p.amber}}` +
  `.st{fill:none;stroke-linecap:round}.s1{stroke:${p.grain}}.s2{stroke:${p.amber}}.s3{stroke:${p.pit}}` +
  `.tool{fill:none;stroke:${p.grain};stroke-width:5;stroke-linecap:round}.blade{fill:${p.grain}}`

/**
 * The pixel sky's and dunes' inks (`q` and the canvas's class): a tone of the palette, its shades at an opacity. The
 * zenith darkens with the pit at night and with the far sand in light mode; the stars go out in light mode.
 */
const pixelCss = (p: Palette): string =>
  `.qs{fill:${p.sky}}.qf{fill:${p.far}}.qm{fill:${p.mid}}.qn{fill:${p.near}}.qg{fill:${p.grain}}.qmo{fill:${p.bone}}`
const PIXEL_NIGHT =
  `${pixelCss(PALETTE.night)}.qst{fill:${PALETTE.night.bone}}.qz{fill:${PALETTE.night.pit};fill-opacity:.8}` +
  `.qsh{fill:${PALETTE.night.pit};fill-opacity:.4}.qlip{fill:${PALETTE.night.grain};fill-opacity:.45}`
const PIXEL_MOONLIT =
  `${pixelCss(PALETTE.moonlit)}.qst{fill-opacity:0}.qz{fill:${PALETTE.moonlit.far};fill-opacity:.55}` +
  `.qsh{fill:${PALETTE.moonlit.pit};fill-opacity:.2}.qlip{fill:${PALETTE.moonlit.bone};fill-opacity:.6}`

const STYLE =
  `<style>${css(PALETTE.night)}${sceneCss(PALETTE.night)}${PIXEL_NIGHT}` +
  `.glow{opacity:.1}.rip{opacity:.18}.dot{opacity:.22}.sh{opacity:.42}` +
  `.lit{opacity:.9}.f{fill:url(#fd-vol)}` +
  `.spoil{opacity:.5}.cap{opacity:.25}.clump{opacity:.3}.tool{opacity:.7}.blade{opacity:.6}` +
  `@media (prefers-color-scheme: light){${css(PALETTE.moonlit)}${sceneCss(PALETTE.moonlit)}${PIXEL_MOONLIT}` +
  `.lit{opacity:0}.f{fill:url(#fd-vol)}.glow{opacity:.2}` +
  `.rip{opacity:.3}.dot{opacity:.28}.sh{opacity:.26}.cap{opacity:.35}.clump{opacity:.4}}</style>`

const r1 = (n: number): string => (Math.round(n * 10) / 10).toString()

/** The sand's grain, for the mound under the dig. */
const SAND =
  '<pattern id="fd-sand" width="23" height="17" patternUnits="userSpaceOnUse">' +
  '<circle class="dot" cx="4" cy="5" r="1"/><circle class="dot" cx="15" cy="2" r=".8"/><circle class="dot" cx="11" cy="12" r="1.1"/></pattern>'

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

/**
 * The whole scene: the dune, and the fossil at the foot of the left side, uncovered by `share` (0 to 1). A `found`
 * fossil lies whole on the sand with a faint glow. The dig sits in its own frame pinned to the lower left, away from the
 * conversation's column and the prompt box: everything of the dig after `<g id="fd-dig">` stays left of x 330.
 */
export function sceneSvg(fossil: Fossil, share: number, found: boolean): string {
  // The largest drawing is held to the colossal scale, so the widest dig still clears the column and its veil, about
  // 900 wide with the fade, in a window 1600 wide.
  const s = Math.min(SCALE[fossil.size] * 1.15, 1.65) * 0.8
  const w = 200 * s
  const h = 100 * s
  const cx = 165
  const cy = 740
  const top = cy - h / 2
  const bottom = cy + h / 2
  const shown = found ? 1 : Math.max(0, Math.min(1, share))
  // At 0 a sliver of bone shows, so the person sees where to dig; at 1 the sand lies below the fossil.
  const start = top + h * 0.3
  const sand = start + (bottom + 12 - start) * shown
  const x0 = cx - w / 2 - 30
  const x1 = cx + w / 2 + 30
  const rx = w / 2 + 22
  const ry = h / 2 + 14
  // The sand taken out piles up behind the pit's far rim, toward the moon side.
  const half = 26 + shown * 26
  const hx = Math.min(x1 - 6 - half, 300)
  const hb = top - 4
  const peak = hb - 8 - shown * 46
  const heap =
    `<path class="spoil" d="M${r1(hx - half)} ${r1(hb)}Q${r1(hx - half / 3)} ${r1(peak)} ${r1(hx)} ${r1(peak)}Q${r1(hx + half / 3)} ${r1(peak)} ${r1(hx + half)} ${r1(hb)}Z"/>` +
    `<path class="cap" d="M${r1(hx - half * 0.55)} ${r1(peak + (hb - peak) * 0.35)}Q${r1(hx)} ${r1(peak - 3)} ${r1(hx + half * 0.5)} ${r1(peak + (hb - peak) * 0.3)}Q${r1(hx)} ${r1(peak + 6)} ${r1(hx - half * 0.55)} ${r1(peak + (hb - peak) * 0.35)}Z"/>` +
    [-0.5, -0.1, 0.35, 0.7]
      .map((t, i) => `<ellipse class="clump" cx="${r1(hx + half * t)}" cy="${r1(hb - 5 - (i % 2) * 6 * shown)}" rx="${r1(4 + i)}" ry="3"/>`)
      .join('') +
    (shown > 0.25
      ? `<path class="tool" d="M${r1(hx + half * 0.2)} ${r1(peak + 10)}L${r1(hx + half * 0.45)} ${r1(peak - 34)}"/>` +
        `<path class="blade" d="M${r1(hx + half * 0.12)} ${r1(peak + 6)}L${r1(hx + half * 0.32)} ${r1(peak + 18)}L${r1(hx + half * 0.24)} ${r1(peak + 26)}L${r1(hx + half * 0.06)} ${r1(peak + 14)}Z"/>`
      : '')
  // The pit's walls show the layers the dig cut through, clearer as it goes down.
  const strata = [0.18, 0.36, 0.52, 0.7, 0.86]
    .map((t, i) => {
      const y = top - ry + 14 + (h + 2 * ry - 14) * t * 0.6
      return `<path class="st s${(i % 3) + 1}" stroke-width="${3 + (i % 2) * 3}" opacity="${r1(0.12 + shown * 0.3)}" d="M${r1(cx - rx)} ${r1(y)}Q${r1(cx)} ${r1(y + 8 - i * 3)} ${r1(cx + rx)} ${r1(y - 4)}"/>`
    })
    .join('')
  const grains = [0.12, 0.3, 0.47, 0.66, 0.84]
    .map((t, i) => `<circle class="grain" cx="${r1(x0 + (x1 - x0) * t)}" cy="${r1(sand - 3 - (i % 2) * 4)}" r="2.2"/>`)
    .join('')
  const marks = [0.22, 0.58]
    .map(t => `<path class="rip" d="M${r1(x0 + (x1 - x0) * t)} ${r1(sand + 22)}Q${r1(x0 + (x1 - x0) * (t + 0.06))} ${r1(sand + 17)} ${r1(x0 + (x1 - x0) * (t + 0.12))} ${r1(sand + 22)}"/>`)
    .join('')
  const at = (dx: number, dy: number): string => `translate(${r1(cx - w / 2 + dx)} ${r1(top + dy)}) scale(${r1(s)})`
  // The mound's crest passes about 12 above the pit's far rim (top - 8), so the rim never rises over its edge.
  const mound = `M0 1000V${r1(top + 10)}Q${r1(cx)} ${r1(top - 65)} ${r1(x1 + 120)} ${r1(top + 40)}Q${r1(x1 + 260)} ${r1(top + 90)} ${r1(x1 + 320)} 1000Z`
  const dig =
    // The drawing is written once and used three times; its lighting lives here, ahead of the dig it is measured by.
    `<defs><g id="fd-art">${fossil.art}</g>${VOLUME}${SURFACE}${SAND}</defs>` +
    `<path class="near" d="${mound}"/><path fill="url(#fd-sand)" d="${mound}"/>` +
    '<g id="fd-dig">' +
    `<clipPath id="fd-pit"><ellipse cx="${cx}" cy="${r1(cy + 6)}" rx="${r1(rx)}" ry="${r1(ry)}"/></clipPath>` +
    heap +
    (shown > 0
      ? `<ellipse class="pit" cx="${cx}" cy="${r1(cy + 6)}" rx="${r1(rx)}" ry="${r1(ry)}" opacity="${r1(0.15 + shown * 0.35)}"/>` +
        `<g clip-path="url(#fd-pit)">${strata}</g>`
      : '') +
    (found ? `<ellipse class="glow" cx="${cx}" cy="${cy}" rx="${r1(w / 2 + 30)}" ry="${r1(h / 2 + 16)}"/>` : '') +
    // The moon stands to the upper right: the bone's soft shadow falls down and left, a moonlit silhouette just under
    // the bone shows only along its moonward edges, and the bone itself is lit in relief.
    `<g class="sh" transform="${at(-3, 4)}"><use href="#fd-art" filter="url(#fd-shade)"/></g>` +
    `<g class="lit" transform="${at(1.2, -1.6)}"><use href="#fd-art" filter="url(#fd-moon)"/></g>` +
    `<g transform="${at(0, 0)}"><use href="#fd-art" filter="url(#fd-relief)"/></g>` +
    `<path class="near" d="M${r1(x0)} ${r1(sand)}Q${r1(x0 + (x1 - x0) / 4)} ${r1(sand - 8)} ${r1((x0 + x1) / 2)} ${r1(sand)}T${r1(x1)} ${r1(sand)}V1000H${r1(x0)}Z"/>` +
    grains +
    marks +
    '</g>'
  return (
    // Two frames side by side in the window's own box: the dune is cropped to fill it, while the dig keeps its scale
    // and stays pinned to the lower left. Nested in a cropped frame, the dig was cut off in a window narrower than 16:10.
    '<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%">' +
    STYLE +
    GROUND +
    `<svg width="100%" height="100%" viewBox="0 0 1600 1000" preserveAspectRatio="xMinYMax meet">${dig}</svg>` +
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
