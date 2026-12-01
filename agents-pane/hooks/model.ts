import type { AgentInfo } from 'claude-code'

import type { End, Member, Message, Run, Status, Swarm } from '../types'
import { CREW_H, CREW_W, critter, MOTION } from './crew'
import type { Look } from './crew'

export const MAIN = 'main'
export const MAX_MEMBERS = 300
export const MAX_MESSAGES = 200
export const MAX_TEXT = 4_000
export const MAX_NODES = 40
/** How long a just-started agent or session may be missing from a list before that means it is gone. */
export const GRACE_MS = 15_000
export const SESSION_LIMIT = 50

export const EMPTY: Swarm = { members: [], runs: [], messages: [], early: [], count: 0, joined: 0, epoch: 0, since: 0, gone: [] }

/** A new conversation. The engine and the app still list what the one before started: those stay out by id, or by start time. */
export const cleared = (s: Swarm, at: number): Swarm => ({
  ...EMPTY, epoch: s.epoch + 1, since: at, gone: [...s.gone, ...s.runs.map(r => r.id), ...s.members.map(m => m.id)].slice(-2 * MAX_MEMBERS),
})

/** Text without what Text, Markdown and Svg refuse: control characters but tab and newline, and lone surrogate halves. */
export const clean = (s: string): string => s.replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f￾￿]|\p{Cs}/gu, '')
export const line = (s: string): string => clean(s).replace(/\s+/g, ' ').trim()
/** At most `n` characters, never half of one, ending in "…" when cut. */
export const clip = (s: string, n: number): string => {
  const c = Array.from(s)
  return c.length <= n ? s : `${c.slice(0, Math.max(0, n - 1)).join('').trimEnd()}…`
}

/** A name on one line, short enough that a pasted page in a title cannot fill the pane. */
const title = (s: string): string => clip(line(s), 100)

export const isLive =(x: Status): boolean => x === 'running' || x === 'idle' || x === 'started'

export const addMessage = (s: Swarm, from: string, to: string, text: string, at: number): Swarm => {
  const body = clean(text).trim()
  if (!body) return s
  const chars = Array.from(body)
  const message: Message = { id: s.count + 1, from, to, text: chars.slice(0, MAX_TEXT).join(''), isCut: chars.length > MAX_TEXT, at }
  return { ...s, count: s.count + 1, messages: [...s.messages, message].slice(-MAX_MESSAGES) }
}

const patch = (s: Swarm, id: string, fn: (m: Member) => Member): Swarm => ({ ...s, members: s.members.map(m => (m.id === id ? fn(m) : m)) })

/** A member in `status`, its end time kept, set or cleared to match. */
const withStatus = (m: Member, status: Status, at: number): Member => ({ ...m, status, endedAt: isLive(status) ? 0 : m.endedAt || at })

const applyEnd = (s: Swarm, m: Member, end: End): Swarm =>
  addMessage(patch(s, m.id, x => withStatus(x, x.isTeammate && end.status === 'done' ? 'idle' : end.status, end.at)), m.id, m.parent, end.answer, end.at)

export const member = (m: Pick<Member, 'id' | 'kind' | 'name'> & Partial<Member>): Member => ({
  parent: MAIN, status: 'running', startedAt: 0, endedAt: 0, type: '', phase: '', model: '', tokens: 0, addresses: [], isTeammate: false, hasResult: false, order: 0, ...m,
  name: title(m.name) || m.id,
})

/** Adds a member, with any end seen before it. Past the cap the oldest finished one goes; with none finished, the new one stays out. */
const place = (s: Swarm, m: Member): Swarm => {
  let members = s.members
  if (members.length >= MAX_MEMBERS) {
    const i = members.findIndex(x => !isLive(x.status))
    if (i < 0) return s
    members = members.filter((_, j) => j !== i)
  }
  const ends = s.early.filter(x => x.id === m.id)
  return ends.reduce((t, x) => applyEnd(t, m, x), { ...s, joined: s.joined + 1, members: [...members, { ...m, order: s.joined }], early: s.early.filter(x => x.id !== m.id) })
}

/** An agent or session that started, and its brief. One already known keeps its status: `turn.start` and `turn.complete` set that. */
export const started = (s: Swarm, m: Member, brief: string, at: number): Swarm => {
  if (s.gone.includes(m.id) || s.gone.includes(m.parent)) return s
  if (s.members.some(x => x.id === m.id)) {
    const known = ({ status, endedAt, phase, tokens, hasResult, order, startedAt }: Member): Member => ({ ...m, status, endedAt, phase, tokens, hasResult, order, startedAt: startedAt || m.startedAt })
    return addMessage(patch(s, m.id, known), m.parent, m.id, brief, at)
  }
  // The brief comes first, so an answer that already arrived is numbered after it.
  return place(addMessage(s, m.parent, m.id, brief, at), m)
}

