// The loom's cloth, as a pure function of a seed and the session's threads: no `$`, no clock.
// A loom with no wood: the woven cloth hangs under the title bar, and its warp runs out above and below it, fading
// into the window; a turn's loose weft lies just under the fell. The session's seed fixes the whole design before a
// thread is laid:
// one theme, a game's world or a textile tradition, lace, nature or animals, with its own figures and dye sets (a
// game's its own; the others' from a dyer's shelf); a weave and a figure scale; and a run of bands (thin stripes and
// the theme's figures: ducks, diamonds, step frets, stars, crosses, hourglasses, chevrons, serpents, landscapes,
// triangles, hearts, flames, blocks, sunbursts, honeycomb, bricks, rings, checks, crates, and openwork lace: eyelet
// lozenges, scallops, hemstitch, tulle and bobbinet). Each
// tool call weaves one more thread, so the design comes into view row by row as the session works, a figure once half its
// rows are in, then a whole cell at a time; a long session runs its oldest cloth up out of sight, a figure there going with its first row. The Svg is the finished picture of what is woven: it is
// what shows under reduced motion, on a weak GPU and wherever the shader does not play.

/** A thread's kind, one letter each: read, edit, execute, agent, MCP, other. */
export type Kind = 'r' | 'e' | 'x' | 'a' | 'm' | 'o'

/** The woven cloth: `rows` holds one kind letter per thread and `|` after each turn; `folds` counts compacted turns. */
export type Woven = { rows: string; folds: number }

/**
 * Where the cloth lies, for the shader and the pointer: `top` (its upper edge), `fell` (its woven edge) and `row` (one
 * thread) as fractions of the window's height, and the threads the window shows.
 */
export type Layout = {
  top: number
  fell: number
  row: number
  threads: readonly { top: number; bottom: number; kind: Kind; index: number; turn: number }[]
  /** How far into the design the window's cloth starts, in viewBox units: what has run up out of sight. */
  offset: number
}

export const VIEW_W = 1600
export const VIEW_H = 1000
/**
 * One thread's pitch in viewBox units: each tool call brings this much of the design into view. It is one and a half
 * cells, so the cloth fills 1.5 times as fast as a thread a cell while the figures keep their size.
 */
export const PITCH = 6
/** The side of one cell of the design, in viewBox units: about 4 points. */
const CELL = 4
/**
 * The cloth hangs centred in the window and grows up and down alike, as a box of the window's full height with 10%
 * padding above and below would: at most the middle 80%. It fills that box before any of
 * it runs up out of sight.
 */
export const PAD = 100
export const MAX_ROWS = Math.floor((VIEW_H - 2 * PAD) / PITCH)
/**
 * The heading: rows of the design woven before the first thread, as a loom starts its cloth, so a new session shows a
 * band of its theme and the shader's loose weft has dyes to mirror. With no heading a new session's weft read one
 * bare warp end, a single color. Seven rows hold the design's whole first band.
 */
export const HEADING = 7
/** One warp end every this many units, the cloth's own fine sett. */
export const WARP_PITCH = 4
/**
 * Bare warp runs this far past the cloth, below the fell and above its top alike, out into the window's margins, and
 * has faded by its end, never past the window's edge, as `loom.ts` holds it. No wood: the warp simply fades. Kept out
 * of the margins it hardly showed.
 */
export const WARP_RUN = 300
export const WARP_END = VIEW_H

const KINDS: Record<Kind, true> = { r: true, e: true, x: true, a: true, m: true, o: true }

/** A tool's kind from its name. */
export function kindOf(tool: string): Kind {
  if (tool.startsWith('mcp__')) return 'm'
  if (/^(Read|Grep|Glob|LS|WebFetch|WebSearch|NotebookRead|ToolSearch)$/.test(tool)) return 'r'
  if (/^(Edit|Write|MultiEdit|NotebookEdit)$/.test(tool)) return 'e'
  if (/^(Bash|PowerShell|BashOutput|KillShell|Monitor)$/.test(tool)) return 'x'
  if (/^(Agent|Task|SendMessage)/.test(tool)) return 'a'
  return 'o'
}

/** A seed from any text, such as the session id: FNV-1a, 32 bits. */
export function seedOf(text: string): number {
  let h = 0x811c9dc5
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193)
  return h >>> 0
}

/** Addressed randomness, 0 to 1: the same seed, part and index always give the same number, whatever else is drawn. */
export function hash(seed: number, part: number, index: number): number {
  let h = Math.imul(seed ^ Math.imul(part + 1, 0x9e3779b1), 0x85ebca6b) ^ Math.imul(index + 1, 0xc2b2ae35)
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d)
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

/**
 * The rows the window shows: the heading, then the newest threads, `MAX_ROWS` in all, each thread with its turn and its
 * index in the session. `top` is the heading's top, and `offset` where it lies in the design.
 */
export function layout(w: Woven): Layout {
  const all: { kind: Kind; index: number; turn: number }[] = []
  // Folded turns keep their numbers, so the turns still woven count on from them.
  let turn = w.folds + 1
  for (const ch of w.rows) {
    if (ch === '|') turn++
    else if (ch in KINDS) all.push({ kind: ch as Kind, index: all.length + 1, turn })
  }
  const shown = all.slice(-(MAX_ROWS - HEADING))
  // Cloth woven before a compaction has run up out of sight too: a fixed stretch of the design per folded turn.
  const wound = (all.length - shown.length) * PITCH + w.folds * 9 * PITCH
  const rows = HEADING + shown.length
  const top = (VIEW_H - rows * PITCH) / 2
  const threads = shown.map((t, i) => ({ top: top + (HEADING + i) * PITCH, bottom: top + (HEADING + i + 1) * PITCH, ...t }))
  return { top: top / VIEW_H, fell: (top + rows * PITCH) / VIEW_H, row: PITCH / VIEW_H, threads, offset: wound }
}

/**
 * Where the shader shows the woven cloth while `loose` threads lie under the fell, in viewBox units. The loose
 * threads lie a row each, edge to edge, as `loom.ts` draws them, and the woven cloth with them stays centred: it is
 * shown `shift` higher than the Svg draws it. Past `MAX_ROWS` the oldest `lift` rows run up out of sight.
 */
export function placeOf(l: Layout, loose: number): { lift: number; shift: number; top: number; fell: number } {
  const n = HEADING + l.threads.length
  const reach = Math.ceil(loose)
  const lift = Math.max(0, Math.min(n, n + reach - MAX_ROWS))
  const top = Math.max(PAD, (VIEW_H - (n - lift + reach) * PITCH) / 2)
  return { lift, shift: l.top * VIEW_H - top, top, fell: top + (n - lift) * PITCH }
}

/**
 * The thread nearest a press, `y` from the window's top (0) to its foot (1); undefined over bare warp. A press comes in
 * steps of 1/64 of the height, wider than a thread, so the nearest thread within half a step answers, and the note
 * names its turn rather than the thread itself. The cloth is read where `placeOf` shows it for `loose` threads.
 */
export function threadAt(l: Layout, y: number, loose = 0): Layout['threads'][number] | undefined {
  const at = placeOf(l, loose)
  if (y * VIEW_H < at.top) return undefined
  const u = y * VIEW_H + at.lift * PITCH + at.shift
  let best: Layout['threads'][number] | undefined
  for (const t of l.threads) {
    const d = Math.abs(u - (t.top + t.bottom) / 2)
    if (d <= VIEW_H / 128 && (!best || d < Math.abs(u - (best.top + best.bottom) / 2))) best = t
  }
  return best
}

/** A turn's threads as the cloth shows them: how many, and the kind most of them are, with whether all are. */
export function turnOf(l: Layout, turn: number): { count: number; kind: Kind; isAll: boolean } {
  const kinds = l.threads.filter(t => t.turn === turn).map(t => t.kind)
  const tally = new Map<Kind, number>()
  for (const k of kinds) tally.set(k, (tally.get(k) ?? 0) + 1)
  const [kind, most] = [...tally].sort((a, b) => b[1] - a[1])[0] ?? ['o', 0]
  return { count: kinds.length, kind, isAll: most === kinds.length }
}

// Eight dye sets a hand loom would hold, each a ground (`k0`, also the warp), a figure (`k1`), an accent (`k2`) and a
// second stripe (`k3`): indigo with gold, as in Mixtec brocade; oat linen with madder and walnut; natural cotton with
// indigo; cochineal red with black; jade with marigold; black wool with magenta and turquoise; marigold with purple;
// undyed grey wool with rust. Dark mode is the same cloth by lamplight, tuned in OKLCH below (`tune`). `g` is the
// ground the app's colors take; the scene paints no ground of its own, so the app's surface shows behind it.
type Dyes = { g: string; k0: string; k1: string; k2: string; k3: string }
type DyeSet = { light: Omit<Dyes, 'g'>; dark: Omit<Dyes, 'g'> }
const ROOM = { light: { g: '#ebe6dc' } }
const HAND: readonly Omit<Dyes, 'g'>[] = [
  { k0: '#5d6cae', k1: '#e2c17a', k2: '#efe7d4', k3: '#303b70' },
  { k0: '#dccfb3', k1: '#b5573a', k2: '#6d4a33', k3: '#3e5590' },
  { k0: '#e9e2d2', k1: '#3f5197', k2: '#b5573a', k3: '#8a97c4' },
  { k0: '#b3574a', k1: '#2e2724', k2: '#e8cd92', k3: '#6c2e27' },
  { k0: '#2f7a74', k1: '#f0b45a', k2: '#f3ead8', k3: '#1d4f4b' },
  { k0: '#2b2628', k1: '#c2366e', k2: '#4fb3a9', k3: '#e2cf9e' },
  { k0: '#e7b54a', k1: '#5a2d6e', k2: '#b23d28', k3: '#8a5a1e' },
  { k0: '#cfcac0', k1: '#8c3b26', k2: '#3a3a3a', k3: '#6b7a5e' },
]

const rgbOf = (h: string): number[] => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))
const hexOf = (c: number[]): string => '#' + c.map(v => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, '0')).join('')
/** A dye blended `t` of the way toward another. */
export const blend = (a: string, b: string, t: number): string => {
  const [x, y] = [rgbOf(a), rgbOf(b)]
  return hexOf(x.map((v, i) => v + (y[i]! - v) * t))
}
const luminance = (h: string): number => {
  const c = rgbOf(h).map(v => v / 255).map(v => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!
}
/** How far apart two dyes stand, as WCAG's contrast ratio: 1 the same, 21 black on white. */
export const contrastOf = (a: string, b: string): number => {
  const [x, y] = [luminance(a), luminance(b)]
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05)
}
/** A dye stepped toward `toward` until it stands `min` apart from its ground, as a dyer would brighten it. */
const liftOff = (dye: string, ground: string, min: number, toward: string): string => {
  let c = dye
  for (let i = 0; i < 12 && contrastOf(c, ground) < min; i++) c = blend(c, toward, 0.15)
  return c
}

// The dyer's shelf the further dye sets are drawn from: grounds a warp is commonly spun in, and the dyes a figure is
// brocaded with, each named for its source.
const GROUNDS = {
  cotton: '#ece4d2', // natural cotton
  linen: '#dccfb3', // oat linen
  grey: '#cfcac0', // undyed grey wool
  indigo: '#3f5197',
  black: '#2b2628', // black wool
  cochineal: '#b3574a',
  jade: '#2f7a74',
  marigold: '#e7b54a',
  walnut: '#6d4a33',
  moss: '#6b7a3a',
  rose: '#d9a8a0', // rose madder, pale
  sky: '#9fb6d6', // sky indigo, pale
  pomegranate: '#7a2235',
  camel: '#c9b48a',
}
type Ground = keyof typeof GROUNDS
const FIGURES = [
  '#3f5197', // indigo
  '#b5573a', // madder
  '#a8324a', // cochineal crimson
  '#6d4a33', // walnut
  '#e2c17a', // weld gold
  '#2e2724', // black
  '#e7b54a', // marigold
  '#5a2d6e', // logwood purple
  '#2f7a74', // jade
  '#3fa3a0', // turquoise
  '#c2366e', // magenta
  '#6b7a3a', // moss
  '#8c3b26', // rust
  '#9fb6d6', // sky
  '#f3ead8', // cream
  '#e0775a', // coral
  '#7a2235', // pomegranate
  '#f0b45a', // saffron
]

/** A color as OKLCH: lightness 0 to 1, chroma from 0 (a gray), hue in degrees. */
type Lch = [number, number, number]
const toLinear = (v: number): number => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)
const toGamma = (v: number): number => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055)
export function lchOf(hex: string): Lch {
  const [r, g, b] = rgbOf(hex).map(v => toLinear(v / 255)) as [number, number, number]
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  return [L, Math.hypot(A, B), ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360]
}
/** The hex of an OKLCH color, its chroma eased down until it fits in sRGB. */
export function hexOfLch([L, C, h]: Lch): string {
  for (let c = C; ; c = Math.max(0, c - 0.004)) {
    const [A, B] = [c * Math.cos((h * Math.PI) / 180), c * Math.sin((h * Math.PI) / 180)]
    const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3
    const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3
    const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3
    const rgb = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s]
    if (c === 0 || rgb.every(v => v >= -0.001 && v <= 1.001)) return hexOf(rgb.map(v => toGamma(Math.min(1, Math.max(0, v))) * 255))
  }
}

/** Below this chroma a dye reads as a neutral (cream, gray, black), which sits with any hue. */
const NEUTRAL = 0.05
const hueGap = (a: number, b: number): number => {
  const d = Math.abs(a - b) % 360
  return d > 180 ? 360 - d : d
}
/**
 * The harmony rule: two colored dyes go together when their hues are analogous (within 45°) or about opposite (150° to
 * 210°); anything between clashes, as a navy ground did with a red figure.
 */
export const clashes = (x: Lch, y: Lch): boolean => x[1] > NEUTRAL && y[1] > NEUTRAL && hueGap(x[2], y[2]) > 45 && hueGap(x[2], y[2]) < 150

/** The hues of cream, linen and gold, which read olive or khaki at a dark ground's lightness. */
const OLIVE = (h: number): boolean => h > 65 && h < 115

/** A dye stepped lighter or darker, away from its ground, until it stands `min` apart from it. */
const standOff = (dye: string, ground: string, min: number): string => liftOff(dye, ground, min, luminance(dye) >= luminance(ground) ? '#ffffff' : '#000000')

/**
 * A dye set tuned in OKLCH, light and dark from one source. Each dye keeps its hue; chroma is held to its part, so the
 * ground, which covers the most, stays calm (at most 0.08 in light) and the figures carry the color (at most 0.14).
 * Where the ground clashes with a figure or the accent, the ground turns all but neutral, since a neutral sits with
 * any hue. By lamplight the ground is a deep, low tone (lightness 0.27, chroma at most 0.035, or neutral where its
 * hue is a cream, linen or gold, which goes olive or khaki that dark) and the figures are lit
 * (lightness at least 0.74), so the dark cloth is never muddy. Each figure then stands at least 2.5 from its ground,
 * the second stripe 1.5.
 */
