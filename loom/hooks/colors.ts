// The app's own colors from the cloth's dyes, so the whole window wears the loom, not the backdrop alone. The grays of
// every surface are tinted with the cloth's ground, close together, as paper on paper; by lamplight they dim with it.
// The accent, and with it the code's keywords, is the cloth's most saturated dye. Danger, success and warning stay the
// app's own, so red still means danger.
import type { ThemeColors } from 'claude-code'

import { blend, dyesOf } from './cloth'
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
            'surface-0': blend('#f1ece2', light.k0, 0.16),
            'surface-1': blend('#f6f2ea', light.k0, 0.1),
            'surface-2': blend('#fbf8f2', light.k0, 0.06),
            'text-primary': blend('#1d1915', light.k0, 0.1),
            'text-secondary': blend('#3b342b', light.k0, 0.12),
            'text-muted': blend('#5c5346', light.k0, 0.12),
          },
        },
      },
      dark: {
        roles: { accent: vivid([dark.k1, dark.k2, dark.k3]), pro: vivid([dark.k2, dark.k3, dark.k1]) },
        gray: {
          anchors: {
            'surface-0': blend('#141317', dark.k0, 0.3),
            'surface-1': blend('#1a191d', dark.k0, 0.3),
            'surface-2': blend('#201f24', dark.k0, 0.28),
            'surface-3': blend('#26252a', dark.k0, 0.24),
            'text-primary': blend('#f2ede4', dark.k0, 0.06),
            'text-secondary': blend('#d2cabd', dark.k0, 0.08),
            'text-muted': blend('#aaa194', dark.k0, 0.1),
          },
        },
      },
    })
    return problems.some(p => p.startsWith("Desktop won't paint")) ? undefined : theme
  } catch {
    return undefined
  }
}
