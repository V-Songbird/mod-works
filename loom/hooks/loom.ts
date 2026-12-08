// The loom in motion, over the still cloth. Everything here answers in the same frame, on the GPU:
// - The threads are cloth, solved as artifex solves one (see `weave` and `strings`): each bends where it is touched
//   and pulls its neighbours with it, so a touch ripples out instead of a thread moving as one rigid piece.
// - A press on the woven cloth grabs it and pulls it a few points, and letting go snaps it back taut; a held press
//   dragged up or down carries the cloth with it and plucks each stretch it leaves. It is still again in about a third
//   of a second, pinned at the cloth's edges and at the frame. A press makes no sound: the app's click cue would sound anywhere.
// - The woven cloth has fibre: short, uneven slubs along each thread.
// - Over the hanging warp the pointer drags the threads as it crosses, letting go of a press plucks them, and a held
//   press dragged sideways plucks each one it crosses, each at the height the pointer touches; they swing back under
//   three swings a second.
// - This turn's loose weft runs in below the fell, one thread per tool call, with a lit shuttle at the head of the
//   thread still running. Each lies in its own row, parted from the next by a fixed margin of bare warp, and flutters on
//   its own; the beat stills them and closes the margins when the turn ends. A loose thread wears the dyes of the cloth
//   just above the fell, mirrored, with a yarn's texture, until the turn's rows are woven into the picture.
// - While a turn runs, the warp sways, the loose threads flutter and a slow sheen crosses the cloth. The woven cloth
//   itself stays still: a wave rolling through it read as water (owner, 2026-11-27).
//
// What Desktop 6.28899's player does decides the rest (read in its backdrop host and shader worker, 2026-11-26):
// - A new Svg source stops this shader and starts another, after a second or more of the Svg alone. So the Svg changes
//   only when a turn's rows are woven in, and everything a turn does while it runs comes as `values`.
// - After 90 frames in which nothing on screen changed and no pointer is in the window, the player draws four frames
//   a second instead of sixty. So nothing here moves on its own once a turn is over: an idle loom costs next to nothing.
// - The player never sets `still`: under Reduce Motion the app plays no shader at all, and the Svg shows alone.
// - `composer` keeps the last box the app reported and is all zeros before the first. The app reports none while a
//   dialog, a menu or a question is open, nor in a new conversation's first moments, and the column is not centred
//   when the sidebar is open. So the frame is drawn only around a box that was reported, never around a guess.
//
// The mod sends state, never a stream: `fell` is the woven edge as shown (a fraction of the window's height, from the
// top), `lift` how far the cloth has run up out of sight to make room for this turn's threads, `loose` counts those
// threads, and `beat` goes to 1 when the turn ends and back to 0 when the next one lays its first thread. The app
// eases each change (a value moves toward its goal by 1 - e^(-dt/0.3) a frame), so a new thread runs across as the
// count climbs, and the cloth rolls up smoothly.
import { abs, buffer, clamp, composer, dt, exp, first, floor, fract, length, max, min, mix, picture, pointers, scene, shader, sign, sin, size, step, time, values, vec2, vec3, vec4 } from 'claude-code/shader'
import type { Buffer } from 'claude-code/shader'

// `intro` is 1 from a session's start until its first turn is woven in: only then does the frame open slowly. A
// shader started later, as each woven turn starts one, opens its frame at once, so the frame does not open again at
// every turn's end.
// The cloth hangs centred in the window, growing up and down alike (owner, 2026-11-26). The Svg centres the woven cloth;
// `shift` is how much higher it is shown, so the woven cloth and this turn's loose threads together stay centred.
// `parted` counts this turn's threads the Svg already holds, the last rows above the fell (see `shownOf`).
const v = values({ fell: [0, 1], lift: [0, 0.5], shift: [0, 0.2], loose: [0, 48], parted: [0, 48], beat: [0, 1], intro: [0, 1] })
/**
 * The cloth's upper edge as shown. The Svg centres the woven cloth, so its top and its fell add up to the whole height;
 * the fell is shown `lift + shift` higher, and the top `shift` higher.
 */