const tune = (d: Omit<Dyes, 'g'>): DyeSet => {
  const [g, f, a, s] = [d.k0, d.k1, d.k2, d.k3].map(lchOf) as [Lch, Lch, Lch, Lch]
  const isClash = clashes(g, f) || clashes(g, a)
  const groundC = (most: number): number => Math.min(g[1], isClash ? 0.015 : most)
  const light = { k0: hexOfLch([g[0], groundC(0.08), g[2]]) }
  const dark = { k0: hexOfLch([0.27, groundC(OLIVE(g[2]) ? 0 : 0.035), g[2]]) }
  return {
    light: {
      ...light,
      k1: standOff(hexOfLch([f[0], Math.min(f[1], 0.14), f[2]]), light.k0, 2.5),
      k2: standOff(hexOfLch([a[0], Math.min(a[1], 0.14), a[2]]), light.k0, 2.5),
      k3: standOff(hexOfLch([s[0], Math.min(s[1], 0.08), s[2]]), light.k0, 1.4),
    },
    dark: {
      ...dark,
      k1: standOff(hexOfLch([Math.max(f[0], 0.74), Math.min(f[1], 0.12), f[2]]), dark.k0, 2.6),
      k2: standOff(hexOfLch([Math.max(a[0], 0.74), Math.min(a[1], 0.12), a[2]]), dark.k0, 2.6),
      k3: standOff(hexOfLch([0.37, Math.min(s[1], 0.04), s[2]]), dark.k0, 1.5),
    },
  }
}

/** The eight dye sets chosen by hand, tuned. */
export const DYES: readonly DyeSet[] = HAND.map(d => tune(d))

/**
 * Every further dye set, one for each ground and figure dye that stand at least 2.5 apart, in a fixed order, so a seed
 * always draws the same cloth. Its accent is the next dye on the shelf that stands out from both and keeps the harmony
 * rule with them; its second stripe a blend of ground and figure. A ground and figure that clash are left off the shelf.
 */
const SHELF = Object.fromEntries(
  Object.entries(GROUNDS).map(([name, g]) => [
    name,
    FIGURES.flatMap((f, fi): DyeSet[] => {
      if (contrastOf(g, f) < 2.5 || clashes(lchOf(g), lchOf(f))) return []
      const a = FIGURES.map((_, i) => FIGURES[(fi + 7 + i) % FIGURES.length]!).find(
        c => c !== f && contrastOf(g, c) >= 2.5 && contrastOf(f, c) >= 1.5 && !clashes(lchOf(g), lchOf(c)) && !clashes(lchOf(f), lchOf(c)),
      )
      if (!a) return []
      const s = contrastOf(g, blend(g, f, 0.55)) >= 1.4 ? blend(g, f, 0.55) : blend(g, f, 0.8)
      return [tune({ k0: g, k1: f, k2: a, k3: s })]
    }),
  ]),
) as Record<Ground, DyeSet[]>
const DRAWN: readonly DyeSet[] = Object.values(SHELF).flat()

type Theme = { name: string; game: boolean; dyes: readonly DyeSet[]; motifs: readonly Motif[] }
/** A theme from its own dye sources, each tuned. */
const game = (name: string, dyes: readonly Omit<Dyes, 'g'>[], motifs: readonly Motif[]): Theme => ({ name, game: true, dyes: dyes.map(tune), motifs })
/** A theme of no game, dyed from the shelf: the sets drawn on its grounds, and any set of its own. */
const shelf = (name: string, grounds: readonly Ground[], motifs: readonly Motif[], own: readonly DyeSet[] = []): Theme => ({
  name,
  game: false,
  dyes: [...own, ...grounds.flatMap(g => SHELF[g])],
  motifs,
})

/**
 * Themes: every cloth weaves one, and only its figures. A game's theme carries the game's real name and the game's
 * own recognizable dyes, but its figures are plain woven shapes drawn here from scratch that evoke its world: no
 * character, logo or sprite of the game. The other themes take their dyes from the shelf, each from its own grounds,
 * so every drawn set still belongs to exactly one theme. A theme's first figure is its signature: its cloth opens with it.
 */
export const THEMES: readonly Theme[] = [
  game('The Legend of Zelda: swords and hearts on a green tunic', [{ k0: '#2f6b3a', k1: '#e8c55a', k2: '#f3ead8', k3: '#1c4425' }], ['triforce', 'heroShield', 'sword', 'ocarina', 'rupee', 'heartRed', 'bomb', 'key', 'potion', 'boomerang']),
  game('Dark Souls: a last fire on grey stone', [{ k0: '#3a3633', k1: '#e07a2e', k2: '#d9c9a8', k3: '#5e5650' }], ['bonfire', 'estus', 'flame', 'cross', 'darksign', 'titanite', 'homewardBone', 'firebomb', 'knightHelm', 'longsword']),
  game('Minecraft: grass over dirt, flecked with stone', [{ k0: '#7a5236', k1: '#7cc24a', k2: '#e0dcd2', k3: '#4f3421' }], ['voxel', 'ore', 'diamondSword', 'bricks', 'pickaxe', 'diamond', 'torch', 'chest', 'enderPearl', 'goldenApple']),
  game('BioShock: brass sunbursts on deep teal', [{ k0: '#123c44', k1: '#d4a94a', k2: '#e9dcc0', k3: '#2a6a6e' }], ['lighthouse', 'plasmid', 'divingHelmet', 'sunburst', 'syringe', 'bolt', 'skyline', 'porthole', 'wrench', 'bubbles']),
  game('Banjo-Kazooie: gold puzzle pieces, honeycomb and feathers on blue', [{ k0: '#2c3f8f', k1: '#e9b23c', k2: '#f3ead8', k3: '#4a5fb0' }], ['puzzle', 'note', 'honeycomb', 'feather', 'egg', 'backpack', 'redFeather', 'trainers', 'skullToken', 'cauldron']),
  game(
    'Super Mario: spotted caps, bricks, clouds and eggs under a night sky or a day one',
    [
      { k0: '#2d3a6e', k1: '#d84a3a', k2: '#f6efe0', k3: '#c9a23a' },
      { k0: '#5c94fc', k1: '#7a4a0c', k2: '#f6efe0', k3: '#c84c0c' },
    ],
    ['qblock', 'superMushroom', 'coin', 'pipe', 'brickWall', 'cloud', 'star5', 'fireFlower', 'castle', 'goalFlag'],
  ),
  game('Sonic the Hedgehog: gold rings and checks on cobalt', [{ k0: '#1f4fbf', k1: '#f2c230', k2: '#f4f1ea', k3: '#14307a' }], ['goldRing', 'emerald', 'hillChecks', 'chevrons', 'palm', 'monitor', 'sunflower', 'speedBolt', 'star5', 'checkerFlag']),
  game('Crash Bandicoot: crates in orange and dark wood', [{ k0: '#d4701c', k1: '#3f2412', k2: '#f4e7c8', k3: '#9a4a14' }], ['crate', 'wumpa', 'tnt', 'serpent', 'crystal', 'blueGem', 'nitro', 'paw', 'stopwatch', 'beachPalm']),
  game('Halo: olive plate, amber glass, a cyan shield', [{ k0: '#4d5a2e', k1: '#e8a93a', k2: '#9fd6e0', k3: '#2f3a1a' }], ['energySword', 'plasmaGrenade', 'haloRing', 'shield', 'warthog', 'oddball', 'reticle', 'ctfFlag', 'bolt', 'planet']),
  game('Metroid: red plate, orange and a green visor', [{ k0: '#8a2a1c', k1: '#f0a030', k2: '#8fe0a8', k3: '#5a1a10' }], ['missile', 'etank', 'morphBall', 'steps', 'superMissile', 'iceBeam', 'gunship', 'boots', 'planet', 'phazon']),
  game('Kirby: stars and hearts on pink', [{ k0: '#f4bccb', k1: '#a8204a', k2: '#2b4fa0', k3: '#e48aa6' }], ['star5', 'tomato', 'hearts', 'scallops', 'shortcake', 'candy', 'moon', 'parasol', 'starRod', 'cloud']),
  game('Tetris: bright pieces on the night', [{ k0: '#1c1c2a', k1: '#3fc8e0', k2: '#f0d040', k3: '#3a3a5c' }], ['tetrominoes', 'blocks', 'checks', 'bricks', 'oPiece', 'tPiece', 'lPiece', 'zPiece', 'well', 'onionDome']),
  game('Hollow Knight: pale lace on a deep blue cave', [{ k0: '#1e2738', k1: '#e8ecf2', k2: '#7fb0e0', k3: '#34415c' }], ['geo', 'lantern', 'soulVessel', 'paleOre', 'nail', 'bench', 'paleKey', 'delicateFlower', 'journal', 'rancidEgg']),
  game('Portal: blue and orange on lab white', [{ k0: '#e6e8ea', k1: '#1f6fd6', k2: '#c9620a', k3: '#b4bac0' }], ['portals', 'cube', 'checks', 'rings', 'portalGun', 'cake', 'floorButton', 'radio', 'longFallBoots', 'lemon']),
  game('Castlevania: crimson crosses on violet stone', [{ k0: '#cbb5d0', k1: '#d04545', k2: '#62542f', k3: '#9e7fa5' }], ['gothicWindow', 'candle', 'cross', 'laceDiamond', 'axe', 'stopwatch', 'holyWater', 'potRoast', 'coffin', 'heartRed']),
  game('Pac-Man: yellow pellets in a blue maze on black', [{ k0: '#0e0e1e', k1: '#f2d23a', k2: '#3a5ae8', k3: '#2a2a52' }], ['pellets', 'cherry', 'fret', 'rings', 'strawberry', 'redApple', 'melon', 'bell', 'mazeKey', 'joystick']),
  shelf('textile tradition: brocade lozenges, frets and stars', ['indigo', 'black', 'cochineal', 'pomegranate'], ['diamonds', 'star', 'fret', 'steps', 'triangles', 'cross', 'hourglass', 'chevrons', 'serpent', 'hearts'], DYES),
  shelf('lace: tulle, bobbinet and scallops', ['cotton', 'grey', 'rose'], ['tulle', 'bobbinet', 'laceDiamond', 'scallops', 'hemstitch', 'laceHeart', 'laceStar', 'laceFlower', 'laceLeaf', 'laceButterfly'], [
    tune({ k0: '#f1ebdf', k1: '#7a5c48', k2: '#a8384c', k3: '#c8b99c' }),
  ]),
  shelf('nature: flowers, mountains, clouds and the sun', ['jade', 'moss', 'marigold'], ['flower', 'landscape', 'cloud', 'sunburst', 'mushroom', 'pine', 'mapleLeaf', 'acorn', 'snowflake', 'tulip']),
  shelf('animals: ducks, birds, feathers and eggs', ['walnut', 'camel', 'sky', 'linen'], ['ducks', 'birds', 'feather', 'egg', 'honeycomb', 'serpent', 'fish', 'butterfly', 'snail', 'catFace']),
]

/** Every dye set a cloth may take, each once: the eight above, chosen by hand, the themes' own, then the shelf's. */
export const PALETTES: readonly DyeSet[] = [...new Set([...DYES, ...THEMES.flatMap(t => t.dyes), ...DRAWN])]

/**
 * A seed's theme: half of all cloths a game's, half one of the others, then a theme of that half and one of its dye
 * sets, each from its own randomness, so a new dye set only changes its own theme's cloths.
 */
export function themeOf(seed: number): Theme {
  const half = THEMES.filter(t => t.game === hash(seed, 43, 0) < 0.5)
  return half[Math.floor(hash(seed, 44, 0) * half.length)]!
}

/** Which dye set a seed's cloth takes: one of its theme's. */
export function paletteIndexOf(seed: number): number {
  const dyes = themeOf(seed).dyes
  return PALETTES.indexOf(dyes[Math.floor(hash(seed, 40, 0) * dyes.length)]!)
}

/**
 * The window's ground by lamplight: a neutral near-black with a hint of the cloth's ground, the same as the app's
 * lowest surface. A fixed blue-black sat badly beside a red cloth.
 */
export const NIGHT = '#171717'
export const NIGHT_TINT = 0.08

/** The dyes of a seed's cloth, light and dark: one source for the Svg and for any other drawing of it. */
export function dyesOf(seed: number): { light: Dyes; dark: Dyes } {
  const d = PALETTES[paletteIndexOf(seed)]!
  return { light: { ...ROOM.light, ...d.light }, dark: { ...d.dark, g: blend(NIGHT, d.dark.k0, NIGHT_TINT) } }
}

/**
 * A figure on the design's grid of cells: 0 bare, 1 the figure's dye, 2 the accent, 3 an open hole of lace, where the
 * weft is drawn out and the window shows through between the warp ends; or a hex, a pixel of a game's figure woven in
 * its own color in light and dark alike.
 */
type Cell = 0 | 1 | 2 | 3 | string
/** `tile`: the figure is an all-over ground, a net or a wall, woven edge to edge with no gap between repeats. */
type Grid = { w: number; h: number; at: (x: number, y: number) => Cell; tile?: boolean }

/** A figure from rows of letters: `#` the figure's dye, `o` the accent, `+` a hole, any letter in `pal` its own color. */
const bitmap = (rows: readonly string[], mirror = false, pal: Readonly<Record<string, string>> = {}): Grid => ({
  w: rows[0]!.length,
  h: rows.length,
  at: (x, y) => {
    const c = rows[y]![mirror ? rows[0]!.length - 1 - x : x]!
    return pal[c] ?? (c === '#' ? 1 : c === 'o' ? 2 : c === '+' ? 3 : 0)
  },
})
/** A dyed figure woven in colors of its own instead: its figure dye, its accent or both. */
const paint = (g: Grid, dyes: { 1?: string; 2?: string }): Grid => ({ ...g, at: (x, y) => {
  const c = g.at(x, y)
  return (c === 1 || c === 2 ? dyes[c] : undefined) ?? c
} })

const DUCK = [
  '......###...',
  '.....#####..',
  '.....#o#####',
  '......####..',
  '#.....###...',
  '##..######..',
  '###########.',
  '.#########..',
  '..#######...',
]
const FRET = ['#########.', '........#.', '.######.#.', '.#....#.#.', '.#.##.#.#.', '.#.#..#.#.', '.#.####.#.', '.#......#.', '.#########']
const FLOWER = ['..#.#..', '.#####.', '##ooo##', '.#ooo#.', '##ooo##', '.#####.', '..#.#..']

/** Two ducks, the second facing the first, as one repeat. */
function ducks(): Grid {
  const a = bitmap(DUCK)
  const b = bitmap(DUCK, true)
  return { w: 2 * a.w + 4, h: a.h, at: (x, y) => (x < a.w ? a.at(x, y) : x >= a.w + 4 ? b.at(x - a.w - 4, y) : 0) }
}

