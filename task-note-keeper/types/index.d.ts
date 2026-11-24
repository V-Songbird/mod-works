/**
 * Edits since the task note was last written, the note's path once seen,
 * whether the reminder went out for this stretch, and whether it waits to be sent.
 */
export type Progress = { edits: number; note: string | null; isNudged: boolean; isDue: boolean }

declare module 'claude-code' {
  interface PluginState {
    'task-note-keeper': { progress: Shaped<Progress> }
  }
}
