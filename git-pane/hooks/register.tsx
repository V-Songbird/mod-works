import { atom, read, update } from 'claude-code'
import type { EngineInterface, Register } from 'claude-code'

import type { Branch, Change, Counts, Detail, Job, LogFilter, LogRow, PaneSelection, Repo, Unmerged } from '../types'

const PANE = 'git'
const LOG_MAX = 60
const FILES_MAX = 50
const SEP = '\x1f'
const END = '\x1e'
// Read-only Git: no optional locks, so a read never blocks a git command Claude runs at the same time. Signature checks off:
// with log.showSignature set, their text precedes a log or show format and would land in the author.
const GIT = ['git', '--no-optional-locks', '-c', 'core.quotepath=off', '-c', 'log.showSignature=false']

/**
 * Git text without the control characters Text and Markdown refuse: every one but tab and newline (a CR, an ESC, C1). Messages,
 * authors and git's errors are cleaned as they are read. Branch names, upstreams and paths are cleaned only where they are drawn:
 * a C1 character (U+0080 to U+009F) can pass in them, and the raw name is what a prompt, a favorite, a count or a button key needs.
 */
const clean = (s: string): string => s.replace(/[\x00-\x08\x0b-\x1f\x7f-\x9f]/g, '')

// Change the tag when Repo's fields change: it declines what an earlier version stored.
const repo = atom({ plugin: 'git-pane', key: 'repo' } as const, null, { shape: 'repo-7' })
const error = atom({ plugin: 'git-pane', key: 'error' } as const, null)
const picked = atom({ plugin: 'git-pane', key: 'picked' } as const, null)
const view = atom({ plugin: 'git-pane', key: 'view' } as const, { branches: true, history: true })
const isRepo = atom({ plugin: 'git-pane', key: 'isRepo' } as const, false)
const isOpen = atom({ plugin: 'git-pane', key: 'isOpen' } as const, false)
const lastFill = atom({ plugin: 'git-pane', key: 'lastFill' } as const, '')
const job = atom({ plugin: 'git-pane', key: 'job' } as const, null)
export const NO_FILTER: LogFilter = { text: '', author: '', path: '', firstParent: false, noMerges: false, dateOrder: false }
const filter = atom({ plugin: 'git-pane', key: 'filter' } as const, NO_FILTER)
const draft = atom({ plugin: 'git-pane', key: 'draft' } as const, { text: '', author: '', path: '' })
const limit = atom({ plugin: 'git-pane', key: 'limit' } as const, LOG_MAX)
const loadGen = atom({ plugin: 'git-pane', key: 'loadGen' } as const, 0)
const detail = atom({ plugin: 'git-pane', key: 'detail' } as const, null)
const favorites = atom({ plugin: 'git-pane', key: 'favorites' } as const, [])
// Entry 042: the new name typed in a branch card's Rename field; null while the field is closed.
const renaming = atom({ plugin: 'git-pane', key: 'renaming' } as const, null)
const hashFrom = atom({ plugin: 'git-pane', key: 'hashFrom' } as const, '')
// The counts read walks each branch to its merge base with HEAD: past this it gives up, and the tree stays without counts.
const COUNTS_MS = 5_000

// The runner: a Haiku subagent that carries out one mechanical Git task through Bash, so the repository's hooks run.
// Hidden from the main model (agent.offer); only this pane spawns it.
export const RUNNER = 'git-pane:runner'
export const RUNNER_PROMPT = [
  'You carry out one Git task in the repository at your working directory, for the person\'s Git pane.',
  'Rules:',
  '- Use only `git` commands through Bash. Do not create, edit or delete files.',
  '- Do exactly the task. Never push, force, rebase, reset or amend unless the task says so.',
  '- Never resolve a conflict, never pass --no-verify, never skip a hook.',
  '- If a command fails or a hook rejects it, stop at once and run nothing more.',
  '- Your final reply is one line: `Done: <what you did>` or `Stopped: <why, quoting the error>`.',
].join('\n')

/**
 * `s` as a Markdown code span: fenced by one backtick more than its longest run, padded with a space when it starts or ends
 * with a backtick or a space (CommonMark strips one space from each side when both are there).
 */
