// The pet itself: a low-poly mesh per skin, a small software renderer, and the animations.
// Pure functions. Desktop gets one SVG per animation (all frames in a strip, played by one CSS steps()
// animation, swapped only when the animation changes); the terminal gets Raster cells per frame.

export type Skin = 'cat' | 'fox' | 'blob'
export type Palette = 'theme' | 'orange' | 'slate' | 'mint'
export type Anim = 'rest' | 'think' | 'work' | 'spawn' | 'compact' | 'done' | 'shake' | 'pet'

type V3 = [number, number, number]
type Part = 'body' | 'accent' | 'eye' | 'nose'
type Mesh = { verts: V3[]; tris: { a: number; b: number; c: number; part: Part }[] }
type Pose = { yaw: number; bob: number; squash: number; scale: number }
type Poly = { pts: [number, number][]; shade: number; part: Part; z: number }

/** The SVG scene's side, in user units. */
export const VIEW = 100

// --- Meshes --------------------------------------------------------------------------------------------

const norm = (v: V3): V3 => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1
  return [v[0] / l, v[1] / l, v[2] / l]
}

/** Adds an icosphere (one subdivision: 80 faces) to `m`. */
function sphere(m: Mesh, c: V3, s: V3, part: Part): void {
  const t = (1 + Math.sqrt(5)) / 2
  const pts: V3[] = ([[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]] as V3[]).map(norm)
  const faces = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]]
  const mids = new Map<string, number>()
  const mid = (i: number, j: number): number => {
    const k = i < j ? `${i}-${j}` : `${j}-${i}`
    const found = mids.get(k)
    if (found !== undefined) return found
    const p = pts[i]!, q = pts[j]!
    pts.push(norm([(p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2]))
    mids.set(k, pts.length - 1)
    return pts.length - 1
  }
  const sub: number[][] = []
  for (const [a, b, d] of faces as [number, number, number][]) {
    const ab = mid(a, b), bd = mid(b, d), da = mid(d, a)
    sub.push([a, ab, da], [b, bd, ab], [d, da, bd], [ab, bd, da])
  }
  const base = m.verts.length
  for (const p of pts) m.verts.push([c[0] + p[0] * s[0], c[1] + p[1] * s[1], c[2] + p[2] * s[2]])
  for (const [a, b, d] of sub as [number, number, number][]) m.tris.push({ a: base + a, b: base + b, c: base + d, part })
}

/** Adds a pyramid on a triangular base, tip at `tip`. */
function spike(m: Mesh, base: [V3, V3, V3], tip: V3, part: Part): void {
  const i = m.verts.length
  m.verts.push(...base, tip)
  m.tris.push({ a: i, b: i + 1, c: i + 3, part }, { a: i + 1, b: i + 2, c: i + 3, part }, { a: i + 2, b: i, c: i + 3, part }, { a: i, b: i + 2, c: i + 1, part })
}

/** Adds a flat diamond facing the camera at rest (an eye). */
function diamond(m: Mesh, c: V3, w: number, h: number, part: Part): void {
  const i = m.verts.length
  m.verts.push([c[0], c[1] + h, c[2]], [c[0] + w, c[1], c[2] + 0.01], [c[0], c[1] - h, c[2]], [c[0] - w, c[1], c[2] + 0.01])
  m.tris.push({ a: i, b: i + 3, c: i + 1, part }, { a: i + 1, b: i + 3, c: i + 2, part })
}

function eyes(m: Mesh, y: number, z: number, gap: number): void {
  for (const s of [-1, 1]) diamond(m, [s * gap, y, z], 0.09, 0.13, 'eye')
}