/** Concentric lozenges, as in the brocade bands of a huipil, with a dot of the accent at the heart. */
function diamonds(r: number): Grid {
  return {
    w: 2 * r + 1,
    h: 2 * r + 1,
    at: (x, y) => {
      const d = Math.abs(x - r) + Math.abs(y - r)
      return d === 0 ? 2 : d <= r && (r - d) % 2 === 0 ? 1 : 0
    },
  }
}

/** An eight-pointed star: a square and a lozenge laid together, open at its heart. */
function star(r: number): Grid {
  const s = Math.round(r * 0.66)
  return {
    w: 2 * r + 1,
    h: 2 * r + 1,
    at: (x, y) => {
      const dx = Math.abs(x - r)
      const dy = Math.abs(y - r)
      if (dx + dy <= 1) return 2
      return Math.max(dx, dy) <= s || dx + dy <= r ? 1 : 0
    },
  }
}

/** A zigzag of steps, climbing and falling, `t` cells thick. */
function steps(n: number, t: number, isStepped: boolean): Grid {
  return {
    w: 2 * n,
    h: n + t,
    at: (x, y) => {
      const rise = Math.abs(x - n)
      const line = isStepped ? 2 * Math.floor(rise / 2) : rise
      return y - line >= 0 && y - line < t ? 1 : 0
    },
  }
}

/** A landscape: two mountains with pines on their slopes and a sun, all from the seed. */
function landscape(seed: number, band: number): Grid {
  const w = 48
  const h = 14
  const r = (k: number): number => hash(seed, 60 + k, band)
  const peaks = [
    { x: 8 + r(0) * 14, top: 3 + r(1) * 4 },
    { x: 28 + r(2) * 14, top: 2 + r(3) * 5 },
  ]
  const ridge = (x: number): number => Math.min(...peaks.map(p => p.top + Math.abs(x - p.x) * 0.6), h - 2)
  const sun = { x: 4 + r(4) * 40, y: 2.5 }
  const pines = [r(5), r(6), r(7)].map(u => Math.floor(u * w))
  return {
    w,
    h,
    at: (x, y) => {
      if (y >= ridge(x)) return 1
      for (const px of pines) {
        const base = Math.round(ridge(px))
        if (y < base && y >= base - 5 && Math.abs(x - px) <= (y - (base - 5)) / 2) return 1
      }
      return Math.hypot(x - sun.x, y - sun.y) <= 2 && ridge(x) > 5 ? 2 : 0
    },
  }
}

/** Little birds in flight, scattered from the seed. */
function birds(seed: number, band: number): Grid {
  const w = 30
  const h = 8
  const at = [0, 1, 2].map(k => ({ x: 2 + Math.floor(hash(seed, 70 + k, band) * 24), y: Math.floor(hash(seed, 73 + k, band) * 6) }))
  return {
    w,
    h,
    at: (x, y) => (at.some(b => (y === b.y && (x === b.x || x === b.x + 4)) || (y === b.y + 1 && (x === b.x + 1 || x === b.x + 3)) || (y === b.y + 2 && x === b.x + 2)) ? 1 : 0),
  }
}

/**
 * Whether ring `k` of a lace net is open: rings two cells wide between threads one cell wide. Eyelets a cell apart
 * read as grey static woven fine and as a checkerboard woven bold.
 */
const open = (k: number): boolean => k % 3 !== 0

/** Lace: a lozenge outlined in the figure's dye, filled with rings of eyelets, an accent at its heart. */
function laceDiamond(r: number): Grid {
  return {
    w: 2 * r + 1,
    h: 2 * r + 1,
    at: (x, y) => {
      const d = Math.abs(x - r) + Math.abs(y - r)
      return d === 0 ? 2 : d === r ? 1 : d < r && open(d) ? 3 : 0
    },
  }
}

/**
 * Lace: arches outlined in the figure's dye, each a niche round a whole rose of eyelets with an accent at its heart.
 * Arches cut at their diameter read as cut flat at the base, and closed or stood on bare jambs still did;
 * so the jambs end in feet, with a bare row under them and one over the crown. The rose
 * keeps one size in every arch: grown with the arch, it crowded the large arch's shoulders.
 * Below n = 5 woven bold, or n = 6 woven fine, that rose crowds the legs, so no arch is
 * drawn smaller.
 */
function scallops(n: number): Grid {
  return {
    w: 2 * n + 3,
    h: 2 * n + 2,
    at: (col, row) => {
      const [x, y] = [col - 1, row - 1]
      const d = Math.hypot(x - n, y - n)
      if (y < 0 || y === 2 * n) return 0
      if (y === 2 * n - 1) return Math.abs(x) <= 1 || Math.abs(x - 2 * n) <= 1 ? 1 : 0
      if (y <= n ? Math.abs(d - n) < 0.6 : x === 0 || x === 2 * n) return 1
      if (d < 0.5) return 2
      return d < 3.5 && open(Math.round(d)) ? 3 : 0
    },
  }
}

/** Lace: a hemstitched band, its weft drawn out between the hems and the warp left in small bundles. */
const HEM = ['####', '+++.', '+++.', '####']

/** Chevrons: a run of Vs, two cells thick. */
function chevrons(n: number): Grid {
  return { w: 2 * n, h: n + 1, at: (x, y) => (Math.abs(Math.abs(x - n) - (n - y)) <= 0.5 ? 1 : 0) }
}

/** A cross of four even arms, its heart in the accent. */
function cross(r: number): Grid {
  return {
    w: 2 * r + 1,
    h: 2 * r + 1,
    at: (x, y) => {
      const [dx, dy] = [Math.abs(x - r), Math.abs(y - r)]
      return dx <= 1 && dy <= 1 ? 2 : dx <= 1 || dy <= 1 ? 1 : 0
    },
  }
}

/** An hourglass: two triangles meeting point to point, with an accent where they touch. */
function hourglass(r: number): Grid {
  return {
    w: 2 * r + 1,
    h: 2 * r + 1,
    at: (x, y) => {
      const [dx, dy] = [Math.abs(x - r), Math.abs(y - r)]
      return dx === 0 && dy === 0 ? 2 : dx <= dy ? 1 : 0
    },
  }
}

/** A serpent: one wave running along the band, with an eye at its crest. */
function serpent(n: number): Grid {
  const h = Math.max(4, Math.round(n / 2))
  return {
    w: n,
    h: h + 1,
    at: (x, y) => {
      const mid = (h / 2) * (1 - Math.sin((2 * Math.PI * x) / n))
      if (Math.abs(y - mid) < 0.75) return 1
      return x === Math.round(n / 4) && y === 1 ? 2 : 0
    },
  }
}

/** A row of plain triangles, like a sawtooth border, each with its apex in the accent. */
function triangles(r: number): Grid {
  return { w: 2 * r - 1, h: r, at: (x, y) => (Math.abs(x - (r - 1)) > y ? 0 : y === 0 ? 2 : 1) }
}

/** A sword standing point up: a blade with its fuller in the accent, a crossguard, a wrapped grip and a pommel. */
const SWORD = ['...#...', '..#o#..', '..#o#..', '..#o#..', '..#o#..', '..#o#..', '#######', '...o...', '...o...', '..###..']
/** A puzzle piece: a square with a knob on top and right and a notch at left and foot, lit at one corner. */
const PUZZLE = [
  '..####.....',
  '..####.....',
  '...##......',
  '########...',
  '#o######...',
  '..######.##',
  '...########',
  '...########',
  '..######.##',
  '###..###...',
  '##....##...',
]
/** A toadstool: a domed cap spotted in the accent, on a pale stem. */
const MUSHROOM = ['...#####...', '.##o####o#.', '#####oo####', '#o####o####', '###########', '....ooo....', '...ooooo...', '...ooooo...', '....ooo....']
/** A feather: vanes around a pale quill. */
const FEATHER = ['...#...', '..###..', '.##o##.', '.##o##.', '###o###', '###o###', '.##o##.', '.##o##.', '..#o#..', '...o...', '...o...']
/** A small cloud, all accent. */
const CLOUD = ['....ooo......', '..ooooooo.oo.', '.oooooooooooo', 'ooooooooooooo', '.ooooooooooo.']
/** A pale egg with spots of the figure's dye. */
const EGG = ['..ooo..', '.o#ooo.', 'oooo#oo', 'o#ooooo', 'ooo#ooo', 'ooooo#o', '.o#ooo.', '..ooo..']

const HEART = ['.##.##.', '#o#####', '#######', '.#####.', '..###..', '...#...']
const FLAME = ['...#...', '...##..', '..###..', '.##o##.', '.#ooo#.', '##ooo##', '##ooo##', '.#ooo#.', '..###..']
// The star is rimmed in the dark outline: bare yellow on Kirby's pale pink lost its edge by daylight.
const STAR5 = ['.....k.....', '....k#k....', '....k#k....', '.kkk###kkk.', 'k#########k', '.k###o###k.', '..k#####k..', '..k##k##k..', '.k##k.k##k.', 'k##k...k##k', '.kk.....kk.']