const code = (s: string) => {
  const f = '`'.repeat(Math.max(0, ...(s.match(/`+/g) ?? []).map(x => x.length)) + 1)
  const pad = /^[` ]|[` ]$/.test(s) ? ' ' : ''
  return `${f}${pad}${s}${pad}${f}`
}

/** What the pane says, and the instructions it writes for Claude, by language. English is the complete base. */
export const EN = {
  locale: 'en',
  description: 'Open the Git repository of this session in a side pane',
  notRepo: (root: string) => `${root} is not inside a Git repository.`,
  readFailed: (why: string) => `Could not read Git: ${why}`,
  refresh: 'Refresh',
  reading: 'Reading Git…',
  detached: 'No branch',
  noUpstream: 'no upstream',
  changes: (n: number, staged: number, untracked: number) =>
    [n > 0 && `${n} ${n === 1 ? 'change' : 'changes'}, ${staged} staged`, untracked > 0 && `${untracked} untracked`].filter(Boolean).join(' · ') || 'No changes',
  stage: 'Stage',
  staged: 'Staged',
  notStaged: 'Not staged',
  branches: 'Branches',
  history: 'History',
  noCommits: 'No commits yet.',
  noMatch: 'No commit matches.',
  search: 'Message or hash',
  author: 'Author',
  path: 'Path from the repository root',
  apply: 'filter',
  options: 'Options',
  firstParent: 'First parent',
  noMerges: 'No merges',
  dateOrder: 'Date order',
  lanes: 'Lanes',
  widen: 'Widen the pane to see the graph',
  lane: 'Commit graph lanes',
  renameTo: 'New name',
  // Entry 041: the legend a hover over the History head reveals, one line per glyph of the lanes.
  legend: {
    current: 'current commit',
    commit: 'commit',
    hot: 'blue: the current branch, or the picked commit, back through first parents',
    fade: 'dashed: a lane that waits for an older commit, named by its ⋯ marker',
  },
  clear: 'Clear',
  more: 'Show more',
  filtered: (what: string) => `Filtered: ${what}`,
  current: 'current',
  close: 'Close',
  branch: (name: string) => `Branch ${name}`,
  commit: (hash: string) => `Commit ${hash}`,
  moreFiles: (n: number) => `${n} more ${n === 1 ? 'file' : 'files'}`,
  readAt: (time: string) => `read ${time}`,
  hint: 'Commit, Fetch, Stage, Unstage and Rename run from here. Every other action writes an instruction into the prompt, and nothing runs until you send it.',
  run: { fetch: 'Fetching…', commit: 'Haiku is committing…' },
  fetched: 'Fetched.',
  failed: (why: string) => `Could not run it: ${why}`,
  toPrompt: (why: string) => `Could not start Haiku: ${why}. The instruction is in the prompt instead.`,
  escalate: (ask: string, why: string) => `${ask} Haiku tried and stopped: ${why}`,
  lost: 'Haiku never reported back. You can try again.',
  act: {
    commit: 'Commit',
    stage: 'Stage',
    unstage: 'Unstage',
    pull: 'Pull',
    push: 'Push',
    publish: 'Publish',
    pr: 'Pull request',
    fetch: 'Fetch',
    stash: 'Stash',
    checkout: 'Checkout',
    merge: 'Merge into current',
    rebase: 'Rebase current onto',
    deleteBranch: 'Delete',
    favorite: 'Favorite',
    newBranch: 'New branch here',
    cherryPick: 'Cherry-pick',
    revert: 'Revert',
    reset: 'Reset current here',
    undo: 'Undo (keep changes)',
    rename: 'Rename',
    resolve: 'Resolve in chat',
    continue: 'Continue in chat',
  },
  conflict: {
    merge: 'Merge in progress',
    rebase: 'Rebase in progress',
    'cherry-pick': 'Cherry-pick in progress',
    revert: 'Revert in progress',
    am: 'git am in progress',
    none: 'Unmerged files',
  },
  ask: {
    commit: 'Review the uncommitted changes and commit them with a descriptive message.',
    pull: (b: string) => `Pull the current branch ${code(b)} from its upstream.`,
    push: (b: string) => `Push the current branch ${code(b)}.`,
    publish: (b: string) => `Push the current branch ${code(b)} to origin and set it as the branch's upstream.`,
    // Entry 044: the pane never runs gh; the main session opens the PR, and the PR bar binds it after that.
    pr: (b: string, up: string) =>
      `Open a pull request for the branch ${code(b)} from its upstream ${code(up)} with \`gh pr create\`: read the branch's commits with \`git log\`, write a title and a body in their style, create the PR and show me its link. Push nothing beyond what is already on ${code(up)}; if the branch is ahead of it, ask me first.`,
    runCommit: (isStaged: boolean) =>
      `${isStaged ? 'Commit only the staged changes.' : 'Stage the changes to tracked files with `git add -u`; leave untracked files out.'} Read \`git diff --cached\` and \`git log -n 10 --format=%s\`, write a short commit message in the style of that log, then run \`git commit -m "<message>"\`. Do not push.`,
    fetch: 'Fetch from all remotes.',
    stash: 'Stash the uncommitted changes.',
    checkout: (b: string) => `Switch to the branch ${code(b)}.`,
    checkoutCommit: (h: string) => `Check out the commit ${code(h)} without a branch.`,
    merge: (b: string, cur: string) => `Merge the branch ${code(b)} into the current branch ${code(cur)}.`,
    rebase: (b: string, cur: string) => `Rebase the current branch ${code(cur)} onto ${code(b)}.`,
    deleteBranch: (b: string) => `Delete the local branch ${code(b)}.`,
    newBranch: (h: string) => `Create a new branch from the commit ${code(h)} and switch to it. Ask me for its name.`,
    cherryPick: (h: string, cur: string) => `Cherry-pick the commit ${code(h)} onto the current branch ${code(cur)}.`,
    revert: (h: string) => `Revert the commit ${code(h)} with a new commit.`,
    reset: (h: string, cur: string) => `Reset the current branch ${code(cur)} to the commit ${code(h)}. Ask me whether it should be soft, mixed or hard before doing it.`,
    // Entry 040: the last commit's own card undoes it softly; the parent is named, so the request needs no reset mode.
    undo: (h: string, parent: string, cur: string, hasChanges: boolean, isOnUpstream: boolean) =>
      `Undo the last commit ${code(h)} of the branch ${code(cur)} and keep its changes staged: run \`git reset --soft ${parent}\`, then show me \`git status\`.${hasChanges ? ' There are uncommitted changes: a soft reset keeps them, but they end up staged together with the commit\'s changes, so tell me which were which.' : ''}${isOnUpstream ? ' The commit is already on the upstream, so the branch will fall behind it; tell me before any push.' : ''}`,
    conflictDiff: (p: string) => `Show me the conflict in ${code(p)}: read both sides of each conflict and explain how they differ. Do not change the file yet.`,
    // The card lists a merge's files against its first parent, so the request names it.
    fileDiff: (p: string, h: string) => `Show me the diff of ${code(p)} in the commit ${code(h)} against its first parent. Do not change any file.`,
    resolve: (op: Repo['op']) =>
      `Resolve the conflicts${op ? ` of the ${op} in progress` : ''}: list the unmerged files with \`git status\`, fix each one and stage it with \`git add\`, then show me the result${op ? ` before running \`git ${op} --continue\`` : ''}.`,
    continue: (op: NonNullable<Repo['op']>) => `Run \`git ${op} --continue\` and show me the result.`,
    // Entry 038: a press on a state element asks for its meaning here, read only.
    explainCounts: (ahead: number, behind: number, up: string, b: string) =>
      `Explain what ${code(`↑${ahead} ↓${behind} · ${up}`)} means for the branch ${code(b)}: which commits it has that ${code(up)} lacks, which it lacks, and what a pull or a push would do. Run only Git reads and change nothing.`,
    explainBranchCounts: (ahead: number, behind: number, b: string) =>
      `Explain what ${code(`↑${ahead} ↓${behind}`)} means for the branch ${code(b)} against the current commit: which commits it has that the current commit lacks, which it lacks, and what merging or checking it out would do. Run only Git reads and change nothing.`,
    explainNoUpstream: (b: string) => `Explain what it means that the branch ${code(b)} has no upstream, and what setting one with a push would change. Run only Git reads and change nothing.`,
    // "head" in lower case: rule 7's check reads every string, and this one is a prompt, not a label.
    explainDetached: 'Explain what it means that this repository is on no branch (what Git calls a detached head): which commit I am on, how I likely got here, and how to get back to a branch without losing work. Run only Git reads and change nothing.',
    explainState: (xy: string, p: string) => `Explain the state ${code(xy)} of ${code(p)}: what each letter says about our side, their side and the work tree, and what resolving it takes. Run only Git reads and change nothing.`,
    explainOp: (op: Repo['op']) =>
      op
        ? `Explain the ${code(op)} in progress in this repository: what it is applying, why it stopped, what is left, and how it is continued or aborted. Run only Git reads and change nothing.`
        : 'Explain why this repository has unmerged files with no operation in progress, and what resolving them takes. Run only Git reads and change nothing.',
  },
}
export const ES: typeof EN = {
  locale: 'es',
  description: 'Abre el repositorio Git de esta sesión en un panel lateral',
  notRepo: root => `${root} no está dentro de un repositorio Git.`,
  readFailed: why => `No pude leer Git: ${why}`,
  refresh: 'Actualizar',
  reading: 'Leyendo Git…',
  detached: 'Sin rama',
  noUpstream: 'sin upstream',
  changes: (n, staged, untracked) =>
    [n > 0 && `${n} ${n === 1 ? 'cambio' : 'cambios'}, ${staged} en stage`, untracked > 0 && `${untracked} sin seguimiento`].filter(Boolean).join(' · ') || 'Sin cambios',
  stage: 'Stage',
  staged: 'En stage',
  notStaged: 'Sin stage',
  branches: 'Ramas',
  history: 'Historial',
  noCommits: 'Aún no hay commits.',
  noMatch: 'Ningún commit coincide.',
  search: 'Mensaje o hash',
  author: 'Autor',
  path: 'Ruta desde la raíz del repositorio',
  apply: 'filtrar',
  options: 'Opciones',
  firstParent: 'Primer padre',
  noMerges: 'Sin merges',
  dateOrder: 'Orden por fecha',
  lanes: 'Carriles',
  widen: 'Amplía el panel para ver el grafo',
  lane: 'Carriles del grafo de commits',
  renameTo: 'Nombre nuevo',
  legend: {
    current: 'commit actual',
    commit: 'commit',
    hot: 'azul: la rama actual, o el commit elegido, hacia atrás por primeros padres',
    fade: 'discontinua: un carril que espera a un commit más viejo, nombrado por su marcador ⋯',
  },
  clear: 'Limpiar',
  more: 'Mostrar más',
  filtered: what => `Filtrado: ${what}`,
  current: 'actual',
  close: 'Cerrar',
  branch: name => `Rama ${name}`,
  commit: hash => `Commit ${hash}`,
  moreFiles: n => `${n} ${n === 1 ? 'archivo más' : 'archivos más'}`,
  readAt: time => `leído ${time}`,
  hint: 'Commit, Fetch, Stage, Quitar del stage y Renombrar se ejecutan desde aquí. Las demás acciones escriben una instrucción en el prompt, y nada se ejecuta hasta que la envías.',
  run: { fetch: 'Haciendo fetch…', commit: 'Haiku está haciendo commit…' },
  fetched: 'Fetch listo.',
  failed: why => `No pude ejecutarlo: ${why}`,
  toPrompt: why => `No pude iniciar Haiku: ${why}. Dejé la instrucción en el prompt.`,
  escalate: (ask, why) => `${ask} Haiku lo intentó y se detuvo: ${why}`,
  lost: 'Haiku nunca respondió. Puedes intentarlo de nuevo.',
  act: {
    commit: 'Commit',
    stage: 'Stage',
    unstage: 'Quitar del stage',
    pull: 'Pull',
    push: 'Push',
    publish: 'Publicar',
    pr: 'Pull request',
    fetch: 'Fetch',
    stash: 'Stash',
    checkout: 'Cambiar a esta',
    merge: 'Merge en la actual',
    rebase: 'Rebase de la actual sobre esta',
    deleteBranch: 'Borrar',
    favorite: 'Favorita',
    newBranch: 'Rama nueva aquí',
    cherryPick: 'Cherry-pick',
    revert: 'Revertir',
    reset: 'Reset de la actual aquí',
    undo: 'Deshacer (conservar cambios)',
    rename: 'Renombrar',
    resolve: 'Resolver en el chat',
    continue: 'Continuar en el chat',
  },
  conflict: {
    merge: 'Merge en curso',
    rebase: 'Rebase en curso',
    'cherry-pick': 'Cherry-pick en curso',
    revert: 'Revert en curso',
    am: 'git am en curso',
    none: 'Archivos sin fusionar',
  },
  ask: {
    commit: 'Revisa los cambios sin commit y haz commit con un mensaje descriptivo.',
    pull: b => `Haz pull de la rama actual ${code(b)} desde su upstream.`,
    push: b => `Haz push de la rama actual ${code(b)}.`,
    publish: b => `Haz push de la rama actual ${code(b)} a origin y déjala como su upstream.`,
    pr: (b, up) =>
      `Abre un pull request para la rama ${code(b)} desde su upstream ${code(up)} con \`gh pr create\`: lee los commits de la rama con \`git log\`, escribe un título y un cuerpo en su estilo, crea el PR y muéstrame su enlace. No hagas push de nada más allá de lo que ya está en ${code(up)}; si la rama va por delante, pregúntame primero.`,
    // The runner's task stays in English: it is a prompt for Haiku, not text the person reads.
    runCommit: EN.ask.runCommit,
    fetch: 'Haz fetch de todos los remotos.',
    stash: 'Guarda en un stash los cambios sin commit.',
    checkout: b => `Cambia a la rama ${code(b)}.`,
    checkoutCommit: h => `Haz checkout del commit ${code(h)} sin rama.`,
    merge: (b, cur) => `Haz merge de la rama ${code(b)} en la rama actual ${code(cur)}.`,
    rebase: (b, cur) => `Haz rebase de la rama actual ${code(cur)} sobre ${code(b)}.`,
    deleteBranch: b => `Borra la rama local ${code(b)}.`,
    newBranch: h => `Crea una rama nueva desde el commit ${code(h)} y cámbiate a ella. Pregúntame su nombre.`,
    cherryPick: (h, cur) => `Haz cherry-pick del commit ${code(h)} sobre la rama actual ${code(cur)}.`,
    revert: h => `Revierte el commit ${code(h)} con un commit nuevo.`,
    reset: (h, cur) => `Haz reset de la rama actual ${code(cur)} al commit ${code(h)}. Pregúntame si debe ser soft, mixed o hard antes de hacerlo.`,
    undo: (h, parent, cur, hasChanges, isOnUpstream) =>
      `Deshaz el último commit ${code(h)} de la rama ${code(cur)} y conserva sus cambios en el stage: ejecuta \`git reset --soft ${parent}\` y muéstrame \`git status\`.${hasChanges ? ' Hay cambios sin commit: un reset soft los conserva, pero quedan en el stage junto con los del commit, así que dime cuáles eran cuáles.' : ''}${isOnUpstream ? ' El commit ya está en el upstream, así que la rama quedará por detrás de él; avísame antes de cualquier push.' : ''}`,
    conflictDiff: p => `Muéstrame el conflicto en ${code(p)}: lee los dos lados de cada conflicto y explica en qué difieren. No cambies el archivo todavía.`,
    fileDiff: (p, h) => `Muéstrame el diff de ${code(p)} en el commit ${code(h)} contra su primer padre. No cambies ningún archivo.`,
    resolve: op =>
      `Resuelve los conflictos${op ? ` del ${op} en curso` : ''}: lista los archivos sin fusionar con \`git status\`, corrige cada uno y agrégalo con \`git add\`, y muéstrame el resultado${op ? ` antes de ejecutar \`git ${op} --continue\`` : ''}.`,
    continue: op => `Ejecuta \`git ${op} --continue\` y muéstrame el resultado.`,
    explainCounts: (ahead, behind, up, b) =>
      `Explícame qué significa ${code(`↑${ahead} ↓${behind} · ${up}`)} para la rama ${code(b)}: qué commits tiene que ${code(up)} no tiene, cuáles le faltan, y qué haría un pull o un push. Ejecuta solo lecturas de Git y no cambies nada.`,
    explainBranchCounts: (ahead, behind, b) =>
      `Explícame qué significa ${code(`↑${ahead} ↓${behind}`)} para la rama ${code(b)} respecto al commit actual: qué commits tiene que el commit actual no tiene, cuáles le faltan, y qué haría un merge o cambiarme a ella. Ejecuta solo lecturas de Git y no cambies nada.`,
    explainNoUpstream: b => `Explícame qué significa que la rama ${code(b)} no tenga upstream, y qué cambiaría fijar uno con un push. Ejecuta solo lecturas de Git y no cambies nada.`,
    explainDetached: 'Explícame qué significa que este repositorio esté sin rama (lo que Git llama detached head): en qué commit estoy, cómo llegué aquí probablemente, y cómo vuelvo a una rama sin perder trabajo. Ejecuta solo lecturas de Git y no cambies nada.',
    explainState: (xy, p) => `Explícame el estado ${code(xy)} de ${code(p)}: qué dice cada letra sobre nuestro lado, el suyo y el árbol de trabajo, y qué hace falta para resolverlo. Ejecuta solo lecturas de Git y no cambies nada.`,
    explainOp: op =>
      op
        ? `Explícame el ${code(op)} en curso en este repositorio: qué está aplicando, por qué se detuvo, qué falta, y cómo se continúa o se aborta. Ejecuta solo lecturas de Git y no cambies nada.`
        : 'Explícame por qué este repositorio tiene archivos sin fusionar sin ninguna operación en curso, y qué hace falta para resolverlos. Ejecuta solo lecturas de Git y no cambies nada.',
  },
}
type Strings = typeof EN

/**
 * Every language the pane speaks, by its ISO 639-1 code. English is the complete base. To add a language, write its
 * table beside ES, typed `typeof EN` so a missing key fails the type check, and add it here; nothing else changes.
 */
export const STRINGS: Record<string, Strings> = { en: EN, es: ES }

const bare = (s: string): string => s.normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase()

/**
 * The code in STRINGS a language value names: a BCP 47 tag such as "es-419", or its name in English or in any language
 * of STRINGS, such as "Español", "Spanish" or "inglés", accents optional.
 */
export const languageOf = (v: unknown): string | undefined => {
  if (typeof v !== 'string') return undefined
  const t = bare(v)
  const codes = Object.keys(STRINGS)
  return codes.find(c => new RegExp(`^${c}(?:$|[-_])`).test(t) || [...codes, c].some(d => t.startsWith(bare(new Intl.DisplayNames([d], { type: 'language' }).of(c)!))))
}

/**
 * The pane's strings in Desktop's interface language, `locale` in its `config.json`, when the session draws on Desktop; a
 * locale with no catalog gets English. Elsewhere, such as the terminal, or with no locale to read, the `language` setting (the
 * reply language) decides; English when that is unset or unreadable too.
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

/**
 * HEAD's commit, the branch, upstream, ahead/behind and change counts of `git status --porcelain=v2 --branch`; `changes` counts
 * tracked files that are not unmerged, and `files` lists them with their `XY` (`1 XY … path`, `2 XY … score path<tab>orig`).
 */
export const parseStatus = (text: string) => {
  let oid = ''
  let branch: string | null = null
  let upstream = ''
  let ahead = 0
  let behind = 0
  let changes = 0
  let staged = 0
  let untracked = 0
  const files: Change[] = []
  for (const line of text.split('\n')) {
    if (!line) continue
    if (line.startsWith('# branch.oid ')) oid = line.slice(13)
    else if (line.startsWith('# branch.head ')) {
      const head = line.slice(14)
      branch = head === '(detached)' ? null : head
    } else if (line.startsWith('# branch.upstream ')) upstream = line.slice(18)
    else if (line.startsWith('# branch.ab ')) {
      const m = /\+(\d+) -(\d+)/.exec(line)
      if (m) [ahead, behind] = [Number(m[1]), Number(m[2])]
    } else if (line.startsWith('? ')) untracked++
    // Unmerged (u) entries are counted apart, in `parseUnmerged`: neither a change Commit takes nor staged.
    else if (/^[12] /.test(line)) {
      changes++
      // Ordinary (1) and renamed (2) entries carry XY; X is the index side.
      if (/^[12] [^.]/.test(line)) staged++
      const f = line.split(' ')
      files.push({ xy: f[1] ?? '', path: (line.startsWith('1') ? f.slice(8) : f.slice(9)).join(' ').split('\t')[0]! })
    }
  }
  return { oid, branch, upstream, ahead, behind, changes, staged, untracked, files }
}

/** The unmerged files of `git status --porcelain=v2`: `u <XY> <sub> <m1> <m2> <m3> <mW> <h1> <h2> <h3> <path>`. */
export const parseUnmerged = (text: string): Unmerged[] =>
  text.split('\n').filter(l => l.startsWith('u ')).map(line => {
    const f = line.split(' ')
    return { xy: f[1] ?? '', path: f.slice(10).join(' ') }
  })

/**
 * The paths whose presence names the operation in progress. Relative to the root, or absolute in a linked worktree. No
 * `--path-format`: an older git echoes a rev-parse flag it does not know. `rebase-apply/applying` marks `git am`, which shares
 * `rebase-apply/` with a rebase, as git's own status tells them apart. `sequencer/todo` outlives `CHERRY_PICK_HEAD` and
 * `REVERT_HEAD` once the stopped commit of a multi-commit cherry-pick or revert is committed, while the rest waits. A reftable
 * repository keeps `CHERRY_PICK_HEAD` and `REVERT_HEAD` as refs with no file, so readOp also asks `HEADS` of `rev-parse --verify`.
 */
export const OP_ARGS = [
  'rev-parse',
  '--git-path', 'MERGE_HEAD',
  '--git-path', 'rebase-merge',
  '--git-path', 'rebase-apply',
  '--git-path', 'rebase-apply/applying',
  '--git-path', 'CHERRY_PICK_HEAD',
  '--git-path', 'REVERT_HEAD',
  '--git-path', 'sequencer/todo',
]
const HEADS = ['MERGE_HEAD', 'CHERRY_PICK_HEAD', 'REVERT_HEAD']

/** The local branches of `git for-each-ref --format=%(HEAD)<US>%(refname:short)<US>%(upstream:short) refs/heads`. */
export const parseBranches = (text: string): Branch[] =>
  text.split('\n').filter(Boolean).map(line => {
    const [head = '', name = '', upstream = ''] = line.split(SEP)
    return { name, upstream, isCurrent: head === '*' }
  })

/** The `git for-each-ref` arguments for each local branch's commits ahead of HEAD and behind it (git 2.41 and later). */
export const COUNTS_ARGS = ['for-each-ref', `--format=%(refname:short)${SEP}%(ahead-behind:HEAD)`, 'refs/heads']

/** Each branch's counts from `COUNTS_ARGS` output, by name; a line that does not end in two numbers is skipped. */
export const parseCounts = (text: string): Record<string, Counts> =>
  Object.fromEntries(
    text.split('\n').flatMap(line => {
      const [name = '', ab = ''] = line.split(SEP)
      const m = /^(\d+) (\d+)$/.exec(ab.trim())
      return m && name ? [[name, { ahead: Number(m[1]), behind: Number(m[2]) }]] : []
    }),
  )

/** The lines of `git log --graph --format=<US>%h<US>%s<US>%D<US>%p`: a line without a commit is the graph alone. */
export const parseLog = (text: string): LogRow[] =>
  text.split('\n').filter(l => l.trim()).map(line => {
    const at = line.indexOf(SEP)
    if (at < 0) return { graph: clean(line.trimEnd()), hash: '', subject: '', refs: '', parents: [] }
    const [hash = '', subject = '', refs = '', parents = ''] = line.slice(at + 1).split(SEP)
    return { graph: clean(line.slice(0, at)), hash, subject: clean(subject), refs: clean(refs.replace(/HEAD -> /, '')), parents: parents.split(' ').filter(p => /^[0-9a-f]+$/.test(p)) }
  })

/**
 * One commit row of the drawn graph (phase 4 trial): `col` is the commit's lane; `top` the lanes that reach the row from above,
 * by the commit they wait for; `bottom` the lanes that leave it; `out` the lane of each parent in the list; `stubs` how many parents
 * are outside the list (a filter or the page end); `hot` lanes are on HEAD's first-parent chain. A lane with `fade: 'out'` in
 * `bottom` leaves the graph below this row; one with `fade: 'in'` in `top` enters it at this row (entry 036).
 */
export type Lane = { want: string; hot: boolean; fade?: 'in' | 'out' }
export type LaneRow = {
  col: number
  top: (Lane | null)[]
  bottom: (Lane | null)[]
  out: number[]
  stubs: number
  hash: string
  isMerge: boolean
  isHot: boolean
  isHead: boolean
}

/** Rows a lane stays drawn after it opens and before its commit; between those it is idle and gives its column up (entry 036). */
export const LANE_IDLE = 2

/**
 * Lays out lanes for commits in log order: each parent keeps the lane its first child gave it, a freed lane is reused. A lane that
 * waits more than 2 × LANE_IDLE rows for its commit fades out after LANE_IDLE rows and back in LANE_IDLE rows above the commit, so
 * old merge parents and far branch tips do not hold a column across the whole page. The hot chain never fades: it is HEAD's
 * first-parent chain, or the first-parent chain of `from` when that commit is in the list (entry 039: the picked commit).
 */
export const layoutLanes = (rows: { hash: string; parents: string[] }[], from = ''): LaneRow[] => {
  const listed = new Set(rows.map(r => r.hash))
  const at = new Map(rows.map((r, i) => [r.hash, i]))
  const byHash = new Map(rows.map(r => [r.hash, r]))
  const chain = new Set<string>()
  for (let c = byHash.get(from) ?? rows[0]; c; c = byHash.get(c.parents[0] ?? '')) {
    if (chain.has(c.hash)) break
    chain.add(c.hash)
  }
  const free = (lanes: unknown[]) => {
    const i = lanes.indexOf(null)
    return i < 0 ? lanes.length : i
  }
  type Slot = Lane & { since: number }
  const pub = (l: Slot | null): Lane | null => l && { want: l.want, hot: l.hot, ...(l.fade ? { fade: l.fade } : {}) }
  let lanes: (Slot | null)[] = []
  const hidden = new Map<string, Slot>()
  return rows.map((c, k) => {
    for (const [want, h] of hidden) {
      if ((at.get(want) ?? 0) - k > LANE_IDLE) continue
      lanes[free(lanes)] = { ...h, fade: 'in' }
      hidden.delete(want)
    }
    const top = lanes.map(pub)
    lanes = lanes.map(l => l && { want: l.want, hot: l.hot, since: l.since })
    let col = lanes.findIndex(l => l?.want === c.hash)
    if (col < 0) col = free(lanes)
    lanes = lanes.map(l => (l?.want === c.hash ? null : l))
    const out: number[] = []
    let stubs = 0
    c.parents.forEach((p, i) => {
      if (!listed.has(p)) {
        stubs++
        return
      }
      const hot = i === 0 && chain.has(c.hash) && chain.has(p)
      let j = i === 0 ? col : lanes.findIndex(l => l?.want === p)
      if (j < 0) j = free(lanes)
      lanes[j] = { want: p, hot: hot || !!lanes[j]?.hot, since: k }
      hidden.delete(p)
      out.push(j)
    })
    const bottom = lanes.map(l => {
      if (!l || l.hot || k - l.since < LANE_IDLE || (at.get(l.want) ?? 0) - k <= LANE_IDLE) return l
      hidden.set(l.want, l)
      return { ...l, fade: 'out' as const }
    })
    while (bottom.length && !bottom[bottom.length - 1]) bottom.pop()
    lanes = bottom.map(l => (l?.fade ? null : l))
    while (lanes.length && !lanes[lanes.length - 1]) lanes.pop()
    return { col, top, bottom: bottom.map(pub), out, stubs, hash: c.hash, isMerge: c.parents.length > 1, isHot: chain.has(c.hash), isHead: k === 0 }
  })
}

// The host's own accent blue (`rate_limit_fill`), the same hex in both themes: no theme key reaches an Svg.
const LANE_HOT = '#2a78d6'

/**
 * A row's lanes as SVG, `lanes` wide at `pitch` px each; lanes past `lanes` share its last column. Ink is `currentColor`. Line ends
 * are butt, not round: a round cap on a translucent lane doubled the ink where two rows meet and drew a dot at each join (owner shot).
 */
export const laneSvg = (r: LaneRow, lanes: number, pitch: number, height: number): string => {
  const x = (i: number) => pitch / 2 + Math.min(i, lanes - 1) * pitch
  const m = height / 2
  const ink = (hot: boolean | undefined) => (hot ? `stroke="${LANE_HOT}"` : 'stroke="currentColor" stroke-opacity=".32"')
  const p: string[] = []
  // Within one column the edge is a straight line, not a curve: the host's renderer strokes a cubic whose points all lie on one
  // line 2 px wide for 2 px at each end, which drew a bead where two rows meet (owner shot, Desktop 5.11492; reproduced).
  const curve = (x1: number, y1: number, x2: number, y2: number) =>
    x1 === x2 ? `M${x1} ${y1}V${y2}` : `M${x1} ${y1}C${x1} ${(y1 + y2) / 2} ${x2} ${(y1 + y2) / 2} ${x2} ${y2}`
  // An idle lane's ends are short dashes, the stub's ink: it fades in above its commit and out below its last drawn row.
  const dash = 'stroke="currentColor" stroke-opacity=".2" stroke-dasharray="2 2"'
  r.top.forEach((l, i) => {
    if (!l) return
    if (l.fade === 'in' && l.want !== r.hash) p.push(`<path d="M${x(i)} ${(m * 2) / 5}V${m}" ${dash}/>`)
    else p.push(`<path d="${l.want === r.hash ? curve(x(i), 0, x(r.col), m) : `M${x(i)} 0V${m}`}" ${ink(l.hot)}/>`)
  })
  // A lane that waits for the same commit above and below passes by, also when a parent edge of this row joins it.
  r.bottom.forEach((l, i) => {
    if (!l || r.top[i]?.want !== l.want) return
    p.push(l.fade === 'out' ? `<path d="M${x(i)} ${m}V${(m * 8) / 5}" ${dash}/>` : `<path d="M${x(i)} ${m}V${height}" ${ink(l.hot)}/>`)
  })
  r.out.forEach(j => p.push(`<path d="${curve(x(r.col), m, x(j), height)}" ${ink(r.bottom[j]?.hot && r.isHot)}/>`))
  if (r.stubs) p.push(`<path d="M${x(r.col)} ${m}V${m + m * 0.6}" stroke="currentColor" stroke-opacity=".2" stroke-dasharray="2 2"/>`)
  const at = `cx="${x(r.col)}" cy="${m}"`
  p.push(
    r.isMerge
      ? `<circle ${at} r="3.2" fill="none" stroke-width="1.6" ${r.isHot ? `stroke="${LANE_HOT}"` : 'stroke="currentColor" stroke-opacity=".6"'}/>`
      : `<circle ${at} r="${r.isHead ? 4.2 : 3.4}" ${r.isHot ? `fill="${LANE_HOT}"` : 'fill="currentColor" fill-opacity=".55"'}/>`,
  )
  const w = lanes * pitch
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${height}" viewBox="0 0 ${w} ${height}" fill="none" stroke-width="1.5" stroke-linecap="butt">${p.join('')}</svg>`
}

/**
 * A row's lanes as text for the terminal (entry 043): one glyph per lane and a joint between lanes, `●` the current commit, `○` a
 * commit, `│` a passing lane, `┆` one that fades, `╮ ╭` a lane that opens here, `╯ ╰` one that joins the commit, `─` between the
 * commit and those; grouped by ink, hot (the accent chain) or not, so each group is one Text.
 */
export const laneText = (r: LaneRow, lanes: number): { s: string; hot: boolean }[] => {
  const cells: { ch: string; hot: boolean }[] = []
  const joins: number[] = []
  for (let i = 0; i < lanes; i++) {
    const t = r.top[i]
    const b = r.bottom[i]
    if (i === r.col) cells.push({ ch: r.isHead ? '●' : '○', hot: r.isHot })
    else if (t && b) cells.push({ ch: t.fade === 'in' || b.fade === 'out' ? '┆' : '│', hot: !!(t.hot || b.hot) })
    else if (t || b) {
      joins.push(i)
      cells.push({ ch: t ? (i > r.col ? '╯' : '╰') : i > r.col ? '╮' : '╭', hot: !!(t ?? b)!.hot })
    } else cells.push({ ch: ' ', hot: false })
    cells.push({ ch: ' ', hot: false })
  }
  const lo = Math.min(r.col, ...joins)
  const hi = Math.max(r.col, ...joins)
  for (let i = lo; i < hi; i++) {
    cells[i * 2 + 1] = { ch: '─', hot: false }
    if (cells[i * 2]!.ch === ' ') cells[i * 2] = { ch: '─', hot: false }
  }
  cells.pop()
  const out: { s: string; hot: boolean }[] = []
  for (const c of cells) {
    const last = out.at(-1)
    if (last && last.hot === c.hot) last.s += c.ch
    else out.push({ s: c.ch, hot: c.hot })
  }
  return out
}

/** The refs of a row at the narrow lanes tier: the first one and how many more, so they do not push the subject out (owner shot, 38 columns). */
export const refsCut = (refs: string): string => {
  const all = refs.split(', ')
  return all.length > 1 ? `${all[0]} +${all.length - 1}` : refs
}

/**
 * Whether the search text reads as a commit hash: 7 to 40 hex digits, 7 being git's shortest default abbreviation, so words
 * such as `cafe` or `deadbeef`'s halves stay text. Only such text ever reaches git as a revision: it cannot start with `-`.
 */
export const isHash = (s: string): boolean => /^[0-9a-f]{7,40}$/i.test(s)

/**
 * The `git log` arguments for a filter. A person's text only reaches git attached to its flag (`--grep=`, `--author=`) or after
 * `--`, so no value can turn into an option. `from` is a full hash `rev-parse` resolved: the history starts there instead of at every ref.
 */
export const logArgs = (f: LogFilter, n: number, from?: string): string[] => {
  const grep = from ? '' : f.text
  return [
    'log',
    '--graph',
    f.dateOrder ? '--date-order' : '--topo-order',
    ...(f.firstParent ? ['--first-parent'] : []),
    ...(f.noMerges ? ['--no-merges'] : []),
    ...(grep || f.author ? ['-i', '-F'] : []),
    ...(grep ? [`--grep=${grep}`] : []),
    ...(f.author ? [`--author=${f.author}`] : []),
    `-n${n}`,
    `--format=${SEP}%h${SEP}%s${SEP}%D${SEP}%p`,
    ...(from ? [from] : ['HEAD', '--branches', '--remotes', '--tags']),
    '--',
    ...(f.path ? [f.path] : []),
  ]
}

/**
 * The `git show` arguments for a picked commit: its author, date, body and changed files, no diff. `sha` must pass `isHash`, so it
 * cannot start with `-`; it comes after every option and before `--`. No external diff or textconv driver runs. A merge lists its
 * files against its first parent: the default combined diff lists none for a clean merge. A git that refuses `--diff-merges` is
 * asked again without it (see readDetail).
 */
export const showArgs = (sha: string): string[] => [
  'show',
  '--no-ext-diff',
  '--no-textconv',
  '--no-color',
  '--name-status',
  '--diff-merges=first-parent',
  `--format=%an${SEP}%at${SEP}%b${END}`,
  sha,
  '--',
]

/** What `git show` with `showArgs` prints: the header up to the end mark, then one `<status>\t<path>[\t<new path>]` line per file. */
export const parseShow = (text: string): Omit<Detail, 'id'> => {
  const end = text.indexOf(END)
  const [author = '', at = '', body = ''] = (end < 0 ? '' : text.slice(0, end)).split(SEP)
  const files = (end < 0 ? '' : text.slice(end + 1))
    .split('\n')
    // On a git that refuses --diff-merges, a merge's combined list has one letter per parent (`MM`); a rename or copy carries a score (`R100`).
    .filter(l => /^[A-Z]+\d*\t/.test(l))
    .map(l => ({ status: l.slice(0, l.indexOf('\t')).replace(/\d+$/, ''), path: l.split('\t').at(-1)! }))
  return { author: clean(author), at: (Number(at) || 0) * 1000, body: clean(body).trim(), files }
}

/** `at` from `now` in words of `locale`, in the largest unit that fits: "3 days ago", "hace 3 días". */
export const ago = (at: number, now: number, locale: string): string => {
  const s = Math.round((at - now) / 1000)
  const units: [Intl.RelativeTimeFormatUnit, number][] = [['year', 31_536_000], ['month', 2_592_000], ['week', 604_800], ['day', 86_400], ['hour', 3_600], ['minute', 60], ['second', 1]]
  const [unit, n] = units.find(([, n]) => Math.abs(s) >= n) ?? ['second', 1]
  return new Intl.RelativeTimeFormat(locale, { numeric: 'auto' }).format(Math.round(s / n), unit)
}

/** The active filter in a few words, or '' when the history shows everything. */
export const filterText = (f: LogFilter, t: Strings): string =>
  [f.text && `"${f.text}"`, f.author && `${t.author} ${f.author}`, f.path, f.firstParent && t.firstParent, f.noMerges && t.noMerges, f.dateOrder && t.dateOrder]
    .filter(Boolean)
    .join(' · ')

/** The prompt box after a fill: the instruction alone when the box is empty or holds the pane's last one; else the owner's draft, then it. */
export const draftWith = (text: string, draft: string, last: string): string => {
  const d = draft.trim()
  return d === '' || d === last ? text : `${draft.trimEnd()}\n${text}`
}

const git = async ($: EngineInterface, cwd: string, args: string[], timeoutMs?: number) =>
  $.process.run([...GIT, ...args], { cwd, ...(timeoutMs ? { timeoutMs } : {}) })

/** Whether an operation is in progress or a file is unmerged: Commit and Stash are not offered then. */
const isMidOp = (r: Repo) => r.op !== null || r.unmerged.length > 0

/** Whether a path git printed is absolute, in either platform's form (`/r/.git`, `D:/r/.git`). */
const isAbsolute = (p: string) => /^([A-Za-z]:)?[\\/]/.test(p)

/**
 * The operation in progress, named as its git command so its `--continue` is `git <op> --continue`: `git am` first, since it
 * shares `rebase-apply/` with a rebase; then a rebase, since a rebase can stop on a merge; then a merge, a cherry-pick and a
 * revert, each by its file or its ref; then a cherry-pick or revert sequence by the first command of `sequencer/todo` (`pick`,
 * `revert`). Null when none, or when the path probe fails.
 */
const readOp = async ($: EngineInterface, root: string): Promise<Repo['op']> => {
  try {
    // A ref counts only when it resolves to an object name (SHA-1 or SHA-256).
    const isRef = (ref: string) =>
      git($, root, ['rev-parse', '--verify', '--quiet', ref]).then(r => r.exitCode === 0 && /^[0-9a-f]{40}([0-9a-f]{24})?$/.test(r.stdout.trim()), () => false)
    const [out, mergeRef, pickRef, revertRef] = await Promise.all([git($, root, OP_ARGS), ...HEADS.map(isRef)])
    const lines = out.stdout.split('\n').filter(Boolean)
    if (out.exitCode !== 0 || lines.length !== (OP_ARGS.length - 1) / 2) return null
    const path = (p: string) => (isAbsolute(p) ? p : `${root}/${p}`)
    const [merge, rebase, apply, am, pick, revert, seq] = await Promise.all(lines.map(p => $.fs.exists(path(p)).catch(() => false)))
    if (am) return 'am'
    if (rebase || apply) return 'rebase'
    if (merge || mergeRef) return 'merge'
    if (pick || pickRef) return 'cherry-pick'
    if (revert || revertRef) return 'revert'
    if (!seq) return null
    const first = (await $.fs.read(path(lines[6]!)).catch(() => '')).split('\n').map(l => l.trim()).find(l => l && !l.startsWith('#')) ?? ''
    return /^(pick|p)\s/.test(first) ? 'cherry-pick' : /^revert\s/.test(first) ? 'revert' : null
  } catch {
    return null
  }
}

/** The runner's outcome from its final reply: the `Done:` or `Stopped:` line, else its last line as a stop. It may quote git's error. */
export const outcomeOf = (answer: string, isAborted: boolean): { status: 'ok' | 'stop'; text: string } => {
  const lines = clean(answer).split('\n').map(l => l.trim()).filter(Boolean)
  const line = lines.find(l => /^(Done|Stopped):/i.test(l)) ?? lines.at(-1) ?? ''
  const ok = !isAborted && /^Done:/i.test(line)
  return { status: ok ? 'ok' : 'stop', text: line.replace(/^(Done|Stopped):\s*/i, '') || (isAborted ? 'aborted' : '?') }
}

// A run that has not reported after this long counts as lost: its buttons free up. A commit by Haiku takes seconds.
const STALE_MS = 5 * 60_000

/** Whether a running job has gone past the cutoff without its runner reporting; a job stored before `startedAt` existed counts too. */
export const isStale = (j: Job | null, now: number): boolean =>
  j?.status === 'running' && (typeof j.startedAt !== 'number' || now - j.startedAt >= STALE_MS)

/** The job once a turn with `agentId` ends: settled with its outcome if it is this job's runner, else null. */
export const settle = (j: Job | null, agentId: string, answer: string, isAborted: boolean): Job | null =>
  j?.status === 'running' && j.agentId !== '' && j.agentId === agentId ? { ...j, ...outcomeOf(answer, isAborted) } : null

type End = NonNullable<Job['ends']>[number]

/** The job with `end` kept on it while its commit's spawn has not answered with the runner's id, else null. */
export const keepEnd = (j: Job | null, end: End): Job | null =>
  j?.status === 'running' && j.agentId === '' && j.ends ? { ...j, ends: [...j.ends, end] } : null

/**
 * The job once its runner's id lands on the Commit that started at `startedAt` and still waits on its spawn; any other job (a
 * Fetch or a Commit that replaced it, one that settled) stays as it is. `done` is the job when the runner's end came first and was
 * kept, so the id settles it; `unmatched` are the other ends kept meanwhile, which may be an earlier runner's late report.
 */
export const adopt = (j: Job | null, agentId: string, startedAt: number): { job: Job | null; done: Job | null; unmatched: End[] } => {
  if (j?.status !== 'running' || j.agentId !== '' || j.startedAt !== startedAt) return { job: j, done: null, unmatched: [] }
  const { ends = [], ...rest } = j
  const end = ends.find(x => x.agentId === agentId)
  const job = { ...rest, agentId, ...(end ? outcomeOf(end.answer, end.isAborted) : {}) }
  return { job, done: end ? job : null, unmatched: ends.filter(x => x !== end) }
}

/**
 * Takes the job for `next` unless a live run holds it: null then. The check and the write are one `update`, so two presses before
 * a redraw start one run: no await sits between them. A stale Commit it replaces hands over the runner ends kept on it, for
 * reportLost to say before a reload; any other job hands over none.
 */
const claim = async ($: EngineInterface, next: Job): Promise<End[] | null> => {
  let kept: End[] | null = null
  await update($, job, j => {
    // The updater runs again on a version miss: the last run decides.
    kept = null
    if (j?.status === 'running' && !isStale(j, next.startedAt)) return j
    kept = j?.status === 'running' ? (j.ends ?? []) : []
    return next
  })
  return kept
}

/**
 * Fetches from every remote right here. A fetch runs no commit or push hook, so it needs no subagent; the reference-transaction
 * hook can still fire, since it runs for any command that updates refs (githooks).
 */
const fetchNow = async ($: EngineInterface): Promise<void> => {
  const r = await read($, repo)
  if (!r) return
  const t = await stringsOf($)
  const startedAt = await $.clock.now()
  const lost = await claim($, { label: t.act.fetch, agentId: '', status: 'running', text: t.run.fetch, startedAt, ask: t.ask.fetch })
  if (!lost) return
  await reportLost($, t, lost, false)
  let status: 'ok' | 'error' = 'error'
  let text: string
  try {
    const out = await git($, r.root, ['fetch', '--all', '--prune'], 120_000)
    status = out.exitCode === 0 ? 'ok' : 'error'
    text = status === 'ok' ? t.fetched : t.failed(clean(out.stderr).trim().split('\n').at(-1) ?? String(out.exitCode))
  } catch (err) {
    text = t.failed(err instanceof Error ? err.message : String(err))
  }
  await update($, job, j => ({ ...j!, status, text }))
  await load($)
}

/**
 * Hands the commit to the Haiku runner; if it cannot start, writes the instruction into the prompt instead. One try only: an auto
 * mode classifier that gave no verdict gave none again on a second try, and the pane cannot read the permission mode to skip it.
 */
const commitNow = async ($: EngineInterface): Promise<void> => {
  const r = await read($, repo)
  // A press from a pane drawn before an operation started commits nothing.
  if (!r || isMidOp(r)) return
  const t = await stringsOf($)
  const startedAt = await $.clock.now()
  const lost = await claim($, { label: t.act.commit, agentId: '', status: 'running', text: t.run.commit, startedAt, ask: t.ask.commit, ends: [] })
  if (!lost) return
  await reportLost($, t, lost, false)
  let why: string
  try {
    const res = await $.agent.spawn({ subagentType: RUNNER, model: 'haiku', description: 'git commit', prompt: t.ask.runCommit(r.staged > 0), cwd: r.root })
    if (res.agentId) {
      let got = null as ReturnType<typeof adopt> | null
      await update($, job, j => (got = adopt(j, res.agentId!, startedAt)).job)
      if (got?.done) await report($, got.done)
      await reportLost($, t, got?.unmatched ?? [], !!got?.done)
      return
    }
    why = res.deny ?? 'no agent id'
  } catch (err) {
    why = err instanceof Error ? err.message : String(err)
  }
  // A spawn that fails after its job was replaced leaves the newer job as it is. The ends kept while it ran go with the list.
  let kept: End[] = []
  await update($, job, j => {
    // The updater runs again on a version miss: the last run decides.
    kept = []
    if (j?.status !== 'running' || j.startedAt !== startedAt) return j
    const { ends = [], ...rest } = j
    kept = ends
    return { ...rest, status: 'error' as const, text: t.toPrompt(why) }
  })
  await fill($, t.ask.commit)
  await reportLost($, t, kept, false)
}

/** Reads the repository into the pane's state. */
const load = async ($: EngineInterface): Promise<void> => {
  const t = await stringsOf($)
  // A shell call starts a load while a filter's load may still run: only the newest one writes.
  const gen = await update($, loadGen, n => n + 1)
  const isNewest = async () => (await read($, loadGen)) === gen
  try {
    const cwd = await $.session.root()
    const top = await git($, cwd, ['rev-parse', '--show-toplevel', '--path-format=absolute', '--git-common-dir'])
    if (top.exitCode !== 0) {
      if (!(await isNewest())) return
      await update($, repo, () => null)
      await update($, error, () => t.notRepo(cwd))
      return
    }
    const [root = '', ...more] = top.stdout.split('\n').map(l => l.trim()).filter(Boolean)
    // The folder every worktree of the repository shares, so a star lands on one key in each. An older git echoes the
    // `--path-format` it does not know and prints the folder relative to the session's folder.
    const shared = more.at(-1) ?? root
    const commonDir = isAbsolute(shared) ? shared : `${cwd}/${shared}`
    const f = await read($, filter)
    // Text that reads as a hash and names a commit starts the history there; otherwise it is searched in messages.
    const hit = isHash(f.text) ? await git($, root, ['rev-parse', '--verify', '--quiet', `${f.text}^{commit}`]) : null
    const from = hit?.exitCode === 0 ? hit.stdout.trim() : undefined
    const [status, refs, log, saved, op] = await Promise.all([
      git($, root, ['status', '--porcelain=v2', '--branch']),
      git($, root, ['for-each-ref', `--format=%(HEAD)${SEP}%(refname:short)${SEP}%(upstream:short)`, 'refs/heads']),
      git($, root, logArgs(f, await read($, limit), from)),
      savedFavorites($, commonDir, root).catch(() => null),
      readOp($, root),
    ])
    if (status.exitCode !== 0) throw new Error(status.stderr.trim())
    if (refs.exitCode !== 0) throw new Error(refs.stderr.trim())
    if (!(await isNewest())) return
    await update($, favorites, () => favList(saved))
    const readAt = await $.clock.now()
    const prev = await read($, repo)
    const st = parseStatus(status.stdout)
    const rows = log.exitCode === 0 ? parseLog(log.stdout) : []
    // A hash opens its card once, on the first read that shows its row: a later read keeps Close or another pick. Only the named
    // commit's own row opens it: a filter such as No merges or an author can leave it out, and the first row is then an ancestor.
    // A read that does not show the row leaves the hash unused, so the card opens once the row shows.
    const last = await read($, hashFrom)
    const named = from && last !== from ? rows.find(x => x.hash && from.startsWith(x.hash)) : undefined
    if (named || last !== (from ?? '')) await update($, hashFrom, () => (named ? from! : ''))
    if (named) await update($, picked, () => ({ kind: 'commit', id: named.hash }))
    await update($, repo, () => ({
      root,
      commonDir,
      ...st,
      branches: parseBranches(refs.stdout),
      // The last counts stay until the counts read below replaces them, so they do not blink out on each read; counts read
      // in another work tree or against another HEAD would be wrong, so they go.
      counts: prev && prev.root === root && prev.oid === st.oid ? prev.counts : {},
      // A repository with no commits makes git log fail: the history is empty then.
      log: rows,
      readAt,
      op,
      unmerged: parseUnmerged(status.stdout),
    }))
    await update($, error, () => null)
    // A hash's pick is a pick: its card reads the detail unless it already holds that commit's.
    if (named && (await read($, detail))?.id !== named.hash) await readDetail($, named.hash)
    await readCounts($, root, isNewest)
  } catch (err) {
    if (await isNewest()) await update($, error, () => t.readFailed(clean(err instanceof Error ? err.message : String(err))))
  }
}

/**
 * Reads each branch's counts against HEAD after the pane has drawn the tree: in the same read they doubled the load (see the
 * README's Develop section). A failed read (git before 2.41, an unborn HEAD, a timeout) leaves the tree without counts and shows no error.
 */
const readCounts = async ($: EngineInterface, root: string, isNewest: () => Promise<boolean>): Promise<void> => {
  let counts: Record<string, Counts> = {}
  try {
    const out = await git($, root, COUNTS_ARGS, COUNTS_MS)
    if (out.exitCode === 0) counts = parseCounts(out.stdout)
  } catch {
    // No counts.
  }
  if (await isNewest()) await update($, repo, x => x && { ...x, counts })
}

/**
 * Reads a picked commit's detail with `git show`. Only a pick starts it: a row press, or a load whose hash opened the card. A read that ends after another pick
 * writes nothing, so it cannot overwrite the newer card.
 */
const readDetail = async ($: EngineInterface, id: string): Promise<void> => {
  const r = await read($, repo)
  if (!r || !isHash(id)) return
  try {
    let out = await git($, r.root, showArgs(id))
    // A git that does not know --diff-merges refuses the whole show. Without it, a merge lists only the files it resolved by hand,
    // one letter per parent, and a clean merge lists none.
    if (out.exitCode !== 0) out = await git($, r.root, showArgs(id).filter(a => !a.startsWith('--diff-merges')))
    const p = await read($, picked)
    if (out.exitCode === 0 && p?.kind === 'commit' && p.id === id) await update($, detail, () => ({ id, ...parseShow(out.stdout) }))
  } catch {
    // The card keeps the subject the log read.
  }
}

/** Changes the history's filter and reads it again; a new filter starts from the first page. */
const refilter = async ($: EngineInterface, fn: (f: LogFilter) => LogFilter): Promise<void> => {
  await update($, filter, fn)
  await update($, limit, () => LOG_MAX)
  await load($)
}

const check = async ($: EngineInterface): Promise<void> => {
  try {
    const r = await git($, await $.session.root(), ['rev-parse', '--is-inside-work-tree'])
    await update($, isRepo, () => r.exitCode === 0)
  } catch {
    await update($, isRepo, () => false)
  }
}

// The pane opens before the read, so it draws the tree as soon as that lands, not after the counts read that follows.
const open = async ($: EngineInterface): Promise<void> => {
  // With lanes on the pane asks for a wider dock; a width the person dragged wins (not yet seen on Desktop whether it is honored).
  await $.ui.open({ id: PANE, title: 'Git', ...((await read($, view)).lanes !== false ? { columns: 56 } : {}) })
  await update($, isOpen, () => true)
  await load($)
}

// `$.store` is one file for every project, so each repository keeps its favorites under its own key: its shared Git folder.
const favKey = (dir: string) => `favorites:${dir}`
const favList = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [])