export const resumed = (s: Swarm, id: string): Swarm =>
  s.members.some(m => m.id === id && m.status !== 'running') ? patch(s, id, m => withStatus(m, 'running', 0)) : s

/** A turn's end. Ends of unknown agents wait in `early`; the engine's own forks are never added, so only the newest 20 are kept. */
export const ended = (s: Swarm, end: End): Swarm => {
  const m = s.members.find(x => x.id === end.id)
  return m ? applyEnd(s, m, end) : { ...s, early: [...s.early, { ...end, answer: Array.from(clean(end.answer)).slice(0, MAX_TEXT + 1).join('') }].slice(-20) }
}

/** Adds a run or fills in its name and folder. `isStart` is an agent starting in it, which reopens a run that had ended. */
export const addRun = (s: Swarm, run: Pick<Run, 'id' | 'name' | 'dir'>, at: number, isStart: boolean): Swarm => {
  if (s.gone.includes(run.id)) return s
  const old = s.runs.find(r => r.id === run.id)
  if (!old) return { ...s, runs: [...s.runs, { ...run, since: at, endedAt: 0 }] }
  const reopened = isStart && old.endedAt ? { since: at, endedAt: 0 } : {}
  return { ...s, runs: s.runs.map(r => (r === old ? { ...r, name: run.name || r.name, dir: run.dir || r.dir, ...reopened } : r)) }
}

/** A known run about to be resumed: from here on, the end record its last start left does not count. */
export const restarted = (s: Swarm, id: string, at: number): Swarm => ({ ...s, runs: s.runs.map(r => (r.id === id ? { ...r, since: at, endedAt: 0 } : r)) })

const STATUS: Record<AgentInfo['status'], Status> = {
  pending: 'running', running: 'running', waiting: 'idle', idle: 'idle', completed: 'done', failed: 'failed', killed: 'stopped',
}

/** What `$.agent.list()` says of subagents and teammates. One it no longer lists ended, with an outcome nobody told the pane. */
export const listed = (s: Swarm, list: AgentInfo[], at: number): Swarm => {
  let out = s
  for (const a of list) {
    if (a.startTime < s.since || s.gone.includes(a.id)) continue
    const status = STATUS[a.status]
    const seen = {
      name: title(a.name || a.description) || a.type,
      parent: a.parentId ?? MAIN,
      type: a.type,
      model: a.model ?? '',
      tokens: a.tokenCount,
      startedAt: a.startTime,
      isTeammate: a.kind === 'in_process_teammate',
      addresses: [a.name, a.teammateId].filter((x): x is string => !!x),
    }
    out = out.members.some(m => m.id === a.id)
      ? patch(out, a.id, m => ({ ...m, ...seen }))
      : place(out, member({ id: a.id, kind: 'agent', status, ...seen }))
    // The list is newer than an end that `place` applied.
    out = patch(out, a.id, m => withStatus(m, status, 0))
  }
  const ids = new Set(list.map(a => a.id))
  return {
    ...out,
    members: out.members.map(m => (m.kind === 'agent' && isLive(m.status) && !ids.has(m.id) && at - m.startedAt > GRACE_MS ? withStatus(m, 'ended', 0) : m)),
  }
}

/** `data` is a structured result as JSON; '' for a text one, which the agent's own last turn already gave. */
type Attempt = { ids: string[]; label: string; phase: string; hasResult: boolean; data: string }

/**
 * A run's `journal.jsonl`: one `started` line per attempt and one `result` line per finished call, joined by `key`. The layout is
 * undocumented, so a line that does not fit is skipped, the half-written last one included.
 */
export const parseJournal = (text: string): Attempt[] => {
  const calls = new Map<string, Attempt>()
  for (const raw of text.split('\n')) {
    let o: Record<string, unknown>
    try {
      o = JSON.parse(raw)
    } catch {
      continue
    }
    if (typeof o?.key !== 'string' || typeof o.agentId !== 'string') continue
    const old = calls.get(o.key)
    if (o.type === 'started') {
      const text = (v: unknown) => (typeof v === 'string' ? title(v) : '')
      calls.set(o.key, { ids: [...(old?.ids ?? []), o.agentId], label: text(o.label), phase: text(o.phase), hasResult: false, data: '' })
    } else if (o.type === 'result' && old) {
      const isData = typeof o.result === 'object' && o.result !== null
      calls.set(o.key, { ...old, hasResult: true, data: isData ? JSON.stringify(o.result, null, 2) : '' })
    }
  }
  return [...calls.values()]
}