// A game's own items and symbols as pixel art, each in its own colors: drawn here from scratch,
// never a character, a logo or a sprite taken from the game. `k` is a dark outline.
const K = '#1c1a22'
const GOLD = { y: '#f2c230', l: '#fff1a8', d: '#a8700c' }
const TRIFORCE = ['.......y.......', '......yly......', '.....ylyyy.....', '....yyyyyyd....', '...y.......y...', '..yly.....yly..', '.ylyyy...ylyyy.', 'yyyyyyd.yyyyyyd']
const OCARINA = ['....bbbbbb....', '..bbllbbbbbb..', '.bllbbbbbbbbbb', 'bbbhbbhbbhbbbb', 'bbbbbbbbbbbbbb', '.bbbbbbbbbbbb.', '...bbbbbbbb...']
const HERO_SHIELD = ['sssssssssss', 'sbbbbbbbbbs', 'sbbbbybbbbs', 'sbbbyyybbbs', 'sbbbbbbbbbs', 'srrrrrrrrrs', 'sbbbbbbbbbs', 'sbbbbbbbbbs', '.sbbbbbbbs.', '.sbbbbbbbs.', '..sbbbbbs..', '...sbbbs...', '....sss....']
const GEM = ['...l...', '..llg..', '.llggg.', '.lgggd.', '.lgggd.', '.lgggd.', '.lgggd.', '.ggggd.', '..ggd..', '...d...']
const QBLOCK = ['kkkkkkkkkk', 'kdyyyyyydk', 'kyywwwwyyk', 'kywwyywwyk', 'kyyyyywwyk', 'kyyyywwyyk', 'kyyyywwyyk', 'kyyyyyyyyk', 'kdyywwyydk', 'kkkkkkkkkk']
const COIN = ['..yy..', '.ylyy.', 'ylyyyd', 'ylyyyd', 'ylyyyd', 'ylyyyd', 'ylyyyd', '.yyyd.', '..dd..']
const PIPE = ['kkkkkkkkkkkk', 'klllggggggdk', 'klllggggggdk', 'kkkkkkkkkkkk', '.kllgggggdk.', '.kllgggggdk.', '.kllgggggdk.', '.kllgggggdk.', '.kllgggggdk.', '.kllgggggdk.']
const RING = ['..yyyy..', '.ll..yy.', 'yl....yd', 'yl....yd', 'yl....yd', 'yl....yd', '.yy..dd.', '..dddd..']
const ORE = ['sslssdss', 'sccsssls', 'scclsdss', 'ssssccss', 'dslsccls', 'ssssssds', 'slccssss', 'ssccsdls']
const TETROMINOES = [['cccc', '....'], ['yy', 'yy'], ['ppp', '.p.'], ['.gg', 'gg.'], ['rr.', '.rr'], ['b..', 'bbb'], ['..o', 'ooo']]
const PELLETS = ['..........ppp...', '.........ppppp..', '.pp..pp..ppppp..', '.........ppppp..', '..........ppp...']
const CHERRY = ['.......gg...', '......g.g...', '.....g...g..', '....g.....g.', '..rrr...rrr.', '.rwrrr.rwrrr', '.rrrrr.rrrrr', '.rrrrr.rrrrr', '..rrr...rrr.']
const PORTALS = ['..bbb.....ooo..', '.bblbb...ooqoo.', 'bblllbb.ooqqqoo', 'blllllb.oqqqqqo', 'blllllb.oqqqqqo', 'blllllb.oqqqqqo', 'blllllb.oqqqqqo', 'bblllbb.ooqqqoo', '.bblbb...ooqoo.', '..bbb.....ooo..']
const CUBE = ['dddddddddd', 'dggggggggd', 'dggpgpgggd', 'dgpppppggd', 'dggpppgggd', 'dgggpggggd', 'dggggggggd', 'dddddddddd']
const HALO_RING = ['.....llllll.....', '..lll......lll..', '.l............l.', 'p..............p', '.pp..........pp.', '..pppp....pppp..', '.....pppppp.....']
const ENERGY_SWORD = ['c.......c', 'cl.....lc', '.cl...lc.', '.cl...lc.', '..cl.lc..', '..cl.lc..', '...clc...', '...clc...', '..ggggg..', '...ggg...', '...ggg...', '...ggg...', '..ggggg..']
const GRENADE = ['...bbb...', '.bbbbbbb.', '.bllbbbb.', 'bblwlbbbb', 'bbllbbbbb', 'bbbbbbbbb', '.bbbbbbd.', '.bbbbbdd.', '...ddd...']
const MISSILE = ['...r...', '..rrr..', '..rrr..', '..www..', '..wgw..', '..www..', '..wgw..', '..www..', '..www..', '.gwwwg.', 'ggwwwgg', 'gg.o.gg', '...o...']
const ETANK = ['kkkkkkkkk', 'kyookyook', 'koookoook', 'koookoook', 'kkkkkkkkk', 'kyookyook', 'koookoook', 'koookoook', 'kkkkkkkkk']
const MORPH_BALL = ['...ooo...', '.ooyyyoo.', '.oyyllyo.', 'odddddddo', 'oyylwlyyo', 'odddddddo', '.oyyyyyo.', '.ooyyyoo.', '...ooo...']
const LIGHTHOUSE = ['....y....', '...yyy...', '..kkkkk..', '..kyyyk..', '..kkkkk..', '...www...', '...rrr...', '...www...', '..rrrrr..', '..wwwww..', '..rrrrr..', '.wwwwwww.', 'kkkkkkkkk']
const PLASMID = ['..bbb..', '..bbb..', '...g...', '..ggg..', '.grrrg.', '.grrrg.', 'grrlrrg', 'grlrrrg', 'grrrrrg', 'grrrrrg', '.grrrg.', '..ggg..']
const DIVING_HELMET = ['...yyyyy...', '..yyyyyyy..', '.yyydddyyy.', 'yydcccccdyy', 'dcdcccccdcd', 'dcdcccccdcd', 'yydcccccdyy', '.yydddddyy.', '.yyyyyyyyy.', 'ddddddddddd', 'yyyyyyyyyyy']
const GEO = ['...www...', '.wwgggww.', '.wgwwwgw.', 'wgwgggwgw', 'wgwgwgwgw', 'wgwgggwgw', '.wgwwwgw.', '.wwgggww.', '...www...']
const LANTERN = ['...d...', '..ddd..', '.ddddd.', 'dcccccd', 'dclcccd', 'dcllccd', 'dcclccd', 'dcccccd', '.ddddd.', '..ddd..', '...d...']
const SOUL_VESSEL = ['...ddd...', '.ddwwwdd.', '.dwwllwd.', 'dwwlllwwd', 'dwwwlwwwd', 'dwwwwwwwd', '.dwwwwwd.', '.ddwwwdd.', '...ddd...']
const TOMATO = ['....g....', '..ggggg..', '.rrrgrrr.', 'rwwrrrrrr', 'rwrrrrrrr', 'rrrrrrrrr', 'rrrrrrrrr', '.rrrrrrr.', '...rrr...']
const BONFIRE = ['....s....', '....s....', '..sssss..', '...oso...', '..oosoo..', '.ooysyoo.', '.oyysyyo.', 'ooyysyyoo', '.aaasaaa.', 'aaaaaaaaa']
const ESTUS = ['..ggg..', '...g...', '...g...', '..ggg..', '.gooog.', 'gooyoog', 'goyyoog', 'gooooog', '.gooog.', '..ggg..']
const CANDLE = ['..o..', '.oyo.', '..o..', '.www.', '.www.', '.www.', '.www.', 'yyyyy', '..y..', '.yyy.']
const WUMPA = ['....gg..', '...g....', '.rrrrrr.', 'ryyrrrrr', 'ryrrrrrr', 'rrrrrrrr', 'rrrrrrrr', '.rrrrrr.']
const TNT = ['ddddddddd', 'drrrrrrrd', 'drrrrrrrd', 'dwwwwwwwd', 'dwrwrwrwd', 'dwwwwwwwd', 'drrrrrrrd', 'drrrrrrrd', 'ddddddddd']
const NOTE = ['...yyy.', '...y.yy', '...y..y', '...y...', '...y...', '...y...', '.yyy...', 'yyyy...', 'yyyy...', '.yy....']
const BOMB = ['.......yoy.', '......s.y..', '....sss....', '..bbbbbbb..', '.bblbbbbbb.', 'bbllbbbbbbb', 'bblbbbbbbbb', 'bbbbbbbbbbb', 'bbbbbbbbbdb', '.bbbbbbbdd.', '..bbbbbdd..']
const KEY = ['..sssss..', '.sllllss.', 'ss.....ss', 'sl.....ds', 'ss.....ss', '.ssssssd.', '...ss....', '...ssss..', '...ss....', '...sss...', '...ss....', '...ssss..', '...ss....']
const POTION = ['...ccc...', '..wwwww..', '...wgw...', '...wgw...', '..wwgww..', '.wrrrrrw.', 'wrlrrrrrw', 'wrlrrrrrw', 'wrrrrrrrw', 'wrrrrrrrw', '.wrrrrrw.', '..wwwww..']
const BOOMERANG = ['.bbbb......', 'bllbbbbb...', 'blrrbbbbbb.', 'bbrrb..bbbd', 'bbbb.....dd', 'bbb........', '.bbb.......', '.bbb.......', '..bbd......', '..bdd......', '...d.......']
const DARKSIGN = ['.....rrr.....', '...rrooorr...', '..roooyooor..', '.rooy...yoor.', '.roy.....yor.', 'roo.......oor', 'roy.......yor', 'roo.......oor', '.roy.....yor.', '.rooy...yoor.', '..roooyooor..', '...rrooorr...', '.....rrr.....']
const TITANITE = ['.....w.....', '....lwg....', '..w.lwg....', '.lwglwg....', '.lwglwg.w..', '.lwglwglwg.', '.lwglwglwg.', '.lwglwglwg.', '.lwglwglwg.', '.lwglwglwg.', '.ddddddddd.']
const BONE = ['.ww.......ww.', 'wwww.....wwww', '.lllwwwwwwww.', '.wwwwwwwwwwd.', 'wwwd.....wddd', '.dd.......dd.']
const HELM = ['....rrr....', '...rrrrr...', '.....s.....', '..sssssss..', '.slssssssd.', 'slssssssssd', 'skkkkskkkkd', 'slssssssssd', 'slskskskssd', 'slskskskssd', '.lssssssdd.', '..ddddddd..']
const PICKAXE = ['...ccccc....', '..cllllccc..', '...dddddddc.', '........wdcc', '.......whdlc', '......wh.dlc', '.....wh..dlc', '....wh...dc.', '...wh.....c.', '..wh........', '.wh.........', 'wh..........']
const DIAMOND = ['...ccccc...', '..clccccd..', '.cllcccccd.', 'cccccccccdd', '.ccccccccd.', '..cccccdd..', '...cccdd...', '....cdd....', '.....d.....']
const TORCH = ['..oo..', '.oyyo.', '.ylly.', '.oyyo.', '..ww..', '..wd..', '..ww..', '..wd..', '..ww..', '..dd..']
const CHEST = ['dddddddddddd', 'dlllllllllld', 'dwwwwwwwwwwd', 'dwwwwwwwwwwd', 'ddddddssdddd', 'dwwwwwsswwwd', 'dwwwwwwwwwwd', 'dwwwwwwwwwwd', 'dwwwwwwwwwwd', 'dddddddddddd']
const PEARL = ['...ddd...', '.ddeeedd.', '.dlleeed.', 'delccceed', 'deeccceed', 'deeccceed', '.deeeeed.', '.ddeeedd.', '...ddd...']
const APPLE = ['....d....', '....dgg..', '.yyy.yyy.', 'yllyyyyyy', 'ylyyyyyyy', 'yyyyyyyyd', 'yyyyyyyyd', '.yyyyyyd.', '..yy.yd..']
const SYRINGE = ['...........w....', '....gggggggw...w', '....glleeegw...w', 'nnnngeeeeegwwwww', '....geeeeegw...w', '....gggggggw...w', '...........w....']
const BOLT = ['.....llll', '....lccc.', '...lccc..', '..lccc...', '.lcccccc.', '.cccccc..', '....ccc..', '...ccc...', '..ccc....', '..cc.....', '.cc......', '.c.......']
const SKYLINE = ['.......y.......', '.......y.......', '.......y.......', '.......w...ww..', '......www.wwww.', '..ww..wyw.wwww.', '.wwww.www.wyyw.', '.wyyw.wyw.wwww.', '.wwww.www.wyyw.', '.wyyw.wyw.wwww.', 'wwwwwwwwwwwyyww', 'wwwwwwwwwwwwwww']
const PORTHOLE = ['...bbbbb...', '..bbblbbb..', '.blbgggblb.', 'bbbwwgggbbb', 'bbgwgggggbb', 'blggggggglb', 'bbgggggggbb', 'bbbgggggbbb', '.blbgggblb.', '..bbblbbb..', '...bbbbb...']
const WRENCH = ['.......ss..', '......sls.s', '......ss.ss', '......sssss', '.....ssssd.', '....sssd...', '...ssd.....', '..rr.......', '.rr........', 'ss.........', 's..........']
const BUBBLES = ['........bbb..', '.......bl..b.', '.......b...b.', '.......b...b.', '........bbb..', '..bbb........', '.bl..b.......', 'bl....b...b..', 'b.....b..b.b.', 'b.....b...b..', '.b...b.......', '..bbb........']
const BACKPACK = ['....ddd....', '...d...d...', '..bbbbbbb..', '.bllbbbbbb.', '.blbbbbbbb.', 'dbbbbbbbbbd', 'dbpppppppbd', 'dbpppypppbd', 'dbpppppppbd', 'dbbbbbbbbbd', '.bbbbbbbbb.', '.dd.....dd.']
const RED_FEATHER = ['.........##', '........#o#', '......##o#.', '.....##o##.', '.....#o##..', '...##o##...', '..##o##....', '..#o##.....', '..o#.......', '.o.........', 'o..........']
const TRAINER = ['.rrrr........', '.rwwr........', '.rrrrr.......', '.rrwrrrr.....', '.rrrwrrrrrr..', 'rrrrrrrrrrrr.', 'wwwwwwwwwwwww', 'ggggggggggggg']
const SKULL = ['..wwwww..', '.wwwwwww.', 'wlwwwwwww', 'wkkwwwkkw', 'wkkwwwkkw', 'wwwwkwwww', '.wwwwwww.', '..wkwkw..', '..wwwww..']
const CAULDRON = ['...g....g..', '.....g.....', 'lllllllllll', 'cgggggggggd', '.clcccccdd.', 'cllcccccccd', 'clccccccccd', 'cccccccccdd', '.cccccccdd.', '.c.......d.']
const FIRE_FLOWER = ['..rrrrrrr..', '.ryyyyyyyr.', 'rywwwwwwwyr', 'rywwwwwwwyr', '.ryyyyyyyr.', '..rrrrrrr..', '.....g.....', '.gg..g..gg.', 'ggg..g..ggg', '.ggg.g.ggg.', '..ggggggg..', '.....g.....']
const CASTLE = ['....b.b.b....', '....bbbbb....', '....bbybb....', 'b.b.bbbbb.b.b', 'bbbbbbbbbbbbb', 'bblbbyyybblbb', 'bbbbyyyyybbbb', 'bbbbyyyyybbbb']
const FLAG = ['.y.......', '.sggggggg', '.sgwwgggg', '.sgwwgg..', '.sggg....', '.sg......', '.s.......', '.s.......', '.s.......', '.s.......', 'bbb......']
const PALM = ['..ggg...ggg..', '.ggggg.ggggg.', 'gg..ggggg..gg', 'g...ggtgg...g', '...gg.t.gg...', '...g..t..g...', '......tt.....', '......tt.....', '.....tt......', '.....tt......', '....tttt.....']
const MONITOR = ['.sssssssss.', 'sddddddddds', 'sdcccccclds', 'sdccccclcds', 'sdcccclccds', 'sdccclcccds', 'sdcccccccds', 'sddddddddds', '.sssssssss.', '..ss...ss..']
const SUNFLOWER = ['..y.y.y..', '.yyyyyyy.', 'yyybbbyyy', '.yybbbyy.', 'yyybbbyyy', '.yyyyyyy.', '..y.y.y..', '....g....', '.gg.g.gg.', '..ggggg..', '....g....']
const CRYSTAL = ['.....l.....', '....lpd....', '....lpd....', '...llppd...', '...llppd.l.', '.l.llppdlpd', 'lpdllppdlpd', 'lpdllppdlpd', 'lpdllppdlpd']
const PAW = ['..##.##..', '..##.##..', '##.....##', '##.###.##', '..#####..', '.#######.', '.#######.', '..##.##..']
const STOPWATCH = ['...sss...', '....s....', '..ddddd..', '.dwwkwwd.', 'dwwwkwwwd', 'dwwwkkkwd', 'dwwwwwwwd', '.dwwwwwd.', '..ddddd..']
const WARTHOG = ['...........d...', '......cccc.dd..', '.....cllgggggg.', '.ggggggggggggg.', 'ggggggggggggggg', 'gkkkkgggggkkkkg', '.kskk.....kksk.', '..kk.......kk..']
const RETICLE = ['.....c.....', '...ccccc...', '..c..c..c..', '.c.......c.', '.c.......c.', 'ccc..l..ccc', '.c.......c.', '.c.......c.', '..c..c..c..', '...ccccc...', '.....c.....']
const SNOWFLAKE = ['....#....', '.#..#..#.', '..#.#.#..', '...###...', '####o####', '...###...', '..#.#.#..', '.#..#..#.', '....#....']
const GUNSHIP = ['......ggg......', '.....glggg.....', '....ggggggg....', '..ooooooooooo..', 'ooyooyooyooyooo', '..ooooooooooo..', '....dd...dd....']
const BOOT = ['.yyyyy...', '.ooooo...', '.olooo...', '.olooo...', '.olooo...', '.oooooo..', '.ooooooo.', '.oooooooo', 'ddddddddd']
const PLANET = ['....ppppp....', '...plppppp...', '..pllpppppp..', '..ppppppppd..', 'rrrrrrrrrrrrr', '..ppppppppd..', '..pppppppdd..', '...pppppdd...', '....ppddd....']
const SHORTCAKE = ['........rr..', '.......rrrr.', '.....kkwwwwk', '...kkwwwwwwk', '.kkwwwwwwwwk', 'kyyyyyyyyyyk', 'kwwrwwwrwwwk', 'kyyyyyyyyyyk', 'kyyyyyyyyyyk', 'kkkkkkkkkkkk']
const CANDY = ['pp.........pp', 'ppp.kkkkk.ppp', '.ppkrrwrrkpp.', '..kwrrrrrwk..', '.ppkrrrrrkpp.', 'ppp.kkkkk.ppp', 'pp.........pp']
const MOON = ['..kkkk.....', '.kllk......', 'klyk.......', 'kyyk.......', 'kyyyk......', 'kyyyk......', 'kyyyyk.....', '.kyyyykk.k.', '..kyyyyyyk.', '...kkkkkk..']
const PARASOL = ['......k......', '....kkrkk....', '..kkwwrwwkk..', '.kwwwrrrwwwk.', 'kwwwrrrrrwwwk', 'kkkkkkkkkkkkk', '......h......', '......h......', '......h......', '......h......', '..h...h......', '...hhh.......']
const STAR_ROD = ['........k....', '.......kyk...', '....kkkyyykkk', '....kyyyyyyyk', '.....kyyyyyk.', '.....kyykyyk.', '....kyk...kyk', '....kk.....kk', '.....pw......', '....wp.......', '...pw........', '..wp.........', '.pw..........', 'wp...........']
const O_PIECE = ['llcllc', 'lcdlcd', 'cddcdd', 'llcllc', 'lcdlcd', 'cddcdd']
const T_PIECE = ['llcllcllc', 'lcdlcdlcd', 'cddcddcdd', '...llc...', '...lcd...', '...cdd...']
const L_PIECE = ['......llc', '......lcd', '......cdd', 'llcllcllc', 'lcdlcdlcd', 'cddcddcdd']
const Z_PIECE = ['llcllc...', 'lcdlcd...', 'cddcdd...', '...llcllc', '...lcdlcd', '...cddcdd']
const WELL = ['s...ppp....s', 's....p.....s', 's..........s', 's..........s', 'syy.......cs', 'syy..oo...cs', 'swwwwwwwwwws', 'srr.ooob.ccs', 's.rrbbbggccs', 'ssssssssssss']
const ONION_DOME = ['.......y.......', '.......y.......', '......rrr......', '.....rgggr.....', '....rgggggr....', '....rgggggr....', '..y..rgggr..y..', '.ooo..rrr..bbb.', 'ooooo.www.bbbbb', '.ooo..wkw..bbb.', '.www.wwwww.www.', '.wkw.wwkww.wkw.', '.www.wwkww.www.', 'wwwwwwwwwwwwwww']
const NAIL = ['.........ww', '........wlw', '.......wlw.', '......wlw..', '.....wlw...', '....wlw....', '...wlw.....', '.dd.w......', '..dd.......', '.d.dd......', 'd..........']
const BENCH = ['.d.........d.', '.dwwwwwwwwwd.', '.dlllllllllld', '.dwwwwwwwwwd.', '.d.........d.', 'ddddddddddddd', 'dwwwwwwwwwwwd', '.d.........d.', '.d.........d.', 'dd.........dd']
const DELICATE_FLOWER = ['...w.w...', '..wwlww..', '.wwlylww.', '..wwlww..', '...w.w...', '....g....', '..g.g....', '...gg....', '....g.g..', '....gg...', '....g....']
const JOURNAL = ['dbbbbbbbbb.', 'dbbbbbbbbbw', 'dbblllllbbw', 'dbbbbbbbbbw', 'dbblllbbbbw', 'dbbbbbbbbbw', 'dbbbbbbbbbw', 'dbbbbbbbbbw', '.dddddddddw']
const RANCID_EGG = ['...ooo...', '..olooo..', '.olooooo.', '.oloo#oo.', 'ooooooooo', 'oo#oooooo', 'oooooo#oo', 'ooooooooo', '.oooo#oo.', '..ooooo..', '...ooo...']
const PORTAL_GUN = ['...ssssssss.....', '..swwwwwwwwsssss', '.swwwwwwwwwwbbbl', '.swwwwwwwwwwbbbl', '..swwwwwwwwsssss', '...sswsssss.....', '...swws.........', '..swws..........', '..ssss..........']
const CAKE = ['......o......', '.....oyo.....', '......w......', '..rr..w..rr..', '.wwwwwwwwwww.', 'wwcwwcwwcwwcw', 'ccccccccccccc', 'ccccccccccccc', 'wwwwwwwwwwwww', 'ccccccccccccc', 'ccccccccccccc', 'kkkkkkkkkkkkk']
const FLOOR_BUTTON = ['....rrrrr....', '..rrlrrrrrr..', '.rrrrrrrrrrr.', '..ddddddddd..', 'ggggggggggggg', '.sssssssssss.']
const RADIO = ['..kkkkkkkkk..', '..k.......k..', 'ooooooooooooo', 'okwkwkwoowwwo', 'owkwkwkowbbwo', 'okwkwkwowbbwo', 'owkwkwkoowwwo', 'ooooooooooooo', '.k.........k.']
const LONG_FALL_BOOTS = ['..kkkkkk.....', '..kbbbbk.....', '..kwwwwk.....', '..kwwwwk.....', '..kwwwwk.....', '..kwwwwkkkk..', '..kwwwwwwwwk.', '..kwwwwwwwwwk', '..kdddddddddk', '..kdd....kkk.', '..kkk........']
const LEMON = ['.......gg...', '...yyyyyg...', '.yylyyyyyy..', 'yylyyyyyyyyd', '.yyyyyyyyyd.', '...yyyyydd..']
const AXE = ['..oo..o..oo..', '.ossoohoosso.', 'oslssohossdso', 'oslsssssssdso', 'oslsssssssdso', 'oslssohossdso', '.ossoohoosso.', '..oo.oho.oo..', '.....oho.....', '.....oho.....', '.....oho.....', '.....oho.....', '....ohhho....', '.....ooo.....']
const HOLY_WATER = ['...ccc...', '...ccc...', '....w....', '...www...', '..wbbbw..', '.wbbbbbw.', 'wbblbbbbw', 'wblbbbbbw', 'wbbbbbbbw', '.wbbbbbw.', '..wwwww..']
const POT_ROAST = ['...rrrrr.....', '.rrllrrrrr...', 'rrlrrrrrrrr..', 'rrrrrrrrrrrd.', 'rrrrrrrrrrd..', '.rrrrrrrrdd..', '..rrrrrdddw..', '....dddd.www.', '.........wwww', '..........ww.']
const COFFIN = ['...wwwww...', '..wbbbbbw..', '.wbbbybbbw.', 'wbbbbybbbbw', 'wbbyyyyybbw', 'wbbbbybbbbw', '.wbbbybbbw.', '.wbbbbbbbw.', '.wbbbbbbbw.', '..wbbbbbw..', '..wbbbbbw..', '..wbbbbbw..', '...wbbbw...', '...wwwww...']
const GOTHIC_WINDOW = ['.....o.....', '....oso....', '....oso....', '...ossso...', '..ossysso..', '.ossyyysso.', '.osssyssso.', '.osrrsbbso.', '.osrrsbbso.', '.ossssssso.', '.osbbsrrso.', '.osbbsrrso.', '.osbbsrrso.', '.ooooooooo.']
const STRAWBERRY = ['..g.g.g..', '.ggggggg.', 'rrrgggrrr', 'ryrrrrryr', 'rrrryrrrr', 'ryrrrrryr', '.rrryrrr.', '.ryrrryr.', '..rrrrr..', '...ryr...', '....r....']
const MELON = ['rrrrrrrrrrrrr', 'wrrkrrrrrkrrw', 'gwrrrrkrrrrwg', '.gwrrrrrrrwg.', '..gwwwwwwwg..', '...ggggggg...']
const BELL = ['....d....', '...yyy...', '..yllyy..', '..ylyyy..', '.yylyyyy.', '.yylyyyy.', '.yyyyyyy.', 'yyyyyyyyy', 'ddddddddd', '....l....']
const JOYSTICK = ['...rrr...', '..rlrrr..', '..rrrrr..', '...rrr...', '....s....', '....s....', '....s....', '.bbbbbbb.', 'bybbbbbyb', 'bbbbbbbbb']
const LACE_HEART = ['...###...###...', '..#+#+###+#+#..', '.#############.', '.#++#++#++#++#.', '.#++#++#++#++#.', '.######o######.', '..#+#++#++#+#..', '..#+#++#++#+#..', '...#########...', '....##+#+##....', '......###......', '.......#.......']
const LACE_STAR = ['.......#.......', '......###......', '......#+#......', '.....##+##.....', '###############', '.##+##+o+##+##.', '..####ooo####..', '...####+####...', '...#########...', '..#####.#####..', '..##+#...#+##..', '.####.....####.', '.##.........##.']
const LACE_FLOWER = ['........#........', '......#####......', '......##+##......', '......##+##......', '..#############..', '..#++##.#.##++#..', '..#++##ooo##++#..', '..####.ooo.####..', '...##..ooo..##...', '....####.####....', '...##++#.#++##...', '...##++#.#++##...', '....####.####....', '.....##...##.....']
const LACE_LEAF = ['..........###..', '.......######..', '......#######..', '.....#++####...', '....#+######...', '...##+###+##...', '...######+#....', '...####++#.....', '..#######......', '..######.......', '..###..........', '.#.............', '#..............']
const LACE_BUTTERFLY = ['.....o...o.....', '......o.o......', '..####.o.####..', '.#++#+#o#+#++#.', '.######o######.', '##++#++o++#++##', '.#++#++o++#++#.', '.######o######.', '..#+##.o.##+#..', '...##+#o#+##...', '...####o####...', '...##++o++##...', '...##+#o#+##...', '....##...##....']
const PINE = ['.....#.....', '....###....', '...#####...', '....###....', '..#######..', '...#####...', '.#########.', '..#######..', '###########', '.....o.....', '.....o.....', '....ooo....']
const MAPLE_LEAF = ['.....#.....', '....###....', '.#..###..#.', '.##.###.##.', '..#######..', '#..#####..#', '###########', '.#########.', '...#####...', '.....o.....', '.....o.....']
const ACORN = ['....#....', '..ooooo..', '.o#o#o#o.', 'ooooooooo', '.#######.', '.#######.', '.#######.', '..#####..', '...###...', '....#....']
const TULIP = ['.#..#..#.', '.##.#.##.', '.#######.', '.#######.', '..#####..', '...###...', '....o....', 'oo..o..oo', '.oo.o.oo.', '..ooooo..', '....o....']
const FISH = ['..............#', '..########...##', '.#######o##.###', '###o####o######', '########o######', '########o######', '.#######o##.###', '..########...##', '..............#']
const BUTTERFLY = ['....o...o....', '.....o.o.....', '.###..o..###.', '#####.o.#####', '##o###o###o##', '######o######', '.#####o#####.', '..###.o.###..', '.#####o#####.', '.###..o..###.', '..#...o...#..']
const SNAIL = ['....#####......', '...##ooo##.....', '..##ooooo##....', '..#oo###oo#o.o.', '..#oo###oo#.o..', '..#oo###oo#oo..', '..##ooooo##oo..', '...##ooo##.oo..', '..oo#####ooooo.', '.ooooooooooooo.']
const CAT_FACE = ['#.........#', '##.......##', '###.....###', '###########', '###########', '##o#####o##', '###########', '#####o#####', 'o###ooo###o', '.#########.', '..#######..']