/**
 * The stored favorites. While the shared key is unset, the lists saved before under this work tree's root and under the main
 * work tree's root (the shared folder's parent) are read together, and the first star writes them to the shared key.
 */
const savedFavorites = async ($: EngineInterface, commonDir: string, root: string): Promise<unknown> => {
  const shared = await $.store.get(favKey(commonDir))
  if (shared !== undefined) return shared
  const roots = new Set([root, commonDir.replace(/[\\/]\.git$/, '')])
  const lists = await Promise.all([...roots].map(async d => favList(await $.store.get(favKey(d)))))
  return [...new Set(lists.flat())]
}

/**
 * Stars or unstars a branch. It changes the stored list, not this session's copy, so a star another session added since is kept.
 * A store read that fails throws before the write, so it never erases the saved list.
 */
const toggleFavorite = async ($: EngineInterface, name: string): Promise<void> => {
  const r = await read($, repo)
  if (!r) return
  const f = favList(await savedFavorites($, r.commonDir, r.root))
  const next = f.includes(name) ? f.filter(x => x !== name) : [...f, name]
  await $.store.set(favKey(r.commonDir), next)
  await update($, favorites, () => next)
}

const close = async ($: EngineInterface): Promise<void> => {
  await $.ui.close({ id: PANE })
  await update($, isOpen, () => false)
}

