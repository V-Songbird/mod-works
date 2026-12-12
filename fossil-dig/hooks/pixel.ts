// The pixel engine: a canvas of logical pixels written as one path of horizontal runs per class, stepped outlines for
// shapes that follow a curve, and the text format of a hand-drawn sprite.

/** The scene's logical frame, in pixels: 4 screen pixels each in a window 1600 wide. */
export const FRAME = { w: 400, h: 250 } as const

/**
 * Pixels by class, each `<class>` or `<class>@<opacity>`, written as one `<path>` per class of runs one pixel high. A
 * pixel outside the canvas is dropped; a later pixel on the same spot replaces the earlier one.
 */
export class Canvas {
  private readonly px = new Map<number, string>()
  private readonly w: number
  private readonly h: number
  constructor(w: number = FRAME.w, h: number = FRAME.h) {
    this.w = w
    this.h = h
  }
  set(x: number, y: number, ink: string): void {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return
    this.px.set(y * this.w + x, ink)
  }
  /** Each class is drawn as `class="<prefix><class>"`, with its opacity as a `fill-opacity`. */
  svg(prefix: string): string {
    const by = new Map<string, number[]>()
    for (const [k, ink] of this.px) {
      const keys = by.get(ink)
      if (keys) keys.push(k)
      else by.set(ink, [k])
    }
    let out = ''
    for (const [ink, keys] of [...by].sort(([a], [b]) => (a < b ? -1 : 1))) {
      keys.sort((a, b) => a - b)
      let d = ''
      for (let i = 0; i < keys.length; ) {
        let j = i
        // A run stops at the end of a row, even where the next key follows on.
        while (j + 1 < keys.length && keys[j + 1] === keys[j]! + 1 && (keys[j + 1]! % this.w) !== 0) j++
        const n = j - i + 1
        d += `M${keys[i]! % this.w} ${Math.floor(keys[i]! / this.w)}h${n}v1h-${n}z`
        i = j + 1
      }
      const [cls, opacity] = ink.split('@')
      out += `<path class="${prefix}${cls}"${opacity ? ` fill-opacity="${opacity}"` : ''} d="${d}"/>`
    }
    return out
  }
}

/** The steps of a line along `f` from x `a` to `b`, after a point at (a, f(a)): one step wherever `f` changes. */
function stepsAlong(a: number, b: number, f: (x: number) => number): string {
  let d = ''
  for (let x = a + 1; x < b; x++) if (f(x) !== f(x - 1)) d += `H${x}V${f(x)}`
  return `${d}H${b}`
}

/** The area between two stepped lines over x `a` to `b` (each column from `top(x)` down to `bottom(x)`), as one path. */
export function band(a: number, b: number, top: (x: number) => number, bottom: (x: number) => number): string {
  let back = ''
  for (let x = b - 1; x > a; x--) if (bottom(x) !== bottom(x - 1)) back += `H${x}V${bottom(x - 1)}`
  return `M${a} ${top(a)}${stepsAlong(a, b, top)}V${bottom(b - 1)}${back}H${a}Z`
}

/**
 * A sprite's inks, by its letters: `o` outline, `h` lit bone, `m` bone, `s` shaded bone, `k` a hole where the pit floor
 * shows through; `.` is left empty.
 */
export const SPRITE_INKS = { o: 'bo', h: 'bh', m: 'bm', s: 'bs', k: 'bk' } as const

/** A hand-drawn sprite checked: rows of one width, of the sprite's letters only. Throws on anything else. */
export function spriteOf(rows: readonly string[]): readonly string[] {
  if (rows.length === 0 || rows[0]!.length === 0) throw new Error('a sprite needs at least one row and one column')
  const width = rows[0]!.length
  rows.forEach((row, y) => {
    if (row.length !== width) throw new Error(`sprite row ${y} is ${row.length} wide, not ${width}`)
    const bad = [...row].find(ch => ch !== '.' && !(ch in SPRITE_INKS))
    if (bad !== undefined) throw new Error(`sprite row ${y} has an unknown letter "${bad}"`)
  })
  return rows
}

/** Draws a checked sprite on a canvas with its top left at (x, y). */
export function paint(canvas: Canvas, sprite: readonly string[], x: number, y: number): void {
  sprite.forEach((row, dy) =>
    [...row].forEach((ch, dx) => {
      if (ch !== '.') canvas.set(x + dx, y + dy, SPRITE_INKS[ch as keyof typeof SPRITE_INKS])
    }),
  )
}

/** A fixed sequence, so the scene is the same string every time it is drawn. */
export function seq(seed: number): () => number {
  let x = seed
  return () => {
    x = (x * 1103515245 + 12345) % 2147483648
    return x / 2147483648
  }
}