/** The seven falling pieces in their own colors, each square two cells. */
function tetrominoes(): Grid {
  const pal = { c: '#3fc8e0', y: '#f0d040', p: '#a050d0', g: '#50c050', r: '#e04040', b: '#3060d8', o: '#f09030' }
  const row = (k: number): string => TETROMINOES.map(p => p[k]!).join('.')
  return scaled(bitmap([row(0), row(1)], false, pal), 2)
}

/** A block of earth: a grass top dripping over dirt flecked with stone, every fleck from the seed. Blocks sit edge to edge. */
function voxel(seed: number, band: number): Grid {
  return {
    w: 8,
    h: 8,
    tile: true,
    at: (x, y) => {
      const u = hash(seed, 83, band * 64 + y * 8 + x)
      return y < 2 || (y === 2 && u < 0.5) ? 1 : u < 0.15 ? 2 : 0
    },
  }
}

/** Falling blocks: three pieces of four squares, each square two cells, in the figure's dye and the accent by turns. */
const PIECES = [['####', '....'], ['.##.', '.##.'], ['###.', '.#..'], ['.##.', '##..'], ['###.', '#...'], ['##..', '.##.']]
function blocks(seed: number, band: number): Grid {
  const picks = [0, 1, 2].map(k => PIECES[Math.floor(hash(seed, 80 + k, band) * PIECES.length)]!)
  return {
    w: 30,
    h: 4,
    at: (x, y) => {
      const [sx, sy] = [Math.floor(x / 2), Math.floor(y / 2)]
      const [i, c] = [Math.floor(sx / 5), sx % 5]
      return c < 4 && picks[i]![sy]![c] === '#' ? (i % 2 ? 2 : 1) : 0
    },
  }
}

/**
 * A fan of rays under an arch, an accent at its hub: a deco sunburst. Drawn out as lace it read as scattered bars or
 * a pillar under a dome at every size tried, so lace has no fan.
 */
function sunburst(r: number): Grid {
  return {
    w: 2 * r + 1,
    h: r + 1,
    at: (x, y) => {
      const [dx, dy] = [x - r, r - y]
      const d = Math.hypot(dx, dy)
      if (d > r + 0.5) return 0
      if (d > r - 0.5) return 1
      if (d < 1.5) return 2
      if (d < r * 0.4) return 0
      return Math.floor((Math.atan2(dy, dx) * 10) / Math.PI) % 2 === 0 ? 1 : 0
    },
  }
}

/**
 * A lattice of small hexagons, edge to edge: each cell either inside a hexagon or on the lines between them. Lines
 * alone, a wax honeycomb; hexagons in the accent, an energy shield; holes for hexagons, bobbinet, the machine-made
 * hexagonal net of tulle.
 */
function hexes(hex: Cell, line: Cell): Grid {
  return {
    w: 12,
    h: 10,
    tile: true,
    at: (x, y) => {
      const [block, yy] = [Math.floor(y / 5), y % 5]
      if (yy === 4) return line
      const xx = (x + (block % 2 ? 3 : 0)) % 6
      if (xx === 5 || ((yy === 0 || yy === 3) && (xx === 0 || xx === 4))) return line
      return hex !== 3 && block === 0 && x < 6 && xx === 2 && yy === 1 ? 2 : hex
    },
  }
}

/** A wall of bricks in running bond, each lit at one corner. */
function bricks(): Grid {
  return {
    w: 14,
    h: 8,
    tile: true,
    at: (x, y) => {
      const yy = y % 4
      if (yy === 3) return 0
      const xx = (x + (Math.floor(y / 4) % 2 ? 3 : 0)) % 7
      return xx === 6 ? 0 : xx === 0 && yy === 0 ? 2 : 1
    },
  }
}

/** A ring, the quarter toward the light in the accent, like a coin catching it. */
function rings(r: number): Grid {
  return {
    w: 2 * r + 1,
    h: 2 * r + 1,
    at: (x, y) => (Math.abs(Math.hypot(x - r, y - r) - r) < 0.6 ? (x < r && y < r ? 2 : 1) : 0),
  }
}

/** A checkerboard in the figure's dye and the accent, edge to edge. */
function checks(n: number): Grid {
  return { w: 2 * n, h: 2 * n, tile: true, at: (x, y) => ((Math.floor(x / n) + Math.floor(y / n)) % 2 ? 2 : 1) }
}

/** A wooden crate: a frame braced corner to corner, nailed at its corners. */
function crate(): Grid {
  return {
    w: 9,
    h: 9,
    at: (x, y) => {
      if (x === 0 || y === 0 || x === 8 || y === 8) return (x === 0 || x === 8) && (y === 0 || y === 8) ? 2 : 1
      return x === y || x + y === 8 ? 1 : 0
    },
  }
}

/**
 * Tulle: a fine net of holes, each row of holes offset from the last, with a dot darned in now and then (point
 * d'esprit). Woven fine, each hole is two cells square, as it is woven bold.
 */
function tulle(fine: boolean): Grid {
  const hole = fine
    ? (x: number, y: number) => y % 4 < 2 && (x + (y < 4 ? 0 : 2)) % 4 < 2
    : (x: number, y: number) => y % 2 === 0 && (x + (y / 2) % 2) % 2 === 0
  return { w: 8, h: 8, tile: true, at: (x, y) => ((x === 5 && y === 3) || (x === 1 && y === 7) ? 1 : hole(x, y) ? 3 : 0) }
}

