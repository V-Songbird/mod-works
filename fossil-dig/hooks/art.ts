// The drawings of every part and every assembled creature, from one set of primitives: a bone, a chain of vertebrae,
// ribs, a skull, a jaw, a crescent (claw, tusk, spike), a fan of rays (fins), an oval and a pelvis. Each creature is
// posed once, as one skeleton whose pieces are tagged with the part they belong to; a part's drawing is its own pieces
// fitted into the 200 by 100 box, and the assembled drawing is all of them. So a new creature is a pose, not a set of
// hand-drawn pieces, and a part always looks like the bone it is in the skeleton.
//
// Ink: `f` a bone fill (openings are holes cut with evenodd), `b` a bone stroke that thins to `t` when the drawing is
// small, `t` a thin stroke for fine detail, `a` an amber fill.
import { spriteOf } from './pixel'

type P = readonly [number, number]
type Cmd = readonly ['M' | 'L', P] | readonly ['Q', P, P] | readonly ['C', P, P, P] | readonly ['Z']
type Ink = 'f' | 'b' | 't' | 'a'
type Piece = { ink: Ink; d: Cmd[]; holes?: Cmd[] } | { ink: Ink; c: P; r: number }

const add = (a: P, b: P): P => [a[0] + b[0], a[1] + b[1]]
const sub = (a: P, b: P): P => [a[0] - b[0], a[1] - b[1]]
const mul = (a: P, k: number): P => [a[0] * k, a[1] * k]
const unit = (a: P): P => mul(a, 1 / Math.hypot(a[0], a[1]))
/** The normal a quarter turn clockwise: below a line drawn to the right, above one drawn to the left. */
const perp = (a: P): P => [-a[1], a[0]]
const mix = (a: number, b: number, t: number): number => a + (b - a) * t
const lerp = (a: P, b: P, t: number): P => [mix(a[0], b[0], t), mix(a[1], b[1], t)]
/** Degrees, clockwise on screen from the right. */
const dir = (deg: number): P => [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)]
const qp = (a: P, c: P, b: P, t: number): P => add(add(mul(a, (1 - t) ** 2), mul(c, 2 * t * (1 - t))), mul(b, t * t))
const qd = (a: P, c: P, b: P, t: number): P => add(mul(sub(c, a), 2 * (1 - t)), mul(sub(b, c), 2 * t))

/** A local frame at `o` turned by `deg`. */
const frame =
  (o: P, deg: number) =>
  (x: number, y: number): P => {
    const [c, s] = dir(deg)
    return [o[0] + x * c - y * s, o[1] + x * s + y * c]
  }

const fill = (d: Cmd[], holes?: Cmd[], ink: Ink = 'f'): Piece => (holes?.length ? { ink, d, holes } : { ink, d })
const dot = (c: P, r: number): Piece => ({ ink: 'f', c, r })

/** A closed oval, as four curves so it survives any turn of the frame. */
function oval(c: P, rx: number, ry: number, deg = 0): Cmd[] {
  const L = frame(c, deg)
  const kx = rx * 0.5523
  const ky = ry * 0.5523
  return [
    ['M', L(rx, 0)],
    ['C', L(rx, ky), L(kx, ry), L(0, ry)],
    ['C', L(-kx, ry), L(-rx, ky), L(-rx, 0)],
    ['C', L(-rx, -ky), L(-kx, -ry), L(0, -ry)],
    ['C', L(kx, -ry), L(rx, -ky), L(rx, 0)],
    ['Z'],
  ]
}

/** A long bone from `a` to `b`, `w` thick, waisted, with two knobs at each end (one with `ends` 1). */
function bone(a: P, b: P, w: number, ends: 1 | 2 = 2): Piece[] {
  const u = unit(sub(b, a))
  const n = perp(u)
  const m = lerp(a, b, 0.5)
  const at = (p: P, side: number, k: number): P => add(p, mul(n, side * k))
  const shaft = fill([
    ['M', at(a, 1, w / 2)],
    ['Q', at(m, 1, w * 0.3), at(b, 1, w / 2)],
    ['L', at(b, -1, w / 2)],
    ['Q', at(m, -1, w * 0.3), at(a, -1, w / 2)],
    ['Z'],
  ])
  const knobs =
    ends === 2
      ? [a, b].flatMap((p, i) => [1, -1].map(s => dot(add(at(p, s, w * 0.3), mul(u, (i ? 1 : -1) * w * 0.12)), w * 0.45)))
      : [dot(a, w * 0.6), dot(b, w * 0.6)]
  return [shaft, ...knobs]
}

/** A tapering horn along a curve from `a` through `c` to the point `b`, `w` wide at its root; a knob there if asked. */
function crescent(a: P, c: P, b: P, w: number, knob = false): Piece[] {
  const n0 = perp(unit(sub(c, a)))
  const n1 = perp(unit(sub(b, a)))
  const horn = fill([
    ['M', add(a, mul(n0, w / 2))],
    ['Q', add(c, mul(n1, w * 0.32)), b],
    ['Q', add(c, mul(n1, -w * 0.32)), add(a, mul(n0, -w / 2))],
    ['Q', add(a, mul(unit(sub(a, c)), w * 0.6)), add(a, mul(n0, w / 2))],
    ['Z'],
  ])
  return knob ? [horn, dot(a, w * 0.55)] : [horn]
}

/** A claw from `a`, `len` long toward `deg`, curling by `curl` (positive turns clockwise). */
const claw = (a: P, deg: number, len: number, w: number, curl: number): Piece[] => {
  const tip = add(a, mul(dir(deg + curl * 40), len))
  const c = add(a, mul(dir(deg - curl * 25), len * 0.6))
  return crescent(a, c, tip, w, true)
}

/**
 * Vertebrae along a curve from `a` through `c` to `b`: `n` round centra from radius `r0` to `r1`, each with a spine of
 * `h0` to `h1` on the `side` side (1 is the normal's side), and chevrons of `chev` times that on the other.
 */
function vertebrae(a: P, c: P, b: P, n: number, r0: number, r1: number, h0: number, h1: number, side = 1, chev = 0): Piece[] {
  const out: Piece[] = []
  const spines: Cmd[] = []
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n
    const p = qp(a, c, b, t)
    const u = unit(qd(a, c, b, t))
    const m = mul(perp(u), side)
    const r = mix(r0, r1, t)
    const h = mix(h0, h1, t)
    out.push(dot(p, r))
    if (h > 0) spines.push(['M', add(p, mul(m, r * 0.6))], ['L', add(add(p, mul(m, r + h)), mul(u, h * 0.25))])
    if (chev > 0) spines.push(['M', add(p, mul(m, -r * 0.6))], ['L', add(add(p, mul(m, -(r + h * chev))), mul(u, h * chev * 0.35))])
  }
  return [{ ink: 'b', d: spines }, ...out]
}

/** Ribs hung from a curve: `n` of them between `from` and `to` along it, `len(t)` long, bowed, swept back by `sweep`. */
function ribs(a: P, c: P, b: P, n: number, len: (t: number) => number, sweep: number, side = 1, from = 0.1, to = 0.9): Piece {
  const d: Cmd[] = []
  for (let i = 0; i < n; i++) {
    const t = mix(from, to, n === 1 ? 0.5 : i / (n - 1))
    const p = qp(a, c, b, t)
    const u = unit(qd(a, c, b, t))
    const m = mul(perp(u), side)
    const l = len(t)
    d.push(['M', p], ['Q', add(add(p, mul(m, l * 0.55)), mul(u, l * 0.22)), add(add(p, mul(m, l)), mul(u, -l * sweep))])
  }
  return { ink: 'b', d }
}

type SkullShape = {
  /** Snout height against the skull's depth. */ snout: number
  /** How far the crown rises above the back. */ dome: number
  /** Where the crown peaks, along the length. */ crown: number
  /** The eye socket: along, across (of the depth, 0 the middle), radius (of the depth). */ orbit: readonly [number, number, number]
  /** An opening before the eye: along, across, half-length (of the length), half-height (of the depth). */ fen?: readonly [number, number, number, number]
  /** The nostril: along, across, radius (of the depth). */ nos?: readonly [number, number, number]
  teeth?: number
  tooth?: number
  /** How far the underside sags. */ sag?: number
}

/** A skull from its back at `o` toward `deg`: `len` long, `dep` deep, shaped by `s`. */
function skull(o: P, deg: number, len: number, dep: number, s: SkullShape): Piece[] {
  const L = frame(o, deg)
  const tip: P = [len, (dep * s.snout) / 2]
  const under: P = [len * 0.5, dep * (0.5 + (s.sag ?? 0))]
  const back: P = [0, dep * 0.3]
  const d: Cmd[] = [
    ['M', L(...back)],
    ['Q', L(-dep * 0.3, -dep * 0.05), L(len * 0.06, -dep * 0.5)],
    ['Q', L(len * s.crown, -dep * (0.5 + s.dome)), L(len, (-dep * s.snout) / 2)],
    ['Q', L(len + dep * s.snout * 0.45, 0), L(...tip)],
    ['Q', L(...under), L(...back)],
    ['Z'],
  ]
  const holes: Cmd[] = [...oval(L(len * s.orbit[0], dep * s.orbit[1]), dep * s.orbit[2], dep * s.orbit[2], deg)]
  if (s.fen) holes.push(...oval(L(len * s.fen[0], dep * s.fen[1]), len * s.fen[2], dep * s.fen[3], deg))
  if (s.nos) holes.push(...oval(L(len * s.nos[0], dep * s.nos[1]), dep * s.nos[2], dep * s.nos[2], deg))
  const out = [fill(d, holes)]
  if (s.teeth) {
    const teeth: Cmd[] = []
    for (let i = 0; i < s.teeth; i++) {
      const p = qp(tip, under, back, mix(0.08, 0.6, i / Math.max(1, s.teeth - 1)))
      teeth.push(['M', L(p[0], p[1] - 1)], ['L', L(p[0] - (s.tooth ?? 4) * 0.25, p[1] + (s.tooth ?? 4))])
    }
    out.unshift({ ink: 't', d: teeth })
  }
  return out
}

/** A lower jaw from its back at `o` toward `deg`, its teeth pointing up; a window cut in it with `hole`. */
function jaw(o: P, deg: number, len: number, dep: number, teeth: number, tooth: number, hole = false): Piece[] {
  const L = frame(o, deg)
  const top: [P, P, P] = [[0, -dep * 0.2], [len * 0.5, dep * 0.05], [len, 0]]
  const d: Cmd[] = [
    ['M', L(...top[0])],
    ['Q', L(...top[1]), L(...top[2])],
    ['Q', L(len + dep * 0.25, dep * 0.15), L(len * 0.97, dep * 0.35)],
    ['Q', L(len * 0.45, dep * 1.05), L(0, dep * 0.9)],
    ['Q', L(-dep * 0.3, dep * 0.35), L(...top[0])],
    ['Z'],
  ]
  const out = [fill(d, hole ? oval(L(len * 0.3, dep * 0.45), len * 0.09, dep * 0.17, deg) : undefined)]
  if (teeth) {
    const t: Cmd[] = []
    for (let i = 0; i < teeth; i++) {
      const p = qp(...top, mix(0.35, 0.95, i / Math.max(1, teeth - 1)))
      t.push(['M', L(p[0], p[1] + 1)], ['L', L(p[0] + tooth * 0.2, p[1] - tooth)])
    }
    out.unshift({ ink: 't', d: t })
  }
  return out
}