const topOf = (): number => 1 - v.fell - v.lift - 2 * v.shift
/** One thread, as `cloth.ts` draws it (`PITCH` of `VIEW_H`). */
const ROW = 0.006
/** Where the bare warp has faded out at the latest, above and below: the window's edge, as `cloth.ts` draws it. */
const WARP_END = 1
/** How far the warp runs past the cloth, above and below, before it has faded, as `cloth.ts` draws it (`WARP_RUN`). */
const WARP_RUN = 0.3
/** One warp end every this many across the window, as `cloth.ts` draws it (`VIEW_W / WARP_PITCH`). */
const ENDS = 400
/** The conversation's glass runs about this many points wider than the message box on each side. */
const MARGIN = 14
/** The Svg's height over its width (`VIEW_H / VIEW_W` in `cloth.ts`): its cells are square only in a window this shape. */
const SHEET = 0.625
/** The bare warp above each loose thread, in rows: the same third of a row the Svg cuts away (`apart` in `cloth.ts`). */
const GAP = 1 / 3
/**
 * How far the loose skein flutters up into the margins, in rows, every thread alike: it leaves the margin between two
 * threads as it is, and only the first thread's, under the still fell, varies by it.
 */
const SKEIN = 0.08
/**
 * How far each loose thread flutters on its own, in rows: the margin between two threads varies by at most this much,
 * so it stays over a point wide, edge to edge, at an 800-point window, and every thread stays inside its own row.
 */
const GIVE = 0.07

// The threads are cloth, solved as artifex's `core/sim.js` solves a thread or a sheet: particles linked to their
// neighbours, pinned where the loom holds them, stepped in substeps, slowed by drag, a held press a held particle that
// follows the pointer and lets go with the speed it gave. Here every texel is a particle and steps at once, and with
// swings of a few points a link is a pull toward its neighbours. Each frame runs `SUB` substeps of at most a 360th of
// a second, so the stiffest link stays stable however slow the frame; a slow frame plays the motion slower instead.
const SUB = 6
/** One substep, in seconds. */
const tick = (): number => min(dt, 1 / 60) * (1 / SUB)
/** Below this a particle is at rest and set to exactly zero, so an idle loom changes nothing and the player slows. */
const REST = 0.00002
/** Particles along each half of the warp, from the cloth's edge (pinned) out to where it fades (free). */
const SEGS = 16

