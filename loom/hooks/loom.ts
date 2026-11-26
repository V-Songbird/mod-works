// The loom in motion, over the still cloth. Everything here answers in the same frame, on the GPU:
// - A press on the woven cloth pulls the rows under it like guitar strings, and letting go plucks them; a held press
//   dragged up or down plucks each row it crosses. They ring in a standing wave pinned at both ends of their width,
//   and die away in about two seconds. A press makes no sound: the app's click cue would sound anywhere.
// - The woven cloth has fibre: short, uneven slubs along each thread.
// - Over the hanging warp the threads are strings: the pointer drags them as it crosses, letting go of a press plucks
//   them, a held press dragged sideways plucks each one it crosses, and they swing back on a damped spring, under three
//   swings a second.
// - This turn's loose weft runs in below the fell, one thread per tool call, with a lit shuttle at the head of the
//   thread still running; the beat packs them in when the turn ends. Each loose thread already wears the dyes and the
//   figure of the row it will become: the Svg draws this turn's rows woven, down to `end`, and the picture hides them
//   under bare warp and reads each loose thread's colors from its own row there.
// - All the time, the warp sways, the loose threads flutter and a slow sheen crosses the cloth.
// Where the app plays no shader (Reduce Motion, a weak GPU, `/loom motion off`) the Svg shows alone, so a turn's
// threads show already woven. Under Reduce Motion (`still`) nothing here moves on its own.
//
// The mod sends state, never a stream: `top` and `fell` place the woven cloth (fractions of the window's height, from
// the top), `end` where the Svg's cloth ends with this turn's rows, and `row` one thread; `loose` counts this turn's
// threads, and `beat` goes to 1 when the turn ends and back to 0 when the next one lays its first thread. The app eases
// each change (Desktop 6.28899's shader worker moves a value toward its goal by 1 - e^(-dt/0.3) a frame), so a new
// thread runs across as the count climbs.
import { abs, buffer, clamp, composer, cos, dt, exp, floor, fract, length, max, min, mix, mod, picture, PI, pointers, scene, shader, sign, sin, size, smoothstep, step, still, time, values, vec2, vec3, vec4 } from 'claude-code/shader'
import type { Buffer } from 'claude-code/shader'

const v = values({ top: [0, 0.2], fell: [0, 1], end: [0, 1], row: [0.002, 0.05], loose: [0, 48], beat: [0, 1] })
/** Where the bare warp has faded out at the latest, as `cloth.ts` draws it. */
const WARP_END = 0.7
/** How far the warp runs up above the cloth before it has faded, as `cloth.ts` draws it (`WARP_UP`). */
const WARP_UP = 0.04
/** A plucked row: its swing in points, its two partials' rates (radians a second, under three swings a second) and how
 * fast it dies away (it is mostly still after three seconds). */
const PLUCK = 4.5
const NOTE = 2 * PI * 2.2
const DECAY = 1.8

// The cloth's rows as guitar strings. A press holds the rows under it pulled (the picture bends them) and letting go
// plucks them. A held press dragged up or down plucks every row it crosses. Each bin keeps how hard it was plucked (red), when (green) and where along its width (blue), so the note
// rings on after the pointer has gone; the picture works out the swing from those. A row rings again only once its last
// pluck is a tenth of a second old, so a held pointer resting on it does not mute it.
const plucks: Buffer = buffer({ size: [1, 128], float: 32 }, p => {
  const last = plucks.at(p.cell)
  const down = 1 - p.uv.y
  let next = last
  for (const q of pointers) {
    const at = 1 - q.where.y
    const was = 1 - q.where.w
    const onCloth = step(v.top, at) * step(at, v.fell) * (1 - q.over)
    const held = q.down * (1 - step(0.0001, q.gone))
    const letGo = q.down * step(0.0001, q.gone) * step(q.gone, min(dt, 0.05) + 0.001)
    const release = letGo * max(0, 1 - abs(down - at) / 0.012)
    const half = 0.5 / 128
    const crossed = held * step(0.0005, abs(at - was)) * step(min(at, was) - half, down) * step(down, max(at, was) + half)
    const hit = onCloth * max(release, crossed * 0.8) * step(0.1, time - last.g)
    next = vec4(mix(next, vec4(hit, time, q.where.x, 1), step(0.01, hit)))
  }
  return next
})