/** Every figure a band may weave, each drawn from its band's own randomness `r`, the seed and the band. */
const MOTIFS = {
  ducks: () => ducks(),
  diamonds: r => diamonds(4 + Math.floor(r(1) * 4)),
  star: r => star(4 + Math.floor(r(1) * 3)),
  fret: () => bitmap(FRET),
  steps: r => steps(5 + Math.floor(r(1) * 4), 1 + Math.floor(r(2) * 2), r(3) < 0.5),
  landscape: (_, s, b) => landscape(s, b),
  birds: (_, s, b) => birds(s, b),
  flower: () => bitmap(FLOWER),
  laceDiamond: r => laceDiamond(4 + Math.floor(r(1) * 4)),
  scallops: (r, s) => scallops(Math.max(styleOf(s).scale === 1 ? 6 : 5, 4 + Math.floor(r(1) * 3))),
  hemstitch: () => bitmap(HEM),
  chevrons: r => chevrons(3 + Math.floor(r(1) * 4)),
  cross: r => cross(3 + Math.floor(r(1) * 3)),
  hourglass: r => hourglass(3 + Math.floor(r(1) * 3)),
  serpent: r => serpent(10 + 2 * Math.floor(r(1) * 4)),
  triangles: r => triangles(3 + Math.floor(r(1) * 3)),
  sword: () => bitmap(SWORD, false, { '#': '#d4dce6', o: '#5a46b0' }),
  puzzle: () => bitmap(PUZZLE, false, { '#': GOLD.y, o: GOLD.l }),
  mushroom: () => bitmap(MUSHROOM),
  feather: () => bitmap(FEATHER),
  cloud: () => bitmap(CLOUD),
  egg: () => bitmap(EGG),
  hearts: () => bitmap(HEART),
  flame: () => bitmap(FLAME),
  star5: () => bitmap(STAR5, false, { '#': '#f8d030', o: '#f08030', k: K }),
  voxel: (_, s, b) => voxel(s, b),
  blocks: (_, s, b) => blocks(s, b),
  sunburst: r => sunburst(5 + Math.floor(r(1) * 3)),
  honeycomb: () => hexes(0, 1),
  shield: () => hexes(2, 1),
  bobbinet: () => hexes(3, 1),
  bricks: () => bricks(),
  rings: r => rings(3 + Math.floor(r(1) * 2)),
  checks: r => checks(2 + Math.floor(r(1) * 2)),
  crate: () => paint(crate(), { 1: '#b0682a', 2: '#f0c860' }),
  tulle: (_, s) => tulle(styleOf(s).scale === 1),
  triforce: () => bitmap(TRIFORCE, false, GOLD),
  ocarina: () => bitmap(OCARINA, false, { b: '#3a6fd0', l: '#9cc0f4', h: '#14204a' }),
  heroShield: () => bitmap(HERO_SHIELD, false, { s: '#c8ccd4', b: '#2b4fa0', r: '#c8302c', y: GOLD.y }),
  rupee: () => bitmap(GEM, false, { l: '#a8f0b0', g: '#2fb84a', d: '#167a2c' }),
  heartRed: () => bitmap(HEART, false, { '#': '#d8282c', o: '#ffffff' }),
  qblock: () => bitmap(QBLOCK, false, { k: K, y: '#f0a020', d: '#8a4a00', w: '#fff2d0' }),
  superMushroom: () => bitmap(MUSHROOM, false, { '#': '#d8282c', o: '#fff4e4' }),
  coin: () => bitmap(COIN, false, GOLD),
  pipe: () => bitmap(PIPE, false, { k: K, l: '#90e070', g: '#30a030', d: '#106010' }),
  brickWall: () => paint(bricks(), { 1: '#c84c0c', 2: '#f0b090' }),
  goldRing: () => bitmap(RING, false, GOLD),
  emerald: () => bitmap(GEM, false, { l: '#c0f8ff', g: '#40d0e0', d: '#1080a0' }),
  hillChecks: r => paint(checks(2 + Math.floor(r(1) * 2)), { 1: '#a0522d', 2: '#e08a3a' }),
  ore: () => bitmap(ORE, false, { s: '#8a8a8a', l: '#a8a8a8', d: '#5a5a5a', c: '#4ae0e0' }),
  diamondSword: () => bitmap(SWORD, false, { '#': '#4ae0e0', o: '#2a8a8a' }),
  tetrominoes: () => tetrominoes(),
  pellets: () => bitmap(PELLETS, false, { p: '#ffb8a0' }),
  cherry: () => bitmap(CHERRY, false, { g: '#6a9a2a', r: '#e02020', w: '#ffffff' }),
  portals: () => bitmap(PORTALS, false, { b: '#1f6fd6', l: '#9fd0ff', o: '#e8730a', q: '#ffd0a0' }),
  cube: () => bitmap(CUBE, false, { d: '#6a7078', g: '#b4bac0', p: '#e8608a' }),
  haloRing: () => bitmap(HALO_RING, false, { p: '#6a7a8a', l: '#d8e4f0' }),
  energySword: () => bitmap(ENERGY_SWORD, false, { c: '#40b8ff', l: '#e0f6ff', g: '#5a6470' }),
  plasmaGrenade: () => bitmap(GRENADE, false, { b: '#3a8cff', l: '#c8e8ff', w: '#ffffff', d: '#1a4aa0' }),
  missile: () => bitmap(MISSILE, false, { g: '#6a7a40', w: '#f4f4f4', r: '#d82020', o: '#f8a030' }),
  etank: () => bitmap(ETANK, false, { k: K, o: '#f08020', y: '#ffe060' }),
  morphBall: () => bitmap(MORPH_BALL, false, { o: '#e86a10', y: '#f8b030', d: '#5a2010', l: '#ffe8a0', w: '#ffffff' }),
  lighthouse: () => bitmap(LIGHTHOUSE, false, { y: '#ffd860', k: K, w: '#f4f0e0', r: '#c83030' }),
  plasmid: () => bitmap(PLASMID, false, { b: '#c8963a', g: '#d8f0f0', r: '#d02838', l: '#ff9aa0' }),
  divingHelmet: () => bitmap(DIVING_HELMET, false, { y: '#c8963a', d: '#5a3a10', c: '#f0c060' }),
  geo: () => bitmap(GEO, false, { w: '#e8e4d8', g: '#7a7a86' }),
  lantern: () => bitmap(LANTERN, false, { d: '#3a4050', c: '#bff0ff', l: '#ffffff' }),
  soulVessel: () => bitmap(SOUL_VESSEL, false, { d: '#3a4050', w: '#e8ecf2', l: '#ffffff' }),
  paleOre: () => bitmap(ORE, false, { s: '#3a4258', l: '#4a5470', d: '#2a3040', c: '#f0f4ff' }),
  tomato: () => bitmap(TOMATO, false, { g: '#40a040', r: '#e02838', w: '#ffffff' }),
  bonfire: () => bitmap(BONFIRE, false, { s: '#c0c0c0', o: '#f07820', y: '#f8c840', a: '#5a5048' }),
  estus: () => bitmap(ESTUS, false, { g: '#d0c8b0', o: '#f09030', y: '#ffd060' }),
  candle: () => bitmap(CANDLE, false, { o: '#f07820', y: '#e0b040', w: '#f4f0e0' }),
  wumpa: () => bitmap(WUMPA, false, { g: '#40a040', r: '#e8501a', y: '#f8a030' }),
  tnt: () => bitmap(TNT, false, { d: '#5a1a10', r: '#c82020', w: '#f4f0e0' }),
  note: () => bitmap(NOTE, false, { y: '#f8c830' }),
  bomb: () => bitmap(BOMB, false, { b: '#5c94fc', l: '#c8e8ff', d: '#2b4fa0', s: '#d0c8b0', y: '#ffe060', o: '#f07820' }),
  key: () => bitmap(KEY, false, { s: '#c8ccd4', l: '#ffffff', d: '#7a7a86' }),
  potion: () => bitmap(POTION, false, { c: '#8a5a1e', w: '#d8f0f0', g: '#9fd6e0', r: '#d02838', l: '#ff9aa0' }),
  boomerang: () => bitmap(BOOMERANG, false, { b: '#c8963a', l: '#f0c060', d: '#8a4a00', r: '#c8302c' }),
  darksign: () => bitmap(DARKSIGN, false, { r: '#c83030', o: '#f07820', y: '#f8c840' }),
  titanite: () => bitmap(TITANITE, false, { l: '#ffffff', w: '#e8ecf2', g: '#b4bac0', d: '#7a7a86' }),
  homewardBone: () => bitmap(BONE, false, { w: '#e8e4d8', l: '#ffffff', d: '#d0c8b0' }),
  firebomb: () => bitmap(BOMB, false, { b: '#a8a8a8', l: '#e0dcd2', d: '#6a7078', s: '#d0c8b0', y: '#f8c840', o: '#f07820' }),
  knightHelm: () => bitmap(HELM, false, { r: '#c83030', s: '#c8ccd4', l: '#ffffff', d: '#7a7a86', k: K }),
  longsword: () => bitmap(SWORD, false, { '#': '#e8ecf2', o: '#8a8a8a' }),
  pickaxe: () => bitmap(PICKAXE, false, { c: '#4ae0e0', l: '#c0f8ff', d: '#2a8a8a', w: '#e2c17a', h: '#c8963a' }),
  diamond: () => bitmap(DIAMOND, false, { c: '#4ae0e0', l: '#c0f8ff', d: '#2a8a8a' }),
  torch: () => bitmap(TORCH, false, { o: '#f07820', y: '#f8c840', l: '#fff1a8', w: '#c8963a', d: '#8a5a1e' }),
  chest: () => bitmap(CHEST, false, { w: '#c8963a', l: '#f0c060', d: '#5a3a10', s: '#c8ccd4' }),
  enderPearl: () => bitmap(PEARL, false, { d: '#2f7a74', e: '#4fb3a9', c: '#8fe0a8', l: '#ffffff' }),
  goldenApple: () => bitmap(APPLE, false, { ...GOLD, g: '#40a040' }),
  syringe: () => bitmap(SYRINGE, false, { n: '#c0c0c0', g: '#d8f0f0', e: '#3a8cff', l: '#c8e8ff', w: '#c8963a' }),
  bolt: () => bitmap(BOLT, false, { c: '#bff0ff', l: '#ffffff' }),
  skyline: () => bitmap(SKYLINE, false, { w: '#f4f0e0', y: '#ffd860' }),
  porthole: () => bitmap(PORTHOLE, false, { b: '#c8963a', l: '#f0c060', g: '#1080a0', w: '#c0f8ff' }),
  wrench: () => bitmap(WRENCH, false, { s: '#c0c0c0', l: '#e8ecf2', d: '#8a8a8a', r: '#c83030' }),
  bubbles: () => bitmap(BUBBLES, false, { b: '#bff0ff', l: '#ffffff' }),
  backpack: () => bitmap(BACKPACK, false, { b: '#5c94fc', l: '#c8e8ff', d: '#c8963a', p: '#9fd0ff', y: GOLD.y }),
  redFeather: () => bitmap(RED_FEATHER, false, { '#': '#e02838', o: '#ff9aa0' }),
  trainers: () => bitmap(TRAINER, false, { r: '#e02838', w: '#f4f4f4', g: '#8a8a8a' }),
  skullToken: () => bitmap(SKULL, false, { w: '#c8ccd4', l: '#ffffff', k: K }),
  cauldron: () => bitmap(CAULDRON, false, { c: '#b0682a', l: '#f0c860', d: '#5a3a10', g: '#90e070' }),
  fireFlower: () => bitmap(FIRE_FLOWER, false, { r: '#e8501a', y: '#f8d030', w: '#fff4e4', g: '#90e070' }),
  castle: () => bitmap(CASTLE, false, { b: '#c84c0c', l: '#f0b090', y: '#ffd860' }),
  goalFlag: () => bitmap(FLAG, false, { s: '#f4f4f4', y: '#f8d030', g: '#fff4e4', w: '#30a030', b: '#c84c0c' }),
  checkerFlag: () => bitmap(FLAG, false, { s: GOLD.y, y: GOLD.l, g: GOLD.y, w: '#e8608a', b: GOLD.d }),
  palm: () => bitmap(PALM, false, { g: '#50c050', t: '#e08a3a' }),
  beachPalm: () => bitmap(PALM, false, { g: '#90e070', t: '#f4e7c8' }),
  monitor: () => bitmap(MONITOR, false, { s: '#c8ccd4', d: '#3a4050', c: '#3a8cff', l: '#c8e8ff', y: GOLD.y }),
  sunflower: () => bitmap(SUNFLOWER, false, { y: GOLD.y, b: '#a0522d', g: '#50c050' }),
  speedBolt: () => bitmap(BOLT, false, { c: GOLD.y, l: GOLD.l }),
  crystal: () => bitmap(CRYSTAL, false, { p: '#a050d0', l: '#f4bccb', d: '#5a2d6e' }),
  blueGem: () => bitmap(DIAMOND, false, { c: '#3a8cff', l: '#c8e8ff', d: '#1a4aa0' }),
  nitro: () => paint(crate(), { 1: '#30a030', 2: '#90e070' }),
  paw: () => bitmap(PAW),
  stopwatch: () => bitmap(STOPWATCH, false, { s: GOLD.y, d: '#8a5a1e', w: '#f4f0e0', k: K }),
  warthog: () => bitmap(WARTHOG, false, { g: '#c9b48a', c: '#9fd6e0', l: '#e0f6ff', d: '#6a7078', k: '#6a7078', s: '#e8ecf2' }),
  oddball: () => bitmap(SKULL, false, { w: '#e8e4d8', l: '#ffffff', k: K }),
  reticle: () => bitmap(RETICLE, false, { c: '#40b8ff', l: '#e0f6ff' }),
  ctfFlag: () => bitmap(FLAG, false, { s: '#c8ccd4', y: '#e8ecf2', g: '#3a8cff', w: '#c8e8ff', b: '#6a7078' }),
  superMissile: () => bitmap(MISSILE, false, { g: '#6a7a40', w: '#f4f4f4', r: '#2fb84a', o: '#f8a030' }),
  iceBeam: () => bitmap(SNOWFLAKE, false, { '#': '#bff0ff', o: '#ffffff' }),
  gunship: () => bitmap(GUNSHIP, false, { o: '#e86a10', l: '#ffe8a0', g: '#8fe0a8', d: '#a8700c', y: '#f8b030' }),
  boots: () => bitmap(BOOT, false, { y: '#f8b030', o: '#e86a10', l: '#ffe8a0', d: '#a8700c' }),
  planet: () => bitmap(PLANET, false, { p: '#4fb3a9', l: '#8fe0a8', d: '#2f7a74', r: '#f8b030' }),
  phazon: () => bitmap(CRYSTAL, false, { p: '#3a8cff', l: '#c8e8ff', d: '#1a4aa0' }),
  shortcake: () => bitmap(SHORTCAKE, false, { r: '#e02838', w: '#fff4e4', y: '#f0c860', k: K }),
  candy: () => bitmap(CANDY, false, { p: '#3a8cff', r: '#e02838', w: '#ffffff', k: K }),
  moon: () => bitmap(MOON, false, { y: '#f8d030', l: '#fff1a8', k: K }),
  parasol: () => bitmap(PARASOL, false, { r: '#e02838', w: '#ffffff', k: K, h: '#8a5a1e' }),
  starRod: () => bitmap(STAR_ROD, false, { y: '#f8d030', k: K, p: '#a8204a', w: '#f8d030' }),
  oPiece: () => bitmap(O_PIECE, false, { l: '#fff1a8', c: '#f0d040', d: '#a8700c' }),
  tPiece: () => bitmap(T_PIECE, false, { l: '#b0a0c0', c: '#a050d0', d: '#5a2d6e' }),
  lPiece: () => bitmap(L_PIECE, false, { l: '#ffd0a0', c: '#f09030', d: '#9a4a14' }),
  zPiece: () => bitmap(Z_PIECE, false, { l: '#ff9aa0', c: '#e04040', d: '#c83030' }),
  well: () => bitmap(WELL, false, { s: '#6a7078', p: '#a050d0', y: '#f0d040', c: '#3fc8e0', o: '#f09030', w: '#ffffff', r: '#e04040', b: '#3060d8', g: '#50c050' }),
  onionDome: () => bitmap(ONION_DOME, false, { y: '#f8d030', r: '#e02838', g: '#30a030', o: '#f09030', b: '#3060d8', k: K, w: '#f4f0e0' }),
  nail: () => bitmap(NAIL, false, { w: '#e8ecf2', l: '#ffffff', d: '#9fb6d6' }),
  bench: () => bitmap(BENCH, false, { w: '#e8ecf2', l: '#7fb0e0', d: '#9fb6d6' }),
  paleKey: () => bitmap(KEY, false, { s: '#e8ecf2', l: '#ffffff', d: '#7fb0e0' }),
  delicateFlower: () => bitmap(DELICATE_FLOWER, false, { w: '#e8ecf2', l: '#ffffff', y: '#9fd0ff', g: '#8fe0a8' }),
  journal: () => bitmap(JOURNAL, false, { b: '#7fb0e0', d: '#3e5590', l: '#e8ecf2', w: '#f4f0e0' }),
  rancidEgg: () => bitmap(RANCID_EGG, false, { o: '#e8e4d8', l: '#ffffff', '#': '#6b7a3a' }),
  portalGun: () => bitmap(PORTAL_GUN, false, { s: '#6a7078', w: '#f4f4f4', b: '#1f6fd6', l: '#9fd0ff' }),
  cake: () => bitmap(CAKE, false, { o: '#e8730a', y: '#f8d030', w: '#fff4e4', r: '#e02020', c: '#5a3a10', k: '#6a7078' }),
  floorButton: () => bitmap(FLOOR_BUTTON, false, { r: '#e02020', l: '#ff9aa0', d: '#7a2235', g: '#b4bac0', s: '#6a7078' }),
  radio: () => bitmap(RADIO, false, { o: '#e8730a', k: '#6a7078', w: '#f4f0e0', b: '#1f6fd6' }),
  longFallBoots: () => bitmap(LONG_FALL_BOOTS, false, { k: K, w: '#f4f4f4', b: '#1f6fd6', d: '#6a7078' }),
  lemon: () => bitmap(LEMON, false, { g: '#40a040', y: '#f8d030', l: '#fff1a8', d: '#a8700c' }),
  axe: () => bitmap(AXE, false, { s: '#c8ccd4', l: '#ffffff', d: '#7a7a86', h: '#c8963a' }),
  holyWater: () => bitmap(HOLY_WATER, false, { c: '#8a5a1e', w: '#d8f0f0', b: '#3a8cff', l: '#c8e8ff' }),
  potRoast: () => bitmap(POT_ROAST, false, { r: '#b0682a', l: '#f0c860', d: '#8a5a1e', w: '#e8e4d8' }),
  coffin: () => bitmap(COFFIN, false, { w: '#f0c860', b: '#8a5a1e', y: '#f4f0e0' }),
  gothicWindow: () => bitmap(GOTHIC_WINDOW, false, { s: '#c8ccd4', y: '#f8d030', r: '#c83030', b: '#3060d8' }),
  strawberry: () => bitmap(STRAWBERRY, false, { g: '#40a040', r: '#e02020', y: '#fff1a8' }),
  redApple: () => bitmap(APPLE, false, { y: '#e02020', l: '#ff9aa0', d: '#8a5a1e', g: '#40a040' }),
  melon: () => bitmap(MELON, false, { r: '#e02838', w: '#fff4e4', g: '#30a030', k: K }),
  bell: () => bitmap(BELL, false, { y: '#f8d030', l: '#fff1a8', d: '#a8700c' }),
  mazeKey: () => bitmap(KEY, false, { s: '#3fc8e0', l: '#ffffff', d: '#3060d8' }),
  joystick: () => bitmap(JOYSTICK, false, { r: '#e02020', l: '#ff9aa0', s: '#c0c0c0', b: '#3060d8', y: '#f8d030' }),
  laceHeart: () => bitmap(LACE_HEART),
  laceStar: () => bitmap(LACE_STAR),
  laceFlower: () => bitmap(LACE_FLOWER),
  laceLeaf: () => bitmap(LACE_LEAF),
  laceButterfly: () => bitmap(LACE_BUTTERFLY),
  pine: () => bitmap(PINE),
  mapleLeaf: () => bitmap(MAPLE_LEAF),
  acorn: () => bitmap(ACORN),
  snowflake: () => bitmap(SNOWFLAKE),
  tulip: () => bitmap(TULIP),
  fish: () => bitmap(FISH),
  butterfly: () => bitmap(BUTTERFLY),
  snail: () => bitmap(SNAIL),
  catFace: () => bitmap(CAT_FACE),
} satisfies Record<string, (r: (k: number) => number, seed: number, band: number) => Grid>