/**
 * Stages or unstages one tracked file right here: `git add -- <path>` or `git restore --staged -- <path>`, each undone by the
 * other, so a wrong press costs one more press. The path always follows `--`, so a name that looks like an option is a path.
 * A refusal is toasted; the repository is read again either way.
 */
const stageNow = async ($: EngineInterface, path: string, isStaged: boolean): Promise<void> => {
  const r = await read($, repo)
  if (!r) return
  const t = await stringsOf($)
  try {
    const out = await git($, r.root, isStaged ? ['restore', '--staged', '--', path] : ['add', '--', path])
    if (out.exitCode !== 0) await $.ui.toast(t.failed(clean(out.stderr).trim().split('\n').at(-1) ?? String(out.exitCode)))
  } catch (err) {
    await $.ui.toast(t.failed(err instanceof Error ? err.message : String(err)))
  }
  await load($)
}

/**
 * Renames a branch right here: `git branch -m -- <old> <new>`, undone by the same field with the old name. Both names follow
 * `--`, so a name that looks like an option is a name. An empty or unchanged name only closes the field. A refusal is toasted;
 * the repository is read again either way, and the card follows the new name.
 */
const renameNow = async ($: EngineInterface, from: string, to: string): Promise<void> => {
  const r = await read($, repo)
  await update($, renaming, () => null)
  const name = to.trim()
  if (!r || !name || name === from) return
  const t = await stringsOf($)
  try {
    const out = await git($, r.root, ['branch', '-m', '--', from, name])
    if (out.exitCode !== 0) await $.ui.toast(t.failed(clean(out.stderr).trim().split('\n').at(-1) ?? String(out.exitCode)))
    else await update($, picked, p => (p?.kind === 'branch' && p.id === from ? { kind: 'branch' as const, id: name } : p))
  } catch (err) {
    await $.ui.toast(t.failed(err instanceof Error ? err.message : String(err)))
  }
  await load($)
}