// The warp as hanging threads: a particle every sixteenth of its run, linked to the next along its thread and, more
// loosely, to the threads beside it, so a thread bends where it is touched and the pull runs out along it and across to
// its neighbours, instead of the whole thread swinging as one rod. Rows 0 to 15 hang below the fell, 16 to 31 run up
// above the cloth; row 0 of each half is pinned at the cloth. Red holds the sideways give, green its speed. The pointer
// drags the threads as it crosses, letting go of a press plucks the threads beside it, and a held press dragged sideways
// plucks every thread it crosses, each at the height along the thread where the pointer is. A thread's main swing is under three a second; its
// faster bends are small and die with it. The gains keep every gesture a few points short of the clamp.
// Blue holds how far the frame has opened around the conversation, 0 to 1: it opens over 0.4 s once the app reports a
// message box, at once on a shader's first frame, and closes the same way if the box goes. During a session's `intro`
// it starts closed and opens over about a second and a half.
const strings: Buffer = buffer({ size: [256, 2 * SEGS], float: 16, filter: 'linear', repeat: SUB }, p => {
  const last = strings.at(p.cell)
  const step1 = min(dt, 0.05)
  const h = tick()
  const top = topOf()
  const isAbove = step(SEGS - 0.5, p.cell.y)
  const seg = p.cell.y - SEGS * isAbove
  const along = seg * (1 / (SEGS - 1))
  const isEnd = step(SEGS - 1.5, seg)
  let force = 0
  for (const q of pointers) {
    const at = 1 - q.where.y
    const onBelow = step(v.fell, at) * step(at, min(WARP_END, v.fell + WARP_RUN))
    const onAbove = step(max(1 - WARP_END, top - WARP_RUN), at) * step(at, top)
    const onWarp = mix(onBelow, onAbove, isAbove) * (1 - q.over)
    // The pointer touches the particles near its own height along the thread.
    const reach = clamp(max(at - v.fell, top - at) * (1 / WARP_RUN), 0, 1)
    const touch = max(0, 1 - abs(along - reach) * 3)
    const dx = p.uv.x - q.where.x
    const near = max(0, 1 - abs(dx) / 0.03)
    const move = q.where.x - q.where.z
    const drag = move / max(step1, 0.001)
    const held = q.down * (1 - step(0.0001, q.gone))
    const letGo = q.down * step(0.0001, q.gone) * step(q.gone, step1 + 0.001)
    const pluck = letGo * max(0, 1 - abs(dx) / 0.06) * sign(dx)
    const half = 0.5 / 256
    const crossed = held * step(min(q.where.x, q.where.z) - half, p.uv.x) * step(p.uv.x, max(q.where.x, q.where.z) + half) * sign(move)
    force = force + onWarp * touch * (near * near * clamp(drag, -3, 3) * 6 + pluck * 15 + crossed * 8)
  }
  const inward = strings.at(p.cell - vec2(0, 1))
  const outward = mix(strings.at(p.cell + vec2(0, 1)), last, isEnd)
  const left = strings.at(p.cell - vec2(1, 0))
  const right = strings.at(p.cell + vec2(1, 0))
  const link = 23000 * (inward.r + outward.r - 2 * last.r) + 4000 * (left.r + right.r - 2 * last.r)
  const ripple = 8 * (inward.g + outward.g + left.g + right.g - 4 * last.g)
  const free = step(0.5, seg)
  const speed = clamp((last.g + (link + ripple - 30 * last.r + force) * h) * exp(-3.2 * h), -3, 3) * free
  const give = clamp(last.r + speed * h, -0.012, 0.012) * free
  const moving = step(REST, abs(give) + 0.02 * abs(speed))
  const wide = composer.z - composer.x
  const seen = step(0.1, wide) * step(wide, 0.8)
  const open = first ? seen * (1 - v.intro) : clamp(last.b + (seen * 2 - 1) * step1 * (1 / SUB) * mix(2.5, 0.7, v.intro), 0, 1)
  return vec4(give * moving, speed * moving, open, 1)
})

// The woven cloth as a sheet: a particle every 128th of the window each way, linked to its four neighbours, firmly
// from row to row along the tensioned warp and more loosely along the rows, pinned where the cloth is held: its top and its fell, the window's
// edge and the frame around the conversation. Red holds how far it has been pulled up or down, green its speed. A press
// grabs the cloth under it, a held particle that pulls it 5 points and follows the pointer; letting go releases it
// with the speed it had, so the cloth springs back and settles at once. A held press dragged up or
// down carries the cloth with it and lets each stretch go as it passes, plucking it.
const weave: Buffer = buffer({ size: [128, 128], float: 16, filter: 'linear', repeat: SUB }, p => {
  const last = weave.at(p.cell)
  const h = tick()
  const down = 1 - p.uv.y
  const top = topOf()
  const wide = composer.z - composer.x
  const seen = step(0.1, wide) * step(wide, 0.8)
  const cl = composer.x - MARGIN / size.x
  const cr = composer.z + MARGIN / size.x
  const framed = seen * step(0.5, strings.at(vec2(0, 0)).b) * step(cl, p.uv.x) * step(p.uv.x, cr)
  const edge = step(p.uv.x, 1 / 128) + step(1 - 1 / 128, p.uv.x)
  const free = step(top, down) * step(down, v.fell) * (1 - framed) * (1 - min(edge, 1))
  const left = weave.at(p.cell - vec2(1, 0))
  const right = weave.at(p.cell + vec2(1, 0))
  const above = weave.at(p.cell + vec2(0, 1))
  const below = weave.at(p.cell - vec2(0, 1))
  // Taut cloth on a loom, not a pool: the warp, row to row, is the tensioned way and the stiffer link; the beam's
  // tension pulls every particle back to rest; and heavy damping lets a release snap back with one small overshoot,
  // still in about 0.3 s. A soft sheet that rang for two seconds read as water (owner, 2026-11-27). Stable while
  // 4 (along + across) + rest stays well under 720², at a 360th of a second.
  const link = 20000 * (left.r + right.r - 2 * last.r) + 40000 * (above.r + below.r - 2 * last.r)
  const ripple = 8 * (left.g + right.g + above.g + below.g - 4 * last.g)
  const speed = (last.g + (link + ripple - 600 * last.r) * h) * exp(-30 * h)
  let pulled = last.r + speed * h
  // The strongest press on this particle holds it and moves it with the pointer. For its first quarter second it also
  // eases toward a pull of 5 points, so a click alone rings; after that it only follows, or a slow drag up would
  // still leave the cloth pulled down, and a stop would creep back to the pull.
  let grip = 0
  for (const q of pointers) {
    const at = 1 - q.where.y
    const onCloth = step(top, at) * step(at, v.fell) * (1 - q.over)
    const held = q.down * (1 - step(0.0001, q.gone))
    const gap = length(vec2((p.uv.x - q.where.x) * size.x, (down - at) * size.y))
    // A firm grip 16 points across, softening to nothing at 24: a soft grip all through let a long press seep away.
    const hold = onCloth * held * min(1, max(0, 1 - gap * (1 / 24)) * 3)
    const carried = last.r - (q.where.y - q.where.w) * (1 / SUB)
    const goal = carried + (5 / size.y - carried) * min(1, h * 8) * step(q.age, 0.25)
    const isStronger = step(grip + 0.0001, hold)
    pulled = mix(pulled, mix(pulled, goal, hold), isStronger)
    grip = max(grip, hold)
  }
  const give = clamp(pulled, -0.008, 0.008) * free
  const moved = clamp((give - last.r) / h, -3, 3) * free
  const moving = step(REST, abs(give) + 0.02 * abs(moved))
  return vec4(give * moving, moved * moving, 0, 1)
})

