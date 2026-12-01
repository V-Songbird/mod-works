/**
 * Where a member stands. `idle` is between turns (a teammate, a waiting subagent or a child session), never finished. `ended` is
 * over with no outcome the pane can read. `started` is a child session whose live state was never read.
 */
export type Status = 'running' | 'idle' | 'done' | 'failed' | 'stopped' | 'ended' | 'started'

/** A subagent or teammate (`agent`), a workflow's agent (`workflow`) or a child session (`session`). */
export type Member = {
  id: string
  kind: 'agent' | 'workflow' | 'session'
  name: string
  /** What started it: `main`, a run's id or another member's id. */
  parent: string
  status: Status
  /** Epoch milliseconds; 0 when the pane did not see the start, or the end: the time of a later read is not when it ended. */
  startedAt: number
  endedAt: number
  /** The agent type; '' for a session. */
  type: string
  /** The workflow phase, from the run's journal; '' elsewhere. */
  phase: string
  model: string
  tokens: number
  /** What SendMessage may call it besides its id. */
  addresses: string[]
  isTeammate: boolean
  /** The journal's structured result is already among the messages, so the next read of the journal does not repeat it. */
  hasResult: boolean
  /** Which one it was to join, from 0. It picks the member's color, so it stays when others leave or merge. */
  order: number
}

/** One workflow run. `dir` holds its `journal.jsonl`; `since` is when this start of it was seen, so an older end record does not count. */
export type Run = { id: string; name: string; dir: string; since: number; endedAt: number }

/** A brief, an answer or a SendMessage, between `main`, run ids and member ids. `isCut` when the stored text is only its start. */
export type Message = { id: number; from: string; to: string; text: string; isCut: boolean; at: number }

/** A turn's end seen before its agent was known; applied once the agent is added. */
export type End = { id: string; status: Status; answer: string; at: number }

/**
 * Everything the pane draws. `count` numbers the messages and `joined` the members; both keep counting when old ones are dropped.
 * `epoch` goes up, `since` moves and `gone` takes the known ids with each new conversation, so nothing from the one before comes back.
 */
export type Swarm = { members: Member[]; runs: Run[]; messages: Message[]; early: End[]; count: number; joined: number; epoch: number; since: number; gone: string[] }

export type Tab = 'overview' | 'messages' | 'agents' | 'graph'

/** Which sources could not be read the last time they were asked. */
export type Gaps = { agents: boolean; workflows: boolean; sessions: boolean }

declare module 'claude-code' {
  interface PluginState {
    'agents-pane': {
      swarm: Shaped<Swarm>
      /** Each agent's latest tool call, by agent id; apart from `swarm` since it changes with every call. */
      steps: Record<string, string>
      isOpen: boolean
      tab: Tab
      /** The member whose card is open in Agents. */
      picked: string | null
      /** The message shown whole. */
      opened: number | null
      /** The one group open in Overview, so its rows stay under Desktop's limit: a run's id, or `main` for this session's own. */
      group: string | null
      /** How many rows each list draws before "Show more"; back to the first page when the tab changes. */
      shown: number
      /** The search applied, and the text typed before Enter, so a redraw keeps it. */
      query: string
      draft: string
      /** The member whose messages are shown; '' for everyone. */
      who: string
      /** The id of the message the graph replays; null for the latest. */
      step: number | null
      /** When the replay last moved: its sender walks then, and not again at every redraw. */
      steppedAt: number
      isPlaying: boolean
      /** When the pane last read its sources; 0 before the first read. */
      readAt: number
      sessionsAt: number
      gaps: Gaps
    }
  }
}