/** Gives `from`'s row and messages to `to`; when `to` has a row of its own, that one stays and `from`'s goes. */
const rename = (s: Swarm, from: string, to: string): Swarm => {
  const swap = (id: string) => (id === from ? to : id)
  const rows = s.members.some(m => m.id === to) ? s.members.filter(m => m.id !== from) : s.members
  return {
    ...s,
    members: rows.map(m => ({ ...m, id: swap(m.id), parent: swap(m.parent) })),
    messages: s.messages.map(m => ({ ...m, from: swap(m.from), to: swap(m.to) })),
  }
}

/**
 * A run's agents as its journal names them. A stalled agent's retry has a new id and no `agent.spawn`: it takes over the first
 * attempt's row. A call that runs again after a resume does have one, so both rows can be here and only the newest stays.
 * `except` is an agent whose brief is about to be added, so that nothing of its own comes before it.
 */
export const journaled = (s: Swarm, run: string, text: string, at: number, except = ''): Swarm => {
  if (!s.runs.some(r => r.id === run)) return s
  let out = s
  for (const call of parseJournal(text)) {
    if (call.ids.includes(except)) continue
    const id = call.ids.at(-1)!
    if (out.members.some(m => m.id === id)) for (const x of call.ids) if (x !== id && out.members.some(m => m.id === x)) out = rename(out, x, id)
    const old = out.members.find(m => m.id === id) ?? out.members.findLast(m => call.ids.includes(m.id))
    if (!old) {
      // Never drops another row: a full list would otherwise swap the same rows at every read.
      if (out.members.length >= MAX_MEMBERS) continue
      out = place(out, member({ id, kind: 'workflow', name: call.label, parent: run, status: call.hasResult ? 'done' : 'running' }))
    } else if (old.id !== id) {
      out = patch(rename(out, old.id, id), id, m => ({ ...withStatus(m, 'running', 0), hasResult: false }))
      // The retry may have ended before this read: that end waited under its own id.
      const m = out.members.find(x => x.id === id)!
      out = out.early.filter(x => x.id === id).reduce((t, x) => applyEnd(t, m, x), { ...out, early: out.early.filter(x => x.id !== id) })
    }
    out = patch(out, id, m => ({ ...(call.hasResult && m.status !== 'done' ? withStatus(m, 'done', 0) : m), name: call.label || m.name, phase: call.phase }))
    // An agent that ends on its result tool says nothing in its last turn: without this it would have no answer.
    if (call.data && !out.members.find(m => m.id === id)?.hasResult) out = patch(addMessage(out, id, run, call.data, at), id, m => ({ ...m, hasResult: true }))
  }
  return out
}

/**
 * A run's end, at the time its record was written; a record older than the run's latest start is left out. What still shows as
 * running in it was stopped with it when it was killed; else its outcome is unknown.
 */
export const runEnded = (s: Swarm, id: string, status: string, at: number): Swarm =>
  !s.runs.some(r => r.id === id && at >= r.since) ? s : {
    ...s,
    runs: s.runs.map(r => (r.id === id ? { ...r, endedAt: at } : r)),
    members: s.members.map(m => (m.kind === 'workflow' && m.parent === id && isLive(m.status) ? withStatus(m, status === 'killed' ? 'stopped' : 'ended', at) : m)),
  }

/** The rows of the desktop app's `list_sessions`; it answers a sentence when there are none. Throws on anything else. */
export const parseSessions = (text: string): Record<string, unknown>[] => {
  if (/^No (other )?sessions found/.test(text.trim())) return []
  const rows: unknown = JSON.parse(text)
  if (!Array.isArray(rows)) throw new Error('not a list of sessions')
  return rows.filter((r): r is Record<string, unknown> => typeof r === 'object' && r !== null && typeof r.sessionId === 'string')
}

/**
 * The sessions started from `self`, directly or through one another; the family's parent and siblings are left out. A session
 * between turns is idle, not done. One gone from a whole list was archived or deleted.
 */
