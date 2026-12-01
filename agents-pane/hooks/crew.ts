import type { Member, Status } from '../types'

/** The crew's colors, each read on light and dark alike. A drawing cannot use a theme key, so these are the mod's only fixed colors. */
export const PALETTE = ['#D85A30', '#7F77DD', '#1D9E75', '#D4537E', '#378ADD', '#BA7517']

/** One of the crew. Its head says what it is and its face how it is doing; with no `status` it just stands there. */
export type Look = {
  kind: Member['kind'] | 'main'
  /** The member's `order`, which picks its color; -1 is the app's own ink, for this session, a workflow and whoever is not known. */
  index: number
  status: Status | null
}

type Pose = 'open' | 'aside' | 'asleep' | 'dots' | 'happy' | 'sad'

const HEAD: Record<Look['kind'], string[]> = {
  main: ['..x.xx.x..', '..xxxxxx..'],
  agent: ['.....x....', '....x.....'],
  workflow: ['..x....x..', '..xx..xx..'],
  session: ['...xxxx...', 'xxxxxxxxxx'],
}
// The holes are the eyes: the pane shows through them, so they need no color of their own.
const EYES: Record<Pose, string[]> = {
  open: ['.xx.xx.xx.', '.xx.xx.xx.', '.xxxxxxxx.'],
  aside: ['.x.xx.xxx.', '.x.xx.xxx.', '.xxxxxxxx.'],
  asleep: ['.xxxxxxxx.', '.x..xx..x.', '.xxxxxxxx.'],
  dots: ['.xxxxxxxx.', '.xx.xx.xx.', '.xxxxxxxx.'],
  happy: ['.xx.xx.xx.', '.x.x..x.x.', '.xxxxxxxx.'],
  sad: ['.x.x..x.x.', '.xx.xx.xx.', '.xxx..xxx.'],
}
const POSE: Record<Status, Pose> = { running: 'open', started: 'aside', idle: 'asleep', stopped: 'dots', ended: 'dots', done: 'happy', failed: 'sad' }

export const CREW_W = 10
export const CREW_H = 9

/** Rows of pixels as one path, a run of neighbors at a time. */
const pixels = (rows: string[]): string =>
  rows.map((r, y) => [...r.matchAll(/x+/g)].map(m => `M${m.index} ${y}h${m[0].length}v1h-${m[0].length}z`).join('')).join('')

const grid = (look: Look): string[] => {
  const pose = look.status ? POSE[look.status] : 'open'
  const shoulders = pose === 'happy' ? ['x.xxxxxx.x', 'xxxxxxxxxx'] : ['..xxxxxx..', '.xxxxxxxx.']
  return [...HEAD[look.kind], ...shoulders, ...EYES[pose], '..xxxxxx..', '..xx..xx..']
}

/**
 * Two-frame hops, blinks and snores, as pixel creatures move. The resting state of each is a finished picture, which is all that
 * a person who asks for less motion gets.
 */
export const MOTION = '<style>.hop{animation:hop .9s infinite}.blink{opacity:0;animation:blink 3.6s infinite}.snore{animation:snore 2.4s infinite}'
  + '.go{opacity:0;offset-rotate:0deg;offset-distance:100%;animation:go 1.2s ease-in-out .2s}'
  + '@keyframes hop{0%,49%{transform:none}50%,100%{transform:translateY(-1px)}}@keyframes blink{0%,94%{opacity:0}95%,100%{opacity:1}}'
  + '@keyframes snore{0%,49%{opacity:.2}50%,100%{opacity:.8}}'
  + '@keyframes go{0%{opacity:1;offset-distance:0%}90%{opacity:1;offset-distance:100%}100%{opacity:0;offset-distance:100%}}'
  + '@media (prefers-reduced-motion:reduce){*{animation:none!important}}</style>'

/** The creature's shapes, one unit to a pixel. Its moving parts stay still in a drawing without `MOTION`. */
export const critter = (look: Look, isMoving: boolean): string => {
  const ink = look.index < 0 ? 'currentColor' : PALETTE[look.index % PALETTE.length]!
  const body = `<path d="${pixels(grid(look))}"/>`
  // Out of step with its neighbors, the same way at every redraw.
  const delay = ` style="animation-delay:-${((Math.max(0, look.index) * 37) % 90) / 100}s"`
  const isOver = look.status === 'stopped' || look.status === 'ended'
  const moving = isMoving && look.status === 'running' ? `<g class="hop"${delay}>${body}<path class="blink"${delay} d="M3 4h1v2h-1zM6 4h1v2h-1z"/></g>` : body
  const snore = isMoving && look.status === 'idle' ? `<path class="snore"${delay} fill="currentColor" stroke="none" d="${pixels(['xxxx', '..x.', '.x..', 'xxxx'])}" transform="translate(10.6 -.6) scale(.7)"/>` : ''
  return `<g fill="${ink}" stroke="none" shape-rendering="crispEdges"${isOver ? ' opacity=".5"' : ''}>${moving}</g>${snore}`
}

/** A line of the crew standing together, `scale` pixels to each of theirs. */
export const crewSvg = (looks: Look[], scale: number, isMoving: boolean): { source: string; width: number; height: number } => {
  // Room between two for a snore, and above all of them for a hop.
  const step = isMoving ? CREW_W + 4 : CREW_W
  const [w, h, top] = [step * looks.length, CREW_H + (isMoving ? 1 : 0), isMoving ? 1 : 0]
  const line = looks.map((look, i) => `<g transform="translate(${i * step} ${top})">${critter(look, isMoving)}</g>`).join('')
  return {
    source: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w * scale}" height="${h * scale}">${isMoving ? MOTION : ''}${line}</svg>`,
    width: w * scale,
    height: h * scale,
  }
}

/** A face to each state for the terminal, which draws no Svg: there no mark or name stands beside them, so no two are alike. */
export const FACE: Record<Status, string> = {
  running: '[o_o]', started: '[._.]', idle: '[-_-]', done: '[^_^]', failed: '[x_x]', stopped: '[=_=]', ended: '[~_~]',
}
