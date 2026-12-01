import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Member, Message, Run, Status, Swarm, Tab } from '../types'
import { CREW_W, crewSvg, FACE } from './crew'
import type { Look } from './crew'
import {
  addMessage, addressee, addRun, cleared, clip, counts, EMPTY, ended, graphSvg, GRACE_MS, isLive, journaled, line, listed, MAIN, MAX_TEXT, member,
  parseSessions, phases, reached, restarted, resumed, runEnded, SESSION_LIMIT, sessionsRead, started, startedSession, stepOf, treeOf,
} from './model'
import { EN, languageOf, STRINGS } from './strings'
import type { Strings } from './strings'

const PANE = 'agents'
const PAGE = 10
// Desktop refuses a tree of 2,000 nodes: past this a list is searched, not paged.
const MAX_ROWS = 60
const CREW = 10
// A walk takes 1.4 s. Under the 6 s between reads, so a redraw much later does not send the same message again.
const WALK_MS = 4_000
const RUNNING_ROWS = 5
const TICK_MS = 1_500
const SYNC_MS = 6_000
const SESSIONS_MS = 15_000
const MESSAGE_PREVIEW = 220
const CARD_PREVIEW = 500

// Change the tag when Swarm's fields change: it declines what an earlier version stored.
const swarm = atom({ plugin: 'agents-pane', key: 'swarm' } as const, EMPTY, { shape: 'swarm-3' })
const steps = atom({ plugin: 'agents-pane', key: 'steps' } as const, {})
const isOpen = atom({ plugin: 'agents-pane', key: 'isOpen' } as const, false)
const tab = atom({ plugin: 'agents-pane', key: 'tab' } as const, 'overview')
const picked = atom({ plugin: 'agents-pane', key: 'picked' } as const, null)
const opened = atom({ plugin: 'agents-pane', key: 'opened' } as const, null)
const group = atom({ plugin: 'agents-pane', key: 'group' } as const, null)
const shown = atom({ plugin: 'agents-pane', key: 'shown' } as const, PAGE)
const query = atom({ plugin: 'agents-pane', key: 'query' } as const, '')
const draft = atom({ plugin: 'agents-pane', key: 'draft' } as const, '')
const who = atom({ plugin: 'agents-pane', key: 'who' } as const, '')
const step = atom({ plugin: 'agents-pane', key: 'step' } as const, null)
const steppedAt = atom({ plugin: 'agents-pane', key: 'steppedAt' } as const, 0)
const isPlaying = atom({ plugin: 'agents-pane', key: 'isPlaying' } as const, false)
const readAt = atom({ plugin: 'agents-pane', key: 'readAt' } as const, 0)
const sessionsAt = atom({ plugin: 'agents-pane', key: 'sessionsAt' } as const, 0)
const gaps = atom({ plugin: 'agents-pane', key: 'gaps' } as const, { agents: false, workflows: false, sessions: false })

/**
 * The pane's strings in Desktop's interface language, `locale` in its `config.json`, when the session draws on Desktop; a locale
 * with no catalog gets English. Elsewhere, or with no locale to read, the `language` setting decides, then English.
 */
async function stringsOf($: EngineInterface): Promise<Strings> {
  try {
    if (!(await $.session.surfaces()).includes('desktop')) throw new Error('not on Desktop')
    const appData = await $.env.get('APPDATA')
    const home = await $.env.get('HOME')
    const config = appData ? `${appData}/Claude/config.json` : home ? `${home}/Library/Application Support/Claude/config.json` : ''
    const locale: unknown = config && JSON.parse(String(await $.fs.read(config))).locale
    if (typeof locale === 'string' && locale.trim()) return STRINGS[languageOf(locale) ?? 'en'] ?? EN
  } catch {}
  try {
    return STRINGS[languageOf(await $.settings.read({ key: 'language' })) ?? 'en'] ?? EN
  } catch {
    return EN
  }
}

/** The conversation that work belongs to: taken before the work waits on anything. */
const epochOf = async ($: EngineInterface): Promise<number> => (await read($, swarm)).epoch

/** Changes the swarm, unless a new conversation began since `epoch` was taken: what an older one was waiting for is dropped. */
const change = async ($: EngineInterface, epoch: number, fn: (s: Swarm) => Swarm): Promise<void> => {
  await update($, swarm, s => (s.epoch === epoch ? fn(s) : s))
}

/** Where a run of this session keeps its journal; '' for an id that is not a run's or a session with no transcript. */
const runDir = async ($: EngineInterface, runId: string): Promise<string> => {
  if (!/^wf_[\w-]+$/.test(runId)) return ''
  const { transcriptPath } = await $.session.info()
  return transcriptPath ? `${transcriptPath.replace(/\.jsonl$/, '')}/subagents/workflows/${runId}` : ''
}

/**
 * Looks for a run's end record, written once when the run ends, and then reads its journal: a run that closes is not read again, so
 * its last read must hold every answer. `apply` is what they change, so that one write takes every run's; `isRead` is false when the
 * journal cannot be read.
 */