export const sessionsRead = (s: Swarm, rows: Record<string, unknown>[], self: string, at: number): Swarm => {
  const family = new Set([self])
  for (let size = 0; size !== family.size; ) {
    size = family.size
    for (const r of rows) if (family.has(String(r.startedBy)) && r.sessionId !== self) family.add(String(r.sessionId))
  }
  let out = s
  for (const r of rows) {
    const id = String(r.sessionId)
    if (id === self || !family.has(id) || s.gone.includes(id)) continue
    const status: Status = r.isRunning === true ? 'running' : 'idle'
    const old = out.members.find(m => m.id === id)
    const name = typeof r.title === 'string' ? title(r.title) : ''
    // The session that a subagent started is the app's child of this whole session: keep the closer parent.
    const parent = r.startedBy === self ? (old?.parent ?? MAIN) : String(r.startedBy)
    const addresses = typeof r.name === 'string' ? [r.name] : []
    out = old
      ? patch(out, id, m => ({ ...withStatus(m, status, at), name: name || m.name, parent, addresses }))
      : place(out, member({ id, kind: 'session', name: name || id, parent, status, addresses }))
  }
  if (rows.length >= SESSION_LIMIT) return out
  const ids = new Set(rows.map(r => r.sessionId))
  return {
    ...out,
    members: out.members.map(m => (m.kind === 'session' && isLive(m.status) && !ids.has(m.id) && at - m.startedAt > GRACE_MS ? withStatus(m, 'ended', at) : m)),
  }
}