/**
 * A fin: a membrane spread over rays at the given angles and lengths, each rooted `along` units down a base that runs
 * from `o` toward `baseDeg`; the gaps between rays are cut as slits.
 */
function fan(o: P, baseDeg: number, rays: readonly (readonly [number, number, number])[]): Piece[] {
  const roots = rays.map(([, , along]): P => add(o, mul(dir(baseDeg), along)))
  const tips = rays.map(([deg, l], i) => add(roots[i]!, mul(dir(deg), l)))
  // The edge bows out a little between rays, so a fin is soft rather than faceted.
  const bow = (i: number): Cmd => {
    const root = lerp(roots[i - 1]!, roots[i]!, 0.5)
    return ['Q', add(root, mul(sub(lerp(tips[i - 1]!, tips[i]!, 0.5), root), 1.12)), tips[i]!]
  }
  const edge: Cmd[] = [['M', roots[0]!], ['L', tips[0]!], ...tips.slice(1).map((_, i) => bow(i + 1)), ...roots.slice(1).reverse().map((r): Cmd => ['L', r]), ['Z']]
  const slits = tips.slice(1).flatMap((t, i) => {
    const root = lerp(roots[i]!, roots[i + 1]!, 0.5)
    const mid = lerp(lerp(root, t, 0.5), lerp(root, tips[i]!, 0.5), 0.5)
    const [dx, dy] = sub(lerp(t, tips[i]!, 0.5), root)
    const l = Math.hypot(dx, dy)
    return oval(lerp(root, mid, 1.15), l * 0.28, Math.max(0.8, l * 0.045), (Math.atan2(dy, dx) * 180) / Math.PI)
  })
  return [fill(edge, slits)]
}

/**
 * A hip seen from the side, its socket at `c`, `s` across, facing right: a blade `tall` high above, a pubis forward and
 * an ischium back, both `long` times their usual length, the pubis ending in a foot with `boot`.
 */
function pelvis(c: P, s: number, tall = 1, long = 1, boot = false): Piece[] {
  const L = frame(c, 0)
  const blade = fill(
    [
      ['M', L(-s * 1.1, -s * 0.2)],
      ['Q', L(-s * 0.9, -s * 0.95 * tall), L(0, -s * 0.85 * tall)],
      ['Q', L(s * 1.1, -s * 0.95 * tall), L(s, -s * 0.15)],
      ['Q', L(0, s * 0.45), L(-s * 1.1, -s * 0.2)],
      ['Z'],
    ],
    oval(L(0, -s * 0.3), s * 0.26, s * 0.26),
  )
  const foot = L(s * (0.35 + 0.6 * long), s * (0.05 + 1.05 * long))
  return [
    blade,
    ...bone(L(s * 0.35, s * 0.05), foot, s * 0.3, 1),
    ...bone(L(-s * 0.4, 0), L(-s * (0.4 + 0.45 * long), s * 0.95 * long), s * 0.26, 1),
    ...(boot ? [fill(oval(foot, s * 0.45, s * 0.2))] : []),
  ]
}

/** A rounded band across `x0` to `x1`, from `y0` to `y1`: one segment of a shell. */
const band = (x0: number, x1: number, y0: number, y1: number): Cmd[] => {
  const r = Math.min(2.5, (x1 - x0) / 2, (y1 - y0) / 2)
  return [
    ['M', [x0, y0 + r]],
    ['Q', [x0, y0], [x0 + r, y0]],
    ['L', [x1 - r, y0]],
    ['Q', [x1, y0], [x1, y0 + r]],
    ['L', [x1, y1 - r]],
    ['Q', [x1, y1], [x1 - r, y1]],
    ['L', [x0 + r, y1]],
    ['Q', [x0, y1], [x0, y1 - r]],
    ['Z'],
  ]
}

const movedCmd = (c: Cmd, f: (p: P) => P): Cmd => {
  switch (c[0]) {
    case 'Z':
      return c
    case 'Q':
      return ['Q', f(c[1]), f(c[2])]
    case 'C':
      return ['C', f(c[1]), f(c[2]), f(c[3])]
    default:
      return [c[0], f(c[1])]
  }
}

/** Every point of the pieces moved by `f`; a dot's radius scaled by `k`. */
const moved = (ps: Piece[], f: (p: P) => P, k = 1): Piece[] =>
  ps.map(p => ('c' in p ? { ...p, c: f(p.c), r: p.r * k } : { ...p, d: p.d.map(c => movedCmd(c, f)), holes: p.holes?.map(c => movedCmd(c, f)) }))
const mirrorX = (ps: Piece[], x: number) => moved(ps, ([px, py]) => [2 * x - px, py])
const mirrorY = (ps: Piece[], y: number) => moved(ps, ([px, py]) => [px, 2 * y - py])
const mirrorCmds = (d: Cmd[], y: number) => d.map(c => movedCmd(c, ([px, py]) => [px, 2 * y - py]))

// ─── Fitting into the box ────────────────────────────────────────────────────────────────────────────────────────────

const pointsOf = (c: Cmd): P[] => (c[0] === 'Z' ? [] : c[0] === 'Q' ? [c[1], c[2]] : c[0] === 'C' ? [c[1], c[2], c[3]] : [c[1]])

function boundsOf(ps: Piece[]): [number, number, number, number] {
  let x0 = Infinity
  let y0 = Infinity
  let x1 = -Infinity
  let y1 = -Infinity
  const see = ([x, y]: P, r = 0) => {
    x0 = Math.min(x0, x - r)
    y0 = Math.min(y0, y - r)
    x1 = Math.max(x1, x + r)
    y1 = Math.max(y1, y + r)
  }
  for (const p of ps) {
    if ('c' in p) see(p.c, p.r)
    else for (const c of [...p.d, ...(p.holes ?? [])]) pointsOf(c).forEach(q => see(q))
  }
  return [x0, y0, x1, y1]
}

const n1 = (n: number): string => (Math.round(n * 10) / 10).toString()
const pathOf = (d: Cmd[]): string => d.map(c => c[0] + pointsOf(c).map(p => `${n1(p[0])} ${n1(p[1])}`).join(' ')).join('')

// The margin keeps a stroke's round cap inside the box.
const MARGIN = 6
// Below this scale a `b` stroke would crowd the drawing, so it is drawn `t`.
const THIN_BELOW = 1.6

/**
 * Pieces drawn as one fitted drawing in the 200 by 100 box, centred. With `turn`, a drawing much taller than wide is
 * laid on its side, as a bone lies in the sand.
 */
function drawn(ps: Piece[], turn: boolean): string {
  let [x0, y0, x1, y1] = boundsOf(ps)
  const fit = (w: number, h: number) => Math.min((200 - 2 * MARGIN) / w, (100 - 2 * MARGIN) / h)
  if (turn && fit(y1 - y0, x1 - x0) > 2 * fit(x1 - x0, y1 - y0)) {
    ps = moved(ps, ([x, y]) => [y, -x])
    ;[x0, y0, x1, y1] = boundsOf(ps)
  }
  const k = fit(x1 - x0, y1 - y0)
  const ox = 100 - (k * (x0 + x1)) / 2
  const oy = 50 - (k * (y0 + y1)) / 2
  const placed = moved(ps, ([x, y]) => [ox + k * x, oy + k * y], k)
  const strokes: Record<'b' | 't', Cmd[]> = { b: [], t: [] }
  let shapes = ''
  for (const p of placed) {
    if ('c' in p) shapes += `<circle class="${p.ink}" cx="${n1(p.c[0])}" cy="${n1(p.c[1])}" r="${n1(p.r)}"/>`
    else if (p.ink === 'b' || p.ink === 't') strokes[p.ink === 'b' && k >= THIN_BELOW ? 'b' : 't'].push(...p.d)
    else shapes += `<path class="${p.ink}"${p.holes ? ' fill-rule="evenodd"' : ''} d="${pathOf([...p.d, ...(p.holes ?? [])])}"/>`
  }
  const line = (ink: 'b' | 't') => (strokes[ink].length ? `<path class="${ink}" d="${pathOf(strokes[ink])}"/>` : '')
  return line('t') + line('b') + shapes
}

// ─── The creatures, each posed once, facing right ────────────────────────────────────────────────────────────────────

/**
 * A creature's skeleton: its pieces by part id, the pieces drawn only once it is assembled, and the parts drawn
 * mirrored when alone, so a pair (two tusks) does not draw as one drawing twice.
 */
type Pose = { parts: Record<string, Piece[]>; mount?: Piece[]; mirrored?: readonly string[] }

/** A thin lens from `a` to `b`, bowed toward `c`: a slit or a furrow when cut as a hole. */
const lens = (a: P, c: P, b: P, w: number): Cmd[] => {
  const n = mul(perp(unit(sub(b, a))), w)
  return [['M', a], ['Q', add(c, n), b], ['Q', sub(c, n), a], ['Z']]
}

const trilobite = (): Pose => {
  const head = [
    fill(
      [['M', [138, 16]], ['Q', [188, 14], [188, 50]], ['Q', [188, 86], [138, 84]], ['Q', [143, 50], [138, 16]], ['Z']],
      [
        ...lens([144, 38], [164, 28], [182, 44], 1.4),
        ...lens([144, 62], [164, 72], [182, 56], 1.4),
        ...lens([150, 24], [160, 18], [170, 26], 1.6),
        ...lens([150, 76], [160, 82], [170, 74], 1.6),
      ],
    ),
    ...crescent([142, 20], [126, 14], [108, 16], 7),
    ...crescent([142, 80], [126, 86], [108, 84], 7),
  ]
  // The body: a ridge down the middle, ringed, and on each side a row of ribs swept back to a point.
  const ridge = fill(band(72, 136, 42, 58), Array.from({ length: 7 }, (_, i) => band(127.3 - i * 8, 128.7 - i * 8, 43.5, 56.5)).flat())
  const pleura = Array.from({ length: 8 }, (_, i): Cmd[] => {
    const x = 135 - i * 8
    const H = 33 - i * 1.6
    return [['M', [x - 6, 40]], ['L', [x, 40]], ['L', [x - 4, 50 - H]], ['L', [x - 9, 50 - H + 2]], ['Z']]
  }).flat()
  const body = [ridge, fill(pleura), fill(mirrorCmds(pleura, 50))]
  const tail = [
    fill(
      [['M', [70, 28]], ['Q', [36, 30], [32, 50]], ['Q', [36, 70], [70, 72]], ['Q', [73, 50], [70, 28]], ['Z']],
      [...lens([64, 38], [56, 50], [64, 62], 1.2), ...lens([54, 40], [46, 50], [54, 60], 1.2)],
    ),
  ]
  return { parts: { head, body, tail } }
}