/** Loose threads the ink buffer keeps a row for: as many as `loose` counts. */
const INK_ROWS = 48
// The loose weft's ink, a row per thread and a column every 1024th of the Svg, so `view` reads it once a pixel: four
// reads of the picture in every pixel left a weak GPU without motion.
// Thread k's ink is the cloth above the fell, mirrored: it reads the k-th row up from the woven edge, so a turn's
// threads wear the cloth's own dyes and figures. A turn longer than the cloth turns back down it and up again: held at
// the top row, every thread past it wore that one row's color. A new session's cloth is its heading (`cloth.ts`); with
// no cloth shown at all it reads one bare warp end, an undyed yarn.
const inks: Buffer = buffer({ size: [1024, INK_ROWS], float: 16, filter: 'linear' }, p => {
  const u = p.uv.x
  const k = floor(p.cell.y)
  const top = topOf()
  const hasCloth = step(ROW * 0.5, v.fell - top)
  const span = max(floor((v.fell - top) * (1 / ROW)), 1)
  const yarn = vec2((floor(u * ENDS) + 0.5) * (1 / ENDS), 1 - (v.fell + v.lift + v.shift + 0.012))
  // The ink is read at four points two units apart, which averages out the cloth's fine weave: read at one point, its
  // lit grain ran down the whole thread as white dashes (owner's screenshot, 2026-11-26).
  const a = vec2(1 / 1600, 1 / 1000) * hasCloth
  const b = vec2(1 / 1600, -1 / 1000) * hasCloth
  const turned = k - 2 * span * floor(k / (2 * span))
  const back = mix(turned, 2 * span - 1 - turned, step(span, turned))
  const row = v.fell - (back + 0.5) * ROW + v.lift + v.shift
  const spot = mix(yarn, vec2(u, 1 - row), hasCloth)
  const ink = (scene.sample(spot - a).rgb + scene.sample(spot + a).rgb + scene.sample(spot - b).rgb + scene.sample(spot + b).rgb) * 0.25
  return vec4(ink, 1)
})