// The warp as strings: one spring per column, its sideways give in red and its speed in green. It reads itself, so a
// plucked thread keeps swinging after the pointer has gone. Letting go of a press plucks the threads beside it, and a
// held press dragged sideways plucks every thread it crosses, in the way it moves.
const strings: Buffer = buffer({ size: [256, 1], float: 16, filter: 'linear' }, p => {
  const last = strings.at(p.cell)
  const step1 = min(dt, 0.05)
  let force = 0
  for (const q of pointers) {
    const at = 1 - q.where.y
    const onWarp = max(step(v.fell, at) * step(at, WARP_END), step(v.top - WARP_UP, at) * step(at, v.top)) * (1 - q.over)
    const dx = p.uv.x - q.where.x
    const near = max(0, 1 - abs(dx) / 0.03)
    const move = q.where.x - q.where.z
    const drag = move / max(step1, 0.001)
    const held = q.down * (1 - step(0.0001, q.gone))
    const letGo = q.down * step(0.0001, q.gone) * step(q.gone, step1 + 0.001)
    const pluck = letGo * max(0, 1 - abs(dx) / 0.06) * sign(dx)
    const half = 0.5 / 256
    const crossed = held * step(min(q.where.x, q.where.z) - half, p.uv.x) * step(p.uv.x, max(q.where.x, q.where.z) + half) * sign(move)
    force = force + onWarp * (near * near * clamp(drag, -3, 3) * 2.5 + pluck * 40 + crossed * 60)
  }
  // About 2.3 swings a second, under three, losing most of its swing in a second and a half.
  const speed = last.g + (force - 210 * last.r - 3.2 * last.g) * step1
  return vec4(clamp(last.r + speed * step1, -0.012, 0.012), clamp(speed, -3, 3), 0, 1)
})

// The message box as last seen: its left edge in red and its right in green. Desktop 6.28899 reports the box only once
// it finds it styled as filled (the backdrop host's `[data-code-composer-column] .bg-surface-3`), which after a restart
// waits for the first message sent, and until then `composer` is all zeros. The box seen last holds meanwhile.
const box: Buffer = buffer({ size: [1, 1], float: 32 }, p => {
  const last = box.at(p.cell)
  const seen = step(0.01, composer.z - composer.x)
  return vec4(mix(last.r, composer.x, seen), mix(last.g, composer.z, seen), 0, 1)
})

