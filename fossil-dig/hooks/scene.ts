// The night dune behind the conversation, and the small drawings in the collection. Every color of both is in PALETTE.
import { SCALE } from './catalog'
import type { Fossil } from './catalog'

/** Night first, and a moonlit variant the scene takes in the app's light mode. */
export const PALETTE = {
  night: { sky: '#15141b', far: '#211f28', mid: '#2a2832', near: '#34313d', pit: '#0b0a0f', bone: '#e8e2d4', amber: '#c98a2b', grain: '#8d8798' },
  moonlit: { sky: '#dcd8e4', far: '#cdc7d3', mid: '#bfb8c6', near: '#aca4b4', pit: '#4a4452', bone: '#fbf7ee', amber: '#c98a2b', grain: '#7c7486' },
} as const

const css = (p: (typeof PALETTE)['night'] | (typeof PALETTE)['moonlit']): string =>
  `.sky{fill:${p.sky}}.far{fill:${p.far}}.mid{fill:${p.mid}}.near{fill:${p.near}}.pit{fill:${p.pit}}` +
  `.b{fill:none;stroke:${p.bone};stroke-width:5;stroke-linecap:round;stroke-linejoin:round}.f{fill:${p.bone}}` +
  `.a{fill:${p.amber};opacity:.85}.grain{fill:${p.grain}}.spoil{fill:${p.grain};opacity:.35}.star,.moon,.glow{fill:${p.bone}}`

const STYLE =
  `<style>${css(PALETTE.night)}.star{opacity:.45}.moon{opacity:.2}.glow{opacity:.1}` +
  `@media (prefers-color-scheme: light){${css(PALETTE.moonlit)}.star{opacity:0}.moon{opacity:.6}.glow{opacity:.3}}</style>`

const STARS = [
  [120, 90, 1.6], [260, 180, 1.2], [420, 70, 1.4], [610, 140, 1], [780, 60, 1.5], [930, 170, 1.1], [1080, 80, 1.3],
  [1210, 210, 1], [1460, 90, 1.4], [1530, 260, 1.1], [340, 300, 0.9], [1010, 300, 0.9],
]
  .map(([x, y, r]) => `<circle class="star" cx="${x}" cy="${y}" r="${r}"/>`)
  .join('')

/** The sky and the dunes, the same in every scene. */
const GROUND =
  '<rect class="sky" width="1600" height="1000"/>' +
  STARS +
  '<circle class="moon" cx="1240" cy="160" r="42"/>' +
  '<path class="far" d="M0 640Q260 560 560 610T1100 590T1600 600V1000H0Z"/>' +
  '<path class="mid" d="M0 760Q320 680 700 730T1300 700T1600 720V1000H0Z"/>' +
  '<path class="near" d="M0 860Q360 800 760 850T1600 830V1000H0Z"/>'

const r1 = (n: number): string => (Math.round(n * 10) / 10).toString()

/**
 * The whole scene: the dune, and the fossil at the foot of the left side, uncovered by `share` (0 to 1). A `found`
 * fossil lies whole on the sand with a faint glow. The dig sits in its own frame pinned to the lower left, away from the
 * conversation's column and the prompt box.
 */
export function sceneSvg(fossil: Fossil, share: number, found: boolean): string {
  const s = SCALE[fossil.size] * 1.15
  const w = 200 * s
  const h = 100 * s
  // Left of the prompt box and above its foot: the widest fossil still clears the column at 16:10.
  const cx = 250
  const cy = 730
  const top = cy - h / 2
  const bottom = cy + h / 2
  const shown = found ? 1 : Math.max(0, Math.min(1, share))
  // At 0 a sliver of bone shows, so the person sees where to dig; at 1 the sand lies below the fossil.
  const start = top + h * 0.3
  const sand = start + (bottom + 12 - start) * shown
  const x0 = cx - w / 2 - 30
  const x1 = cx + w / 2 + 30
  // The sand taken out piles up beside the pit.
  const pile = 6 + shown * h * 0.5
  const px = x1 + 34
  const base = bottom + 30
  const grains = [0.12, 0.3, 0.47, 0.66, 0.84]
    .map((t, i) => `<circle class="grain" cx="${r1(x0 + (x1 - x0) * t)}" cy="${r1(sand - 3 - (i % 2) * 4)}" r="2.2"/>`)
    .join('')
  const dig =
    `<path class="near" d="M0 1000V${r1(top + 10)}Q${r1(cx)} ${r1(top - 30)} ${r1(px + 120)} ${r1(top + 40)}Q${r1(px + 260)} ${r1(top + 90)} ${r1(px + 320)} 1000Z"/>` +
    (shown > 0 ? `<ellipse class="pit" cx="${cx}" cy="${r1(cy + 6)}" rx="${r1(w / 2 + 22)}" ry="${r1(h / 2 + 14)}" opacity="${r1(0.15 + shown * 0.35)}"/>` : '') +
    (found ? `<ellipse class="glow" cx="${cx}" cy="${cy}" rx="${r1(w / 2 + 40)}" ry="${r1(h / 2 + 32)}"/>` : '') +
    `<g transform="translate(${r1(cx - w / 2)} ${r1(top)}) scale(${r1(s)})">${fossil.art}</g>` +
    `<path class="near" d="M${r1(x0)} ${r1(sand)}Q${r1(x0 + (x1 - x0) / 4)} ${r1(sand - 8)} ${r1((x0 + x1) / 2)} ${r1(sand)}T${r1(x1)} ${r1(sand)}V1000H${r1(x0)}Z"/>` +
    grains +
    `<path class="spoil" d="M${r1(px - 70)} ${r1(base)}Q${r1(px)} ${r1(base - pile * 1.6)} ${r1(px + 70)} ${r1(base)}Z"/>`
  return (
    // Two frames side by side in the window's own box: the dune is cropped to fill it, while the dig keeps its scale
    // and stays pinned to the lower left. Nested in a cropped frame, the dig was cut off in a window narrower than 16:10.
    '<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="100%">' +
    STYLE +
    `<svg width="100%" height="100%" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice">${GROUND}</svg>` +
    `<svg width="100%" height="100%" viewBox="0 0 1600 1000" preserveAspectRatio="xMinYMax meet">${dig}</svg>` +
    '</svg>'
  )
}

/** A fossil on a small patch of night sand, for the collection: it reads the same in the app's light and dark modes. */
export function artSvg(fossil: Fossil): string {
  const p = PALETTE.night
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 220 120">' +
    `<style>${css(p)}</style>` +
    `<rect class="near" width="220" height="120" rx="16"/><g transform="translate(10 10)">${fossil.art}</g></svg>`
  )
}