const fish = (): Pose => {
  const spineCurve: [P, P, P] = [[144, 50], [100, 47], [56, 51]]
  return {
    parts: {
      skull: [
        ...skull([142, 50], 0, 40, 32, { snout: 0.3, dome: 0.04, crown: 0.4, orbit: [0.62, -0.12, 0.16], fen: [0.2, 0.08, 0.035, 0.3], sag: 0.05 }),
        // The gill arches behind the cover, and the mouth's line.
        { ink: 'b', d: [['M', [138, 38]], ['Q', [132, 50], [138, 62]], ['M', [131, 40]], ['Q', [125, 50], [131, 60]]] },
      ],
      spine: [...vertebrae(...spineCurve, 12, 3.4, 2.6, 15, 11), ribs(...spineCurve, 11, t => 17 - Math.abs(t - 0.45) * 14, 0.28, -1, 0.04, 0.96)],
      fins: [
        ...fan([126, 35], 180, [[-75, 16, 0], [-95, 24, 8], [-115, 25, 16], [-135, 19, 24], [-155, 12, 30]]),
        ...fan([138, 62], 180, [[105, 15, 0], [130, 20, 3], [155, 16, 6]]),
        ...fan([88, 62], 180, [[105, 13, 0], [130, 17, 5], [152, 13, 10]]),
      ],
      tail: fan([56, 45], 90, [[-150, 30, 0], [-165, 24, 2], [180, 16, 5], [165, 24, 8], [150, 30, 10]]),
    },
  }
}

const seaScorpion = (): Pose => {
  const plates = (from: number, hs: readonly number[], w: number): Cmd[] => hs.flatMap((H, i) => band(from - i * (w + 2) - w, from - i * (w + 2), 50 - H, 50 + H))
  // Two fingers closing on each other, at the end of an arm.
  const pincer = [
    ...bone([170, 42], [178, 34], 3.6, 1),
    fill(oval([184, 28], 7, 4.5, -45)),
    ...crescent([186, 22], [192, 12], [200, 12], 3.4),
    ...crescent([190, 26], [200, 22], [202, 14], 3),
  ]
  // Three short walking legs on each side of the head, and a swimming paddle reaching back past it.
  const legs = [
    ...[148, 156, 164].flatMap(x => [...bone([x, 33], [x - 5, 22], 2.6, 1), ...bone([x - 5, 22], [x - 12, 17], 2.2, 1)]),
    ...bone([142, 33], [126, 16], 4.5, 1),
    fill(oval([117, 11], 10, 5.5, -25)),
  ]
  return {
    parts: {
      head: [
        fill([['M', [140, 30]], ['Q', [178, 26], [178, 50]], ['Q', [178, 74], [140, 70]], ['Q', [136, 50], [140, 30]], ['Z']], [...lens([156, 38], [164, 34], [170, 40], 1.6), ...lens([156, 62], [164, 66], [170, 60], 1.6)]),
        ...legs,
        ...mirrorY(legs, 50),
      ],
      claws: [...pincer, ...mirrorY(pincer, 50)],
      body: [fill(plates(138, [20, 23, 24, 23, 21, 18], 7))],
      tail: [fill([...plates(82, [10, 9, 8.5, 8, 7.5], 6), ['M', [44, 44]], ['L', [12, 50]], ['L', [44, 56]], ['Z']])],
    },
  }
}

// The raptor is slender: a long low skull, long arms with three hooked claws, a thin leg and a stiff tail braced by rods.
const raptor = (): Pose => ({
  parts: {
    skull: skull([148, 17], 4, 42, 13, { snout: 0.3, dome: 0.12, crown: 0.3, orbit: [0.26, -0.1, 0.2], fen: [0.56, 0.02, 0.13, 0.2], nos: [0.88, -0.08, 0.07], teeth: 8, tooth: 3 }),
    jaw: jaw([150, 24], 8, 38, 5, 7, 2.5),
    claw: claw([101, 94], -75, 14, 4.5, 0.5),
    arm: [
      ...bone([128, 46], [138, 60], 4),
      ...bone([138, 60], [152, 60], 3.5),
      ...claw([152, 60], 15, 10, 2.8, 0.6),
      ...claw([152, 60], 45, 9, 2.6, 0.6),
      ...claw([152, 60], 75, 8, 2.4, 0.6),
    ],
    leg: [...bone([90, 50], [101, 68], 6.5), ...bone([101, 68], [92, 86], 5), ...bone([92, 86], [98, 95], 4), ...bone([98, 95], [112, 96], 3, 1), ...claw([112, 96], 15, 4, 1.8, 0.4)],
    tail: [
      ...vertebrae([84, 44], [50, 36], [10, 36], 15, 3.2, 1.4, 6, 2, 1, 0.8),
      { ink: 't', d: [['M', [82, 49]], ['Q', [50, 42], [12, 41]]] },
    ],
  },
  mount: [
    ...vertebrae([92, 44], [110, 40], [128, 40], 6, 3, 3, 6, 5, -1),
    ribs([92, 44], [110, 40], [128, 40], 6, t => 18 + 6 * Math.sin(t * Math.PI), 0.15, 1),
    ...vertebrae([132, 40], [140, 28], [148, 22], 4, 2.6, 2.4, 3, 3, -1),
  ],
})

const pterosaur = (): Pose => {
  // The membrane from the wing finger back to the body, a slit under the finger and two folds cut in it.
  const membrane = fill(
    [['M', [92, 50]], ['L', [58, 46]], ['L', [40, 38]], ['L', [26, 31]], ['L', [14, 25]], ['L', [4, 20]], ['Q', [34, 68], [96, 70]], ['Z']],
    [...lens([54, 47], [30, 37], [9, 24], 1.2), ...lens([84, 57], [62, 50], [40, 43], 1), ...lens([88, 64], [68, 58], [48, 51], 1)],
  )
  const wing = [
    ...bone([94, 44], [76, 38], 7.5),
    ...bone([76, 38], [56, 42], 7),
    ...bone([56, 42], [40, 34], 5.5, 1),
    ...bone([40, 34], [26, 27], 5, 1),
    ...bone([26, 27], [14, 21], 4.5, 1),
    ...bone([14, 21], [4, 18], 4, 1),
    membrane,
  ]
  const leg = [...bone([104, 74], [112, 86], 5), ...bone([112, 86], [116, 96], 4), ...claw([116, 96], 20, 6, 2.4, 0.3)]
  return {
    parts: {
      skull: skull([100, 34], -70, 40, 11, { snout: 0.14, dome: 0.1, crown: 0.25, orbit: [0.22, -0.08, 0.22], fen: [0.48, 0.02, 0.14, 0.22] }),
      // A slim blade swept back from the skull to a sharp point, solid: veins in it read as a leaf.
      crest: [fill([['M', [95, 35]], ['Q', [78, 22], [54, 6]], ['Q', [70, 32], [90, 42]], ['Z']])],
      'wing-left': wing,
      'wing-right': mirrorX(wing, 100),
      body: [
        ...vertebrae([100, 40], [100, 56], [100, 72], 6, 3, 2.6, 3, 2),
        ribs([100, 40], [100, 52], [100, 64], 4, () => 9, 0.2, 1),
        ribs([100, 40], [100, 52], [100, 64], 4, () => 9, 0.2, -1),
        fill(oval([100, 74], 8, 4)),
      ],
      leg,
    },
    mount: mirrorX(leg, 100),
  }
}

const ichthyosaur = (): Pose => {
  // A paddle of many small bones: a teardrop with rows of holes.
  const paddle = (a: P, c: P, tip: P, w: number, n: number): Piece => {
    const horn = crescent(a, c, tip, w)[0]!
    const holes = Array.from({ length: n }, (_, i) => {
      const p = qp(a, c, tip, mix(0.15, 0.7, i / (n - 1)))
      return oval(p, w * 0.1 * (1 - i / (n * 1.6)), w * 0.1 * (1 - i / (n * 1.6)))
    }).flat()
    return 'd' in horn ? fill(horn.d, holes) : horn
  }
  return {
    parts: {
      skull: skull([140, 44], 0, 50, 18, { snout: 0.14, dome: 0.08, crown: 0.2, orbit: [0.22, -0.05, 0.3], nos: [0.42, -0.1, 0.06], teeth: 10, tooth: 2.5 }),
      spine: vertebrae([138, 46], [90, 40], [40, 48], 16, 3.6, 2.6, 5, 3),
      ribs: [ribs([132, 46], [100, 41], [64, 45], 8, t => 14 + 10 * Math.sin(t * Math.PI), 0.2, -1, 0, 1)],
      flipper: [paddle([126, 54], [126, 72], [104, 82], 15, 5)],
      tail: [
        ...vertebrae([40, 48], [24, 54], [14, 76], 7, 2.4, 1.6, 2, 1.5),
        fill([['M', [38, 49]], ['Q', [20, 32], [6, 20]], ['Q', [12, 44], [22, 55]], ['Q', [14, 66], [10, 82]], ['Q', [30, 64], [38, 53]], ['Z']]),
      ],
    },
    mount: [paddle([66, 52], [66, 62], [54, 68], 9, 3), fill([['M', [92, 39]], ['Q', [84, 20], [70, 18]], ['Q', [78, 30], [74, 40]], ['Z']])],
  }
}

const mammoth = (): Pose => {
  const back: [P, P, P] = [[52, 36], [100, 14], [138, 30]]
  return {
    parts: {
      skull: [
        ...skull([138, 40], 18, 32, 36, { snout: 0.75, dome: 0.3, crown: 0.35, orbit: [0.55, -0.08, 0.1], nos: [0.72, -0.3, 0.09] }),
        ...jaw([144, 56], 25, 18, 8, 0, 0),
      ],
      // Each tusk sweeps down and forward in a wide arc, then rises.
      'tusk-right': crescent([154, 56], [176, 96], [198, 56], 11),
      'tusk-left': crescent([158, 58], [184, 100], [206, 50], 13),
      ribs: [...vertebrae(...back, 12, 3.2, 3, 4, 12, -1), ribs(...back, 9, t => 26 + 10 * Math.sin(t * Math.PI), 0.1, 1, 0.15, 0.95)],
      // The foreleg bends back at the elbow; the hind leg forward at the knee, its kneecap showing.
      foreleg: [...bone([134, 42], [141, 65], 10), ...bone([141, 65], [135, 88], 8), fill(oval([137, 93], 9, 3.5))],
      hindleg: [...bone([60, 42], [53, 63], 10), dot([49, 63], 3.4), ...bone([53, 63], [60, 88], 8), fill(oval([60, 93], 9, 3.5))],
    },
    mount: [...pelvis([58, 40], 10), ...vertebrae([50, 38], [42, 46], [38, 62], 5, 2, 1.4, 2, 1)],
    mirrored: ['tusk-right'],
  }
}

// The tyrannosaur is heavy: a deep boxy skull with long teeth and an open jaw, tiny two-clawed arms, long thick legs on
// a three-toed foot, and a thick tail with tall spines.
const tyrannosaur = (): Pose => ({
  parts: {
    skull: skull([144, 22], 6, 50, 26, { snout: 0.5, dome: 0.08, crown: 0.2, orbit: [0.3, -0.22, 0.1], fen: [0.56, 0, 0.14, 0.22], nos: [0.9, -0.15, 0.06], teeth: 9, tooth: 6, sag: 0.05 }),
    // The jaw hangs open, so both rows of teeth show.
    jaw: jaw([146, 38], 26, 46, 13, 8, 5, true),
    arm: [...bone([132, 50], [135, 56], 3.2), ...bone([135, 56], [139, 57], 2.8), ...claw([139, 57], 20, 4, 1.6, 0.5), ...claw([139, 57], 55, 3.6, 1.6, 0.5)],
    ribs: [
      ...vertebrae([92, 40], [112, 34], [132, 36], 7, 3.4, 3.2, 9, 7, -1),
      ribs([92, 40], [112, 34], [132, 36], 7, t => 20 + 8 * Math.sin(t * Math.PI), 0.15, 1),
    ],
    hip: pelvis([84, 44], 12, 0.9, 1.3, true),
    leg: [
      ...bone([86, 50], [99, 74], 11),
      ...bone([99, 74], [93, 96], 8),
      ...bone([93, 96], [101, 106], 6),
      ...bone([101, 106], [117, 107], 4, 1),
      ...bone([101, 106], [112, 111], 3.6, 1),
      ...bone([101, 106], [91, 110], 3, 1),
    ],
    tail: vertebrae([78, 40], [44, 36], [4, 44], 16, 4.2, 1.6, 10, 3, 1, 0.7),
  },
  mount: vertebrae([134, 36], [140, 30], [144, 26], 3, 3, 3, 3, 3, -1),
})

