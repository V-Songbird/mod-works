// The app's own colors from the cloth's dyes, so the window wears the loom, not the backdrop alone. The grays of every
// surface take only a hint of the cloth's ground, close together, as paper on paper: a stronger tint turned a red
// cloth's whole app brown (owner, 2026-11-26). The accent, and with it the code's keywords, is the cloth's most
// saturated dye. Danger, success and warning stay the app's own, so red still means danger.
import type { ThemeColors } from 'claude-code'

import { blend, dyesOf, NIGHT, NIGHT_TINT } from './cloth'
import { makeColors } from './make-colors.js'

/** How saturated a dye is, 0 (a gray) to 1. */
const saturation = (h: string): number => {
  const c = [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255)
  const [hi, lo] = [Math.max(...c), Math.min(...c)]
  return hi === lo ? 0 : (hi - lo) / (1 - Math.abs(hi + lo - 1))
}

const vivid = (dyes: readonly string[]): string => [...dyes].sort((a, b) => saturation(b) - saturation(a))[0]!

/** The app's colors for a seed's cloth, or undefined where Desktop would refuse them and keep its own. */
export const colorsOf = (seed: number): ThemeColors | undefined => colorsFor(dyesOf(seed))

/** The app's colors for a cloth's dyes, or undefined where Desktop would refuse them. */
export function colorsFor({ light, dark }: ReturnType<typeof dyesOf>): ThemeColors | undefined {
  try {
    const { theme, problems } = makeColors({
      label: 'Loom',
      roles: { accent: vivid([light.k1, light.k2, light.k3]), pro: vivid([light.k2, light.k3, light.k1]) },
      light: {
        gray: {
          anchors: {
            'surface-0': blend('#f1ece2', light.k0, 0.06),
            'surface-1': blend('#f6f2ea', light.k0, 0.04),
            'surface-2': blend('#fbf8f2', light.k0, 0.02),
            'text-primary': blend('#1d1915', light.k0, 0.03),
            'text-secondary': blend('#3b342b', light.k0, 0.04),
            'text-muted': blend('#5c5346', light.k0, 0.04),
          },
        },
      },
      dark: {
        roles: { accent: vivid([dark.k1, dark.k2, dark.k3]), pro: vivid([dark.k2, dark.k3, dark.k1]) },
        gray: {
          anchors: {
            'surface-0': blend(NIGHT, dark.k0, NIGHT_TINT),
            'surface-1': blend('#1c1c1c', dark.k0, 0.07),
            'surface-2': blend('#222222', dark.k0, 0.06),
            'surface-3': blend('#282828', dark.k0, 0.05),
            'text-primary': blend('#f0eeea', dark.k0, 0.02),
            'text-secondary': blend('#d0ccc5', dark.k0, 0.03),
            'text-muted': blend('#a8a39b', dark.k0, 0.04),
          },
        },
      },
    })
    return problems.some(p => p.startsWith("Desktop won't paint")) ? undefined : theme
  } catch {
    return undefined
  }
}
