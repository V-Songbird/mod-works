/** One usage window: which one, how much is used (0 to 100), when it resets. */
export type Window = { kind: string; percentUsed: number; resetsAt?: string }

/** The prompt cache as the band last saw it: when the main thread last sent a request (clock milliseconds). */
export type CacheFacts = { lastAt: number }

/** The session's effort as the band knows it: the level (`null` until known) and the levels `/effort` takes. */
export type EffortFacts = { level: string | null; levels: string[] }

declare module 'claude-code' {
  interface PluginState {
    /** `autoCompact`: the band's switch, kept across sessions in the plugin's store. */
    'usage-ribbon': { windows: Window[]; cache: CacheFacts | null; autoCompact: boolean; effort: EffortFacts }
  }
}