const readRun = async ($: EngineInterface, run: Run, at: number): Promise<{ isRead: boolean; apply: (s: Swarm) => Swarm }> => {
  const record = `${run.dir.replace(/[\\/]subagents[\\/]workflows[\\/][^\\/]+[\\/]?$/, '')}/workflows/${run.id}.json`
  const stat = await $.fs.stat(record).catch(() => null)
  const journal = await $.fs.read(`${run.dir}/journal.jsonl`).then(String, () => null)
  const isRead = journal !== null || at - run.since < GRACE_MS
  const named = (s: Swarm) => (journal === null ? s : journaled(s, run.id, journal, at))
  if (!stat || stat.mtimeMs < run.since) return { isRead, apply: named }
  // It stays open a little longer for the journal to be read again.
  if (journal === null && at - stat.mtimeMs < GRACE_MS) return { isRead, apply: named }
  // A record too large to read, or cut off, still says the run ended, only not how.
  const status = await $.fs.read(record).then(x => String(JSON.parse(String(x)).status)).catch(() => '')
  return { isRead, apply: s => runEnded(named(s), run.id, status, stat.mtimeMs) }
}

const callSessions = async ($: EngineInterface, name: 'get_session' | 'list_sessions', args: Record<string, unknown>): Promise<string> => {
  const r = await $.mcp.call('ccd_session_mgmt', name, args)
  const text = r.content.map(c => c.text ?? '').join('')
  if (r.isError) throw new Error(text)
  return text
}

/** Reads the sessions started from this one through the desktop app's own session tools, which only read here. */
const readSessions = async ($: EngineInterface, epoch: number, at: number): Promise<boolean> => {
  try {
    const id = String(JSON.parse(await callSessions($, 'get_session', { session_id: 'self' })).sessionId ?? '')
    if (!id) return false
    const rows = parseSessions(await callSessions($, 'list_sessions', { linked: true, limit: SESSION_LIMIT }))
    await change($, epoch, s => sessionsRead(s, rows, id, at))
    return true
  } catch {
    return false
  }
}

/** Reads every source again. One that fails leaves what it gave before, and the pane says so. */
const sync = async ($: EngineInterface, isForced = false): Promise<void> => {
  const at = await $.clock.now()
  const epoch = await epochOf($)
  const list = await $.agent.list().catch(() => null)
  const open = (await read($, swarm)).runs.filter(r => !r.endedAt && r.dir)
  const runs = await Promise.all(open.map(r => readRun($, r, at)))
  await change($, epoch, s => runs.reduce((t, r) => r.apply(t), list ? listed(s, list, at) : s))
  if ((await epochOf($)) !== epoch) return
  await update($, gaps, g => ({ ...g, agents: !list, workflows: runs.some(r => !r.isRead) }))
  await update($, readAt, last => Math.max(last, at))
  // Last and apart: the app's tools are the one source that can keep the pane waiting.
  const isDesktop = (await $.session.surfaces().catch(() => null))?.includes('desktop')
  if (!isDesktop || (!isForced && at - (await read($, sessionsAt)) < SESSIONS_MS)) return
  await update($, sessionsAt, () => at)
  const isRead = await readSessions($, epoch, at)
  if ((await epochOf($)) === epoch) await update($, gaps, g => ({ ...g, sessions: !isRead }))
}

/** Moves the replay one message on; past the last one it goes back to live. */
const advance = async ($: EngineInterface): Promise<void> => {
  const { messages } = await read($, swarm)
  const k = await read($, step)
  const next = messages[messages.findIndex(m => m.id === k) + 1]
  const at = await $.clock.now()
  await update($, steppedAt, () => at)
  if (next && next !== messages.at(-1)) await update($, step, () => next.id)
  else {
    await update($, step, () => null)
    await update($, isPlaying, () => false)
  }
}

const tick = async ($: EngineInterface): Promise<void> => {
  if (!(await read($, isOpen))) return
  if (await read($, isPlaying)) await advance($)
  if ((await $.clock.now()) - (await read($, readAt)) >= SYNC_MS) await sync($)
}

const open = async ($: EngineInterface): Promise<void> => {
  await $.ui.open({ id: PANE, title: (await stringsOf($)).title })
  await update($, isOpen, () => true)
  // Not awaited: the pane opens at once and fills in as each source answers.
  void sync($).catch(() => {})
}

const close = async ($: EngineInterface): Promise<void> => {
  await $.ui.close({ id: PANE })
  await update($, isOpen, () => false)
}

const go = async ($: EngineInterface, to: Tab): Promise<void> => {
  await update($, tab, () => to)
  await update($, shown, () => PAGE)
  await update($, query, () => '')
  await update($, draft, () => '')
  await update($, opened, () => null)
  await update($, isPlaying, () => false)
}

/** Opens a member's card, which lives in Agents alone, so a press anywhere leads to the same place. */
const show = async ($: EngineInterface, id: string): Promise<void> => {
  await go($, 'agents')
  await update($, picked, () => id)
}

/** A new conversation starts with nothing from the one before. */
const reset = async ($: EngineInterface): Promise<void> => {
  const at = await $.clock.now()
  await update($, swarm, s => cleared(s, at))
  await update($, steps, () => ({}))
  await update($, picked, () => null)
  await update($, group, () => null)
  await update($, who, () => '')
  await update($, step, () => null)
  await update($, steppedAt, () => 0)
  await update($, sessionsAt, () => 0)
  await update($, gaps, () => ({ agents: false, workflows: false, sessions: false }))
  await go($, 'overview')
}