// The sauropod stands on pillars with clawed feet, a deep ribcage under a high back.
const sauropod = (): Pose => {
  const back: [P, P, P] = [[62, 38], [90, 26], [118, 32]]
  return {
    parts: {
      skull: skull([178, 8], 12, 18, 10, { snout: 0.6, dome: 0.3, crown: 0.3, orbit: [0.4, -0.05, 0.17], nos: [0.6, -0.38, 0.1] }),
      neck: vertebrae([120, 32], [162, 34], [178, 8], 12, 3.4, 2.2, 4, 2, -1),
      ribs: [...vertebrae(...back, 9, 3.4, 3.2, 7, 6, -1), ribs(...back, 10, t => 28 + 10 * Math.sin(t * Math.PI), 0.05, 1, 0.05, 0.95)],
      hip: pelvis([62, 42], 11, 1.3, 0.8),
      foreleg: [...bone([114, 40], [117, 64], 8), ...bone([117, 64], [115, 89], 6.5), fill(oval([116, 93], 8, 3.2)), ...claw([110, 92], 200, 6, 2.4, -0.4)],
      hindleg: [...bone([62, 48], [58, 70], 9), ...bone([58, 70], [62, 89], 7), fill(oval([64, 93], 9, 3.5))],
      tail: vertebrae([56, 40], [30, 46], [4, 76], 18, 3.2, 1, 5, 1, 1, 0.5),
    },
  }
}

const rubberDuck = (): Pose => ({
  parts: {
    body: [
      fill(
        [['M', [34, 44]], ['Q', [46, 56], [58, 56]], ['Q', [100, 58], [130, 54]], ['Q', [156, 50], [152, 70]], ['Q', [146, 92], [96, 92]], ['Q', [44, 92], [40, 70]], ['Q', [38, 56], [34, 44]], ['Z']],
        [['M', [70, 66]], ['Q', [96, 60], [114, 70]], ['Q', [94, 73], [70, 66]], ['Z']],
      ),
    ],
    // The beak first, so the head covers its root.
    head: [fill([['M', [150, 34]], ['Q', [180, 30], [182, 40]], ['Q', [172, 48], [150, 44]], ['Z']], undefined, 'a'), fill(oval([138, 34], 20, 19), oval([145, 28], 3.2, 3.2))],
    // A flat whistle with a row of three air holes.
    squeaker: [fill(oval([96, 92], 11, 7), [90, 96, 102].flatMap(x => oval([x, 92], 1.9, 1.9)))],
  },
})

const POSES: Record<string, () => Pose> = {
  trilobite,
  fish,
  'sea-scorpion': seaScorpion,
  raptor,
  pterosaur,
  ichthyosaur,
  mammoth,
  tyrannosaur,
  sauropod,
  'rubber-duck': rubberDuck,
}

/** A creature's drawings: each part fitted alone, and the whole skeleton. Every creature in the catalog has a pose. */
export function artOf(creature: string): { parts: Record<string, string>; whole: string } {
  const pose = POSES[creature]?.()
  if (!pose) throw new Error(`fossil-dig: no pose drawn for the creature ${creature}`)
  const parts = Object.fromEntries(Object.entries(pose.parts).map(([id, ps]) => [id, drawn(pose.mirrored?.includes(id) ? mirrorX(ps, 100) : ps, true)]))
  return { parts, whole: drawn([...(pose.mount ?? []), ...Object.values(pose.parts).flat()], false) }
}

// ─── Hand-drawn pixel sprites (lit from the moon at upper right, facing right) ───────────────────────────────────────
// Letters: `o` outline, `h` lit bone, `m` bone, `s` shaded bone, `k` pit-floor opening, `.` empty.

const SEAS_SPRITES: Record<string, readonly string[]> = {
  // Trilobite (small parts + assembled)
  'trilobite.head': spriteOf([
    '....ooooooo.......',
    '..oohhhhhhhhoo....',
    '.ohmkkmmmhhmmho...',
    'osmm..mmhhkmmhho..',
    'osmo..mmmhhmmhho..',
    'osmo..mmmhhmmhho..',
    'osmm..mmsskmmhho..',
    '.osmkkmmssmmsho...',
    '..oossssssssoo....',
    '....ooooooo.......',
  ]),
  'trilobite.body': spriteOf([
    '..oooooooooooooo..',
    '.ohmhohmhohmhohho.',
    '.osmsosmsosmsosmo.',
    'oohhhohhhohhhohhho',
    'oommmommmommmommmo',
    'oosssosssosssossso',
    '.ohmhohmhohmhohho.',
    '.osmsosmsosmsosmo.',
    '..oooooooooooooo..',
  ]),
  'trilobite.tail': spriteOf([
    '.....ooooooo......',
    '...oohhhhhhho.....',
    '..ohmmkkmmhhmo....',
    '.osmkkmmkkmmhho...',
    '.osmmmkkmmmmhho...',
    '.osmkkmmkkmmsho...',
    '..osmmkkmmssmo....',
    '...oossssssso.....',
    '.....ooooooo......',
  ]),
  'trophy:trilobite': spriteOf([
    '...........ooooooooooooooo..............',
    '.......oooohhhhhhhhhhhhhhhhoo...........',
    '....oohmhohmhohmhohmhohmhhmmhho.........',
    '..oohhhmsosmsosmsosmsosmmkkmmhhho.......',
    '.ohmmkhhhoohhhohhhohhhohm..mhhmmhho.....',
    'osmmkmmmmommmommmommmommm..mmhhmmhho....',
    'osmmkssssosssosssosssosmm..mmhhmmhho....',
    '.osmkssmsosmsosmsosmsosmmkkmmssmmho.....',
    '..oosssmhohmhohmhohmhohmssssmmssho......',
    '....oooossssssssssssssssoooooooo........',
    '.......oooooooooooooooo.................',
  ]),

  // Fish (small/medium parts + assembled)
  'fish.skull': spriteOf([
    '....ooooooooo.......',
    '..oohhhhhhhhhoo.....',
    '.ohmmkmmmhhhmmhoo...',
    'osmkmkmmkkmhhmmhho..',
    'osmkmkmmkkmhhmmmhho.',
    'osmkmkmmmmmmmmmshho.',
    '.osmmkmmmmmmssshho..',
    '..osssmmmmssshhoo...',
    '....ooooooooooo.....',
  ]),
  'fish.spine': spriteOf([
    '....o..o..o..o..o..o..o...',
    '...oh.oh.oh.oh.oh.oh.oh...',
    '..ooh.om.om.om.om.om.om...',
    'oohhhohhhohhhohhhohhhohhho',
    'oommmommmommmommmommmommmo',
    'oosssosssosssosssosssossso',
    '..oos.os.os.os.os.os.os...',
    '...os.os.os.os.os.os.os...',
    '....o..o..o..o..o..o..o...',
  ]),
  'fish.fins': spriteOf([
    '........ooooo.......',
    '.....ooohhhhho......',
    '...oohhkmmhhmho.....',
    '..ohmkmmkmmhmhho....',
    '.osmmkmmkmmhmshho...',
    'osssmmkmmkmmssshho..',
    'oooooooooooooooooo..',
  ]),
  'fish.tail': spriteOf([
    '..........oooooo....',
    '.......ooohhhhhho...',
    '.....oohhkkmmhhho...',
    '...oohmmkmmkmmhho...',
    '.oohmmkmmmmkmmho....',
    'osmmkmmmmmmssho.....',
    '.osmmkmmmmkmmho.....',
    '...oosmmkmmkmmho....',
    '.....oosskkmmsho....',
    '.......oosssssso....',
    '..........oooooo....',
  ]),
  'trophy:fish': spriteOf([
    '..................oooooooo......................',
    '..oooo..........oohhhhhhhhoo....................',
    '.ohhhho.......oohhkkmmhhmmhho....oooooooo.......',
    '.ohmkhho.....ohmkmmkmmhhoohho..oohhhhhhhhoo.....',
    '..ohmkhho....osmmkmmhho..ooho.ohmmkmmmhhmmhoo...',
    '...ohmkhho...oo.o..o..o..o..o.omkmkmmkkmhhmmhho.',
    '....ohhmkhhoohhhohhhohhhohhhohomkmkmmkkmhhmmmhho',
    '.....oommhhommmommmommmommmomoomkmkmmmmmmmmshho.',
    '....oossmkhoosssosssosssosssosommmkmmmmmmssshho.',
    '...osmksho...o..o..o..o..o..o..osssmmmmssshhoo..',
    '..osmksho......oohhho..oohho.....ooooooooooo....',
    '.osmksho.......osmmho..ossho....................',
    '.osssso........ooooo...oooo.....................',
    '..oooo..........................................',
  ]),

  // Sea scorpion (small/medium parts + assembled)
  'sea-scorpion.head': spriteOf([
    '....ooo.......ooo.....',
    '..oohhoo.....oohhoo...',
    '.osmmho.ooooo.ohmmho..',
    '..ooshohhhhhhhohsoo...',
    '...ooohmmkmmkmmhhoo...',
    '...ooommmmmmmmmmhho...',
    '...ooosssmmmmssshho...',
    '..ooshosssssssossoo...',
    '.osmmho.ooooo.ohmmho..',
    '..oossoo.....oossoo...',
    '....ooo.......ooo.....',
  ]),
  'sea-scorpion.claws': spriteOf([
    '........oooooo......',
    '......oohhhhhhoo....',
    '....oohhhmmhhhhho...',
    '..oohmmho..oohhhho..',
    'oohmmho.......oooo..',
    'oosssho.......oooo..',
    '..oosssho..oosssho..',
    '....oosssmmssssho...',
    '......oossssssoo....',
    '........oooooo......',
  ]),
  'sea-scorpion.body': spriteOf([
    '....oooooooooooooooo....',
    '..oohhhohhhohhhohhhhoo..',
    '.ohmmhmohmmhmohmmhmohho.',
    'osmmmsmosmmmsmosmmmsmoso',
    'osmmmsmosmmmsmosmmmsmoso',
    'osmmmsmosmmmsmosmmmsmoso',
    '.ossssmossssmossssmosso.',
    '..oosssosssosssossssoo..',
    '....oooooooooooooooo....',
  ]),
  'sea-scorpion.tail': spriteOf([
    '..............oooooooo....',
    '...........ooohhhhhhhho...',
    '.....oooooohhhohhhohhhho..',
    '..oohhhhhommmommmommmommo.',
    'oohhhhhhhosssosssosssosso.',
    'oosssssssosssosssosssosso.',
    '..oosssssommmommmommmommo.',
    '.....oooooosssosssosssso..',
    '...........ooosssssssso...',
    '..............oooooooo....',
  ]),
  'trophy:sea-scorpion': spriteOf([
    '........................ooo.......ooo....ooooo....',
    '......................oohhoo.....oohhoooohhhhho...',
    '.....................osmmho.ooooo.ohmmhohhhmmhho..',
    '..........oooooooo....ooshohhhhhhhohsooomho..oooo.',
    '..oooooooohhhohhhhooooooooohmmkmmkmmhhoohho.......',
    'oohhhhhhhohmmhommmohhhhooommmmmmmmmmmhhoho........',
    'oosssssssosssmosssossssooosssmmmmsssshhoho........',
    '..ooooooooosssossssooooooshosssssssosoohho........',
    '.....................osmmho.ooooo.ohmmhohssmmsho..',
    '......................oossoo.....oossoooosssssso..',
    '........................ooo.......ooo....ooooo....',
  ]),

  // Ichthyosaur (small/medium/large parts + assembled)
  'ichthyosaur.skull': spriteOf([
    '....oooooooo..................',
    '..oohhhhhhhhoo................',
    '.ohhhmmkkkmmmhhooo............',
    'ohmmmk..o..kmmmhhhhoooo.......',
    'ohmmk..oho..kmmmmmhhhhhhhoooo.',
    'osmmk..omo..kmmmmmmmmhhhhhhhho',
    'osmmmk..o..kmmmmmmmmmmssssssho',
    '.osssmmkkkmmmmmmmmssshohohoho.',
    '..oossssssssssssssooo.o.o.o...',
    '....oooooooooooooo............',
  ]),
  'ichthyosaur.spine': spriteOf([
    '......o..o..o..o..o..o..o..o..o......',
    '.....oh.oh.oh.oh.oh.oh.oh.oh.oh......',
    '...ooohohhhohhhohhhohhhohhhohhhhoo...',
    '.oohhhmommmommmommmommmommmommmohhho.',
    'osmmmmmosssosssosssosssosssosssosmmho',
    '.oossssooooooooooooooooooooooooosssso',
  ]),
  'ichthyosaur.ribs': spriteOf([
    '....oooooooooooooooooo....',
    '..oohhhhhhhhhhhhhhhhhhoo..',
    '.ohmmommoommoommoommomhho.',
    '.osmsosmoosmoosmoosmossho.',
    '..osmosmoosmoosmoosmosso..',
    '..osmosmoosmoosmoosmosso..',
    '...os.os..os..os..os.os...',
    '...oo.oo..oo..oo..oo.oo...',
  ]),
  'ichthyosaur.flipper': spriteOf([
    '........ooooo.....',
    '......oohhhhho....',
    '.....ohmmkmmhho...',
    '....ohmkmmkmmhho..',
    '...osmmkmmkmmhho..',
    '..osmmkmmkmmsho...',
    '.osmmkmmkmmsho....',
    '.osssmmkmmsho.....',
    '..oossssssso......',
    '....ooooooo.......',
  ]),
  'ichthyosaur.tail': spriteOf([
    '..oooo....................',
    '.ohhhho...................',
    '.ohmmhho..................',
    '..ohmmhho.................',
    '...ohmmhho....oooooooo....',
    '....ohmmhhhooohhhhhhhho...',
    '.....osmmmmmhhmmmmmmmhho..',
    '....osmmkmmmmmsssssssso...',
    '...osmmhhooooooooooooooooo',
    '..osmmhho.................',
    '.ossssho..................',
    '..ooooo...................',
  ]),
  'trophy:ichthyosaur': spriteOf([
    '.....................oooo.........................',
    '..ooo...............ohhhho........................',
    '.ohhhho............ohmmhho......oooooooo..........',
    '.ohmmhho..........ohmmhho.....oohhhhhhhhoo........',
    '..ohmmhho...oooooohmmhhhooo..ohhhmmkkkmmmhhooo....',
    '...ohmmhhoohhhhhhhhhhhhhhhhoohmmk..o..kmmmhhhhoooo',
    '....ohmmhhommmommmommmommmhhommk..oho..kmmmmhhhhho',
    '.....osmmhosmsosmsosmsosmsmmommk..omo..kmmmmssssho',
    '....osmmho.osmosmosmosmosmosmmmk..o..kmmmmshohoho.',
    '...osmmho...os.os.os.os.os.osssmmkkkmmsssooo......',
    '..osssho........oohhhho......oooooooooooo.........',
    '..oooo.........osmmkmhho..........................',
    '...............osssmmho...........................',
    '................oooooo............................',
  ]),
}