export type Motif = keyof typeof MOTIFS
export const MOTIF_NAMES = Object.keys(MOTIFS) as Motif[]
/**
 * The lace figures. Lace is see-through: its holes are open to the window, and the net between
 * its threads is a veil of the cloth's mid shade (`k3`), not solid cloth. A veil of the ground dye matched a pale
 * window, so holes and net read alike, as grey static.
 */
export const LACE: ReadonlySet<Motif> = new Set(['laceDiamond', 'scallops', 'hemstitch', 'bobbinet', 'tulle', 'laceHeart', 'laceStar', 'laceFlower', 'laceLeaf', 'laceButterfly'])
/**
 * How much of the mid shade a lace band's net keeps. The one warp end crossing each hole is the bare warp of the
 * margins, as wide and as sheer, so a hole reads as the same window the warp runs out into: a flat hole, bare or
 * tinted, read as cream or grey yarn in light mode.
 */
const SHEER = 0.8
const HOLE_WARP = 'stroke-width="1.5" opacity="0.8"'

/** A figure woven with each of its cells `s` threads wide and tall. */
const scaled = (grid: Grid, s: number): Grid =>
  s === 1 ? grid : { ...grid, w: grid.w * s, h: grid.h * s, at: (x, y) => grid.at(Math.floor(x / s), Math.floor(y / s)) }

/**
 * A figure with at least `bare` bare rows above and below its ink, added where its own rows fall short. A band leaves
 * one bare row outside its figure, half a cell of a bold figure, and a lace figure's veil ends on its ink: leaves,
 * feathers, butterflies and hearts read as filling their band edge to edge, unlike arches with a bare row each side.
 * A tiled ground is woven edge to edge on purpose. `lead` counts the rows added above.
 */
const framed = (grid: Grid, bare: number): Grid & { lead: number } => {
  const isBare = (y: number): boolean => Array.from({ length: grid.w }, (_, x) => grid.at(x, y)).every(c => c === 0)
  let [top, foot] = [0, 0]
  while (top < bare && top < grid.h && isBare(top)) top++
  while (foot < bare && foot < grid.h && isBare(grid.h - 1 - foot)) foot++
  const [a, b] = grid.tile ? [0, 0] : [bare - top, bare - foot]
  return a + b === 0 ? { ...grid, lead: 0 } : { ...grid, h: grid.h + a + b, lead: a, at: (x, y) => (y < a || y >= a + grid.h ? 0 : grid.at(x, y - a)) }
}

/**
 * A cloth's own style, fixed by its seed like its dyes: the weave its grain shows (`plain`, `twill` in diagonals or
 * `basket` in small squares), and whether its figures are woven fine or bold, each cell two threads wide.
 */
export function styleOf(seed: number): { weave: 'plain' | 'twill' | 'basket'; scale: 1 | 2 } {
  const weave = (['plain', 'twill', 'basket'] as const)[Math.floor(hash(seed, 41, 0) * 3)]!
  return { weave, scale: hash(seed, 42, 0) < 0.3 ? 2 : 1 }
}

/**
 * The figure of a band: a seeded pick from its theme's figures only, with the sizes and thicknesses drawn too. The
 * cloth opens with the theme's first figure, its signature, and no figure is woven twice in a row:
 * each figure band steps from the one before it by 1 to n - 1 places, so it draws evenly from every other figure.
 */
export function motifOf(seed: number, band: number): Motif {
  const own = themeOf(seed).motifs
  let i = 0
  for (let b = 3; b <= band; b += 2) i = (i + 1 + Math.floor(hash(seed, 50, b) * (own.length - 1))) % own.length
  return own[i]!
}

function figureOf(seed: number, band: number): Grid {
  return MOTIFS[motifOf(seed, band)]((k: number): number => hash(seed, 50 + k, band), seed, band)
}

/** One band of the design, in design units from where the cloth starts. */
type Band = {
  top: number
  h: number
  stripes: readonly { y: number; h: number; dye: 1 | 2 | 3 }[]
  figure?: { grid: Grid; y: number; period: number; shift: number; sheer: boolean; cell: number; lead: number }
}

/** Cells across the Svg. Every figure's repeat divides it, so `loom.ts` can wrap the picture with no seam. */
const ACROSS = VIEW_W / CELL

/**
 * A figure's repeat in cells: the figure and its seeded gap, stretched or shrunk by under half a repeat so a whole
 * number of repeats spans the Svg. A wide window shows the Svg side by side with itself, and a repeat that did not
 * divide it laid two figures over each other where the copies met. A figure keeps at least one bare cell beside it;
 * a tiled ground has none, and its cells are narrowed or widened instead, by under 1% for the narrowest ground.
 */
function periodOf(grid: Grid, gap: number): number {
  let count = Math.max(1, Math.round(ACROSS / (grid.w + gap)))
  while (count > 1 && ACROSS / count < grid.w + (grid.tile ? 0 : 1)) count--
  return ACROSS / count
}

/** The design's bands, as far down as `end`: stripe bands and figure bands taking turns, every size from the seed. */
function bandsTo(seed: number, end: number): Band[] {
  const out: Band[] = []
  for (let i = 0, top = 0; top < end; i++) {
    const r = (k: number): number => hash(seed, 30 + k, i)
    if (i % 2 === 0) {
      const h = (3 + Math.floor(r(0) * 8)) * CELL
      const stripes: Band['stripes'][number][] = []
      const count = 1 + Math.floor(r(1) * 3)
      for (let s = 0; s < count; s++) {
        const thick = (1 + Math.floor(r(2 + s) * 2)) * CELL
        const y = Math.floor(r(5 + s) * Math.max(1, h / CELL - thick / CELL)) * CELL
        stripes.push({ y, h: thick, dye: (1 + Math.floor(r(8 + s) * 3)) as 1 | 2 | 3 })
      }
      out.push({ top, h, stripes })
      top += h
    } else {
      const scale = styleOf(seed).scale
      const sheer = LACE.has(motifOf(seed, i))
      // As many bare rows at fine scale as at bold: one row a side, half a bold one, left fine hearts, butterflies,
      // stars and lace leaves filling their band edge to edge.
      const grid = framed(scaled(figureOf(seed, i), scale), sheer ? 2 : 1)
      const h = (grid.h + 4) * CELL
      const period = periodOf(grid, grid.tile ? 0 : 2 + Math.floor(r(0) * 5))
      const edge = (r(1) < 0.5 ? 3 : 2) as 2 | 3
      out.push({
        top,
        h,
        stripes: [
          { y: 0, h: CELL, dye: edge },
          { y: h - CELL, h: CELL, dye: edge },
        ],
        figure: { grid, y: 2 * CELL, period, shift: Math.floor(r(2) * period) * CELL, sheer, cell: scale, lead: grid.lead % scale },
      })
      top += h
    }
  }
  return out
}

/**
 * A figure's repeat as an Svg pattern: one rect for each run of cells of a dye in a row. A lace hole is left unpainted,
 * so the window shows through it, crossed by the one warp end of each cell. A `sheer` figure lies on no cloth: its
 * bare cells, and the gap between repeats, are a veil of the mid shade. `period` is the repeat in cells (`periodOf`);
 * a tiled ground's cells are spread across it.
 */
function figurePattern(id: string, grid: Grid, period: number, x: number, y: number, sheer: boolean): string {
  let rects = ''
  let warp = ''
  let holes = ''
  // Where column `c` starts. Rounded to a hundredth, edge by edge, so the runs of a narrowed ground still abut.
  const sx = grid.tile ? period / grid.w : 1
  const xOf = (c: number): number => (sx === 1 ? c * CELL : Math.round(c * CELL * sx * 100) / 100)
  for (let row = 0; row < grid.h; row++) {
    for (let col = 0; col < grid.w; ) {
      const dye = grid.at(col, row)
      let end = col + 1
      while (end < grid.w && grid.at(end, row) === dye) end++
      const [x0, x1] = [xOf(col), xOf(end)]
      const at = `x="${x0}" y="${row * CELL}" width="${n2(x1 - x0)}" height="${CELL}"`
      if (dye === 3) {
        for (let c = col; c < end; c++) warp += `M${n2((xOf(c) + xOf(c + 1)) / 2)} ${row * CELL}v${CELL}`
        holes += `M${x0} ${row * CELL}h${n2(x1 - x0)}v${CELL}h${n2(x0 - x1)}z`
      } else if (typeof dye === 'string') rects += `<rect fill="${dye}" ${at}/>`
      else if (dye) rects += `<rect class="k${dye}" ${at}/>`
      col = end
    }
  }
  const w = period * CELL
  const h = grid.h * CELL
  // The veil is one shape, the whole repeat less its holes: abutting see-through runs drew a seam between rows, which
  // read as a faint rectangle behind each figure.
  const veil = sheer ? `<path class="k3" fill-opacity="${SHEER}" fill-rule="evenodd" d="M0 0h${w}v${h}h${-w}z${holes}"/>` : ''
  if (warp) rects += `<path class="w" ${HOLE_WARP} d="${warp}"/>`
  return `<pattern id="${id}" x="${n(x)}" y="${n(y)}" width="${w}" height="${h}" patternUnits="userSpaceOnUse">${veil}${rects}</pattern>`
}

