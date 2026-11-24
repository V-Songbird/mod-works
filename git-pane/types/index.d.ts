/** One local branch: its name, the branch it tracks ('' when none), and whether HEAD is on it. */
export type Branch = { name: string; upstream: string; isCurrent: boolean }

/**
 * One line of `git log --graph`: the graph's own characters, then the commit it draws, if the line has one; no control characters.
 * `parents` are the commit's parents, abbreviated as `hash` is; empty on a line without a commit.
 */
export type LogRow = { graph: string; hash: string; subject: string; refs: string; parents: string[] }

/** A branch's commits ahead of HEAD and behind it. */
export type Counts = { ahead: number; behind: number }

/**
 * One `u` line of `git status --porcelain=v2`: its two-letter state (`UU`, `AA`, `DU`, `UD`, `AU`, `UA`, `DD`) and its path from
 * the repository root, as git prints it.
 */
export type Unmerged = { xy: string; path: string }

/**
 * One changed tracked file of `git status --porcelain=v2` (a `1` or `2` line): its `XY`, where `X` is the index side and `Y` the
 * work tree side (`.` for no change on that side: `M.` staged, `.M` not staged, `MM` both), and its path from the repository root,
 * the new one for a rename.
 */
export type Change = { xy: string; path: string }

/**
 * What the pane draws: the repository as read at `readAt`. `branch` is null on a detached HEAD; `changes` counts tracked files, `untracked` the rest.
 * `commonDir` is the Git folder every worktree of the repository shares (`git rev-parse --path-format=absolute --git-common-dir`).
 * `oid` is HEAD's commit as `git status` names it (`(initial)` before the first commit).
 * `counts` holds each branch's counts against HEAD by name, from a second read after the first paint; a load keeps the last ones until it lands,
 * only while `root` and `oid` are the same.
 * `op` and `unmerged` are the operation in progress and the files left unmerged; `changes`, `staged` and `files` do not count those files.
 * `files` lists the tracked changes the counts count, for the Stage section; a press there runs `git add -- <path>` or
 * `git restore --staged -- <path>` in `root` and reads again. A branch card's Rename field runs `git branch -m -- <old> <new>` the same way.
 */
export type Repo = {
  root: string
  commonDir: string
  oid: string
  branch: string | null
  upstream: string
  ahead: number
  behind: number
  changes: number
  staged: number
  untracked: number
  files: Change[]
  branches: Branch[]
  counts: Record<string, Counts>
  log: LogRow[]
  readAt: number
  /**
   * The operation in progress, named as its git command, from the `rev-parse --git-path` probes: `am` when
   * `rebase-apply/applying` exists, else `rebase` when `rebase-merge/` or `rebase-apply/` exists, else `merge` when `MERGE_HEAD`
   * exists, else `cherry-pick` when `CHERRY_PICK_HEAD` exists, else `revert` when `REVERT_HEAD` exists, else `cherry-pick` or
   * `revert` when `sequencer/todo` exists, by its first command (`pick`, `revert`), else null. `MERGE_HEAD`, `CHERRY_PICK_HEAD`
   * and `REVERT_HEAD` count when they exist as a file or `rev-parse --verify --quiet` resolves them to an object name: a reftable
   * repository keeps `CHERRY_PICK_HEAD` and `REVERT_HEAD` as refs; `MERGE_HEAD` stays a file there and is asked as a safeguard.
   */
  op: 'merge' | 'rebase' | 'cherry-pick' | 'revert' | 'am' | null
  unmerged: Unmerged[]
}

/** The branch or commit whose actions open right under its row. */
export type PaneSelection = { kind: 'branch' | 'commit'; id: string }

/**
 * A picked commit as `git show` read it: the author's name, the author date (`at`, epoch milliseconds), the message after its
 * subject, and each changed file with its status letter (`M`, `A`, `D`, `R`…) and its path, the new one for a rename. A merge's
 * files are against its first parent; on a git that refuses `--diff-merges`, a merge lists only the files it resolved by hand,
 * with one letter per parent (`MM`), and a clean merge lists none. `author` and `body` are free of control characters but tab and
 * newline; `path` is as git prints it, for the diff request a press writes, and the pane cleans it where it draws it.
 */