const PLAINS_SPRITES: Record<string, readonly string[]> = {
  // Raptor (small/medium parts + assembled)
  'raptor.skull': spriteOf([
    '....oooooooooo..............',
    '..oohhhhhhhhhhoo............',
    '.ohhhmkkmmhhhhhhoo..........',
    'ohmmmk..kmmkkmmmhhhooo......',
    'ohmms...kmk..kmmmmhhhhoo....',
    'osmmmk..kmmkkmmmmmmhhhho....',
    '.osssmmkmmmmmmmmmmmmssho....',
    '..oossssssohohohohohoho.....',
    '....oooooo.o.o.o.o.o.o......',
  ]),
  'raptor.jaw': spriteOf([
    '....o.o.o.o.o.o.o....',
    'oohohohohohohohohhoo.',
    'ohmmmmmmmmmmmmmmmmhho',
    'osssssmmmmmmmmsssssho',
    '.ooooooooooooooooooo.',
  ]),
  'raptor.claw': spriteOf([
    '........oooooo....',
    '.....ooohhhhhho...',
    '...oohhhmmhhhho...',
    '..ohhhmmhhhoo.....',
    '.ohmmhhho.........',
    '.osmmhho..........',
    'oommmho...........',
    'ossssho...........',
    '.ooooo............',
  ]),
  'raptor.arm': spriteOf([
    '.ooooo..............',
    'ohhhhho.............',
    'osmmmhho............',
    '.oosmmhhhoo.........',
    '...oosmmmhhhoo......',
    '.....oosmmhhhhhoo...',
    '.......oohmmhhhho...',
    '........osmhoohho...',
    '........osho.osho...',
    '.........oo...oo....',
  ]),
  'raptor.leg': spriteOf([
    '....oooooo.............',
    '...ohhhhhho............',
    '...osmmmhho............',
    '....osmmhho............',
    '.....osmmhho...........',
    '.....osmmhho...........',
    '....osmmhho............',
    '...osmmhho.............',
    '..osmmhho..............',
    '..osmmhho...oooo.......',
    '...osmmhhoohhhhho......',
    '....osmmhhhmmhhho......',
    '....osssssmhhhooo......',
    '.....oooooooooo........',
  ]),
  'raptor.tail': spriteOf([
    '.................o..o..o..o..o',
    '............o..o.oh.oh.oh.oh.o',
    '......o..o..oh.ohohhhohhhohhho',
    'oohhhohhhohhhohhhommmommmommmo',
    'oosssosssosssosssosssosssossso',
    '....oooooooooooooooooooooooo..',
  ]),
  'trophy:raptor': spriteOf([
    '..................................ooooooooo.......',
    '................................oohhhhhhhhhoo.....',
    '...............................ohhmkkmmhhhhhhoo...',
    '..............................ohmmk..kmmkkmmmhhho.',
    '.............................oohmms..kmk..kmmhhho.',
    '............................ohhhmmk..kmmkkmmmssho.',
    '...........................ohmmhooossssssohohoho..',
    '..........................ohmmho...ooohohohoho....',
    '.........................ohmmho.....osmmmmmmho....',
    '...........oooooooooooo.ohmmho.......oooooooo.....',
    '...ooooo.oohhhhhhhhhhhhoohmho.....................',
    'oohhhhhhohmmommmommmommhhmho......................',
    'oossssssosmsosmsosmsosmmhhho......................',
    '....oooo..os.os.os.os.osmmhho.....................',
    '...........oohhhho.....osmmhhhhoo.................',
    '..........osmmmhho......oohmmhhho.................',
    '...........osmmhho.......oshoosho.................',
    '..........osmmhho.........oo..oo..................',
    '.........osmmhho..oooo............................',
    '..........osmmhhoohhhho...........................',
    '..........osssssmhhooo............................',
    '...........oooooooo...............................',
  ]),

  // Tyrannosaur (small/medium/large parts + assembled)
  'tyrannosaur.skull': spriteOf([
    '......oooooooo....................',
    '....oohhhhhhhhoo..................',
    '...ohhhmmmmhhhhhoo................',
    '..ohhmmkkkkmmmhhhhooo.............',
    '.ohhmmk....kmmmhhhhhhoo...........',
    '.ohmmk..oo..kmmmmmhhhhhooo........',
    'ohmmmk.okko.kmmmkkmmhhhhhhoo......',
    'ohmms..okko..mmk..kmmmmhhhhho.....',
    'ohmms...oo...mk....kmmmmhhhhoo....',
    'ohmms........mk....kmmmmmhhkkho...',
    'ohmms.........k....kmmmmmmhkkho...',
    '.ohms....oooo..kkkkmmmmmmmmmmho...',
    '.ohms..oommmmooooooommmmmmmmmho...',
    '..ohsoomssssmmmmmmmmmmmmmmssho....',
    '...oossssoohmhoohmhoohmhoohmho....',
    '....oooo..ohmo.ohmo.ohmo.ohmo.....',
    '...........oo...oo...oo...oo......',
  ]),
  'tyrannosaur.jaw': spriteOf([
    '.........o..o..o..o..o..o..o..',
    '........oh.oh.oh.oh.oh.oh.oh..',
    'oo.....oohohhhohhhohhhohhhohho',
    'ohhoooohmmmmmmmmmmmmmmmmmmmmho',
    'ohmmmmmmkkmmmmmmmmmmmmmmmmmsho',
    'osmmmmmmkkmmmmmmmmmmmmmmmmsho.',
    '.ossssssmmmmmmmmmmmmmmmsssho..',
    '..ooooooooooooooooooooooooo...',
  ]),
  'tyrannosaur.arm': spriteOf([
    '.ooooo..........',
    'ohhhhho.........',
    'osmmmhho........',
    '..osmmhhoo......',
    '...osmmhhhoo....',
    '....oohmmhhho...',
    '.....oshoosho...',
    '......oo..oo....',
  ]),
  'tyrannosaur.ribs': spriteOf([
    '....o...o...o...o...o...o....',
    '...oh..oh..oh..oh..oh..oh....',
    '..oohhoohhoohhoohhoohhoohho..',
    '.ohmmhommhommhommhommhommho..',
    '.osmmhosmhosmhosmhosmhosmho..',
    '..osmm.osm.osm.osm.osm.osm...',
    '..osms.osm.osm.osm.osm.oss...',
    '...osm.osm.osm.osm.osm.os....',
    '...oss.oss.oss.oss.oss.oo....',
    '....oo..oo..oo..oo..oo.......',
  ]),
  'tyrannosaur.hip': spriteOf([
    '....ooooooooooooooo.......',
    '..oohhhhhhhhhhhhhhhoo.....',
    '.ohhhmmmmmmmmmmmmhhhho....',
    'ohmmmmmkkkmmmmmmmmmhhho...',
    'osmmmmk...kmmmmmmmmssho...',
    '.osssmmkkkmmmmmmssssho....',
    '..ooosmmhoooosmmhoooo.....',
    '....osmmho...osmmho.......',
    '...osmmho.....osmmho......',
    '..osmmho.......osmmhoo....',
    '..ossho.........osmmhhho..',
    '...ooo...........ossssho..',
    '..................ooooo...',
  ]),
  'tyrannosaur.leg': spriteOf([
    '...ooooooo................',
    '..ohhhhhhho...............',
    '..osmmmmhho...............',
    '...osmmmhho...............',
    '....osmmmhho..............',
    '.....osmmmhho.............',
    '.....osmmmhho.............',
    '....osmmmhho..............',
    '...osmmmhho...............',
    '...osmmmhho...............',
    '....osmmmhho..............',
    '....osmmmhhhoo............',
    '..oohmmmmmmhhhho..........',
    '.osssssssssssshho.........',
    '..oooooooooooooo..........',
  ]),
  'tyrannosaur.tail': spriteOf([
    '......................o...o...o...o...',
    '................o...o.oh..oh..oh..oh..',
    '..........o...o.oh..ohohhoohhoohhoohho',
    '....ooooo.oh..ohohhhohmmmmmmmmmmmmmmho',
    'oohhhhhhhohhhohhhmmmmmssssssssssssssho',
    'oosssssssosssossssooooooooooooooooooo.',
    '...........os..os..os..os..os.........',
    '............o...o...o...o...o.........',
  ]),
  'trophy:tyrannosaur': spriteOf([
    '.................................ooooooooo........',
    '...............................oohhhhhhhhhoo......',
    '..............................ohhmkkmmhhhhhhoo....',
    '.............................ohmmk..kmmkkmmmhhho..',
    '............................ohmmms..kmk..kmmhhhho.',
    '...........................oohmmmk..kmmkkmmmssho..',
    '..........................ohhhsssmmmmmmmohohoho...',
    '.................ooooooooohmmhooooooooo.o.o.o.....',
    '..........oooooohhhhhhhhhhhmho..oohohohohoho......',
    '....ooooohhhhhohmmommmommmomho..osmmmmmmmmho......',
    'oohhhhhhohmmmsosmsosmsosmsomho...oooooooooo.......',
    'oossssssossssoosmsosmsosmsomhho...................',
    '......ooooooo..osmosmosmosmhmhhoo.................',
    '.............oohhhhoosmosmo.oohmhoo...............',
    '............osmmmmhho.os.os..oshooo...............',
    '.............osmmmhho.............................',
    '..............osmmmhho............................',
    '.............osmmmhho.............................',
    '............osmmmhho..............................',
    '.............osmmmhhhoo...........................',
    '...........oohmmmmmhhhho..........................',
    '..........osssssssssssho..........................',
    '...........oooooooooooo...........................',
  ]),

  // Sauropod (medium/large/colossal parts + assembled)
  'sauropod.skull': spriteOf([
    '.....oooooooo.........',
    '...oohhhhhhhhoo.......',
    '..ohhhmkkmmhhhhoo.....',
    '.ohmmmk..kmmmhhhho....',
    'ohmmmk....kmmmkkhho...',
    'osmmmmkkkkmmmmmmhho...',
    '.osssssmmmmmmsssho....',
    '..ooooooooooooooo.....',
  ]),
  'sauropod.neck': spriteOf([
    '...................................oooooo.....',
    '.................................oohhhhhho....',
    '...............................oohhmmhhhho....',
    '..............................ohmmhhhhooo.....',
    '.............................ohmmhhho.........',
    '............................ohmmhhho..........',
    '..........................oohmmhhho...........',
    '.........................ohmmhhho.............',
    '.......................oohmmhhho..............',
    '......................ohmmhhho................',
    '....................oohmmhhho.................',
    '..................oohmmhhho...................',
    '...............ooohmmhhho.....................',
    '...........oooohhmmhhho.......................',
    '......ooooohhhmmmhhho.........................',
    '..ooohhhhhmmmmmmhho...........................',
    'oohhhmmmmmmsssssso............................',
    'oossssssssoooooo..............................',
    '.oooooooo.....................................',
  ]),
  'sauropod.ribs': spriteOf([
    '..........o...o...o...o...o...o..........',
    '.........oh..oh..oh..oh..oh..oh..........',
    '.......oohhoohhoohhoohhoohhoohhoo........',
    '.....oohmmhommhommhommhommhommmhhoo......',
    '....ohmm.osm.osm.osm.osm.osm.osm.hho.....',
    '...ohmm..osm.osm.osm.osm.osm.osm..hho....',
    '..ohmm...osm.osm.osm.osm.osm.osm...hho...',
    '..osmm...osm.osm.osm.osm.osm.osm...sho...',
    '...osm...osm.osm.osm.osm.osm.osm...so....',
    '...oss...oss.oss.oss.oss.oss.oss...oo....',
    '....oo....oo..oo..oo..oo..oo..oo.........',
  ]),
  'sauropod.hip': spriteOf([
    '.....oooooooooooo........',
    '...oohhhhhhhhhhhhoo......',
    '..ohhhmmmmmmmmhhhhho.....',
    '.ohmmmmmmkkkmmmmmmhho....',
    'ohmmmmmmk...kmmmmmhhho...',
    'osmmmmmmk...kmmmmmssho...',
    '.osssssmmkkkmmmmsssho....',
    '..ooosmmhooosmmhoooo.....',
    '....osmmho..osmmho.......',
    '...osmmho....osmmho......',
    '...ossho......ossho......',
    '....ooo........ooo.......',
  ]),
  'sauropod.foreleg': spriteOf([
    '....ooooooo......',
    '...ohhhhhhho.....',
    '...osmmmmhho.....',
    '....osmmmhho.....',
    '....osmmmhho.....',
    '....osmmmhho.....',
    '....osmmmhho.....',
    '....osmmmhho.....',
    '....osmmmhho.....',
    '....osmmmhho.....',
    '...osmmmmhho.....',
    '.oohmmmmmhhho....',
    'ohmmmmsssssho....',
    '.ooooooooooo.....',
  ]),
  'sauropod.hindleg': spriteOf([
    '...oooooooo......',
    '..ohhhhhhhho.....',
    '..osmmmmmhho.....',
    '...osmmmmhho.....',
    '...osmmmmhho.....',
    '....osmmmhho.....',
    '....osmmmhho.....',
    '....osmmmhho.....',
    '....osmmmhho.....',
    '....osmmmhho.....',
    '...osmmmmhho.....',
    '..ohmmmmmmhho....',
    '..ossssssssho....',
    '...ooooooooo.....',
  ]),
  'sauropod.tail': spriteOf([
    '....................................oooooooo..',
    '............................oooooooohhhhhhhho.',
    '.....................ooooooohhhhhhhmmmmmmmmhho',
    '...............oooooohhhhhhhmmmmmmmsssssssssho',
    '..........ooooohhhhhhmmmmmmmsoooooooooooooooo.',
    '.....ooooohhhhhmmmmmmsoooooo..................',
    '..ooohhhhhmmmmsoooooo.........................',
    '.ohhhmmsssoooo................................',
    'ossssooooo....................................',
    '.oooo.........................................',
  ]),
  'trophy:sauropod': spriteOf([
    '..........................................oooooo..',
    '........................................oohhhhhho.',
    '.......................................ohmkmmhhho.',
    '......................................ohmmhhoooo..',
    '.....................................ohmmhho......',
    '....................................ohmmhho.......',
    '...................................ohmmhho........',
    '..................................ohmmhho.........',
    '.................................ohmmhho..........',
    '................................ohmmhho...........',
    '.....................ooooooooo.ohmmhho............',
    '..................oohhhhhhhhhhohmmhho.............',
    '................oohmmommmommmohmmhho..............',
    '..............oohmm.osmosmosmosmmhho..............',
    '............oohmm..osmosmosmosm.mhho..............',
    '..........oohmm...oohhoosmosmo.oohho..............',
    '........oohmm....osmmmhoos.os..osmmho.............',
    '......oohmm......osmmmho.......osmmho.............',
    '....oohmm........osmmmho.......osmmho.............',
    '..oohmm..........osmmmho.......osmmho.............',
    '.ohmm............osmmmho.......osmmho.............',
    'osss.............osmmmho.......osmmho.............',
    '.ooo............osmmmmhho.....osmmmhho............',
    '................ossssssho.....osssssho............',
    '.................ooooooo.......oooooo.............',
  ]),

  // Mammoth (medium/large parts + assembled)
  'mammoth.skull': spriteOf([
    '.....oooooooo...........',
    '...oohhhhhhhhoo.........',
    '..ohhhmmmmmmhhho........',
    '.ohmmmmmmmmmmhhho.......',
    '.ohmmmmmmmkkmmhhho......',
    'ohmmmmmmmk..kmmhhho.....',
    'osmmmmkmmmkkmkmmhhho....',
    'osmmmmkmmmmmmmmmhhhho...',
    '.osssmmmmmmmmmmmmmhhho..',
    '..ooohmmmmmmmmmmssshho..',
    '...oohmmmmmsssssooooo...',
    '....osssssssoooo........',
    '.....ooooooo............',
  ]),
  'mammoth.tusk-left': spriteOf([
    '...........................oooo...',
    '..........................ohhhho..',
    '.........................ohmmhho..',
    '........................ohmmhho...',
    '.oooooo................ohmmhho....',
    'ohhhhhhho.............ohmmhho.....',
    'osmmmmmhhho.........oohmmhho......',
    '.oosmmmmmhhhooooooohhmmhhho.......',
    '...oosmmmmmmmmmmmmmmmmhhho........',
    '.....oossssssssssssssssho.........',
    '.......ooooooooooooooooo..........',
  ]),
  'mammoth.tusk-right': spriteOf([
    '....oooo..........................',
    '...ohhhho.........................',
    '...ohmmhho........................',
    '....ohmmhho.......................',
    '.....ohmmhho...............oooooo.',
    '......ohmmhho............oohhhhhho',
    '.......ohmmhhhoo.......oohhmmmmmso',
    '........ohhhmmhhhooooohhhmmmmmsso.',
    '.........ohhhmmmmmmmmmmmmmmmssoo..',
    '..........ossssssssssssssssoo.....',
    '...........ooooooooooooooooo......',
  ]),
  'mammoth.ribs': spriteOf([
    '.............o...o...o...o........',
    '..........o..oh..oh..oh..oh.......',
    '.......o..oh.ohhoohhoohhoohho.....',
    '....o..oh.ohhmmmmmmmmmmmmmmhho....',
    '..oohhoohhhm.osm.osm.osm.osm.hho..',
    '.ohmm.osm.os.osm.osm.osm.osm..hho.',
    '.osmm.osm.os.osm.osm.osm.osm..sho.',
    '..osm.osm.os.osm.osm.osm.osm..so..',
    '..oss.oss.oo.oss.oss.oss.oss..oo..',
    '...oo..oo.....oo..oo..oo..oo......',
  ]),
  'mammoth.foreleg': spriteOf([
    '...ooooooo.......',
    '..ohhhhhhho......',
    '..osmmmmhho......',
    '...osmmmhho......',
    '....osmmmhho.....',
    '....osmmmhho.....',
    '...osmmmhho......',
    '..osmmmhho.......',
    '..osmmmhho.......',
    '..osmmmmhho......',
    '.ohmmmmmmhho.....',
    '.ossssssssho.....',
    '..ooooooooo......',
  ]),
  'mammoth.hindleg': spriteOf([
    '....ooooooo......',
    '...ohhhhhhho.....',
    '...osmmmmhho.....',
    '..osmmmhho.......',
    '.oohmmmhho.......',
    '.osmmmmhho.......',
    '..oosmmmhho......',
    '....osmmmhho.....',
    '....osmmmhho.....',
    '....osmmmmhho....',
    '...ohmmmmmmhho...',
    '...ossssssssho...',
    '....ooooooooo....',
  ]),
  'trophy:mammoth': spriteOf([
    '...........................ooooooo................',
    '.........................oohhhhhhhoo..............',
    '...............oooooooooohhhmmmmmmhhho............',
    '............oohhhhhhhhhhohmmmmmmkkmmhho...........',
    '..........oohmmhommhommhommmkmmmmmmhhho...........',
    '........oohmm.osmosmosmhommmkmmmmmmmhhho.....ooo..',
    '......oohmm...osmosmosm.osmmmmmmmmmmmhhho...ohhho.',
    '.....osmm....oohhoosmosm.osssmmmmmmmsssho..ohmmho.',
    '....osmo....osmmmhoosmosm..oohmmmmmmhhoo..ohmmhho.',
    '....osmo....osmmmho..o.o...osmmmhhmhhho.oohmmhhho.',
    '....ooo.....osmmmho.........osmmhhohhhhoohhmmhho..',
    '...........osmmmho...........osmmhhohhhmmmmmmho...',
    '..........osmmmho.............osmmhhoossssssso....',
    '...........osmmmho...........osmmhho..ooooooo.....',
    '...........osmmmho..........osmmhho...............',
    '..........osmmmmhho........osmmmmhho..............',
    '..........ossssssho........ossssssho..............',
    '...........ooooooo..........ooooooo...............',
  ]),
}

