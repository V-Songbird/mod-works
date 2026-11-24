// pet-pane's state contract: the values its band reads, kept by the host for the session.

/** What the session is doing, as the pet reads it from event names alone. */
export type PetActivity = {
  /** A main-loop turn is running. */
  isTurning: boolean
  /** Tool calls running now, in any loop. */
  tools: number
  /** The ids of subagents whose turn is running now. */
  agents: string[]
  /** A compaction is running. */
  isCompacting: boolean
}

/** A one-off animation playing over the pet's steady state; `key` tells two plays of one animation apart. */
export type PetOnce = { anim: 'spawn' | 'done' | 'shake' | 'pet'; key: number } | null

declare module 'claude-code' {
  interface PluginState {
    'pet-pane': {
      activity: PetActivity
      once: PetOnce
      /** Where the pointer is over the pet, -1 (left) to 1 (right), or null when it is elsewhere. */
      look: number | null
      isMenuOpen: boolean
      /** Times the person petted it, mirrored from `$.store` for drawing. */
      pets: number
      /** The interface language, read once at session start. */
      lang: 'en' | 'es'
    }
  }
}