export type Detail = { id: string; author: string; at: number; body: string; files: { status: string; path: string }[] }

/**
 * An action the pane carries out itself: a fetch it runs directly, or a task for the Haiku runner subagent.
 * `agentId` is the runner's ('' for a direct run, and for a Commit until its spawn answers), matched on its `turn.complete`; `text`
 * is the outcome shown under the actions.
 */
export type Job = {
  label: string
  agentId: string
  status: 'running' | 'ok' | 'stop' | 'error'
  text: string
  /** When it started, from `$.clock.now()`: a run past the cutoff counts as lost, so the buttons free up. */
  startedAt: number
  /** The instruction written into the prompt if the runner stops, so the main session can take over. */
  ask: string
  /**
   * A Commit's subagent ends seen while its spawn has not answered with the runner's id (`agentId` still ''); absent on a Fetch.
   * When the id lands on this same Commit, the end that carries it settles the job, a runner's other end is reported as a lost
   * run, and the list goes. When the spawn is refused, throws or answers with no id, the runner ends in the list are reported as lost runs, the
   * repository is read again, and the list goes. The same happens when a new Fetch or Commit replaces this Commit after it
   * went stale.
   */
  ends?: { agentId: string; answer: string; isAborted: boolean }[]
}

/**
 * Which of the pane's sections are open; `stage` false when the Stage section (the staged and unstaged files) is closed, `options`
 * is the history's filter fields, `folders` the open branch folders (`feature/`, `feature/ui/`), `lanes` false when the person
 * switched off the Svg lanes that draw the history's graph on Desktop (absent or true: drawn), each absent in a view stored before it existed.
 */
export type View = { branches: boolean; history: boolean; stage?: boolean; options?: boolean; folders?: string[]; lanes?: boolean }

/**
 * What the history shows. `text` is a hash (7 to 40 hex digits) that names a commit, else a fixed string matched against messages.
 * `author` matches name or email; `path` is relative to the repository's root. Every match ignores case.
 */
export type LogFilter = { text: string; author: string; path: string; firstParent: boolean; noMerges: boolean; dateOrder: boolean }

declare module 'claude-code' {
  interface PluginState {
    'git-pane': {
      repo: Shaped<Repo | null>
      error: string | null
      picked: PaneSelection | null
      view: View
      /** Whether the session's folder is inside a Git work tree: the footer button shows only then. */
      isRepo: boolean
      /** Whether the pane is open: only an open pane reads Git after each turn. */
      isOpen: boolean
      /** The instruction the pane last wrote into the prompt box, so a second press replaces it instead of piling up. */
      lastFill: string
      /** The action running or last finished; null before the first. */
      job: Job | null
      /** The history's filter and options. */
      filter: LogFilter
      /** What each filter field holds as typed, before Enter applies it: a redraw keeps it. */
      draft: Pick<LogFilter, 'text' | 'author' | 'path'>
      /** How many commits the history reads; "Show more" raises it. */
      limit: number
      /** Counts every load; only the newest one writes `repo`, so a slow read never overwrites a newer one. */
      loadGen: number
      /** The picked commit's detail, read on pick; drawn only while its `id` is the pick's. */
      detail: Detail | null
      /**
       * The repository's starred branches, listed first; read on each load from `$.store` under `favorites:<commonDir>`, shared by its
       * worktrees, where each change is written. While that key is unset, the lists saved before under `favorites:<root>` and under the
       * main work tree's root (`commonDir` without its trailing `/.git`) are read together, and the first change writes them to it.
       */
      favorites: string[]
      /**
       * The full hash whose card a load opened, kept while the search names it ('' otherwise): a hash opens its card once, on the first
       * load whose history shows its row, so a load that leaves the row out does not use it up, and a hash typed again after another opens again.
       */
      hashFrom: string
      /** The new name typed in a branch card's Rename field; null while the field is closed. Enter runs `git branch -m -- <old> <new>`. */
      renaming: string | null
    }
  }
}