const view = picture(p => {
  // The cloth is measured from the top; the shader's y points up.
  const down = 1 - p.uv.y
  const moving = 1 - still
  const inCloth = step(v.top, down) * step(down, v.fell)

  // The hanging warp: pinned at the fell, free at its foot; it sways, and swings as its strings were pulled. Above the
  // cloth it runs up from the cloth's edge, pinned there and freer toward where it fades.
  const hang = max(clamp((down - v.fell) / 0.3, 0, 1), clamp((v.top - down) / WARP_UP, 0, 1) * 0.5)
  const give = strings.sample(vec2(p.uv.x, 0.5)).r
  const sway = hang * (0.0022 * sin(time * 0.6 - down * 5) + give)
  const stir = inCloth * 0.0006 * sin(time * 0.9 + p.uv.x * 5)

  // The cloth frames the conversation: it is woven in two widths, one each side of the column the message box shows,
  // each in its own even color right to its edge, so no figure lies behind the words. A message box wider than most of
  // the window (a phone) or missing leaves the cloth whole. The conversation's glass runs about 15 points wider than
  // the message box on each side (read off Desktop screenshots), and each width of cloth runs right up to it, so the
  // frame looks woven into the loom; ending it sooner left bare warp, like a frayed edge. The message box follows the
  // conversation's width setting and the sidebar, and the frame follows it. Every part of the loom knows the frame:
  // the rows ring between the window's edge and the frame, the warp stops at it, and the weft and shuttle skip the
  // column, as on two looms side by side.
  // With no box seen yet the frame takes the usual column, 512 points wide and centred (read off a Desktop screenshot:
  // 767 pixels at a scale of 1.5), which a narrow window still leaves whole.
  const margin = 14 / size.x
  const kept = box.sample(vec2(0.5, 0.5))
  const hasBox = step(0.01, kept.g - kept.r)
  const half = 256 / size.x
  const boxL = mix(0.5 - half, kept.r, hasBox)
  const boxR = mix(0.5 + half, kept.g, hasBox)
  const cl = boxL - margin
  const cr = boxR + margin
  const framed = step(0.1, boxR - boxL) * step(boxR - boxL, 0.8)
  const inside = framed * step(cl, p.uv.x) * step(p.uv.x, cr)
  const onCloth = inCloth * (1 - inside)
  const isRight = step(0.5 * (cl + cr), p.uv.x)
  // How far this pixel lies out from the frame's edge, in points; negative inside the column.
  const into = mix(cl - p.uv.x, p.uv.x - cr, isRight) * size.x
  // Where along its own width a point lies, 0 at the window's edge or the frame and 1 at the other: a row is pinned at
  // both ends of its width, never across the column.
  const leftW = max(cl, 0.01)
  const rightW = max(1 - cr, 0.01)
  const acrossOf = (x: number): number => mix(x, mix(x / leftW, (x - cr) / rightW, step(0.5 * (cl + cr), x)), framed)

  // A plucked row rings like a string pinned at both ends of its width: the fundamental and its octave, each shaped
  // by where it was plucked, dying away.
  const pl = plucks.sample(vec2(0.5, p.uv.y))
  const since = max(0, time - pl.g)
  const ring = pl.r * exp(-since * DECAY) * inCloth * moving
  const x0 = clamp(acrossOf(pl.b), 0, 1)
  const ux = clamp(acrossOf(p.uv.x), 0, 1)
  const shape = sin(PI * x0) * sin(PI * ux) * cos(NOTE * since) + 0.3 * sin(2 * PI * x0) * sin(2 * PI * ux) * cos(2 * NOTE * since)
  // Held to a few points, so the picture's read stays near its pixel.
  const swing = clamp((clamp(ring, 0, 1) * PLUCK * shape) / size.y, -0.008, 0.008)

  // A held press pulls the rows under it into a bend, pinned at both ends of its width, ready to ring when it lets go.
  let bend = 0
  for (const q of pointers) {
    const held = q.down * (1 - step(0.0001, q.gone)) * (1 - q.over)
    const pressAt = 1 - q.where.y
    const px = clamp(acrossOf(q.where.x), 0.01, 0.99)
    const sameWidth = 1 - framed * abs(step(0.5 * (cl + cr), q.where.x) - isRight)
    const tent = min(ux / px, (1 - ux) / (1 - px)) * sameWidth
    bend = bend + held * step(v.top, pressAt) * step(pressAt, v.fell) * max(0, 1 - abs(down - pressAt) / 0.012) * tent
  }
  const pull = (clamp(bend, 0, 1) * 3 * inCloth) / size.y

  const at = vec2(p.uv.x - sway, p.uv.y + stir + swing + pull)
  const sampled = scene.sample(clamp(mix(p.uv, at, moving), vec2(0), vec2(1)))
  // This turn's rows, which the Svg draws already woven between the fell and `end`, are not woven yet: hide them under
  // the bare warp just past them, so they show only as the loose threads below.
  const spun = step(v.fell, down) * step(down, v.end) * step(0.0005, v.end - v.fell)
  const bareWarp = scene.sample(vec2(clamp(mix(p.uv.x, at.x, moving), 0, 1), clamp(1 - (v.end + 0.012), 0, 1)))
  const drawn = vec4(mix(sampled.rgb, bareWarp.rgb, spun), 1)
  // Inside the column, top to foot: the window's plain ground, read above where the upper warp fades, so no warp shows
  // through the light glass behind the words.
  const plainGround = scene.sample(vec2(p.uv.x, 0.985))
  // The woven border: a band 10 points wide at the edge of each width, bound in the cloth's own colors as a checker of
  // stitches, each 3 points across and a thread tall, every other one a shade darker, between two dark lines. It is
  // even across its width, so the cloth never pales toward the glass.
  const band = 10
  const onBorder = inCloth * framed * step(0, into) * step(into, band)
  const stitch = mod(floor(into / 3) + floor(down / v.row), 2)
  const rim = 1 - step(1.5, into) * step(into, band - 1.5)
  const border = mix(mix(1, 0.62, stitch), 0.38, rim)
  // The bare warp simply stops at the frame: a darker cord there read as a hard black line down the window.
  const base = vec4(mix(drawn.rgb, plainGround.rgb, inside) * mix(1, border, onBorder), 1)

  // Fibre: each thread's yarn is a little uneven along its length, in short slubs that follow the weft.
  const strand = floor(p.point.y / 1.7)
  const along = p.point.x / 9 + fract(sin(strand * 12.9898) * 43758.55) * 40
  const knot = floor(along)
  const grain = mix(fract(sin(knot * 78.233 + strand * 12.9898) * 43758.55), fract(sin((knot + 1) * 78.233 + strand * 12.9898) * 43758.55), smoothstep(0, 1, fract(along)))
  const fibre = 1 + (grain - 0.5) * 0.09 * onCloth

  // A soft light crosses the woven cloth about every 18 seconds, a few percent at its brightest.
  const crest = smoothstep(0.75, 1, sin(p.uv.x * 3 - time * 0.35 + down * 2))
  const sheen = onCloth * moving * 0.04 * crest * crest

  // The loose weft: thread k of this turn lies at `centre`, and has run `reach` of the way across.
  // Every thread keeps a whole row's thickness, so its figure reads as the row it will become: squeezing a long turn
  // into a narrow skein cut its figures into dashes. A long turn lies a little closer, never thinner, and the beat
  // packs them to the cloth's own pitch.
  const spacing = v.row * mix(mix(1.6, 1.1, clamp((v.loose - 8) / 8, 0, 1)), 1, v.beat)
  const width = v.row
  const below = down - v.fell
  const k = floor(below / spacing)
  const centre = v.fell + (k + 0.5) * spacing
  const reach = clamp(v.loose - k, 0, 1)
  const wave = moving * (1 - v.beat) * 0.0016 * sin(p.uv.x * 23 + k * 1.7 + time * 2.2)
  const d = abs(down - centre - wave)
  // The column takes no weft: a thread runs across the left width, passes behind the column and runs on across the
  // right one, so how far it has run is counted over the two widths alone.
  const outside = 1 - inside
  const woveWidth = mix(1, leftW + rightW, framed)
  const runAt = mix(p.uv.x, mix(p.uv.x, leftW + p.uv.x - cr, isRight) / woveWidth, framed)
  const line = (1 - smoothstep(width * 0.25, width * 0.45, d)) * step(0, below) * step(runAt, reach) * outside

  // The shuttle: a lit head on the thread still running across, gone once it arrives or the reed beats. Framed, it
  // leaves the left width at the frame and comes out of the right one at the other.
  const run = fract(v.loose)
  const travelled = run * woveWidth
  const headX = mix(run, mix(travelled, cr + travelled - leftW, step(leftW, travelled)), framed)
  const head = vec2(headX * size.x, (1 - (v.fell + (floor(v.loose) + 0.5) * spacing)) * size.y)
  const glow = max(0, 1 - length(p.point - head) / 14)
  const shuttle = glow * glow * step(0.02, run) * step(run, 0.97) * (1 - v.beat) * 0.18 * outside

  // Its ink is the row it will become: thread k of this turn reads the dyes and figure the Svg draws for it, at its own
  // place under the fell, so it lands in the cloth as it looked while loose.
  const ink = scene.sample(vec2(p.uv.x, clamp(1 - (v.fell + (k + 0.5) * v.row), 0, 1))).rgb
  const alpha = line * (1 - 0.85 * v.beat) * 0.85
  const lit = sheen + shuttle * moving
  return vec4(min(mix(mix(base.rgb * fibre, ink, alpha), vec3(1), lit), vec3(1)), 1)
})

// Sixty frames a second, so a pluck answers the pointer in the next frame rather than up to two later.
export default shader({ fps: 60, passes: [strings, plucks, box, view] })