const SKY_POND_SPRITES: Record<string, readonly string[]> = {
  // Pterosaur (small/medium/large parts + assembled)
  'pterosaur.skull': spriteOf([
    '....oooooo......................',
    '..oohhhhhhoo....................',
    '.ohhmkkmmhhhooo.................',
    'ohmmk..kmmkkmmmhhhooooo.........',
    'osmms..kmk..kmmmmmmhhhhhhooooo..',
    '.osssmmkmmmmmmmmmmmmmmhhhhhhhhho',
    '..oosssssssssssssssssssssssssso.',
    '....oooooooooooooooooooooooooo..',
  ]),
  'pterosaur.crest': spriteOf([
    '.ooooo................',
    'ohhhhhhoo.............',
    '.oohhmmhhhoo..........',
    '...oohhmmhhhoo........',
    '.....oohhmmhhhoo......',
    '.......oosmmhhhho.....',
    '.........oosmmhhho....',
    '...........oosssho....',
    '.............oooo.....',
  ]),
  'pterosaur.wing-left': spriteOf([
    '.ooooo.............................',
    'ohhhhhhooo.........................',
    '.oohhmmhhhhooo.....................',
    '...oohhmmmmmhhhooo.................',
    '.....oosmmkkmmmmhhhooo.............',
    '.......oosmmkkmmmmmmhhhooo.........',
    '.........oosmmkkmmmmmmmmhhhooo.....',
    '...........oosmmmmkkmmmmmmmmhhho...',
    '.............oosssssmmmmmmmmmmhho..',
    '...............ooooossssssssmmhho..',
    '....................oooooooooooo...',
  ]),
  'pterosaur.wing-right': spriteOf([
    '.............................ooooo.',
    '.........................ooohhhhhho',
    '.....................ooohhhmmhhhoo.',
    '.................ooohhhmmmmmmhhoo..',
    '.............ooohhhmmmmkkmmsoo.....',
    '.........ooohhhmmmmmmkkmmsoo.......',
    '.....ooohhhmmmmmmmmkkmmsoo.........',
    '...ohhhmmmmmmmmkkmmmmsoo...........',
    '..ohhmmmmmmsmmsssssoo..............',
    '..ohhmmsssssssssoooo...............',
    '...oooooooooooo....................',
  ]),
  'pterosaur.body': spriteOf([
    '.....oooooooo.....',
    '...oohhhhhhhhoo...',
    '..ohmmohhhhomhho..',
    '.ohmm.ommmmo.mhho.',
    '.osmm.osssso.msho.',
    '..osm.ommmmo.mso..',
    '..oss.osssso.sso..',
    '...ooohhhhhhooo...',
    '.....osssssso.....',
    '......oooooo......',
  ]),
  'pterosaur.leg': spriteOf([
    '..ooooo.......',
    '.ohhhhho......',
    '..osmmhho.....',
    '...osmmhho....',
    '....osmmhho...',
    '.....osmmhho..',
    '....ohmmmhhho.',
    '...osssssssho.',
    '....oooooooo..',
  ]),
  'trophy:pterosaur': spriteOf([
    '................oooo..oooo........................',
    '...............ohhhhhoohhhhooo....................',
    '................oohhhhoohmmhhhooo.................',
    '.ooooo.............oohhhomkmmhhhhooo........ooooo.',
    'ohhhhhhooo..........oohhhmmmmmmhhhhhho..ooohhhhhho',
    '.oohhmmhhhhooo.......oohhoossssssssshoooohhhmmhoo.',
    '...oohhmmmmmhhhooo..ohmmhhoooooooooooohhhmmmmhhoo.',
    '.....oosmmkkmmmmhhhoohm.ommo.mhhoohhhmmmmkkmmsoo..',
    '.......oosmmkkmmmmhhosm.osso.mshohmmmmkkmmsoo.....',
    '.........oosmmmmmmmmhhoohhhhooommmmmmsssoo........',
    '...........oooooooooooohmmhhhooooooooooo..........',
    '......................osmh.ohso...................',
    '.....................osmh...ohso..................',
    '....................osss.....ssso.................',
    '.....................oo.......oo..................',
  ]),

  // Jurassic rubber duck (small/medium parts + assembled)
  'rubber-duck.head': spriteOf([
    '....oooooooo......',
    '..oohhhhhhhhoo....',
    '.ohhhmmmmmmhhho...',
    'ohmmmmmmkkmmhhho..',
    'ohmmmmmmkkmmhhhooo',
    'osmmmmmmmmmmhhhhho',
    'osmmmmmmmmmmssssho',
    '.osssmmmmmmsssooo.',
    '..oossssssssoo....',
    '....oooooooo......',
  ]),
  'rubber-duck.body': spriteOf([
    '.oooo.......................',
    'ohhhho..............oooooo..',
    'ohmmhho..........ooohhhhhho.',
    '.ohmmhhhooooooooohhhmmmmhhho',
    '.osmmmmmmhhhhhhhhmmmmmmmhhho',
    '..osmmmmmkkmmmmmmkkmmmmmhhho',
    '..osmmmmmmkkkkkkkkmmmmmmsho.',
    '...osssmmmmmmmmmmmmmmsssho..',
    '.....oossssssssssssssssoo...',
    '.......oooooooooooooooo.....',
  ]),
  'rubber-duck.squeaker': spriteOf([
    '....oooooooo....',
    '..oohhhhhhhhoo..',
    '.ohmmkmmkmmkhho.',
    'osmmmkmmkmmkmmho',
    '.osmmkmmkmmksho.',
    '..oossssssssoo..',
    '....oooooooo....',
  ]),
  'trophy:rubber-duck': spriteOf([
    '.........................oooooooo.........',
    '.......................oohhhhhhhhoo.......',
    '......................ohhhmmmmmmhhho......',
    '.....................ohmmmmmmkkmmhhho.....',
    '.....................ohmmmmmmkkmmhhhoooo..',
    '.....................osmmmmmmmmmmhhhhhhho.',
    '....oooo.............osmmmmmmmmmmssssssho.',
    '..oohhhho.............osssmmmmmmsssooooo..',
    '.ohmmmhho..............oohmmmmmmhho.......',
    '.ohmmmhhhooooooooooooohhhmmmmmmmhhho......',
    '..osmmmmmmmhhhhhhhhhhmmmmmmmmmmmhhho......',
    '..osmmmmmmmmkkkkkkkkmmmmmmmmmmmmhhho......',
    '...osmmmmmmkmmmmmmmmkmmmmmmmmmmmsho.......',
    '....osssmmmmkkkkkkkkmmmmmmmmmsssho........',
    '.....oosssmmmmmmmmmmmmmmmmsssssoo.........',
    '.......oooooosssssksksssssoooooo..........',
    '.............ooooooooooooo................',
  ]),
}