const view = picture(p => {
  // The cloth is measured from the top; the shader's y points up.
  const x = p.uv.x
  const down = 1 - p.uv.y
  const top = topOf()
  const inCloth = step(top, down) * step(down, v.fell)
  // A turn is running: only then does anything move on its own.
  const busy = clamp(v.loose + v.parted, 0, 1) * (1 - v.beat)

  // The hanging warp: pinned at the fell, free at its foot; each point of a thread is where its particles have it, and
  // it sways while a turn runs. Above the cloth it runs up from the cloth's edge the same way, pinned there and free
  // where it fades. A multiplication costs a quarter of a division in the player's count, so constants divide ahead of
  // time.
  const hang = clamp(max(down - v.fell, top - down) * 3.3333, 0, 1)
  const string = strings.sample(vec2(x, (step(down, top) * SEGS + hang * (SEGS - 1) + 0.5) * (1 / (2 * SEGS))))
  const sway = hang * busy * 0.0022 * sin(time * 0.6 - down * 5) + string.r

  // The column the message box shows is the frame the rows ring against, between it and the window's edge. This turn's weft and shuttle run on behind the column, as
  // the woven cloth does: skipping it split a new session's cloth in two (owner's screenshot, 2026-11-26). With no box reported, or one wider
  // than most of the window (a phone), the cloth is whole and the glass alone covers it.
  const wide = composer.z - composer.x
  const seen = step(0.1, wide) * step(wide, 0.8)
  const margin = MARGIN / size.x
  const cl = composer.x - margin
  const cr = composer.z + margin
  const inside = seen * step(cl, x) * step(x, cr) * string.b
  const onCloth = inCloth * (1 - inside)

  // The app stretches the Svg to the window, so a window wider than the Svg would widen every cell (owner's screenshot,
  // 2026-11-26). The picture is read at the Svg's own shape instead: a narrower window shows its middle; a wider one
  // reads each side from its own edge, so the cloth repeats and the seam lies behind the column, under the glass. Past
  // twice the Svg's width each side repeats again.
  // Until the shader runs the app shows the Svg stretched, and the shader fades in over it: so the shader starts reading
  // it stretched too, and slides to square cells over half a second. Starting square moved every figure sideways at once,
  // and the fade showed both (owner's recording, 2026-11-26).
  const aspect = (size.x / size.y) * SHEET
  const mid = mix(0.5, 0.5 * (cl + cr), seen)
  const settle = min(time * 2, 1)
  const tile = (u: number): number => {
    const t = mix(0.5 + (u - 0.5) * aspect, mix(u * aspect, 1 - (1 - u) * aspect, step(mid, u)), step(1, aspect))
    return mix(u, mix(t, fract(t), step(1.001, abs(t - 0.5) * 2)), settle)
  }

  // The woven cloth is where its sheet's particles have it: pulled, ringing, or still. Held to a few points, so the
  // picture's read stays near its pixel.
  const swing = weave.sample(p.uv).r * inCloth

  // This turn's weft: row k under the fell holds loose thread k, and the `parted` rows just above it hold the threads
  // the Svg already shows. Each thread fills its row below a margin of `GAP`, the same at any count: lying edge to edge
  // read as one compacted skein (owner, 2026-11-26). The skein flutters up into the margins, and each thread adds a
  // flutter of its own, at its own pace, small enough that two threads never touch. The beat closes the margins as the
  // reed packs the turn in. A parted row is counted where the cloth is read, so a pulled one stays whole.
  const after = down - v.fell
  const at = down - swing
  const k = floor(after * (1 / ROW))
  const isParted = step(-v.parted, k) * step(k, -0.5)
  const g = mix(after, at - v.fell, isParted) * (1 / ROW)
  const kk = floor(g)
  const fr = g - kk
  // Thread k has run `loose - k` of the way across, and keeps most of a row's thickness, so its figure reads as a row of
  // cloth: squeezing a long turn into a narrow skein cut its figures into dashes. Its edges are soft over a pixel, so a
  // fluttering edge does not step like pixels (owner's recording, 2026-11-26).
  const isLoose = step(0, after) * step(x, clamp(v.loose - k, 0, 1))
  const own = fract(kk * 0.618034 + 0.31)
  const skein = SKEIN * (0.5 + 0.5 * sin(x * 23 + time * 2.2))
  const w = busy * (skein + GIVE * (0.5 + 0.5 * sin(x * (17 + own * 12) + time * 1.9 + own * 6.2832)))
  const gapTop = GAP * (1 - v.beat) - w
  // One over the thread's thickness in rows, `1 - GAP` until the beat closes the margin.
  const thick = mix(1.5, 1, v.beat)
  const body = clamp(min(fr - gapTop, 1 - w - fr) * ROW * size.y + 0.5 + 0.5 * v.beat, 0, 1)
  // A parted thread is the Svg's own row, read moved and stretched the same way; a margin's pixel reads inside it.
  const readFr = clamp(GAP + (fr - gapTop) * (1 - GAP) * thick, GAP + 0.1, 0.95)
  const readDown = mix(at, v.fell + (kk + readFr) * ROW, isParted)

  // The picture is read `shift` lower everywhere, as the cloth is shown higher; and from the cloth's top down, `lift`
  // lower again: the oldest rows have run up out of sight.
  const lift = step(top, down) * v.lift + v.shift
  // The picture is tiled once: a sway of a few points moves the read by the same few points of the Svg, and the only
  // seams lie behind the column.
  const u = tile(x)
  const drawn = scene.sample(vec2(u - sway * mix(1, aspect, settle), clamp(1 - readDown - lift, 0, 1))).rgb
  // No border is drawn at the glass's edge: the cloth simply runs on under it (owner, 2026-11-26). A bare column read as
  // solid dark once the frame closed (owner's screenshot, 2026-11-26), so the cloth shows faintly through the glass.
  const base = drawn

  // Fibre: each thread's yarn is a little uneven along its length, in short slubs that follow the weft.
  // On a loose thread the strand is the thread itself, so its slubs ride with it as it flutters; bare warp has none.
  const strand = mix(floor(p.point.y * 0.5882), k, isLoose)
  const along = p.point.x * 0.1111 + strand * 7.31
  const knot = floor(along)
  const slub = (n: number): number => fract(sin(n * 78.233 + strand * 12.9898) * 43758.55)
  const fibre = 1 + (mix(slub(knot), slub(knot + 1), fract(along)) - 0.5) * mix(0.09 * onCloth, 0.12, isLoose)

  // While a turn runs, a soft light crosses the woven cloth about every 18 seconds, a few percent at its brightest.
  const crest = max(0, sin(x * 3 - time * 0.35 + down * 2) - 0.75) * 4
  const sheen = onCloth * busy * 0.04 * crest * crest

  // The shuttle: a lit head on the thread still running across, gone once it arrives or the reed beats.
  const run = fract(v.loose)
  const head = vec2(run * size.x, (1 - (v.fell + (floor(v.loose) + (1 + GAP) * 0.5) * ROW)) * size.y)
  const glow = max(0, 1 - length(p.point - head) * 0.0714)
  const shuttle = glow * glow * step(0.02, run) * step(run, 0.97) * (1 - v.beat) * 0.18

  const ink = inks.sample(vec2(u, (k + 0.5) * (1 / INK_ROWS))).rgb

  // A loose thread is yarn from its first frame, since the averaged ink alone is flat: rounded across its thickness,
  // slubbed along its length as the woven cloth is, and passing under every other warp end, one end further on in each
  // row. Its margin is bare warp over the thread's own shadow, never the window's pale ground: pale gaps striped the
  // cloth (owner's screenshots, 2026-11-26).
  const across = clamp((fr - gapTop) * thick, 0, 1)
  const round = 0.84 + 1.2 * across * (1 - across)
  const end = fract(u * ENDS)
  const warpEnd = clamp(1 - abs(end - 0.5) * 4, 0, 1)
  const under = step(0.5, fract((u * ENDS + k) * 0.5))
  // A parted thread keeps the Svg's own grain; light is worked out as one number before it touches a color.
  const yarnLight = mix(round * (1 - 0.2 * under * warpEnd), 1, isParted) * fibre
  const light = mix(mix(0.45, 0.75, warpEnd), yarnLight, body)
  const color = mix(base, ink, isLoose) * mix(fibre, light, max(isLoose, isParted))
  return vec4(min(mix(color, vec3(1), sheen + shuttle), vec3(1)), 1)
})

// Sixty frames a second, so a pluck answers the pointer in the next frame rather than up to two later. An idle loom
// draws four: see the top of this file.
export default shader({ fps: 60, passes: [strings, weave, inks, view] })