const MESHES: Record<Skin, () => Mesh> = {
  cat: () => {
    const m: Mesh = { verts: [], tris: [] }
    sphere(m, [0, 0, 0], [1, 0.86, 0.94], 'body')
    for (const s of [-1, 1]) spike(m, [[s * 0.28, 0.66, 0.18], [s * 0.66, 0.5, 0.12], [s * 0.42, 0.62, -0.3]], [s * 0.6, 1.25, 0], 'accent')
    eyes(m, 0.18, 0.92, 0.34)
    spike(m, [[-0.07, -0.02, 0.97], [0.07, -0.02, 0.97], [0, -0.1, 0.96]], [0, -0.04, 1.0], 'nose')
    spike(m, [[-0.16, -0.45, -0.8], [0.16, -0.45, -0.8], [0, -0.2, -0.85]], [0.1, 0.05, -1.45], 'accent')
    return m
  },
  fox: () => {
    const m: Mesh = { verts: [], tris: [] }
    sphere(m, [0, -0.05, 0], [0.92, 0.8, 0.9], 'body')
    for (const s of [-1, 1]) spike(m, [[s * 0.22, 0.6, 0.15], [s * 0.6, 0.42, 0.1], [s * 0.36, 0.55, -0.25]], [s * 0.55, 1.45, -0.05], 'accent')
    eyes(m, 0.14, 0.86, 0.3)
    // A snout: a short pyramid pointing at the camera.
    spike(m, [[-0.2, 0.0, 0.72], [0.2, 0.0, 0.72], [0, -0.28, 0.7]], [0, -0.1, 1.22], 'accent')
    spike(m, [[-0.06, -0.06, 1.16], [0.06, -0.06, 1.16], [0, -0.13, 1.15]], [0, -0.09, 1.25], 'nose')
    sphere(m, [0.15, -0.35, -1.05], [0.28, 0.24, 0.5], 'accent')
    return m
  },
  blob: () => {
    const m: Mesh = { verts: [], tris: [] }
    sphere(m, [0, -0.1, 0], [1.05, 0.78, 1.0], 'body')
    eyes(m, 0.08, 0.98, 0.3)
    sphere(m, [0, 0.95, 0], [0.12, 0.12, 0.12], 'accent')
    spike(m, [[-0.03, 0.62, 0.02], [0.03, 0.62, 0.02], [0, 0.62, -0.03]], [0, 0.9, 0], 'accent')
    return m
  },
}
const meshCache = new Map<Skin, Mesh>()
const mesh = (s: Skin): Mesh => {
  let m = meshCache.get(s)
  if (!m) meshCache.set(s, (m = MESHES[s]()))
  return m
}

// --- Renderer ------------------------------------------------------------------------------------------

/** The pet in pose `p`, as screen polygons in the VIEW box, sorted back to front, back faces culled. */
function project(skin: Skin, p: Pose): Poly[] {
  const { verts, tris } = mesh(skin)
  const cy = Math.cos(p.yaw), sy = Math.sin(p.yaw)
  const cp = Math.cos(-0.28), sp = Math.sin(-0.28)
  const light = norm([-0.45, 0.65, 0.65])
  const pv = verts.map(([x, y, z]): V3 => {
    const x1 = (x * cy + z * sy) * (1 + p.squash * 0.14) * p.scale
    const z1 = (-x * sy + z * cy) * p.scale
    const y1 = (y * (1 - p.squash * 0.25) - p.squash * 0.2) * p.scale
    return [x1, y1 * cp - z1 * sp + p.bob * 0.16, y1 * sp + z1 * cp]
  })
  const k = 1.55
  const px = (q: V3): [number, number] => {
    const d = k * (1 - q[2] * 0.08)
    return [VIEW / 2 + (q[0] / d) * (VIEW / 2), VIEW * 0.56 - (q[1] / d) * (VIEW / 2)]
  }
  const out: Poly[] = []
  for (const t of tris) {
    const A = pv[t.a]!, B = pv[t.b]!, C = pv[t.c]!
    const u: V3 = [B[0] - A[0], B[1] - A[1], B[2] - A[2]]
    const w: V3 = [C[0] - A[0], C[1] - A[1], C[2] - A[2]]
    const n = norm([u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]])
    if (n[2] <= 0) continue
    const lit = Math.max(0, n[0] * light[0] + n[1] * light[1] + n[2] * light[2])
    out.push({ pts: [px(A), px(B), px(C)], shade: 0.35 + 0.65 * lit, part: t.part, z: (A[2] + B[2] + C[2]) / 3 })
  }
  return out.sort((a, b) => a.z - b.z)
}

// --- Animations ----------------------------------------------------------------------------------------

