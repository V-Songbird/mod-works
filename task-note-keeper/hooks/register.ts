import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { Progress } from '../types'

const LIMIT = 15
const EDIT_TOOLS = new Set(['Write', 'Edit'])
const TASK_NOTE = /\/docs\/tasks\/[^/]+\.md$/

const START: Progress = { edits: 0, note: null, isNudged: false, isDue: false }
// Change the tag when Progress's fields change: it declines what an earlier version stored.
const progress = atom({ plugin: 'task-note-keeper', key: 'progress' } as const, START, { shape: 'progress-2' })

/** The progress after one successful edit of `path`: a task note write starts a new stretch. */
export const step = (p: Progress, path: string): Progress => {
  if (TASK_NOTE.test(path.replace(/\\/g, '/'))) return { ...START, note: path }
  const edits = p.edits + 1
  return edits >= LIMIT && !p.isNudged ? { ...p, edits, isNudged: true, isDue: true } : { ...p, edits }
}

export const reminder = (p: Progress): string =>
  `[task-note-keeper] ${p.edits} file edits since ${p.note === null ? 'the start of this session without a task note write' : `the task note ${p.note} was last written`}. ` +
  'If this work has a task note in docs/tasks/, update its checklist, changed files and next concrete action now, then continue.'

export const register: Register = on => {
  on('tool.call', async ($, e, next) => {
    const ran = await next(e)
    const path = 'file_path' in e && typeof e.file_path === 'string' ? e.file_path : undefined
    if (!EDIT_TOOLS.has(String(e.tool)) || path === undefined || ran.deny !== undefined || ran.isError === true) return ran
    // Only projects that keep task notes.
    if (await $.fs.exists(`${await $.session.root()}/docs/tasks`)) await update($, progress, p => step(p, path))
    return ran
  }).catch(($, e, next) => next(e)) // counting that fails never holds up the edit; next replays its result

  // Sent at the main loop's next request, never from inside a tool call, so it lands after the tool results.
  on('turn.step', async function* ($, e, next) {
    if (!e.agentId) {
      const p = await read($, progress)
      if (p.isDue) {
        await update($, progress, q => ({ ...q, isDue: false }))
        await $.session.append({ message: { type: 'user', content: [{ type: 'text', text: reminder(p) }] } })
      }
    }
    yield* next(e)
  })
}
