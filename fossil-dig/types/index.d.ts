/** How rare a fossil is: the rarer, the less often it is buried. */
export type Rarity = 'common' | 'rare' | 'epic' | 'legendary' | 'absurd'

/** How big a fossil is: the bigger, the more characters it takes to uncover. */
export type Size = 'small' | 'medium' | 'large' | 'colossal'

/**
 * The dig, kept across sessions: the fossil buried now, how many typed characters had uncovered it when the person
 * last typed, and when that was, from which the sand that has covered it again since is worked out.
 */
export type Dig = { fossil: string; uncovered: number; lastTypedAt: number }

/** The collection, kept across sessions: how many of each fossil have been found, by id, and when each was first found. */
export type Collection = Record<string, { count: number; firstFoundAt: number }>

/** What this session last read from the store: the dig and the collection. */
export type View = { dig: Dig; collection: Collection }

declare module 'claude-code' {
  interface PluginState {
    'fossil-dig': {
      /** The interface language's code in the mod's strings (`en`, `es`). */
      lang: string
      /** True where the session's surface is the terminal, which draws no backdrop. */
      isTerminal: boolean
      /** Whether the dune is shown, as the person last chose with `/fosiles on|off`. */
      isOn: boolean
      /** Characters typed in this session and not yet added to the stored dig. */
      pending: number
      /** The dig and the collection as last read from or written to the store. */
      view: Shaped<View>
      /** The backdrop's step (0 to 40) as last drawn, so typing redraws it only when the step moves. */
      step: number
      /** The fossil just uncovered, shown whole for a few seconds, or ''. */
      found: string
      /** How many finds this session has shown, so only the newest one's timer takes it back. */
      finds: number
    }
  }
}