/** Each animation: its frames, rate, whether it loops, and the pose of frame i of n. */
export const ANIMS: Record<Anim, { frames: number; fps: number; loops: boolean; pose: (i: number, n: number) => Pose }> = {
  // A three-quarter view, still: what the pet does when nothing happens.
  rest: { frames: 1, fps: 1, loops: false, pose: () => ({ yaw: -0.45, bob: 0, squash: 0, scale: 1 }) },
  // A turn is running: a slow look left and right.
  think: { frames: 16, fps: 8, loops: true, pose: (i, n) => ({ yaw: -0.45 + 0.55 * Math.sin((i / n) * Math.PI * 2), bob: 0.25 * (1 + Math.sin((i / n) * Math.PI * 4)), squash: 0, scale: 1 }) },
  // A tool is running: hops, squashing as it lands.
  work: { frames: 12, fps: 12, loops: true, pose: (i, n) => { const h = Math.sin((i / n) * Math.PI); return { yaw: -0.3, bob: h * 1.6, squash: h < 0.25 ? 0.6 * (1 - h * 4) : 0, scale: 1 } } },
  // A subagent was started: one full spin.
  spawn: { frames: 24, fps: 16, loops: false, pose: (i, n) => ({ yaw: -0.45 + (i / n) * Math.PI * 2, bob: Math.sin((i / n) * Math.PI) * 1.2, squash: 0, scale: 1 }) },
  // The context is compacting: a slow squeeze.
  compact: { frames: 12, fps: 6, loops: true, pose: (i, n) => ({ yaw: -0.45, bob: 0, squash: 0.5 * (1 - Math.cos((i / n) * Math.PI * 2)), scale: 1 - 0.12 * (1 - Math.cos((i / n) * Math.PI * 2)) / 2 }) },
  // The turn ended: two happy bounces.
  done: { frames: 16, fps: 12, loops: false, pose: (i, n) => { const h = Math.abs(Math.sin((i / n) * Math.PI * 2)); return { yaw: -0.2 + (i / n) * -0.25, bob: h * 1.4, squash: h < 0.2 ? 0.5 : 0, scale: 1 } } },
  // A tool failed: a quick head shake.
  shake: { frames: 10, fps: 14, loops: false, pose: (i, n) => ({ yaw: -0.45 + 0.35 * Math.sin((i / n) * Math.PI * 4) * (1 - i / n), bob: 0, squash: 0, scale: 1 }) },
  // The person petted it: squash and stretch.
  pet: { frames: 12, fps: 12, loops: false, pose: (i, n) => { const s = Math.sin((i / n) * Math.PI * 2) * (1 - i / n); return { yaw: -0.15, bob: Math.max(0, -s) * 0.6, squash: Math.max(0, s) * 0.9, scale: 1 } } },
}

/** How long a one-off animation plays, in ms. */
export const durationOf = (a: Anim): number => Math.round((ANIMS[a].frames / ANIMS[a].fps) * 1000)

// --- Colors --------------------------------------------------------------------------------------------

// Fixed palettes for an Svg, which no theme key reaches; each value approved by the owner (2026-11-15).
const hexOf: Record<Exclude<Palette, 'theme'>, Record<Part, string>> = {
  orange: { body: '#e88a4a', accent: '#d06e38', eye: '#222228', nose: '#552a2a' },
  slate: { body: '#8aa4c8', accent: '#6f88ad', eye: '#222228', nose: '#552a2a' },
  mint: { body: '#6cc4a4', accent: '#4fa686', eye: '#222228', nose: '#552a2a' },
}

const rgbOf = (hex: string): [number, number, number] => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number]
const shadeHex = (hex: string, s: number) => '#' + rgbOf(hex).map(v => Math.round(Math.min(255, v * s)).toString(16).padStart(2, '0')).join('')
const isMark = (p: Part) => p === 'eye' || p === 'nose'
const r1 = (n: number) => Math.round(n * 10) / 10

function paths(polys: Poly[], palette: Palette): string {
  return polys
    .map(p => {
      const d = 'M' + p.pts.map(([x, y]) => `${r1(x)} ${r1(y)}`).join('L') + 'Z'
      // The theme palette draws in the host's ink (`currentColor`), lighter where the light falls less.
      if (palette === 'theme') return `<path d="${d}" fill-opacity="${isMark(p.part) ? 1 : r1(p.shade * 0.75)}"/>`
      const base = hexOf[palette][p.part]
      return `<path d="${d}" fill="${isMark(p.part) ? base : shadeHex(base, p.shade)}"/>`
    })
    .join('')
}

/** The pet's look while the pointer is over it: a still three-quarter view turned toward `look` (-1 to 1). */
export const lookPose = (look: number): Pose => ({ yaw: look * 0.9, bob: 0, squash: 0, scale: 1 })

/**
 * One SVG for animation `anim` at `px` pixels: one still frame, or every frame side by side in a strip moved by
 * one CSS `steps()` animation (the cheapest steady player measured).
 * `still` freezes it on its first frame, for reduced motion; `look` replaces it with a still turned to the pointer.
 */
