/** The loom of one session: the woven rows (`|` after each turn), the turns folded by compaction, this turn's loose
 * threads, and whether the last turn's beat has packed them in (1) until the next thread is laid. */
export type Loom = { rows: string; folds: number; loose: string; beat: 0 | 1 }

/**
 * The person's choices, kept across sessions: the theme on or off, its motion, its sound, whether it tints the app's
 * colors, and a fixed seed or none.
 */
export type Prefs = { isOn: boolean; motion: boolean; sound: boolean; colors: boolean; seed: number | null }

declare module 'claude-code' {
  interface PluginState {
    loom: {
      loom: Shaped<Loom>
      prefs: Prefs
      /** The seed the cloth is drawn from: the person's, or one from the session id. */
      seed: number
      /** The interface language's code in the mod's STRINGS (`en`, `es`), read at session start and again when a desktop window attaches. */
      lang: string
      /** True where the session's surface is the terminal, which draws no backdrop. */
      isTerminal: boolean
      /** How many press notes have been pinned, so only the newest one's timer takes the note back. */
      notes: number
      /** 1 from the session's start until its first turn is woven in: the frame around the conversation opens slowly. */
      intro: 0 | 1
      /** How many of this turn's threads the shader's still holds, parted as loose: those laid before a window last attached. */
      held: number
    }
  }
}