/** Writes the instruction into the prompt box for the owner to read and send; the pane runs no Git write beyond Fetch, Stage, Unstage and Rename. */
const fill = async ($: EngineInterface, text: string): Promise<void> => {
  const box = await $.prompt.read()
  await $.prompt.fill({ text: draftWith(text, box.text, await read($, lastFill)), mode: 'replace' })
  await update($, lastFill, () => text)
}

/** Shows a settled run's outcome and reads the repository again; a stop hands the task to the main session, with its reason. */
const report = async ($: EngineInterface, done: Job): Promise<void> => {
  await $.ui.toast(`${done.label}: ${done.text}`)
  if (done.status === 'stop') await fill($, (await stringsOf($)).escalate(done.ask, done.text))
  await load($)
}

/** What a runner did, said when its end matches no job that waits on it: a run that went lost may still have committed. */
const lostText = (t: Strings, end: End) => `${t.act.commit}: ${outcomeOf(end.answer, end.isAborted).text}`

/**
 * Says what each of `ends` did that a runner of this pane gave, kept on a Commit while its spawn ran: its commit may have
 * landed. Then reads the repository again, unless `isReloaded` says a report already did.
 */
const reportLost = async ($: EngineInterface, t: Strings, ends: End[], isReloaded: boolean): Promise<void> => {
  const lost: End[] = []
  for (const x of ends) if (await isRunner($, x.agentId)) lost.push(x)
  for (const x of lost) await $.ui.toast(lostText(t, x))
  if (lost.length > 0 && !isReloaded) await load($)
}