const elapsed = (ms: number): string => {
  const s = Math.max(0, Math.floor(ms / 1_000))
  const two = (n: number) => String(n).padStart(2, '0')
  return s < 60 ? `${s}s` : s < 3_600 ? `${Math.floor(s / 60)}m ${two(s % 60)}s` : `${Math.floor(s / 3_600)}h ${two(Math.floor(s / 60) % 60)}m`
}
const clockTime = (at: number): string => new Date(at).toTimeString().slice(0, 5)

const MARK = {
  running: { glyph: '●', color: 'suggestion' },
  idle: { glyph: '○', color: 'subtle' },
  started: { glyph: '○', color: 'subtle' },
  done: { glyph: '✓', color: 'success' },
  failed: { glyph: '✕', color: 'error' },
  stopped: { glyph: '–', color: 'warning' },
  ended: { glyph: '–', color: 'subtle' },
} as const satisfies Record<Status, { glyph: string; color: string }>

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    // First, so a command name that another plugin holds does not stop the timer.
    $.clock.every(TICK_MS, () => void tick($).catch(() => {}))
    await $.command.register({ name: 'agents-pane', description: (await stringsOf($)).description })
    return next(e)
  })

  on('session.end', async ($, e, next) => {
    if (e.reason === 'clear' || e.reason === 'resume') await reset($)
    return next(e)
  })

  on('command.run', { command: 'agents-pane' }, async $ => {
    await open($)
    return {}
  })

  on('agent.spawn', async ($, e, next) => {
    const at = await $.clock.now()
    const epoch = await epochOf($)
    const r = await next(e)
    const id = r.agentId
    if (r.deny !== undefined || !id) return r
    // A resume has no new agent: only its message is new. `turn.start` says that it runs again.
    if (e.resume) {
      await change($, epoch, s => addMessage(s, e.parentAgentId ?? MAIN, id, e.prompt, at))
      return r
    }
    const run = e.workflow?.runId
    const dir = run ? await runDir($, run) : ''
    if (run) {
      await change($, epoch, s => addRun(s, { id: run, name: '', dir }, at, true))
    }
    const m = member({
      id,
      kind: run ? 'workflow' : 'agent',
      name: line(e.name || e.description) || e.subagentType,
      parent: run || e.parentAgentId || MAIN,
      startedAt: at,
      type: e.subagentType,
      model: r.model ?? '',
      addresses: [e.name, r.teammateId].filter((x): x is string => !!x),
      isTeammate: e.isTeammate === true,
    })
    if (!run || !dir) {
      await change($, epoch, s => started(s, m, e.prompt, at))
      return r
    }
    // The answers this agent may build on come before its brief. Not awaited: its start does not wait on the pane's read.
    void $.fs.read(`${dir}/journal.jsonl`).then(String, () => '')
      .then(journal => change($, epoch, s => started(journaled(s, run, journal, at, id), m, e.prompt, at)))
      .catch(() => {})
    return r
  })

  on('turn.start', async ($, e, next) => {
    const id = e.agentId
    // Not awaited: the agent's first request does not wait on the pane.
    if (id) void update($, swarm, s => resumed(s, id)).catch(() => {})
    return next(e)
  })

  on('turn.complete', async ($, e, next) => {
    const epoch = await epochOf($)
    const r = await next(e)
    const id = e.agentId
    if (!id) {
      // Not awaited: the turn's end does not wait on the pane's reads.
      void sync($).catch(() => {})
      return r
    }
    const at = await $.clock.now()
    const status: Status = e.isAborted || e.reason === 'aborted' ? 'stopped' : e.reason === 'answer' ? 'done' : 'failed'
    await change($, epoch, s => ended(s, { id, status, answer: e.answer, at }))
    return r
  })

  // Messages that leave this session's loops. `session.receive` would repeat the ones between them, and it does not say which
  // session a message from outside came from.
  on('session.send', async ($, e, next) => {
    const epoch = await epochOf($)
    const r = await next(e)
    if (r.isDelivered) {
      const at = await $.clock.now()
      await change($, epoch, s => addMessage(s, e.agentId ?? MAIN, addressee(s, e.to), e.text, at))
    }
    return r
  })

  on('tool.call', { tool: 'Workflow' }, async ($, e, next) => {
    const at = await $.clock.now()
    const epoch = await epochOf($)
    const { resumeFromRunId } = e as unknown as Record<string, unknown>
    if (typeof resumeFromRunId === 'string') await change($, epoch, s => restarted(s, resumeFromRunId, at))
    const r = await next(e)
    const run = r.result as { runId?: unknown; workflowName?: unknown; transcriptDir?: unknown } | undefined
    if (typeof run?.runId === 'string' && run.runId) {
      const id = run.runId
      const name = typeof run.workflowName === 'string' ? line(run.workflowName) : ''
      const dir = typeof run.transcriptDir === 'string' ? run.transcriptDir : await runDir($, id)
      await change($, epoch, s => addRun(s, { id, name, dir }, at, false))
    }
    return r
  })

  on('tool.call', { tool: /^mcp__ccd_session__(start_session|hand_off_to_session)$/ }, async ($, e, next) => {
    const epoch = await epochOf($)
    const r = await next(e)
    const it = r.deny === undefined && !r.isError ? startedSession(r.text ?? '') : null
    if (it) {
      const at = await $.clock.now()
      const input = e as unknown as Record<string, unknown>
      const brief = [input.prompt, input.remaining_plan].find(x => typeof x === 'string') ?? ''
      const m = member({ id: it.id, kind: 'session', name: it.title, parent: e.agentId ?? MAIN, status: 'started', startedAt: at })
      await change($, epoch, s => started(s, m, String(brief), at))
    }
    return r
  })

  on('tool.call', async ($, e, next) => {
    const id = e.agentId
    if (id) {
      const now = stepOf(e.tool, e as unknown as Record<string, unknown>)
      // Not awaited: the agent's tool does not wait on the pane.
      void update($, steps, all => Object.fromEntries([...Object.entries(all).filter(([k]) => k !== id), [id, now]].slice(-100))).catch(() => {})
    }
    return next(e)
  })

  on('ui.close', async ($, e, next) => {
    const r = await next(e)
    if (e.id === PANE) await update($, isOpen, () => false)
    return r
  }).catch(($, e, next) => next(e))

  on('ui.render', { component: 'SessionMode' }, async ($, e, next) => {
    const r = await next(e)
    const up = await read($, isOpen)
    const s = await read($, swarm)
    if (!up && s.members.length === 0 && s.runs.length === 0) return r
    const { Box, Button } = $.ui.resolve(e)
    const t = await stringsOf($)
    return (
      <Box flexDirection="row" gap={1}>
        {r}
        <Button key="agents-toggle" plain dimColor={!up} onPress={() => (up ? close($) : open($))}>{t.title}</Button>
      </Box>
    )
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const ui = $.ui.resolve(e)
    const { Box, Text, Button } = ui
    const t = await stringsOf($)
    const s = await read($, swarm)
    const isTerminal = e.surface === 'terminal'
    const cols = e.props.bodyColumns
    const sum = counts(s.members)
    const side = [t.running(sum.running), sum.failed > 0 && t.failed(sum.failed)].filter(Boolean).join(' · ')

    if (e.props.placement === 'widget') {
      return (
        <Box flexDirection="column">
          {sum.total > 0 && <Text weight="medium">{t.doneOf(sum.done, sum.total)}</Text>}
          <Text size="footnote" color="subtle" tabular>{side}</Text>
        </Box>
      )
    }

    const now = await $.clock.now()
    const at = await read($, tab)
    // Read only where it shows: every tool call of every agent writes it, and each write redraws its readers.
    const doing = at === 'overview' || at === 'agents' ? await read($, steps) : {}
    const n = await read($, shown)
    const q = await read($, query)
    const pick = await read($, picked)
    const isPicked = (m: Member) => m.id === pick

    const runName = (r: Run) => r.name || t.workflow
    const nameOf = (id: string): string => {
      if (id === MAIN) return t.main
      const run = s.runs.find(r => r.id === id)
      return run ? runName(run) : (s.members.find(m => m.id === id)?.name ?? id)
    }
    const kindOf = (m: Member) => (m.kind === 'workflow' ? nameOf(m.parent) : m.kind === 'session' ? t.session : m.type)
    // A session rests and works by turns, so its time says little; an idle agent's end is not known yet.
    const timeOf = (m: Member) => (m.kind === 'session' || !m.startedAt || (!m.endedAt && m.status !== 'running') ? '' : elapsed((m.endedAt || now) - m.startedAt))
    const fit = (text: string, room: number) => (isTerminal ? clip(text, Math.max(4, room)) : text)
    const hit = (...texts: string[]) => !q || texts.some(x => x.toLowerCase().includes(q.toLowerCase()))

    const lookOf = (id: string, hasStatus: boolean): Look => {
      const m = s.members.find(x => x.id === id)
      if (m) return { kind: m.kind, index: m.order, status: hasStatus ? m.status : null }
      return { kind: id === MAIN ? 'main' : s.runs.some(r => r.id === id) ? 'workflow' : 'agent', index: -1, status: null }
    }
    /** One of the crew, or several in a line. Those that move are drawn in a frame of their own, so only a few do. */
    const portrait = (key: string, looks: Look[], scale: number, alt: string, isMoving: boolean) => {
      if (isTerminal || !('Svg' in ui)) return false
      const drawing = crewSvg(looks, scale, isMoving)
      return (
        <Box key={`portrait-${key}`} flexShrink={0}>
          <ui.Svg source={drawing.source} alt={alt} width={drawing.width} height={drawing.height} isInteractive={isMoving} />
        </Box>
      )
    }

    const empty = (text: string) => (
      <Box key="empty" paddingLeft={1}>
        <Text color="subtle">{text}</Text>
      </Box>
    )
    const head = (key: string, title: string, side: string) => (
      <Box key={`head-${key}`} flexDirection="row" justifyContent="space-between" gap={1} marginTop="md">
        <Text size="footnote" weight="medium">{title}</Text>
        <Text size="footnote" color="subtle" tabular>{side}</Text>
      </Box>
    )
    const more = (total: number) =>
      total > n && (
        <Box key="more-row">
          {n < MAX_ROWS
            ? <Button key="more" plain dimColor hover={{ underline: true }} onPress={() => update($, shown, k => Math.min(MAX_ROWS, k + PAGE))}>{t.more}</Button>
            : <Text size="footnote" color="subtle">{t.older}</Text>}
        </Box>
      )
    const memberRow = (place: string, m: Member, trail: string, onPress: () => void) => (
      <Box key={`${place}-${m.id}`} flexDirection="row" gap={1} paddingLeft={1}>
        <Box width={isTerminal ? 1 : 2} flexShrink={0}>
          <Text color={MARK[m.status].color}>{MARK[m.status].glyph}</Text>
        </Box>
        {portrait(`${place}-${m.id}`, [lookOf(m.id, true)], 2, t.status[m.status], false)}
        <Box flexGrow={1} minWidth={0}>
          <Button key={`${place}-open-${m.id}`} plain hover={{ underline: true }} onPress={onPress}>
            <Text weight={place === 'agent' && isPicked(m) ? 'medium' : 'regular'}>{fit(m.name, cols - trail.length - 6)}</Text>
          </Button>
        </Box>
        <Box flexShrink={0}>
          <Text size="footnote" color="subtle" tabular>{fit(trail, cols / 2)}</Text>
        </Box>
      </Box>
    )
    const search = 'Input' in ui && (
      <Box key="f-search" flexShrink={0} marginTop={isTerminal ? 0 : 0.4}>
        <ui.Input
          key="search"
          placeholder={t.search}
          value={await read($, draft)}
          submitLabel={t.apply}
          onInput={(x: string) => update($, draft, () => x)}
          onSubmit={(x: string) => update($, query, () => x.trim()).then(() => update($, shown, () => PAGE))}
        />
      </Box>
    )
    const searched = q !== '' && (
      <Box key="searched" flexDirection="row" gap={1}>
        <Box flexGrow={1} minWidth={0}>
          <Text size="footnote" color="subtle" wrap="truncate-end">{t.searched(q)}</Text>
        </Box>
        <Button key="search-clear" plain dimColor hover={{ underline: true }} onPress={() => update($, query, () => '').then(() => update($, draft, () => ''))}>{t.clear}</Button>
      </Box>
    )

    const openId = await read($, opened)
    // A name that has a card is a Button to it; this session, a workflow and an unknown address are plain text.
    const person = (key: string, id: string) => {
      const name = fit(clip(line(nameOf(id)), 40), cols / 2 - 6)
      return s.members.some(m => m.id === id)
        ? <Button key={key} plain hover={{ underline: true }} onPress={() => show($, id)}>{name}</Button>
        : <Text weight="medium">{name}</Text>
    }
    const messageRow = (m: Message) => {
      const isWhole = openId === m.id
      const flat = line(m.text)
      const preview = clip(flat, MESSAGE_PREVIEW)
      return (
        <Box key={`message-${m.id}`} flexDirection="column" marginTop={isTerminal ? 'md' : 'sm'}>
          <Box key={`message-head-${m.id}`} flexDirection="row" justifyContent="space-between" alignItems="flex-start" columnGap={1}>
            <Box key={`message-who-${m.id}`} flexDirection="row" flexWrap="wrap" columnGap={1} rowGap="xs" minWidth={0} flexShrink={1}>
              {portrait(`message-${m.id}`, [lookOf(m.from, false)], 2, line(nameOf(m.from)) || m.from || t.main, false)}
              {person(`from-${m.id}`, m.from)}
              <Text color="subtle">→</Text>
              {person(`to-${m.id}`, m.to)}
            </Box>
            <Box flexShrink={0}>
              <Text size="footnote" color="subtle" tabular>{`${m.id} · ${clockTime(m.at)}`}</Text>
            </Box>
          </Box>
          {isWhole ? <ui.Markdown text={m.text} /> : <Text>{preview}</Text>}
          {isWhole && m.isCut && <Text size="footnote" color="subtle">{t.cut(MAX_TEXT)}</Text>}
          {(isWhole || preview !== m.text) && (
            <Box key={`message-more-${m.id}`}>
              <Button key={`whole-${m.id}`} plain dimColor hover={{ underline: true }} onPress={() => update($, opened, () => (isWhole ? null : m.id))}>{isWhole ? t.less : t.open}</Button>
            </Box>
          )}
        </Box>
      )
    }

    const overview = async () => {
      if (s.members.length === 0 && s.runs.length === 0) {
        return (
          <Box key="overview" flexDirection="column" gap="xs">
            {isTerminal ? <Text color="subtle">{FACE.idle}</Text> : portrait('empty', [{ kind: 'agent', index: 0, status: 'idle' }], 4, t.none, true)}
            <Text>{t.none}</Text>
            <Text size="footnote" color="subtle">{t.noneHint}</Text>
          </Box>
        )
      }
      const openGroup = await read($, group)
      const running = s.members.filter(m => m.status === 'running').reverse()
      const ratio = sum.total > 0 ? Math.round((sum.done / sum.total) * 100) : 0
      const own = s.members.filter(m => m.kind !== 'workflow')
      // The live ones first, then the newest; they stand in the order they started, so nobody jumps about as states change.
      const room = Math.max(1, Math.min(CREW, Math.floor(isTerminal ? cols / (FACE.idle.length + 1) : (cols * 7.5) / ((CREW_W + 4) * 3))))
      const chosen = new Set([...s.members].reverse().sort((a, b) => Number(isLive(b.status)) - Number(isLive(a.status))).slice(0, room))
      const crew = s.members.filter(m => chosen.has(m))
      const groupCard = (id: string, title: string, side: string, note: string, list: Member[]) => {
        const isShown = openGroup === id
        return (
          <Box key={`group-${id}`} flexDirection="column" borderStyle="round" borderColor="promptBorder" paddingX={1}>
            <Box key={`group-head-${id}`} flexDirection="row" justifyContent="space-between" gap={1}>
              <Box flexGrow={1} minWidth={0}>
                <Button key={`group-open-${id}`} plain hover={{ underline: true }} onPress={() => update($, group, x => (x === id ? null : id))}>
                  <Text weight="medium">{`${fit(title, cols - side.length - 8)} ${isShown ? '▾' : '▸'}`}</Text>
                </Button>
              </Box>
              <Text size="footnote" color="subtle" tabular>{side}</Text>
            </Box>
            {note !== '' && (
              // On Desktop the title is a Button with 6 px of its own before the text: the note lines up with it.
              <Box key={`group-note-${id}`} paddingLeft={isTerminal ? 0 : 0.8}>
                <Text size="footnote" color="subtle" tabular>{note}</Text>
              </Box>
            )}
            {isShown && list.slice(0, PAGE).map(m => memberRow(`in-${id}`, m, timeOf(m) || t.status[m.status], () => show($, m.id)))}
            {isShown && list.length > PAGE && (
              <Box key={`group-all-${id}`}>
                <Button key={`group-more-${id}`} plain dimColor hover={{ underline: true }} onPress={() => go($, 'agents')}>{t.all}</Button>
              </Box>
            )}
          </Box>
        )
      }
      return (
        <Box key="overview" flexDirection="column">
          {crew.length > 0 && (isTerminal ? (
            <Box key="crew" flexDirection="row" gap={1} marginBottom="md">
              {crew.map(m => <Text key={`face-${m.id}`} color={MARK[m.status].color}>{FACE[m.status]}</Text>)}
            </Box>
          ) : (
            <Box key="crew" marginBottom="xs">
              {portrait('crew', crew.map(m => lookOf(m.id, true)), 3, t.crew(crew.map(m => `${m.name} (${t.status[m.status]})`).join(', ')), true)}
            </Box>
          ))}
          <Box key="sum" flexDirection="row" justifyContent="space-between" gap={1}>
            {sum.total > 0 && <Text weight="medium" tabular>{t.doneOf(sum.done, sum.total)}</Text>}
            <Text size="footnote" color="subtle" tabular>{side}</Text>
          </Box>
          {sum.total > 0 && (isTerminal ? (
            <Box key="meter" width="100%" height={1} backgroundColor="promptBorder">
              {ratio > 0 && <Box width={`${ratio}%`} height={1} backgroundColor="suggestion" />}
            </Box>
          ) : (
            <Box key="meter" width="100%" height={0.3} position="relative" marginTop="xs">
              <Box position="absolute" top={0} left={0} right={0} bottom={0} borderStyle="round" borderColor="promptBorder" padding={0} overflow="hidden">
                <Box width="100%" height="100%" backgroundColor="promptBorder" />
              </Box>
              {ratio > 0 && <Box position="absolute" top={0} left={0} bottom={0} width={`${ratio}%`} borderStyle="round" borderColor="suggestion" backgroundColor="suggestion" padding={0} overflow="hidden" />}
            </Box>
          ))}
          {head('running', t.status.running, String(running.length))}
          {running.length === 0 && empty(t.noneRunning)}
          {running.slice(0, RUNNING_ROWS).map(m => (
            <Box key={`running-${m.id}`} flexDirection="column">
              {memberRow('run', m, [kindOf(m), timeOf(m)].filter(Boolean).join(' · '), () => show($, m.id))}
              {doing[m.id] && (
                <Box key={`doing-${m.id}`} paddingLeft={isTerminal ? 3 : 8.5}>
                  <Text size="footnote" color="subtle" wrap="truncate-end">{doing[m.id]}</Text>
                </Box>
              )}
            </Box>
          ))}
          {running.length > RUNNING_ROWS && (
            <Box key="running-more">
              <Button key="running-all" plain dimColor hover={{ underline: true }} onPress={() => go($, 'agents')}>{t.all}</Button>
            </Box>
          )}
          {head('groups', t.groups, '')}
          <Box key="groups" flexDirection="column" gap="xs" marginTop="xs">
            {own.length > 0 && groupCard(MAIN, t.main, [
              own.some(m => m.kind === 'agent') && t.nAgents(own.filter(m => m.kind === 'agent').length),
              own.some(m => m.kind === 'session') && t.nSessions(own.filter(m => m.kind === 'session').length),
            ].filter(Boolean).join(' · '), '', [...own].reverse())}
            {[...s.runs].reverse().slice(0, n).map(r => {
              const list = s.members.filter(m => m.parent === r.id)
              const c = counts(list)
              return groupCard(r.id, runName(r), `${t.workflow} · ${t.of(c.done, c.total)}`, phases(s, r.id).map(p => `${p.name} ${t.of(p.done, p.total)}`).join(' · '), list)
            })}
          </Box>
          {more(s.runs.length)}
        </Box>
      )
    }

    const messages = async () => {
      const person = await read($, who)
      const list = s.messages.filter(m => (!person || m.from === person || m.to === person) && hit(m.text, nameOf(m.from), nameOf(m.to))).reverse()
      const ids = [...new Set(s.messages.flatMap(m => [m.from, m.to]))]
      if (person && !ids.includes(person)) ids.push(person)
      return (
        <Box key="messages" flexDirection="column" gap="xs">
          {search}
          {searched}
          {'Select' in ui && ids.length > 0 && (
            <Box key="f-who">
              <ui.Select
                key="who"
                label={t.withWho}
                value={person}
                options={[{ value: '', label: t.everyone }, ...ids.map(id => ({ value: id, label: clip(line(nameOf(id)), 40) }))]}
                onSelect={(x: string) => update($, who, () => x).then(() => update($, shown, () => PAGE))}
              />
            </Box>
          )}
          {list.length === 0 && empty(s.messages.length > 0 ? t.noMatches : t.noMessages)}
          {list.slice(0, n).map(messageRow)}
          {more(list.length)}
        </Box>
      )
    }

    const card = (m: Member) => {
      const brief = s.messages.find(x => x.to === m.id)
      const answer = s.messages.findLast(x => x.from === m.id && x.to === m.parent)
      const field = (key: string, label: string, value: string) =>
        value !== '' && (
          <Box key={`card-${key}`} flexDirection="row" justifyContent="space-between" gap={1}>
            <Text size="footnote" dimColor>{label}</Text>
            <Box minWidth={0} flexShrink={1}>
              <Text size="footnote" color="subtle" tabular wrap="truncate-end">{value}</Text>
            </Box>
          </Box>
        )
      const block = (key: string, label: string, text: string) => (
        <Box key={`card-${key}`} flexDirection="column">
          <Text size="footnote" dimColor>{label}</Text>
          <Text>{text}</Text>
        </Box>
      )
      return (
        <Box key="card" flexDirection="column" flexShrink={0} gap="xs" marginY={isTerminal ? 0 : 0.4} borderStyle="round" borderColor="promptBorder" paddingX={1}>
          <Box key="card-head" flexDirection="row" justifyContent="space-between" gap={1}>
            {portrait('card', [lookOf(m.id, true)], 3, t.status[m.status], true)}
            <Box flexGrow={1} minWidth={0}>
              <Text weight="medium">{m.name}</Text>
            </Box>
            <Button key="card-close" plain dimColor hover={{ underline: true }} onPress={() => update($, picked, () => null)}>{t.close}</Button>
          </Box>
          {block('task', t.task, brief ? clip(line(brief.text), CARD_PREVIEW) : t.noBrief)}
          {m.status === 'running' && doing[m.id] && block('now', t.now, doing[m.id]!)}
          {answer && block('result', t.result, clip(line(answer.text), CARD_PREVIEW))}
          {field('by', t.startedBy, line(nameOf(m.parent)))}
          {field('type', t.type, m.type)}
          {field('phase', t.phase, m.phase)}
          {field('model', t.model, m.model)}
          {field('tokens', t.tokens, m.tokens > 0 ? new Intl.NumberFormat(t === EN ? 'en' : 'es', { notation: 'compact', maximumFractionDigits: 1 }).format(m.tokens) : '')}
          <Box key="card-actions" flexDirection="row" flexWrap="wrap" columnGap={1} rowGap="xs">
            <Button key="a-messages" variant="secondary" onPress={() => go($, 'messages').then(() => update($, who, () => m.id))}>{t.seeMessages}</Button>
          </Box>
        </Box>
      )
    }

    const agents = () => {
      const list = s.members.filter(m => hit(m.name, m.type, m.phase, kindOf(m))).reverse()
      const section = (key: string, title: string, all: Member[]) => {
        // The picked row is drawn even past the page, so a press elsewhere always finds its card.
        const rows = all.filter((m, i) => i < n || isPicked(m))
        return all.length > 0 && (
          <Box key={`section-${key}`} flexDirection="column">
            {head(key, title, String(all.length))}
            {rows.map(m => (
              <Box key={`member-${m.id}`} flexDirection="column">
                {memberRow('agent', m, [t.status[m.status], timeOf(m)].filter(Boolean).join(' · '), () => update($, picked, x => (x === m.id ? null : m.id)))}
                {isPicked(m) && card(m)}
              </Box>
            ))}
          </Box>
        )
      }
      const active = list.filter(m => isLive(m.status))
      const over = list.filter(m => !isLive(m.status))
      return (
        <Box key="agents" flexDirection="column" gap="xs">
          {search}
          {searched}
          {list.length === 0 && empty(s.members.length > 0 ? t.noMatches : t.none)}
          {section('active', t.active, active)}
          {section('finished', t.finished, over)}
          {more(Math.max(active.length, over.length))}
        </Box>
      )
    }

    const graph = async () => {
      const { nodes, hidden } = treeOf(s)
      if (nodes.length === 1) return empty(t.none)
      const k = await read($, step)
      const found = s.messages.findIndex(m => m.id === k)
      const isReplay = found >= 0
      const i = isReplay ? found : s.messages.length - 1
      const current = s.messages[i]
      // Live lights everyone, those with no recorded message too. Past states were not kept, so a replay shows no marks.
      const lit = isReplay ? reached(nodes, s.messages.slice(0, i + 1)) : new Set(nodes.map(x => x.id))
      const label = (id: string) => {
        const m = s.members.find(x => x.id === id)
        return m && !isReplay ? `${MARK[m.status].glyph} ${nameOf(id)}` : nameOf(id)
      }
      const jump = async (to: number) => {
        const when = await $.clock.now()
        await update($, isPlaying, () => false)
        await update($, steppedAt, () => when)
        await update($, step, () => (to >= s.messages.length - 1 ? null : s.messages[Math.max(0, to)]!.id))
      }
      const playing = await read($, isPlaying)
      const play = async () => {
        if (playing) return void (await update($, isPlaying, () => false))
        const when = await $.clock.now()
        await update($, steppedAt, () => when)
        await update($, step, x => (s.messages.some(m => m.id === x) ? x : (s.messages[0]?.id ?? null)))
        await update($, isPlaying, () => true)
      }
      const full = !isTerminal && 'Svg' in ui ? graphSvg(nodes, label, id => lookOf(id, !isReplay), lit, current, now - Math.max(await read($, steppedAt), isReplay ? 0 : (current?.at ?? 0)) < WALK_MS) : null
      // About 7.5 px to a column: a deep graph shrinks to the pane, and past the point where its names can be read, the list takes over.
      const scale = full ? Math.min(1, (cols * 7.5) / full.width) : 1
      const drawing = scale < 0.8 ? null : full
      return (
        <Box key="graph" flexDirection="column" gap="xs">
          {current && (
            <Box key="controls" flexDirection="row" flexWrap="wrap" columnGap={1} rowGap="xs">
              <Button key="previous" variant="secondary" onPress={() => jump(i - 1)}>{t.previous}</Button>
              <Button key="play" variant="secondary" onPress={play}>{playing ? t.pause : t.play}</Button>
              <Button key="next" variant="secondary" onPress={() => jump(i + 1)}>{t.next}</Button>
              <Button key="live" plain dimColor={isReplay} onPress={() => jump(s.messages.length)}>{`${isReplay ? '○' : '◉'} ${t.live}`}</Button>
            </Box>
          )}
          {current && <Text size="footnote" color="subtle" tabular>{`${t.of(i + 1, s.messages.length)} · ${clockTime(current.at)}`}</Text>}
          {drawing && 'Svg' in ui ? (
            <Box key="drawing">
              <ui.Svg
                source={drawing.source}
                alt={t.graphAlt(nodes.filter(x => x.parent).map(x => `${line(nameOf(x.parent))} → ${line(nameOf(x.id))}`).join(', '))}
                width={Math.round(drawing.width * scale)}
                height={Math.round(drawing.height * scale)}
                isInteractive
              />
            </Box>
          ) : (
            <Box key="drawing" flexDirection="column">
              {nodes.map(x => {
                const isHot = x.id === current?.from || x.id === current?.to
                return (
                  <Box key={`node-${x.id}`} paddingLeft={x.depth * 2}>
                    <Text {...(isHot ? { color: 'suggestion', weight: 'medium' } : lit.has(x.id) ? {} : { dimColor: true })}>{fit(line(label(x.id)), cols - x.depth * 2)}</Text>
                  </Box>
                )
              })}
            </Box>
          )}
          {hidden > 0 && <Text size="footnote" color="subtle">{t.hidden(hidden)}</Text>}
          {current ? messageRow(current) : empty(t.noMessages)}
        </Box>
      )
    }

    const tabButton = (id: Tab, count?: number) => {
      const isOn = at === id
      return (
        <Box key={`tab-box-${id}`} flexDirection="column">
          <Button key={`tab-${id}`} plain dimColor={!isOn} onPress={() => go($, id)}>
            <Text weight={isOn ? 'medium' : 'regular'}>{count ? `${t.tabs[id]} ${count}` : t.tabs[id]}</Text>
          </Button>
          {!isTerminal && <Box width="100%" height={0.1} {...(isOn ? { backgroundColor: 'text' } : {})} />}
        </Box>
      )
    }
    const gap = await read($, gaps)
    const last = await read($, readAt)
    return (
      <Box flexDirection="column">
        <Box key="tabs" flexDirection="row" flexWrap="wrap" columnGap={isTerminal ? 3 : 1} rowGap="xs" marginBottom={isTerminal ? 'md' : 'sm'}>
          {tabButton('overview')}
          {tabButton('messages', s.messages.length)}
          {tabButton('agents', s.members.length)}
          {tabButton('graph')}
        </Box>
        {at === 'overview' ? await overview() : at === 'messages' ? await messages() : at === 'agents' ? agents() : await graph()}
        <Box key="foot" flexDirection="column" marginTop="md" gap="xs">
          {gap.agents && <Text size="footnote" color="warning">{t.gaps.agents}</Text>}
          {gap.workflows && <Text size="footnote" color="warning">{t.gaps.workflows}</Text>}
          {gap.sessions && <Text size="footnote" color="warning">{t.gaps.sessions}</Text>}
          <Box key="foot-row" flexDirection="row" justifyContent="space-between" gap={1}>
            <Text size="footnote" color="subtle" tabular>{last > 0 ? t.readAt(clockTime(last)) : ''}</Text>
            <Button key="refresh" variant="secondary" onPress={() => sync($, true)}>{t.refresh}</Button>
          </Box>
        </Box>
      </Box>
    )
  })
}