const LEGACY_SPRITES: Record<string, readonly string[]> = {
  ammonite: spriteOf([
    '.....ooooooo......',
    '...oohhhhhhhoo....',
    '..ohhhmkkmmhhho...',
    '.ohmmkhhhhkmmhho..',
    'ohmmkhhkkhhkmmhho.',
    'osmmkhmkkhhkmmhho.',
    'osmmksskkmmkmmsho.',
    '.osmmksssskmmsho..',
    '..osssmmmmsssho...',
    '....ooooooooo.....',
  ]),
  trilobite: spriteOf([
    '....oooooooo....',
    '..oohhhhhhhhoo..',
    '.ohmmkmmmmkmhho.',
    'osmmhommmohmmhho',
    'osmmhosmmohmmhho',
    'osmmhommmohmmhho',
    'osmmhosmmohmmhho',
    '.osssosssosssho.',
    '..oossssssssoo..',
    '....oooooooo....',
  ]),
  'shark-tooth': spriteOf([
    '..oooooooooooo..',
    '.ohhhhhhhhhhhho.',
    'osmmmmmmmmmmmmho',
    '.oosmmmmmmmmhho.',
    '..osmmmmmmmhho..',
    '...osmmmmmhho...',
    '....osmmmhho....',
    '.....osmmho.....',
    '......osho......',
    '.......oo.......',
  ]),
  fern: spriteOf([
    '..............ooooo....',
    '...........oohhhhhho...',
    '.........oohhmmhhhooo..',
    '.......oohhoohhhmhhho..',
    '.....oohhoohhmhhhooo...',
    '...oohhoohhmhhhoohho...',
    '..ohhoohhmhhhoohhoo....',
    '.oshohhmhhhoohhoo......',
    'osshhhmhhhoohho........',
    '.oo.ooossshoo..........',
    '.......oooo............',
  ]),
  snail: spriteOf([
    '.....oooooo........',
    '...oohhhhhhoo......',
    '..ohhmkkmmhhho.....',
    '.ohmkhhkkhhkmho....',
    '.osmksskkmmkmhhoo..',
    '..osssmmmmmmhhhhho.',
    '...oosssssssssssho.',
    '.....oooooooooooo..',
  ]),
  'raptor-claw': spriteOf([
    '.........oooooo...',
    '......ooohhhhhho..',
    '....oohhhmmhhhho..',
    '...ohhhmmhhhooo...',
    '..ohmmhhhoo.......',
    '.ohmmhho..........',
    'ohmmhho...........',
    'osmmhho...........',
    'ossssho...........',
    '.ooooo............',
  ]),
  'amber-mosquito': spriteOf([
    '......oooooo......',
    '....oohhhhhhoo....',
    '...ohhhmmmmhhho...',
    '..ohmmkhhhhkmmho..',
    '.ohmmkkhkkhkkmmho.',
    '.osmmkhhkkhhkmsho.',
    '.osmmkkmmmmkkmsho.',
    '..osssmmmmmmssho..',
    '...oossssssssoo...',
    '.....oooooooo.....',
  ]),
  'rubber-duck': spriteOf([
    '...........oooooo....',
    '.........oohhhhhho...',
    '........ohmmkmmhhho..',
    '........ohmmmmmmhhhoo',
    '.ooo....osmmmmmmsssho',
    'ohhhhoo..oohmmmmhooo.',
    'ohmmmmhhhhmmmmmmmhho.',
    '.osmmmmmmmmmmmmmsho..',
    '..oossssssssssssoo...',
    '....oooooooooooo.....',
  ]),
  fish: spriteOf([
    '..ooo..........oooooo.....',
    '.ohhho...o..o.ohhhhhhoo...',
    '..ohhhhooh.ohohmmkmmmhhho.',
    '...ohmmhomhomommmkmmmmhhho',
    '..osmmhoos.ososmmmmmmssho.',
    '.osssho..o..o.oossssssoo..',
    '..ooo...........oooooo....',
  ]),
  crab: spriteOf([
    '..oooo..........oooo..',
    '.ohhhho........ohhhho.',
    '.osmmhho......ohmmhho.',
    '..oosmmhhoooohhmmsoo..',
    '.oohhhhhhhhhhhhhhhhho.',
    'ohmmhhmmmmmmmmmmhhmmho',
    'osmm.osssssssssso.mmso',
    '.os..oohhhhhhhhoo..so.',
    'os...os..os..os..os.so',
    '.o...oo..oo..oo..oo.o.',
  ]),
  'raptor-skull': spriteOf([
    '....ooooooooo.............',
    '..oohhhhhhhhhoo...........',
    '.ohhhmkkkmmhhhhoo.........',
    'ohmmmk...kmmmmhhhoo.......',
    'osmmmk...kmmmmmmhhho......',
    '.osssmmkkmmmmmmmmssho.....',
    '..oosssssohohohohoho......',
    '....ooooo.o.o.o.o.o.......',
  ]),
  'sea-scorpion': spriteOf([
    '.................oooo.....',
    '......oooooooo..ohhhho....',
    '....oohhhhhhhhoohmmhho....',
    'oohhhommmommmohmmkmmhho...',
    'oosssosssosssosmmkmmhho...',
    '....oossssssssoosmmhho....',
    '......oooooooo..osssho....',
    '.................oooo.....',
  ]),
  dragonfly: spriteOf([
    '............oooooo..oooooo......',
    '..........oohhhhhhoohhhhhhoo....',
    '.........ohmkmmmmhohmkmmmmhho...',
    '.........osmmmmmmhosmmmmmmhho...',
    'oohhhhhhhhhhhhhhhhhhhhhhhhohhho.',
    'oossssssssssssssssssssssssosssho',
    '.........ohmkmmmmhohmkmmmmhho...',
    '.........osmmmmmmhosmmmmmmhho...',
    '..........oossssssoossssssoo....',
    '............oooooo..oooooo......',
  ]),
  'pterosaur-wing': spriteOf([
    '......................ooooo.',
    '..................ooohhhhhho',
    '..............ooohhhmmhhhoo.',
    '..........ooohhhmmmmmmhhoo..',
    '......ooohhhmmmmmmmmsoo.....',
    '..ooohhhmmmmmmmmsssoo.......',
    'oohhhmmmmmmsssssooo.........',
    'oossssssoooooooo............',
    '..oohho.....................',
    '..osho......................',
  ]),
  keyboard: spriteOf([
    '.oooooooooooooooooooooooooo.',
    'ohhhhhhhhhhhhhhhhhhhhhhhhhho',
    'ohmkmkmkmkmkmkmkmkmkmkmkmhho',
    'ohmmmmmmmmmmmmmmmmmmmmmmmhho',
    'osmkmkmkmkmkmkmkmkmkmkmkmsho',
    'osmmmmmmmmmmmmmmmmmmmmmmmsho',
    'osmkmkmkmmmmmmmmmmmmkmkmksho',
    'osssssssssssssssssssssssssho',
    '.oooooooooooooooooooooooooo.',
  ]),
  'trex-skull': spriteOf([
    '.....ooooooooo................',
    '...oohhhhhhhhhoo..............',
    '..ohhhmmkkmmmhhhoo............',
    '.ohmmmk..kmmkkmmhhhoo.........',
    'ohmmms...kmk..kmmmhhho........',
    'osmmmk...kmmkkmmmmmmhho.......',
    '.osssmmkkmmmmmmmmmmssho.......',
    '..oosssssohohohohohoho........',
    '....oooo.os.o.o.o.o.o.........',
    '.....ooohmmmmmmmmmhho.........',
    '......osssssssssssho..........',
    '.......oooooooooooo...........',
  ]),
  ichthyosaur: spriteOf([
    '..ooo.............oooo..................',
    '.ohhho...........ohhhho.................',
    '..ohhhho...oooooohmmhhhooo..............',
    '...ohmmhhoohhhhhhhhhhhhhhhhooooo........',
    '....osmmhhommmommmommmommkmmhhhhoooo....',
    '...osmmho.osmsosmsosmsosmkmmmmhhhhhhho..',
    '..osssho...os..os..os..ossssssssssssho..',
    '..oooo.......oohhhho....ooooooooooooo...',
    '.............osssho.....................',
  ]),
  'mammoth-tusk': spriteOf([
    '........................ooooo...',
    '.......................ohhhhho..',
    '......................ohmmmhho..',
    '.....................ohmmmhho...',
    '.ooooooo............ohmmmhho....',
    'ohhhhhhhho........oohmmmhho.....',
    'osmmmmmmhhhoooooohhhmmmhho......',
    '.oosmmmmmmmmmmmmmmmmmmhho.......',
    '...oossssssssssssssssho.........',
    '.....ooooooooooooooooo..........',
  ]),
  'coffee-mug': spriteOf([
    '....oo...oo...oo.......',
    '...ohho.ohho.ohho......',
    '....oo...oo...oo.......',
    '.ooooooooooooooo.......',
    'ohhhhhhhhhhhhhhho......',
    'ohmmmmmmmmmmmmmhhoooo..',
    'ohmmmmmmmmmmmmmhhhhhho.',
    'ohmmmmmmmmmmmmmhho.hhho',
    'osmmmmmmmmmmmmmhho.hhho',
    'osmmmmmmmmmmmmmhho.hhho',
    'osmmmmmmmmmmmmmhhhhhho.',
    'osmmmmmmmmmmmmmhhoooo..',
    'osssssssssssssssho.....',
    '.oooooooooooooooo......',
  ]),
  archaeopteryx: spriteOf([
    '..................oooooo......oooo....',
    '...............ooohhhhhho...oohhhho...',
    '.............oohhhkmmmhhho.ohmkmmhho..',
    '...........oohmmkmmkmmhhhoohmmhhhooo..',
    '.........oohmmkmmkmmhhho.ohmmhho......',
    '..ooooooohmmkmmkmmhhhooohmmhho........',
    'oohhhhhhohmmmmmmmhhhhoohmmhho.........',
    'oossssssosssssssshhhmmmmmhho..........',
    '..oooooo..oohhhhooossssssso...........',
    '..........osmmhho..ooooooo............',
    '..........osssho......................',
  ]),
  sauropod: spriteOf([
    '....................................ooooo..',
    '..................................oohhhhho.',
    '.................................ohmkmmhho.',
    '................................ohmmhhooo..',
    '...............................ohmmhho.....',
    '..............................ohmmhho......',
    '.............................ohmmhho.......',
    '..................ooooooooo.ohmmhho........',
    '...............oohhhhhhhhhhohmmhho.........',
    '............oohhhmmmmmmmmmmmmmhho..........',
    '........ooohhhmmmmmmmmmmmmmmmmhho..........',
    '....ooohhhmmmsosmmmhhoooosmmmhho...........',
    '.oohhhmmmssso..osmmhho...osmmhho...........',
    'ossssssooo.....osmmhho...osmmhho...........',
    '.oooooo........ossssho...ossssho...........',
    '................ooooo.....ooooo............',
  ]),
  whale: spriteOf([
    '...oooo..........................................',
    '..ohhhho................oooooooooooooooooooo.....',
    '..ohmmhho.............oohhhhhhhhhhhhhhhhhhhhoo...',
    '..ohhhmmhoooooooooooohmmmmmmmmmmmmmmmmmmmmhhhho..',
    '...ohhhmmhhhhhhhhhhhhmmommmommmommmommmmmkkmmhho.',
    '....osmmmmmmmmmmmmmmmsmosmsosmsosmsosmmmmmmmmmhho',
    '...ohhhhsoooooooooooosssmosmsosmsosmsosmmmmmmmmso',
    '..ohmmhho.............sssosssosssosssosmmmmmsso..',
    '..osssho......................oohhhhooosssssso...',
    '...oooo.......................osmmhhooooooooo....',
    '...............................osssho............',
  ]),
  plesiosaur: spriteOf([
    '.........................................ooooo...',
    '.......................................oohhhhho..',
    '......................................ohmkmmhho..',
    '.....................................ohmmhhooo...',
    '....................................ohmmhho......',
    '...............ooooooooooooo......oohmmhho.......',
    '............oohhhhhhhhhhhhhhoo..oohmmhhho........',
    '......ooooohhhmmmmmmmmmmmmmmmhhohmmhhho..........',
    '..ooohhhhhhmmmmmommmommmommmmmmhhmmhho...........',
    'oohhhmmmmsssssssosssosssossssssmmmhho............',
    '.oossssssoooohhhhooooohhhhooooooooo..............',
    '....oooooooosmmhho...osmmhho.....................',
    '...........osmmhho...osmmhho.....................',
    '...........osssho....osssho......................',
  ]),
  ufo: spriteOf([
    '...............oooooooooooo...............',
    '.............oohhhhhhhhhhhhoo.............',
    '............ohhhmmmmmmmmmmhhho............',
    '...........ohmmmmmmmmmmmmmmhhho...........',
    '.....oooooohhhhhhhhhhhhhhhhhhhhooooo......',
    '..oohhhhhhhhhmmmmmmmmmmmmmmmmhhhhhhhhhoo..',
    '.ohhhmmkmmkmmkmmkmmkmmkmmkmmkmmkmmkmmhhho.',
    'osmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmmho',
    '.osssssssssssssssssssssssssssssssssssssho.',
    '...ooooohhhhoooooohhhhoooooohhhhoooooo....',
    '.......osmhho.....osmhho.....osmhho.......',
    '......osssho......osssho......osssho......',
    '.......oooo........oooo........oooo.......',
  ]),
}

/** Every hand-drawn pixel sprite in the mod: 51 parts, 10 assembled creatures (`trophy:<id>`), and 24 0.1.0 fossils. */
export const SPRITES: Readonly<Record<string, readonly string[]>> = {
  ...SEAS_SPRITES,
  ...PLAINS_SPRITES,
  ...SKY_POND_SPRITES,
  ...LEGACY_SPRITES,
}

/** The hand-drawn pixel sprite for a part, an assembled creature (`trophy:<id>`), or a 0.1.0 fossil. */
export function spriteFor(id: string): readonly string[] {
  const s = SPRITES[id]
  if (!s) throw new Error(`fossil-dig: no pixel sprite drawn for ${id}`)
  return s
}