/** Whether the agent is a runner this pane spawned, by its type in the session's list; false when the list cannot be read. */
const isRunner = async ($: EngineInterface, agentId: string): Promise<boolean> =>
  (await $.agent.list().catch(() => [])).some(a => a.id === agentId && a.type === RUNNER)

const cut = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, Math.max(0, n - 1))}…`)

export const register: Register = on => {
  on('session.start', async ($, e, next) => {
    await $.command.register({ name: 'git-pane', description: (await stringsOf($)).description })
    await check($)
    const r = await next(e)
    try {
      await $.agent.register({
        name: 'runner',
        description: 'Carries out one mechanical Git task for the Git pane.',
        prompt: RUNNER_PROMPT,
        tools: ['Bash'],
        model: 'haiku',
        effort: 'low',
        omitClaudeMd: true,
      })
    } catch (err) {
      $.ui.log(`git-pane: runner not registered: ${err instanceof Error ? err.message : String(err)}`, { to: 'debug' })
    }
    return r
  })

  // A failed hook would offer the runner: the catch keeps it hidden.
  on('agent.offer', { agent: RUNNER }, () => ({ isOffered: false })).catch(() => ({ isOffered: false }))

  on('command.run', { command: 'git-pane' }, async $ => {
    await open($)
    return {}
  })

  on('ui.render', { component: 'SessionMode' }, async ($, e, next) => {
    const r = await next(e)
    if (!(await read($, isRepo))) return r
    const { Box, Button } = $.ui.resolve(e)
    const up = await read($, isOpen)
    return (
      <Box flexDirection="row" gap={1}>
        {r}
        <Button key="git-toggle" plain dimColor={!up} onPress={() => (up ? close($) : open($))}>Git</Button>
      </Box>
    )
  })

  on('ui.close', async ($, e, next) => {
    const r = await next(e)
    if (e.id === PANE) await update($, isOpen, () => false)
    return r
  }).catch(($, e, next) => next(e)) // a pane state write that fails never holds up the close; next replays its result

  on('turn.complete', async ($, e, next) => {
    const r = await next(e)
    if (!e.agentId) {
      await ((await read($, isOpen)) ? load($) : check($))
      return r
    }
    // The runner's end: show its outcome and read the repository again. One that ends before the spawn answered with its id is
    // kept on the job, and commitNow settles it once the id lands, or reports it as lost when it is another runner's. The check
    // and the write are one update, as in claim.
    const end = { agentId: e.agentId, answer: e.answer, isAborted: e.isAborted || e.reason !== 'answer' }
    let done: Job | null = null
    let isKept = false
    const now = await read($, job)
    if (settle(now, end.agentId, end.answer, end.isAborted) || keepEnd(now, end)) {
      await update($, job, j => {
        done = settle(j, end.agentId, end.answer, end.isAborted)
        const kept = done ? null : keepEnd(j, end)
        isKept = kept !== null
        return done ?? kept ?? j
      })
    }
    if (done) await report($, done)
    else if (!isKept && (await isRunner($, e.agentId))) {
      // A run that went lost had its job replaced (a Fetch, a new Commit), yet its commit may have landed: say what it did and read again.
      await $.ui.toast(lostText(await stringsOf($), end))
      await load($)
    }
    return r
  })

  // Claude runs Git from a shell: read again after each shell call while the pane is open. No file-watch event exists.
  on('tool.call', { tool: /^(Bash|PowerShell)$/ }, async ($, e, next) => {
    const r = await next(e)
    // Not awaited: Claude's tool result does not wait on the pane's reads.
    if (await read($, isOpen)) void load($).catch(() => {})
    return r
  }).catch(($, e, next) => next(e)) // a pane read that fails never holds up the tool; next replays its result

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const ui = $.ui.resolve(e)
    const { Box, Button, Text } = ui
    const t = await stringsOf($)
    const r = await read($, repo)
    const err = await read($, error)
    const p = await read($, picked)
    const det = await read($, detail)
    const rn = await read($, renaming)
    const v = await read($, view)
    const isTerminal = e.surface === 'terminal'
    const cols = e.props.bodyColumns
    const refresh = <Button key="refresh" label={t.refresh} onPress={() => load($)} />

    if (err !== null) {
      return (
        <Box flexDirection="column" gap={1}>
          <Text>{err}</Text>
          <Box>{refresh}</Box>
        </Box>
      )
    }
    if (r === null) return <Text color="subtle">{t.reading}</Text>

    // Without a current branch (detached), the actions that name one are left out.
    const cur = r.branch ?? ''
    const onBranch = r.branch !== null
    const j = await read($, job)
    const now = await $.clock.now()
    const lost = isStale(j, now)
    const busy = j?.status === 'running' && !lost
    // A history with no forks draws only a column of `*`: it adds nothing, so it is left out.
    const isLinear = r.log.every(x => x.graph.trim() === '*')
    const pick = (x: PaneSelection | null) => update($, picked, () => x)
    const isPicked = (kind: PaneSelection['kind'], id: string) => p?.kind === kind && p.id === id
    const action = (key: string, label: string, text: string) => (
      <Button key={key} plain dimColor onPress={() => fill($, text)}>{label}</Button>
    )
    const row = (key: string, children: ReturnType<typeof Box>[]) => (
      <Box key={key} flexDirection="row" flexWrap="wrap" columnGap={1} rowGap="xs">{children}</Box>
    )
    // A section absent from a stored view (`stage`) is open.
    const isShown = (id: 'stage' | 'branches' | 'history') => v[id] !== false
    const head = (id: 'stage' | 'branches' | 'history', title: string, n: number, extra?: ReturnType<typeof Box>) => (
      <Box key={`head-${id}`} flexDirection="row" justifyContent="space-between" alignItems="center" marginTop="md">
        <Button key={`sec-${id}`} plain dimColor onPress={() => update($, view, w => ({ ...w, [id]: w[id] === false }))}>
          {`${title} ${isShown(id) ? '▾' : '▸'}`}
        </Button>
        <Text size="footnote" color="subtle" tabular>{String(n)}</Text>
        {extra}
      </Box>
    )

    const favs = await read($, favorites)
    const folders = v.folders ?? []
    // A branch row: `name` is what is left of the branch's name under its folder. A favorite shows a star in place of the dot.
    const branchRow = (b: Branch, name: string, depth: number) => {
      const c = r.counts[b.name]
      const ab = c && (c.ahead > 0 || c.behind > 0) ? `↑${c.ahead} ↓${c.behind}` : ''
      const label = isTerminal ? cut(clean(name), cols - 5 - depth * 2 - (ab ? ab.length + 1 : 0)) : clean(name)
      return (
        // One column in: a section head is a Button, whose label sits one column in from the row (owner shot, 2026-11-05).
        <Box key={`b-${b.name}`} flexDirection="row" gap={1} paddingLeft={depth * 2 + 1}>
          <Text color={b.isCurrent ? 'success' : 'subtle'}>{favs.includes(b.name) ? '★' : b.isCurrent ? '●' : '○'}</Text>
          <Box flexGrow={1} minWidth={0}>
            <Button key={`branch-${b.name}`} plain hover={{ underline: true }} onPress={() => pick(isPicked('branch', b.name) ? null : { kind: 'branch', id: b.name })}>
              <Text weight={b.isCurrent || isPicked('branch', b.name) ? 'medium' : 'regular'}>{label}</Text>
            </Button>
          </Box>
          {/* Entry 038: the counts against HEAD explain themselves on press, as the upstream counts do (owner, 2026-11-05). */}
          {ab && c && (
            <Button key={`x-counts-${b.name}`} plain dimColor hover={{ underline: true }} onPress={() => fill($, t.ask.explainBranchCounts(c.ahead, c.behind, b.name))}>
              <Text size="footnote" color="subtle" tabular>{ab}</Text>
            </Button>
          )}
          {b.upstream && !isTerminal && <Text size="footnote" color="subtle" wrap="truncate-end">{clean(b.upstream)}</Text>}
        </Box>
      )
    }
    const branchItem = (b: Branch, name: string, depth: number) => withCard(`bw-${b.name}`, branchRow(b, name, depth), isPicked('branch', b.name))
    // A folder per name prefix (`feature/`), closed until pressed, with how many branches it holds.
    const folderRow = (d: string, name: string, n: number, depth: number) => {
      const isShown = folders.includes(d)
      return (
        <Box key={`d-${d}`} flexDirection="row" justifyContent="space-between" alignItems="center" paddingLeft={depth * 2}>
          <Button key={`folder-${d}`} plain dimColor onPress={() => update($, view, w => ({ ...w, folders: isShown ? (w.folders ?? []).filter(x => x !== d) : [...(w.folders ?? []), d] }))}>
            {`${clean(name)} ${isShown ? '▾' : '▸'}`}
          </Button>
          <Text size="footnote" color="subtle" tabular>{String(n)}</Text>
        </Box>
      )
    }
    // The branches under `prefix`: its folders first, the open ones with their branches under them, then the branches at this level.
    const tree = (prefix: string, list: Branch[], depth: number): ReturnType<typeof Box>[] => {
      const dirs = new Map<string, Branch[]>()
      const here: Branch[] = []
      for (const b of list) {
        const i = b.name.indexOf('/', prefix.length)
        if (i < 0) here.push(b)
        else {
          const d = b.name.slice(0, i + 1)
          dirs.set(d, [...(dirs.get(d) ?? []), b])
        }
      }
      return [
        ...[...dirs].flatMap(([d, bs]) => [folderRow(d, d.slice(prefix.length), bs.length, depth), ...(folders.includes(d) ? tree(d, bs, depth + 1) : [])]),
        ...here.map(b => branchItem(b, b.name.slice(prefix.length), depth)),
      ]
    }

    // Phase 4 (adopted, entry 036), Desktop only and on unless switched off: the graph as one Svg per commit row, so the graph-only
    // lines go. The tier follows the pane's width: 48 columns and up a 12 px pitch with the hash and every ref, 32 to 47 an 8 px pitch
    // with at most 5 lanes, no hash and one ref, under 32 no graph.
    const commitRows = r.log.filter(x => x.hash)
    // Entry 043: the terminal draws the same layout as text glyphs, one row per commit, since an Svg is Desktop only.
    const lanesOn = v.lanes !== false && (isTerminal || 'Svg' in ui)
    // Entry 041: the History head is a keyed Box, so a hover over it reveals this card (display none → flex), placed under
    // the head over the first rows; no hook runs and nothing crosses to the plugin. Only with lanes on, which the glyphs are for.
    // A dock pane draws the card in place and as written: with no background the rows under it read through its text (owner
    // shot, Desktop 5.11492). So it takes the panel surface key, which inside a pane draws the pane's own color (owner shot
    // after this fix, dark), and each row has a key. The surface key is untyped: scripts/mod-colors.allow.json lists it.
    const legend = lanesOn && !isTerminal ? (
      <Box position="absolute" top={1} left={1} display="none" hover={{ display: 'flex' }} flexDirection="column" borderStyle="round" borderColor="promptBorder" backgroundColor="composerSidebarBackground" paddingX={1}>
        {([['●', t.legend.current], ['○', t.legend.commit], ['│', t.legend.hot], ['┆', t.legend.fade]] as const).map(([g, s]) => (
          <Box key={`lg-${g}`} flexDirection="row" gap={1}>
            <Text color="subtle">{g}</Text>
            <Text size="footnote">{s}</Text>
          </Box>
        ))}
      </Box>
    ) : undefined
    const tier = cols >= 48 ? { pitch: 12, cap: 12, hash: true } : cols >= 32 ? { pitch: 8, cap: 5, hash: false } : null
    // Entry 039: with a commit card open, the blue chain is that commit's ancestry, so a line can be followed from any commit.
    const laid = lanesOn && tier ? layoutLanes(commitRows, p?.kind === 'commit' ? p.id : '') : []
    const laneCount = tier ? Math.min(tier.cap, Math.max(1, ...laid.map(l => Math.max(l.top.length, l.bottom.length, l.col + 1)))) : 0
    const LANE_H = 24

    // A line of the graph: its characters in the monospaced face, then the commit as a button. A line with no commit is the graph alone.
    // With lanes on, each commit row starts with its Svg in place of the text graph.
    const logRow = (x: LogRow, i: number) => {
      const graph = <Text key={`g-${i}`} mono color="subtle">{x.graph}</Text>
      if (!x.hash) return <Box key={`l-${i}`} flexDirection="row">{graph}</Box>
      const lane = lanesOn ? laid[i] : undefined
      const graphWidth = lane ? laneCount * 2 : isLinear ? 0 : x.graph.length + 1
      const subject = isTerminal ? cut(x.subject, cols - graphWidth - x.hash.length - (x.refs ? x.refs.length + 3 : 0) - 2) : x.subject
      return (
        <Box key={`l-${i}`} flexDirection="row" gap={1} paddingLeft={1} alignItems={lanesOn ? 'center' : undefined}>
          {lane && !isTerminal && 'Svg' in ui && <ui.Svg key={`lane-${x.hash}`} source={laneSvg(lane, laneCount, tier!.pitch, LANE_H)} alt={t.lane} width={laneCount * tier!.pitch} height={LANE_H} />}
          {lane && isTerminal && (
            <Text key={`tl-${i}`} mono>
              {laneText(lane, laneCount).map((g, j) => <Text key={`tl-${i}-${j}`} color={g.hot ? 'suggestion' : 'subtle'}>{g.s}</Text>)}
            </Text>
          )}
          {!lanesOn && !isLinear && graph}
          <Box flexGrow={1} minWidth={0}>
            <Button key={`commit-${x.hash}`} plain hover={{ underline: true }} onPress={() => (isPicked('commit', x.hash) ? pick(null) : pick({ kind: 'commit', id: x.hash }).then(() => readDetail($, x.hash)))}>
              {(!lanesOn || tier?.hash) && <Text color="subtle">{x.hash} </Text>}
              {/* Under 32 columns the refs would push the subject out of the row (owner shot), so the trial leaves them out there. */}
              {x.refs && !(lanesOn && !tier) ? <Text weight="medium">{`(${lanesOn && !tier?.hash ? refsCut(x.refs) : x.refs}) `}</Text> : ''}
              <Text weight={isPicked('commit', x.hash) ? 'medium' : 'regular'}>{subject}</Text>
            </Button>
          </Box>
          {/* Entry 039: a lane that fades out under this row says where it goes, at the row's end: the hash it waits for. A press
              picks that commit, so its card opens and the blue chain follows it. An Svg takes no press, so the marker is a Button. */}
          {lane?.bottom.filter(l => l?.fade === 'out').map(l => (
            <Button key={`x-fade-${x.hash}-${l!.want}`} plain dimColor hover={{ underline: true }} onPress={() => pick({ kind: 'commit', id: l!.want }).then(() => readDetail($, l!.want))}>
              <Text size="footnote" color="subtle" tabular>{`⋯ ${l!.want}`}</Text>
            </Button>
          ))}
        </Box>
      )
    }

    const card = (x: PaneSelection) => {
      const isBranch = x.kind === 'branch'
      const b = isBranch ? r.branches.find(y => y.name === x.id) : undefined
      const c = isBranch ? undefined : r.log.find(y => y.hash === x.id)
      if (isBranch ? !b : !c) return null
      // The star toggle says its state in its text (rule 10a): ★ starred, ☆ not.
      const isFav = favs.includes(x.id)
      const star = (
        <Button key="a-fav" plain dimColor={!isFav} onPress={() => toggleFavorite($, x.id)}>{`${isFav ? '★' : '☆'} ${t.act.favorite}`}</Button>
      )
      // Entry 042: Rename opens a field under the actions; Enter runs the write, an empty or unchanged name closes it.
      const renameField = isBranch && rn !== null && 'Input' in ui && (
        <Box key="rename-row" flexShrink={0} marginTop={isTerminal ? 0 : 0.4}>
          <ui.Input
            key="rename-name"
            placeholder={t.renameTo}
            value={rn}
            submitLabel={t.act.rename}
            onInput={(s: string) => update($, renaming, () => s)}
            onSubmit={(s: string) => renameNow($, x.id, s)}
          />
        </Box>
      )
      const renameButton = (
        <Button key="a-rename" plain dimColor={rn === null} onPress={() => update($, renaming, y => (y === null ? x.id : null))}>{t.act.rename}</Button>
      )
      const actions = isBranch
        ? [star, renameButton, ...(b!.isCurrent
          ? r.upstream
            ? [action('a-pull', t.act.pull, t.ask.pull(cur)), action('a-push', t.act.push, t.ask.push(cur)), action('a-pr', t.act.pr, t.ask.pr(cur, r.upstream))]
            : [action('a-publish', t.act.publish, t.ask.publish(cur))]
          : [
              action('a-checkout', t.act.checkout, t.ask.checkout(x.id)),
              ...(onBranch ? [action('a-merge', t.act.merge, t.ask.merge(x.id, cur)), action('a-rebase', t.act.rebase, t.ask.rebase(x.id, cur))] : []),
              action('a-delete', t.act.deleteBranch, t.ask.deleteBranch(x.id)),
            ])]
        : [
            // Entry 040: the commit HEAD points to, on a branch, undoes itself softly to its first parent; a root has none.
            ...(onBranch && r.oid.startsWith(x.id) && c!.parents[0]
              ? [action('a-undo', t.act.undo, t.ask.undo(x.id, c!.parents[0], cur, r.changes > 0, r.upstream !== '' && r.ahead === 0))]
              : []),
            action('a-checkout', t.act.checkout, t.ask.checkoutCommit(x.id)),
            action('a-new', t.act.newBranch, t.ask.newBranch(x.id)),
            ...(onBranch ? [action('a-pick', t.act.cherryPick, t.ask.cherryPick(x.id, cur))] : []),
            action('a-revert', t.act.revert, t.ask.revert(x.id)),
            ...(onBranch ? [action('a-reset', t.act.reset, t.ask.reset(x.id, cur))] : []),
          ]
      // The detail git show read on pick, once it is this commit's. A file press asks the main session for its diff in this
      // commit; the pane draws no diff (rule 9) and runs no git for it.
      const dt = !isBranch && det?.id === x.id ? det : null
      // A commit that touches hundreds of files lists the first ones and counts the rest.
      const files = dt ? dt.files.slice(0, FILES_MAX) : []
      const hidden = dt ? dt.files.length - files.length : 0
      const fileRow = (f: Detail['files'][number], i: number) => (
        <Box key={`file-${i}`} flexDirection="row" gap={1}>
          <Text mono color="subtle">{f.status}</Text>
          <Box flexGrow={1} minWidth={0}>
            <Button key={`diff-${f.path}`} plain hover={{ underline: true }} onPress={() => fill($, t.ask.fileDiff(f.path, x.id))}>
              {/* The card's border and padding take four columns. */}
              <Text>{isTerminal ? cut(clean(f.path), cols - 4 - f.status.length - 1) : clean(f.path)}</Text>
            </Button>
          </Box>
        </Box>
      )
      return (
        <Box key="card" flexDirection="column" flexShrink={0} marginY={isTerminal ? 0 : 0.4} borderStyle="round" borderColor="promptBorder" paddingX={1}>
          <Box key="card-head" flexDirection="row" justifyContent="space-between" alignItems="center">
            <Text size="footnote">{isBranch ? t.branch(clean(x.id)) : t.commit(x.id)}</Text>
            <Button key="card-close" plain dimColor label={t.close} onPress={() => pick(null)} />
          </Box>
          <Text weight="medium" wrap={dt ? 'wrap' : 'truncate-end'}>{isBranch ? (b!.isCurrent ? `${clean(x.id)} · ${t.current}` : clean(x.id)) : c!.subject}</Text>
          {dt && <Text size="footnote" color="subtle">{`${dt.author} · ${ago(dt.at, now, t.locale)}`}</Text>}
          {dt?.body && <Text wrap="wrap">{dt.body}</Text>}
          {dt && dt.files.length > 0 && (
            <Box key="card-files" flexDirection="column">
              {files.map(fileRow)}
              {hidden > 0 && <Text size="footnote" color="subtle">{t.moreFiles(hidden)}</Text>}
            </Box>
          )}
          {row('card-actions', actions)}
          {renameField}
        </Box>
      )
    }

    // The picked row's actions open right under it, so they show where the press was.
    const withCard = (key: string, line: ReturnType<typeof Box>, showCard: boolean) =>
      showCard && p !== null ? <Box key={key} flexDirection="column">{line}{card(p)}</Box> : line

    const time = new Date(r.readAt).toTimeString().slice(0, 5)
    const commits = r.log.filter(x => x.hash).length
    const f = await read($, filter)
    const n = await read($, limit)
    const d = await read($, draft)
    const active = filterText(f, t)
    const unmerged = r.unmerged.slice(0, FILES_MAX)
    const moreUnmerged = r.unmerged.length - unmerged.length
    const canCommit = r.changes > 0 && !isMidOp(r)

    // Entry 037: the tracked changes in two lists, by the side of `XY` that holds a change; a file changed on both sides is in
    // both. Each row's button stages or unstages that file here and reads again, so the row moves to the other list. Desktop's
    // Cambios lists the same files flat, with no index side and no control that writes it (owner shots, 2026-11-05).
    const stageRow = (c: Change, isStaged: boolean) => {
      const letter = isStaged ? c.xy[0]! : c.xy[1]!
      const label = isStaged ? t.act.unstage : t.act.stage
      return (
        <Box key={`${isStaged ? 'staged' : 'unstaged'}-${c.path}`} flexDirection="row" gap={1}>
          <Text mono color="subtle">{letter}</Text>
          <Box flexGrow={1} minWidth={0}>
            <Text wrap="truncate-end">{isTerminal ? cut(clean(c.path), cols - label.length - 6) : clean(c.path)}</Text>
          </Box>
          <Button key={`${isStaged ? 'unstage' : 'stage'}-${c.path}`} plain dimColor onPress={() => stageNow($, c.path, isStaged)}>{label}</Button>
        </Box>
      )
    }
    const stageList = (key: 'staged' | 'notStaged', list: Change[], isStaged: boolean) =>
      list.length > 0 && (
        <Box key={`list-${key}`} flexDirection="column" paddingLeft={1}>
          <Text size="footnote" color="subtle">{t[key]}</Text>
          {list.slice(0, FILES_MAX).map(c => stageRow(c, isStaged))}
          {list.length > FILES_MAX && <Text size="footnote" color="subtle">{t.moreFiles(list.length - FILES_MAX)}</Text>}
        </Box>
      )
    const stage = r.files.length > 0 && [
      head('stage', t.stage, r.files.length),
      isShown('stage') && (
        <Box key="stage" flexDirection="column" gap="xs">
          {stageList('staged', r.files.filter(c => c.xy[0] !== '.'), true)}
          {stageList('notStaged', r.files.filter(c => c.xy[1] !== '.'), false)}
        </Box>
      ),
    ]

    // Each field applies on Enter, not on each key: a filtered read of a large history takes a moment. What is typed
    // is kept as a draft, since the pane redraws after every shell call and a field shows only the value drawn.
    // An Input sits alone in its row (rule 10), a little lower on Desktop so its focus glow is not clipped.
    const field = (key: 'text' | 'author' | 'path', placeholder: string) =>
      'Input' in ui && (
        <Box key={`f-${key}`} flexShrink={0} marginTop={isTerminal ? 0 : 0.4}>
          <ui.Input
            key={`filter-${key}`}
            placeholder={placeholder}
            value={d[key]}
            submitLabel={t.apply}
            onInput={(s: string) => update($, draft, x => ({ ...x, [key]: s }))}
            onSubmit={(s: string) => update($, draft, x => ({ ...x, [key]: s.trim() })).then(() => refilter($, x => ({ ...x, [key]: s.trim() })))}
          />
        </Box>
      )
    // A toggle says its state in its text (rule 10a): ◉ on, ○ off.
    const toggle = (key: 'firstParent' | 'noMerges' | 'dateOrder', label: string) => (
      <Button key={`o-${key}`} plain dimColor={!f[key]} onPress={() => refilter($, x => ({ ...x, [key]: !x[key] }))}>
        {`${f[key] ? '◉' : '○'} ${label}`}
      </Button>
    )
    const filters = v.history && (
      // Rule 11a: the controls of one section `xs` apart, and `xs` before the history rows.
      <Box key="filters" flexDirection="column" gap="xs" marginBottom="xs">
        {field('text', t.search)}
        <Button key="sec-options" plain dimColor onPress={() => update($, view, w => ({ ...w, options: !w.options }))}>
          {`${t.options} ${v.options ? '▾' : '▸'}`}
        </Button>
        {v.options && field('author', t.author)}
        {v.options && field('path', t.path)}
        {v.options && row('toggles', [
          toggle('firstParent', t.firstParent),
          toggle('noMerges', t.noMerges),
          toggle('dateOrder', t.dateOrder),
          <Button key="o-lanes" plain dimColor={v.lanes === false} onPress={() => update($, view, w => ({ ...w, lanes: w.lanes === false }))}>
            {`${v.lanes === false ? '○' : '◉'} ${t.lanes}`}
          </Button>,
        ])}
        {lanesOn && !tier && <Text key="lanes-width" size="footnote" color="subtle" tabular>{t.widen}</Text>}
        {active && (
          <Box key="active" flexDirection="row" gap={1}>
            <Box flexGrow={1} minWidth={0}>
              <Text size="footnote" color="subtle" wrap="truncate-end">{t.filtered(active)}</Text>
            </Box>
            <Button key="f-clear" plain dimColor label={t.clear} onPress={() => update($, draft, () => ({ text: '', author: '', path: '' })).then(() => refilter($, () => NO_FILTER))} />
          </Box>
        )}
      </Box>
    )

    return (
      <Box flexDirection="column">
        {/* A narrow pane cuts the upstream to one line instead of wrapping it over three (owner shot, 2026-11-04). */}
        {/* Entry 038: a state element that a reader may not know (no branch, the counts, no upstream, an operation, a two-letter
            state) is a Button that asks the main session to explain it here, read only. A glyph is still the glyph; the hover
            underline says it answers a press. */}
        <Box key="top" flexDirection="row" justifyContent="space-between" alignItems="flex-end" columnGap={1}>
          {r.branch === null
            ? <Button key="x-detached" plain hover={{ underline: true }} onPress={() => fill($, t.ask.explainDetached)}><Text weight="semibold">{t.detached}</Text></Button>
            : <Text weight="semibold" wrap="truncate-end">{clean(r.branch)}</Text>}
          <Box minWidth={0} flexShrink={1}>
            <Button key="x-upstream" plain dimColor hover={{ underline: true }} onPress={() => fill($, r.upstream ? t.ask.explainCounts(r.ahead, r.behind, r.upstream, cur) : t.ask.explainNoUpstream(cur))}>
              <Text size="footnote" color="subtle" tabular wrap="truncate-end">
                {r.upstream ? `↑${r.ahead} ↓${r.behind} · ${clean(r.upstream)}` : t.noUpstream}
              </Text>
            </Button>
          </Box>
        </Box>
        <Text size="footnote" color="subtle" tabular>{t.changes(r.changes, r.staged, r.untracked)}</Text>
        {/* An operation in progress, with its unmerged files: each press only writes the prompt, no git runs. */}
        {isMidOp(r) && (
          <Box key="conflict" flexDirection="column" marginTop="md">
            <Box flexDirection="row" justifyContent="space-between" alignItems="center">
              <Button key="x-op" plain hover={{ underline: true }} onPress={() => fill($, t.ask.explainOp(r.op))}>
                <Text weight="medium" color="warning">{t.conflict[r.op ?? 'none']}</Text>
              </Button>
              {r.unmerged.length > 0 && <Text size="footnote" color="subtle" tabular>{String(r.unmerged.length)}</Text>}
            </Box>
            {unmerged.map(u => (
              <Box key={`u-${u.path}`} flexDirection="row" gap={1} paddingLeft={1}>
                <Button key={`x-state-${u.path}`} plain dimColor hover={{ underline: true }} onPress={() => fill($, t.ask.explainState(u.xy, u.path))}>
                  <Text mono color="subtle">{u.xy}</Text>
                </Button>
                <Box flexGrow={1} minWidth={0}>
                  <Button key={`conflict-${u.path}`} plain hover={{ underline: true }} onPress={() => fill($, t.ask.conflictDiff(u.path))}>
                    <Text>{isTerminal ? cut(clean(u.path), cols - u.xy.length - 2) : clean(u.path)}</Text>
                  </Button>
                </Box>
              </Box>
            ))}
            {moreUnmerged > 0 && <Text size="footnote" color="subtle">{t.moreFiles(moreUnmerged)}</Text>}
            {/* Every file merged: the operation goes on with its --continue, which the main session runs. */}
            {r.unmerged.length > 0
              ? row('conflict-actions', [action('a-resolve', t.act.resolve, t.ask.resolve(r.op))])
              : r.op !== null && row('conflict-actions', [action('a-continue', t.act.continue, t.ask.continue(r.op))])}
          </Box>
        )}
        {/* Commit stages with `git add -u` and a stash leaves untracked files out: both show only for tracked changes, and
            neither during an operation or with an unmerged file, where the runner would commit mid-operation. */}
        {row('quick', [
          ...(canCommit ? [<Button key="q-commit" plain dimColor={busy} onPress={() => commitNow($)}>{t.act.commit}</Button>] : []),
          // A branch with no upstream has nothing to pull; its push is a publish that sets one.
          ...(onBranch && r.upstream ? [action('q-pull', t.act.pull, t.ask.pull(cur)), action('q-push', t.act.push, t.ask.push(cur)), action('q-pr', t.act.pr, t.ask.pr(cur, r.upstream))] : []),
          ...(onBranch && !r.upstream ? [action('q-publish', t.act.publish, t.ask.publish(cur))] : []),
          <Button key="q-fetch" plain dimColor={busy} onPress={() => fetchNow($)}>{t.act.fetch}</Button>,
          ...(canCommit ? [action('q-stash', t.act.stash, t.ask.stash)] : []),
        ])}
        {j && (
          <Box key="job">
            <Text size="footnote" color={lost || j.status === 'stop' || j.status === 'error' ? 'error' : 'subtle'} wrap={j.status === 'error' || j.status === 'stop' ? 'wrap' : 'truncate-end'}>
              {lost ? t.lost : j.status === 'running' || j.status === 'error' ? j.text : `${j.label}: ${j.text}`}
            </Text>
          </Box>
        )}
        {stage}
        {head('branches', t.branches, r.branches.length)}
        {/* Favorites first, by their whole name; the rest in folders by name prefix. */}
        {v.branches && r.branches.filter(b => favs.includes(b.name)).map(b => branchItem(b, b.name, 0))}
        {v.branches && tree('', r.branches.filter(b => !favs.includes(b.name)), 0)}
        {head('history', t.history, commits, legend)}
        {filters}
        {v.history && r.log.length === 0 && <Box paddingLeft={2}><Text color="subtle">{active ? t.noMatch : t.noCommits}</Text></Box>}
        {v.history && (lanesOn ? commitRows : r.log).map((x, i) => withCard(`lw-${i}`, logRow(x, i), !!x.hash && isPicked('commit', x.hash)))}
        {/* A full page may have more behind it: the next read asks for one more page. --skip would break the graph's lines. */}
        {v.history && commits >= n && (
          <Box key="more-row">
            <Button key="more" plain dimColor label={t.more} onPress={() => update($, limit, k => k + LOG_MAX).then(() => load($))} />
          </Box>
        )}
        <Box key="foot" marginTop="md" flexDirection="column">
          <Text size="footnote" color="subtle">{t.hint}</Text>
          <Box flexDirection="row" justifyContent="space-between" alignItems="center">
            <Text color="subtle">{t.readAt(time)}</Text>
            {refresh}
          </Box>
        </Box>
      </Box>
    )
  })
}