/** The session a start or hand-off result says it started; null for a proposal, an offer or a refusal, which start nothing. */
export const startedSession = (text: string): { id: string; title: string } | null => {
  const m = /^Started session "(.*)" \(session_id: (local_[\w-]+)/.exec(text.trim())
  return m ? { id: m[2]!, title: line(m[1]!) } : null
}

/** Who a SendMessage address names: an id, an agent's or session's name, or the address itself when nobody here has it. */
export const addressee = (s: Swarm, to: string): string =>
  to === MAIN || to === 'team-lead' ? MAIN : (s.members.find(m => m.id === to) ?? s.members.findLast(m => m.addresses.includes(to)))?.id ?? line(to)

/** One tool call as a step: the tool, then what it works on. */
export const stepOf = (tool: string, input: Record<string, unknown>): string => {
  const text = (k: string) => (typeof input[k] === 'string' ? line(input[k] as string) : '')
  const what = text('description') || text('file_path').split(/[\\/]/).at(-1) || text('pattern') || text('query')
  const name = tool.startsWith('mcp__') ? tool.split('__').at(-1)! : tool
  return clip(what ? `${name} · ${what}` : name, 120)
}

/** Only work that can finish counts toward done of total: a session or a teammate rests between turns and never reports done. */
export const counts = (members: Member[]) => {
  const tasks = members.filter(m => m.kind !== 'session' && !m.isTeammate)
  const n = (x: Status) => tasks.filter(m => m.status === x).length
  return { total: tasks.length, done: n('done'), failed: n('failed'), running: members.filter(m => m.status === 'running').length }
}

export const phases = (s: Swarm, run: string): { name: string; done: number; total: number }[] => {
  const by = new Map<string, Member[]>()
  for (const m of s.members) if (m.parent === run && m.phase) by.set(m.phase, [...(by.get(m.phase) ?? []), m])
  return [...by].map(([name, list]) => ({ name, done: counts(list).done, total: list.length }))
}

export type Node = { id: string; parent: string; depth: number }

/** This session and what it started, parents first. A missing parent means this session; a loop of parents or a repeated id is left out. */
export const treeOf = (s: Swarm): { nodes: Node[]; hidden: number } => {
  const all = [...s.runs.map(r => ({ id: r.id, parent: MAIN })), ...s.members.map(m => ({ id: m.id, parent: m.parent }))]
  const ids = new Set(all.map(x => x.id))
  const kids = new Map<string, string[]>()
  for (const x of all) {
    const p = ids.has(x.parent) ? x.parent : MAIN
    kids.set(p, [...(kids.get(p) ?? []), x.id])
  }
  const nodes: Node[] = []
  const seen = new Set<string>()
  const visit = (id: string, parent: string, depth: number) => {
    if (seen.has(id)) return
    seen.add(id)
    nodes.push({ id, parent, depth })
    for (const k of kids.get(id) ?? []) visit(k, id, depth + 1)
  }
  visit(MAIN, '', 0)
  return { nodes: nodes.slice(0, MAX_NODES), hidden: Math.max(0, nodes.length - MAX_NODES) }
}

/** Who the replay has reached: both ends of every message so far, and what each was started by. */
export const reached = (nodes: Node[], messages: Message[]): Set<string> => {
  const out = new Set([MAIN])
  const parent = new Map(nodes.map(n => [n.id, n.parent]))
  for (const m of messages) for (const end of [m.from, m.to]) for (let id: string | undefined = end; id && !out.has(id); id = parent.get(id)) out.add(id)
  return out
}

const esc = (s: string) => clean(s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`)
const W = 148
const H = 34
const GAP_X = 30
const GAP_Y = 8
/** Pixels to each of a creature's own in the graph. */
const CRITTER = 1.8

/**
 * The graph: one column per depth, each parent beside the middle of its children. The message shown is the strong line, with a
 * dot at its receiver; with `isWalking` its sender walks it over, with the letter. `currentColor` is the app's ink, so all but the
 * creatures follows the theme.
 */
export const graphSvg = (
  nodes: Node[], label: (id: string) => string, look: (id: string) => Look, lit: Set<string>, now?: Pick<Message, 'from' | 'to'>, isWalking = false,
): { source: string; width: number; height: number } => {
  const at = new Map<string, { x: number; y: number }>()
  let row = 0
  for (const n of [...nodes].reverse()) {
    const ys = nodes.filter(k => k.parent === n.id).map(k => at.get(k.id)!.y)
    // Nodes are laid out last to first: every child is placed before its parent, and the rows are flipped below.
    const y = ys.length > 0 ? (Math.min(...ys) + Math.max(...ys)) / 2 : row++ * (H + GAP_Y)
    at.set(n.id, { x: n.depth * (W + GAP_X) + 1, y })
  }
  const last = (row - 1) * (H + GAP_Y)
  for (const [id, p] of at) at.set(id, { x: p.x, y: last - p.y + H / 2 + 1 })
  const width = (Math.max(...nodes.map(n => n.depth)) + 1) * (W + GAP_X) + 2
  const height = last + H + 2
  const path = (a: string, b: string): string => {
    const [p, q] = [at.get(a)!, at.get(b)!]
    // Between two nodes of one column the line goes around their right side.
    if (p.x === q.x) return `M${p.x + W} ${p.y}C${p.x + W + GAP_X - 4} ${p.y} ${q.x + W + GAP_X - 4} ${q.y} ${q.x + W} ${q.y}`
    const [from, to] = p.x < q.x ? [p.x + W, q.x] : [p.x, q.x + W]
    const mid = (from + to) / 2
    return p.y === q.y ? `M${from} ${p.y}H${to}` : `M${from} ${p.y}C${mid} ${p.y} ${mid} ${q.y} ${to} ${q.y}`
  }
  const edges = nodes.filter(n => n.parent).map(n => `<path d="${path(n.parent, n.id)}" stroke-opacity="${lit.has(n.id) ? '.3' : '.12'}"/>`)
  let hot = ''
  if (now && now.from !== now.to && at.has(now.from) && at.has(now.to)) {
    const [p, q] = [at.get(now.from)!, at.get(now.to)!]
    const end = p.x < q.x ? q.x : q.x + W
    const way = path(now.from, now.to)
    // Its own face without a status, so a replay claims nothing about how the sender was doing.
    const walker = `<g transform="translate(${(-CREW_W * CRITTER) / 2} ${-CREW_H * CRITTER}) scale(${CRITTER})">${critter({ ...look(now.from), status: null }, false)}</g>`
    const letter = '<path d="M-6 -2h12v8h-12zM-6 -2L0 3L6 -2"/>'
    hot = `<path d="${way}" stroke-width="2"/><circle cx="${end}" cy="${q.y}" r="3.5" fill="currentColor" stroke="none"/>`
      + (isWalking ? `<g class="go" style="offset-path:path('${way}')">${walker}${letter}</g>` : '')
  }
  const boxes = nodes.map(n => {
    const p = at.get(n.id)!
    const isHot = now?.from === n.id || now?.to === n.id
    return `<g opacity="${lit.has(n.id) ? 1 : 0.35}"><rect x="${p.x}" y="${p.y - H / 2}" width="${W}" height="${H}" rx="8" stroke-opacity="${isHot ? 1 : 0.3}"${isHot ? ' stroke-width="2"' : ''}/>`
      + `<g transform="translate(${p.x + 8} ${p.y - (CREW_H * CRITTER) / 2}) scale(${CRITTER})">${critter(look(n.id), true)}</g>`
      + `<text x="${p.x + 34}" y="${p.y + 4}" fill="currentColor" stroke="none">${esc(clip(label(n.id), 16))}</text></g>`
  })
  return {
    source: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" fill="none" stroke="currentColor" font-family="system-ui, sans-serif" font-size="12">${MOTION}${edges.join('')}${boxes.join('')}${hot}</svg>`,
    width,
    height,
  }
}
