// The loom's sound: numbers the desktop app synthesizes, never a file. Quiet and sparse, meant to sit under hours of
// work. Every pitch is from one D major pentatonic scale, so nothing rings like a system chime. The room starts as a
// low hush and gains a layer as the cloth grows: at the third woven turn a held fifth, at the eighth a sparse pluck.
import type { ThemeSound } from 'claude-code'

/** How full the room is, from the turns woven so far: 0, 1 or 2. */
export function tierOf(turns: number): 0 | 1 | 2 {
  return turns >= 8 ? 2 : turns >= 3 ? 1 : 0
}

const HUSH = { wave: 'brown', drone: true, gain: 0.14, filter: { type: 'lowpass', hz: 420 } } as const
const FIFTH = { wave: 'sine', notes: ['D2', 'A2'], drone: true, gain: 0.05, tremolo: { hz: 0.12, depth: 0.35 } } as const
const PLUCK = {
  wave: 'triangle',
  notes: ['D5', 'E5', 'F#5', 'A5', 'B5'],
  scatter: 0.06,
  gain: 0.045,
  attack: 0.004,
  release: 0.9,
  filter: { type: 'lowpass', hz: 2600 },
} as const

/** The theme's sound for a tier: the ambience above and the same six cues at every tier. */
export function soundFor(tier: 0 | 1 | 2): ThemeSound {
  const layers = tier === 2 ? [HUSH, FIFTH, PLUCK] : tier === 1 ? [HUSH, FIFTH] : [HUSH]
  return {
    ambience: { layers, reverb: 0.2 },
    cues: {
      // The shuttle passing: a breath of noise that brightens as it crosses.
      send: { layers: [{ wave: 'pink', gain: 0.18, attack: 0.02, release: 0.28, filter: { type: 'bandpass', hz: 700, to: 2200 } }] },
      // A tool call lays one thread: a small wooden tick, about as loud as the room.
      tool: {
        layers: [
          { wave: 'triangle', notes: ['A4'], gain: 0.07, attack: 0.002, release: 0.05, filter: { type: 'lowpass', hz: 1800 } },
          { wave: 'brown', gain: 0.08, attack: 0.002, release: 0.04 },
        ],
      },
      // The beat at the turn's end: the reed's soft thud, then the open chord of the scale.
      done: {
        layers: [
          { wave: 'brown', gain: 0.3, attack: 0.003, release: 0.25, filter: { type: 'lowpass', hz: 320 } },
          { wave: 'bell', notes: ['D4', 'A4', 'D5'], step: 0.09, gain: 0.1, release: 1.4 },
        ],
        reverb: 0.25,
      },
      // A compaction folds the cloth: a long low slide.
      compact: {
        layers: [
          { wave: 'brown', gain: 0.2, attack: 0.05, release: 1.4, filter: { type: 'lowpass', hz: 1200, to: 200 } },
          { wave: 'sine', notes: ['A3'], glide: -12, gain: 0.08, attack: 0.05, release: 1.2 },
        ],
      },
      // A question waits: two notes that fall, never a ring.
      ask: { layers: [{ wave: 'triangle', notes: ['A4', 'E4'], step: 0.14, glide: -1, gain: 0.12, release: 0.35 }] },
      // An error: a low, muted pair.
      error: { layers: [{ wave: 'triangle', notes: ['D3', 'B2'], step: 0.16, gain: 0.14, release: 0.4, filter: { type: 'lowpass', hz: 700 } }] },
      // No `click` cue: the app plays it on a click anywhere on the backdrop, and the mod cannot keep it to the cloth and
      // the threads, so a press is seen, not heard.
    },
  }
}