/**
 * One mark of the scene, in paint order, in viewBox units: the warp hanging below the cloth (`warp`) and the stretch
 * over which it fades out (`fade`), the cloth's ground (`cloth`, one stretch each side of a lace figure), a
 * stripe (`stripe`, with its `dye`), a band's figure (`figure`, with its pattern `def`), the fine weave over the cloth
 * (`grain`), bare warp parting this turn's loose threads (`apart`), the fell's shadow (`shadow`), and the warp above
 * the cloth with the stretch over which it fades upward (`rise`). Nothing paints the window's ground.
 */
export type Mark = {
  y: number
  h: number
  paint: 'warp' | 'fade' | 'cloth' | 'stripe' | 'figure' | 'grain' | 'apart' | 'shadow' | 'rise'
  opacity: number
  dye?: 1 | 2 | 3
  /** For `figure`: the id of its pattern, and the pattern itself. */
  pattern?: string
  def?: string
}

/** Every mark of the scene for a seed and a cloth: one source for the Svg and for any other drawing of it. */
export function marksOf(seed: number, w: Woven, loose = 0): Mark[] {
  const l = layout(w)
  const top = l.top * VIEW_H
  const fellY = l.fell * VIEW_H
  // No ground: where nothing is woven the app's own surface shows, in whatever colors it has.
  const marks: Mark[] = []
  // The warp hangs from the fell and fades into the window before the foot of it.
  const warpEnd = Math.min(WARP_END, fellY + WARP_RUN)
  const fadeFrom = Math.max(fellY, Math.min(fellY + 90, warpEnd - 60))
  marks.push({ y: fellY, h: warpEnd - fellY, paint: 'warp', opacity: 0.55 })
  marks.push({ y: fadeFrom, h: warpEnd - fadeFrom, paint: 'fade', opacity: 1 })
  // The woven cloth: its ground, then the design's bands as far as the fell, cut where the window's cloth starts.
  if (fellY > top) {
    const from = l.offset
    const to = l.offset + (fellY - top)
    const at = (d: number): number => top + d - from
    const clip = (y0: number, y1: number): [number, number] | undefined => {
      const a = Math.max(y0, from)
      const b = Math.min(y1, to)
      return b > a ? [at(a), b - a] : undefined
    }
    const bands = bandsTo(seed, to)
    // A figure the window's top cuts is gone with its first row: a cut figure there read as stumps.
    // At the fell a figure shows once half its rows are in, then grows a whole cell at a time, as on a loom:
    // kept back until whole, a bold figure left up to a tenth of the cloth bare at its foot,
    // its first few rows alone read as specks and stubs, and a bold cell cut in half
    // made half hearts read as lips or blobs.
    const rowsOf = (band: Band): number => {
      const f = band.figure
      if (!f || band.top + f.y < from) return 0
      // Half its rows count in whole cells too: rounded alone, the cut kept a bold figure back a cell longer and left a
      // band's foot bare again.
      const whole = (rows: number): number => (rows < f.grid.h && rows > f.lead ? rows - ((rows - f.lead) % f.cell) : rows)
      const rows = whole(Math.min(f.grid.h, Math.floor((to - band.top - f.y) / CELL)))
      return rows >= whole(Math.ceil(f.grid.h / 2)) ? rows : 0
    }
    // The cloth's ground and its fine weave lie everywhere but under a lace figure, which is woven on no cloth.
    const solid = (paint: 'cloth' | 'grain'): void => {
      let y = top
      for (const band of bands) {
        const f = band.figure
        const c = f?.sheer ? clip(band.top + f.y, band.top + f.y + rowsOf(band) * CELL) : undefined
        if (!c) continue
        if (c[0] > y) marks.push({ y, h: c[0] - y, paint, opacity: 1 })
        y = c[0] + c[1]
      }
      if (fellY > y) marks.push({ y, h: fellY - y, paint, opacity: 1 })
    }
    solid('cloth')
    // A band's marks go top to bottom, the figure between the stripes above and below it, so a new thread only ever adds
    // marks after the ones already woven.
    bands.forEach((band, i) => {
      const f = band.figure
      const stripes = (above: boolean): void => {
        for (const s of band.stripes) {
          if (f && s.y < f.y !== above) continue
          const c = clip(band.top + s.y, band.top + s.y + s.h)
          if (c) marks.push({ y: c[0], h: c[1], paint: 'stripe', dye: s.dye, opacity: 1 })
        }
      }
      stripes(true)
      if (f) {
        const y0 = band.top + f.y
        const c = rowsOf(band) > 0 && clip(y0, y0 + rowsOf(band) * CELL)
        const pattern = `f-${i}`
        if (c) marks.push({ y: c[0], h: c[1], paint: 'figure', opacity: 1, pattern, def: figurePattern(pattern, f.grid, f.period, -f.shift, at(y0), f.sheer) })
        stripes(false)
      }
    })
    solid('grain')
    // This turn's last `loose` threads are not beaten in yet: bare warp parts each from the next.
    if (loose > 0) marks.push({ y: fellY - loose * PITCH, h: loose * PITCH, paint: 'apart', opacity: 1 })
    // The fell's edge casts a soft shadow on the warp, so the cloth ends as cloth, not as a cut.
    marks.push({ y: fellY, h: 6, paint: 'shadow', opacity: 0.7 })
  }
  // Above the cloth the warp runs up and fades into the window just as it does below: no beam, no wood.
  const warpStart = Math.max(VIEW_H - WARP_END, top - WARP_RUN)
  const fadeTo = Math.min(top, Math.max(top - 90, warpStart + 60))
  marks.push({ y: warpStart, h: top - warpStart, paint: 'warp', opacity: 0.55 })
  marks.push({ y: warpStart, h: fadeTo - warpStart, paint: 'rise', opacity: 1 })
  return marks
}

// The bare warp is spun in the cloth's mid shade (`k3`): in its ground dye it all but matched the window behind it.
const css = (d: Omit<Dyes, 'g'>): string =>
  `.w{stroke:${d.k3}}.s0{stop-color:${d.k3};stop-opacity:0}.s1{stop-color:${d.k3}}` +
  `.k0{fill:${d.k0}}.k1{fill:${d.k1}}.k2{fill:${d.k2}}.k3{fill:${d.k3}}`

const n = (v: number): string => (Math.round(v * 10) / 10).toString()
const n2 = (v: number): string => (Math.round(v * 100) / 100).toString()

/**
 * The fine weave over the cloth, by its style, small enough to read as fabric, not as bricks. Plain: warp-faced ribs,
 * one lit end two units wide on each warp end and a shaded one between, so the grain runs up and down like the warp
 * above and below the cloth and the warp in the figures' holes. Lit and shaded floats of equal size read as an image
 * editor's transparency checker; unbroken weft rows a unit apart read as a smooth screen-door
 * mesh at 0.945 pixels a unit, and two-unit weft rows read as scanlines. A tile of 4 keeps
 * one lit and one shaded end in every pair of ink samples two units apart (`inks` in `loom.ts`). Twill: the floats step one
 * thread a row, so the grain runs in fine diagonals. Basket: pairs of threads cross pairs, so it shows small squares,
 * lying one way and then the other.
 */
const GRAIN = {
  plain:
    `<pattern id="g-rain" width="4" height="4" patternUnits="userSpaceOnUse">` +
    `<path d="M1 0h2v4h-2z" fill="#fff" opacity="0.14"/><path d="M3 0h2v4h-2zM-1 0h2v4h-2z" fill="#000" opacity="0.12"/></pattern>`,
  twill:
    `<pattern id="g-rain" width="4" height="4" patternUnits="userSpaceOnUse">` +
    `<path d="M-1 1L1 -1M0 4L4 0M3 5L5 3" stroke="#fff" stroke-width="1.1" opacity="0.16"/>` +
    `<path d="M-1 3L3 -1M1 5L5 1" stroke="#000" stroke-width="0.6" opacity="0.14"/></pattern>`,
  // Basket's pairs lie in squares of 4 units, about 4 pixels: thin bars and lines between them merged into a flat grey
  // mesh, read as a smooth or blurred weave. So each square is lit or shaded whole and
  // its two threads are crowns inside it, split by a dark line along them. Shaded at 0.16 the squares read as a
  // transparency checker on pale stripes: the shade is light and the threads carry each
  // square's direction.
  basket:
    `<pattern id="g-rain" width="8" height="8" patternUnits="userSpaceOnUse">` +
    `<path d="M4 0h4v4h-4zM0 4h4v4h-4z" fill="#000" opacity="0.07"/>` +
    `<ellipse cx="2" cy="1" rx="1.7" ry="0.8" fill="#fff" opacity="0.18"/><ellipse cx="2" cy="3" rx="1.7" ry="0.8" fill="#fff" opacity="0.18"/>` +
    `<ellipse cx="6" cy="5" rx="1.7" ry="0.8" fill="#fff" opacity="0.18"/><ellipse cx="6" cy="7" rx="1.7" ry="0.8" fill="#fff" opacity="0.18"/>` +
    `<ellipse cx="5" cy="2" rx="0.8" ry="1.7" fill="#fff" opacity="0.18"/><ellipse cx="7" cy="2" rx="0.8" ry="1.7" fill="#fff" opacity="0.18"/>` +
    `<ellipse cx="1" cy="6" rx="0.8" ry="1.7" fill="#fff" opacity="0.18"/><ellipse cx="3" cy="6" rx="0.8" ry="1.7" fill="#fff" opacity="0.18"/>` +
    `<path d="M0 1.7h4v0.6h-4zM4 5.7h4v0.6h-4zM5.7 0h0.6v4h-0.6zM1.7 4h0.6v4h-0.6z" fill="#000" opacity="0.2"/></pattern>`,
}

/** The whole scene as Svg markup, under 131,072 characters at its largest. */
export function clothSvg(seed: number, w: Woven, title: string, loose = 0): string {
  const marks = marksOf(seed, w, loose)
  const dyes = dyesOf(seed)
  const box = (m: Mark): string => `y="${n(m.y)}" width="${VIEW_W}" height="${n(m.h)}"`
  const fade = marks.find(m => m.paint === 'fade')!
  const rise = marks.find(m => m.paint === 'rise')!
  const apart = marks.find(m => m.paint === 'apart')
  const isWoven = (m: Mark): boolean => m.paint === 'cloth' || m.paint === 'stripe' || m.paint === 'figure' || m.paint === 'grain'
  // The warp fades out by its own stroke, never under a cover in the ground's color: the scene has no ground.
  const ramp = (id: string, from: number, to: number, stops: readonly [number, 0 | 1][]): string =>
    `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="${n(from)}" x2="0" y2="${n(to)}">` +
    stops.map(([at, on]) => `<stop offset="${n2(at)}" class="s${on}"${on ? ' stop-opacity="0.8"' : ''}/>`).join('') +
    `</linearGradient>`
  let ramps = ramp('w-up', rise.y, rise.y + rise.h, [[0, 0], [1, 1]])
  const draw = (m: Mark): string => {
    const op = m.opacity < 1 ? ` opacity="${n2(m.opacity)}"` : ''
    switch (m.paint) {
      case 'warp': {
        // One warp end every `WARP_PITCH` units, in the cloth's own ground dye.
        let d = ''
        for (let x = WARP_PITCH / 2; x < VIEW_W; x += WARP_PITCH) d += `M${x} ${n(m.y)}v${n(m.h)}`
        const isUp = m.y === rise.y
        if (!isUp) ramps += ramp('w-down', m.y, m.y + m.h, [[0, 1], [(fade.y - m.y) / m.h, 1], [1, 0]])
        return `<path fill="none" stroke="url(#${isUp ? 'w-up' : 'w-down'})" stroke-width="1.5" d="${d}"/>`
      }
      case 'fade':
      case 'rise':
        return ''
      case 'cloth':
        return `<rect class="k0" ${box(m)}/>`
      case 'stripe':
        return `<rect class="k${m.dye}" ${box(m)}/>`
      case 'figure':
        return `<rect fill="url(#${m.pattern})" ${box(m)}/>`
      case 'grain':
        return `<rect fill="url(#g-rain)" ${box(m)}/>`
      case 'apart':
        // Across the top third of each loose thread's row the cloth is cut away (`m-ask`), and bare warp crosses it.
        return `<rect fill="url(#a-warp)" ${box(m)}/>`
      case 'shadow':
        return `<rect fill="url(#d-rop)" ${box(m)}${op}/>`
    }
  }
  const woven = marks.filter(isWoven).map(draw).join('')
  const first = marks.findIndex(isWoven)
  const parts = marks.map((m, i) => (isWoven(m) ? (i === first ? (apart ? `<g mask="url(#m-ask)">${woven}</g>` : woven) : '') : draw(m)))
  const parted = apart
    ? `<pattern id="a-part" y="${n(apart.y)}" width="${WARP_PITCH}" height="${PITCH}" patternUnits="userSpaceOnUse"><rect width="${WARP_PITCH}" height="${PITCH / 3}"/></pattern>` +
      `<pattern id="a-warp" y="${n(apart.y)}" width="${WARP_PITCH}" height="${PITCH}" patternUnits="userSpaceOnUse">` +
      `<path class="w" stroke-width="1.5" opacity="0.8" d="M${WARP_PITCH / 2} 0v${PITCH / 3}"/></pattern>` +
      `<mask id="m-ask" maskUnits="userSpaceOnUse" x="0" y="0" width="${VIEW_W}" height="${VIEW_H}">` +
      `<rect fill="#fff" width="${VIEW_W}" height="${VIEW_H}"/><rect fill="url(#a-part)" ${box(apart)}/></mask>`
    : ''
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${VIEW_W} ${VIEW_H}" preserveAspectRatio="none" width="${VIEW_W}" height="${VIEW_H}">` +
    `<title>${title}</title>` +
    `<style>${css(dyes.light)}@media (prefers-color-scheme:dark){${css(dyes.dark)}}</style>` +
    `<defs>` +
    marks.map(m => m.def ?? '').join('') +
    GRAIN[styleOf(seed).weave] +
    ramps +
    parted +
    `<linearGradient id="d-rop" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0.22"/><stop offset="1" stop-color="#000" stop-opacity="0"/></linearGradient>` +
    `</defs>` +
    parts.join('') +
    `</svg>`
  )
}

/** Folds the woven turns out of sight, as a compaction does: the rows go, their turns are counted. */
export function fold(w: Woven): Woven {
  const turns = (w.rows.match(/\|/g) ?? []).length
  return { rows: '', folds: w.folds + turns }
}

/** The terminal's line: what the cloth holds, in words. */
export function countOf(w: Woven): { threads: number; turns: number } {
  return { threads: w.rows.replace(/\|/g, '').length, turns: (w.rows.match(/\|/g) ?? []).length }
}