export function svgOf(skin: Skin, palette: Palette, anim: Anim, px: number, still = false, look?: number): string {
  const head = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${VIEW} ${VIEW}" width="${px}" height="${px}" overflow="hidden"${palette === 'theme' ? ' fill="currentColor"' : ''}>`
  const a = ANIMS[anim]
  if (look !== undefined) return head + paths(project(skin, lookPose(look)), palette) + '</svg>'
  if (still || a.frames === 1) return head + paths(project(skin, a.pose(0, a.frames)), palette) + '</svg>'
  const cells = Array.from({ length: a.frames }, (_, i) => `<g transform="translate(${i * VIEW} 0)">${paths(project(skin, a.pose(i, a.frames)), palette)}</g>`).join('')
  const dur = Math.round((a.frames / a.fps) * 1000) / 1000
  const runs = a.loops ? 'infinite' : '1 forwards'
  // A one-off ends on its last frame; the hooks swap in the next animation when it is done.
  return `${head}<style>.s{animation:w ${dur}s steps(${a.frames}) ${runs}}@keyframes w{to{transform:translateX(${-a.frames * VIEW}px)}}</style><g class="s">${cells}</g></svg>`
}

// --- Terminal ------------------------------------------------------------------------------------------

const DEFAULT = 0x01000000
const SHADES = [0x2591, 0x2592, 0x2593, 0x2588] // ░ ▒ ▓ █, in the terminal's own ink

/**
 * Frame `i` of `anim` as `Raster` cells, `rows` tall and `2 × rows` wide. A palette draws two pixels a cell (`▀`,
 * top pixel as the foreground, bottom as the background); the theme palette draws one pixel a cell in shade
 * glyphs of the terminal's own foreground, so it follows a light or dark terminal. Packed as `RasterProps.cells`.
 */
export function cellsOf(skin: Skin, palette: Palette, anim: Anim, i: number, rows: number, look?: number): string {
  const cols = rows * 2
  const half = palette !== 'theme'
  const W = cols, H = half ? rows * 2 : rows
  const a = ANIMS[anim]
  const pose = look !== undefined ? lookPose(look) : a.pose(i % a.frames, a.frames)
  const buf = new Float64Array(W * H).fill(-1) // shade, or -1 for empty, or -2 for a mark
  const col = new Uint32Array(W * H).fill(DEFAULT)
  const sx = W / VIEW, sy = H / VIEW
  for (const p of project(skin, pose)) {
    const P = p.pts.map(([x, y]) => [x * sx, y * sy] as [number, number])
    const color = half ? rgbOf(isMark(p.part) ? hexOf[palette as Exclude<Palette, 'theme'>][p.part] : shadeHex(hexOf[palette as Exclude<Palette, 'theme'>][p.part], p.shade)) : null
    const minX = Math.max(0, Math.floor(Math.min(P[0]![0], P[1]![0], P[2]![0])))
    const maxX = Math.min(W - 1, Math.ceil(Math.max(P[0]![0], P[1]![0], P[2]![0])))
    const minY = Math.max(0, Math.floor(Math.min(P[0]![1], P[1]![1], P[2]![1])))
    const maxY = Math.min(H - 1, Math.ceil(Math.max(P[0]![1], P[1]![1], P[2]![1])))
    for (let y = minY; y <= maxY; y++)
      for (let x = minX; x <= maxX; x++) {
        const cx = x + 0.5, cy = y + 0.5
        const e = (s: [number, number], t: [number, number]) => (t[0] - s[0]) * (cy - s[1]) - (t[1] - s[1]) * (cx - s[0])
        const e0 = e(P[0]!, P[1]!), e1 = e(P[1]!, P[2]!), e2 = e(P[2]!, P[0]!)
        if (!((e0 >= 0 && e1 >= 0 && e2 >= 0) || (e0 <= 0 && e1 <= 0 && e2 <= 0))) continue
        buf[y * W + x] = isMark(p.part) ? -2 : p.shade
        if (color) col[y * W + x] = (color[0] << 16) | (color[1] << 8) | color[2]
      }
  }
  const words = new Uint32Array(cols * rows * 3)
  for (let r = 0; r < rows; r++)
    for (let x = 0; x < cols; x++) {
      const o = (r * cols + x) * 3
      if (half) {
        const top = col[r * 2 * W + x]!, bot = col[(r * 2 + 1) * W + x]!
        if (top === DEFAULT && bot === DEFAULT) words.set([0x20, DEFAULT, DEFAULT], o)
        else if (top === DEFAULT) words.set([0x2584, bot, DEFAULT], o)
        else words.set([0x2580, top, bot], o)
      } else {
        const s = buf[r * W + x]!
        // A mark (eye, nose) is a hole in the body; an empty cell a space.
        const glyph = s === -1 || s === -2 ? 0x20 : SHADES[Math.min(3, Math.floor(s * 4))]!
        words.set([glyph, DEFAULT, DEFAULT], o)
      }
    }
  return b64(new Uint8Array(words.buffer))
}

function b64(bytes: Uint8Array): string {
  const u = bytes as Uint8Array & { toBase64?: () => string }
  if (typeof u.toBase64 === 'function') return u.toBase64()
  let s = ''
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]!)
  return btoa(s)
}
