# git-pane

![Mod Kit preview of git-pane on this repository, light and dark: the current branch, the branches, a history filter and the commit graph](../assets/git-pane.png)

*Light and dark, drawn by [Mod Kit](https://github.com/V-Songbird/mod-kit)'s Desktop preview from the mod's own code, on this repository.*

A mod for Claude Code. In a session whose project is inside a Git repository, a **Git** button opens and closes a side pane. The button sits beside the mode labels at the right of the prompt footer. `/git-pane` opens it too, and the pane's own close control closes it. Outside a repository the button does not appear.

The pane shows:

- **The current branch**, its upstream with the commits ahead and behind (`↑2 ↓1 · origin/main`). It also shows how many tracked files changed, how many are staged, and how many files are untracked. Unmerged files are counted in the conflict section, not here.
- **A merge, rebase, cherry-pick, revert or `git am` in progress**, named above the actions, with each unmerged file and its two-letter state. `UU` means both sides changed it. `DU` means "deleted by us". During a merge, "us" is your current branch. During a rebase the sides are swapped. "Us" is the branch you rebase onto, with the commits already replayed on it, and "them" is your own commit.
- **Branches**: the local branches, grouped in folders by name, with their upstream and how far each is from the current commit. The current one has a filled dot.
- **History**: the commit graph of `HEAD`, the branches, the remotes and the tags, 60 commits at a time. **Show more** reads 60 more. A history without forks shows one commit per line, without the graph column.

The pane speaks English or Spanish. On the desktop app it follows the app's interface language. Elsewhere it follows Claude Code's `language` setting, such as `Español` or `es-MX`. Any other language gets English, with the labels shown here. To add a language, see [Add a language](#add-a-language).

## What it adds to the host

Desktop's session panel already lists the changed files under **Cambios**, and its diff view shows each file's diff. The pane draws no diff, so the diffs stay where Desktop draws them. **Cambios** lists every uncommitted file in one flat list. It has no mark for what is staged and no control that stages (Desktop 4.16336, 2026-11-05). So the pane's **Stage** section adds that cut. It shows the same files in two lists, staged and not staged, each with one button that moves it. The pane also adds what no native surface shows: the branches, the commit graph with a filter, and a commit's message and files. It also adds actions on a branch or a commit. During a conflict, **Cambios** still lists the changed files; the pane adds which operation is in progress and which files are still unmerged.

## Find a branch

Branches whose names share a prefix sit in a folder: `feature/x` and `feature/ui/y` are under **feature/**, and `feature/ui/y` is under **ui/** inside it. Folders start closed. Press a folder to open or close it; its row shows how many branches it holds.

Favorites come first, by their whole name, with a star in place of the dot. To add or remove one, press the branch and then **☆ Favorite** in its card. Each repository has its own favorites: a star in one repository does not show in another, and the worktrees of one repository share theirs. Stars saved by an older version of the pane carry over on the first star you add or remove. This holds for stars saved under the main work tree or under the work tree you open. Stars saved only under another linked worktree do not carry over. The pane keeps them in its own store, so they stay after Claude Code restarts. A star added in one session shows in the others on their next read.

A branch row shows `↑3 ↓1` when the branch has 3 commits that the current commit (`HEAD`) lacks, and lacks 1 that `HEAD` has. A branch level with `HEAD` shows no counts. These counts are against `HEAD`, while the counts at the top of the pane are against the current branch's upstream. The pane draws the branches first and fills the counts in a moment later. After `HEAD` moves, the old counts disappear until the new ones arrive. With Git older than 2.41, the counts do not appear.

## Search and filter the history

The search field above the history takes a message, a commit hash or a part of either. Text of 7 to 40 hexadecimal digits that names a commit starts the history at that commit and opens its card once. So a card you close or another commit you pick stays that way. If a filter such as **No merges** leaves that commit out, no card opens until a read shows the commit again. Any other text is searched in commit messages, ignoring case.

**Options** opens more filters: an author, a path from the repository root, and three switches, **First parent**, **No merges** and **Date order**. A field applies when you press Enter. A line under the filters names the active ones, and **Clear** removes them.

The graph is drawn as lanes, one row per commit, with the current branch's line in blue. **Lanes** under Options switches back to Git's text graph. On Desktop the lanes are drawn. In the terminal they are glyphs in the same layout. `●` is the current commit, `○` a commit, `│` a passing lane and `┆` a fading one. `╮` and `╯` show where a lane opens or joins. The current branch's line is in the accent color, and no row holds only lines. A lane that waits many rows for an old commit ends in a short dashed fade two rows below its branch point. Examples are a release merge's second parent or a far branch tip. The lane comes back two rows above its commit, so it does not hold a column across the page. From 48 columns the rows keep the hash and every ref. From 32 to 47 they drop the hash, keep one ref with a `+n` count and squeeze the lanes. Under 32 the graph is left out and a line asks you to widen the pane. With lanes on, the pane asks for a wider dock when it opens. Resting the pointer on the **History** head shows a legend of the glyphs. The filled dot is the current commit, and a hollow dot is a commit. Blue is the line of the current branch or of the picked commit. A dashed end is a lane that waits for an older commit, named by its `⋯` marker.

To follow one commit's line, press the commit. While its card is open, the blue line is that commit's first-parent ancestry instead of the current branch's, and it never fades. A row whose lane fades out ends in `⋯` and the hash the lane waits for. Pressing that picks the commit, so its card opens and the blue line continues from it. Closing the card hands the blue line back to the current branch.

## Ask what a state means

Some of what the pane shows is Git shorthand. Examples are `↑2 ↓1 · origin/main`, `no upstream`, `No branch` and a branch row's `↑3 ↓1` against the current commit. Others are `Merge in progress` and a file's `UU`. Each of these answers a press. It writes into the prompt a request to explain that element in this repository, with reads only. Nothing runs until you send it. The explanation then comes in the chat, in your words. A press on a branch name or a commit still opens its card, as below.

## Stage a file

Under the counts, **Stage** lists the tracked files that changed, in two lists. They are **Staged**, with each file's index-side letter, and **Not staged**, with its work-tree letter. A file changed on both sides, `MM`, is in both. Each row ends in a button. **Stage** runs `git add -- <path>` and **Unstage** runs `git restore --staged -- <path>`. The pane then reads again, so the row moves to the other list. One is the other's undo, so a wrong press costs one more press. The path always follows `--`, so a file named like an option is still a path. If Git refuses, the pane shows its last line as a toast. Untracked files are only counted; a file in conflict is in the conflict section instead. The section's head closes and opens it, and it is left out when nothing changed.

## Resolve a conflict

When a merge, rebase, cherry-pick, revert or `git am` stops, the pane names it and lists the unmerged files. Pressing a file writes into the prompt a request to show and explain that file's conflict, without changing it. **Resolve in chat** writes a request to resolve every conflict, stage the files and show you the result. Then it asks for the matching `--continue`, such as `git rebase --continue` or `git am --continue`. Unmerged files with no operation in progress show under **Unmerged files**, and the request asks for no `--continue`. When an operation is in progress and no file is unmerged, **Continue in chat** writes a request to run the matching `git <op> --continue`. Nothing runs until you send it. The Haiku subagent never resolves a conflict.

## Actions

Pressing a branch or a commit opens its card under the row, with the actions that fit it. Pressing it again, or **Close**, hides the card.

A commit's card also shows its author, how long ago it was made, the rest of its message and the files it changed. Each file has its status letter (`M`, `A`, `D`, `R`). A merge lists the files it changed against its first parent. A Git too old for that option still shows the commit's author, date and message. A merge then lists only the files it resolved by hand, with one letter per parent (`MM`). The pane reads them with `git show` only when you pick the commit. Pressing a file writes into the prompt a request to show that file's diff in that commit against its first parent. The pane draws no diff and runs no Git for it.

The card of the last commit, the one the current branch points to, also offers **Undo (keep changes)**. It writes a request to run `git reset --soft` to that commit's parent, named by its hash, and show the status. The commit goes, its changes stay staged, and nothing is lost. The request warns when uncommitted changes exist, since they end up staged together with the commit's. It also warns when the commit is already on the upstream, since the branch then falls behind it. **Reset current here** on any commit stays for the other cases, and asks which mode to use.

- **Commit**, **Fetch**, **Stage**, **Unstage** and **Rename** run from the pane. **Fetch** runs `git fetch --all --prune`. **Stage** and **Unstage** write only the index, as the section above says. **Rename** on a branch card opens a field with the branch's name. Enter runs `git branch -m -- <old> <new>`, and the card follows the new name. The same field with the old name undoes it. An empty or unchanged name only closes the field. Both names follow `--`, so a name that looks like an option is still a name. If Git refuses, the pane shows its last line as a toast. **Commit** hands the task to a Haiku subagent. It stages the changes to tracked files (or commits only what is already staged). It writes a message in the style of the recent log and commits. It never pushes. **Commit** and **Stash** show only when a tracked file changed, since neither takes untracked files. Neither shows while an operation is in progress or a file is unmerged. If a hook refuses the commit, or the subagent cannot start, the pane writes the instruction into the prompt for the main session at once. It makes no second try. If the subagent reports only after the pane stopped waiting for it, the pane shows what it did and reads the repository again. The same holds if its report waited on a Commit that a new **Fetch** or **Commit** then replaced.
- Every other action writes an instruction into the prompt. These are pull, push, publish, pull request, stash, checkout, merge, rebase, delete a branch, new branch, cherry-pick, revert, reset and undo. **Pull request** shows once the branch has an upstream. Its instruction asks Claude to open the PR with `gh pr create` from the branch's commits and show its link. It also asks Claude to push nothing the upstream lacks without asking. The pane never runs `gh`. Nothing runs until you send it. A draft already in the prompt stays above the instruction; an instruction the pane wrote earlier is replaced.

Apart from **Fetch**, **Stage**, **Unstage** and **Rename**, the pane only reads Git. It takes no optional locks, so a read never blocks a Git command Claude runs at the same time. To see an operation in progress, it asks `git rev-parse --git-path` where Git keeps that state. Then it checks whether those paths exist. It also asks `git rev-parse --verify --quiet` for `CHERRY_PICK_HEAD` and `REVERT_HEAD`, which a reftable repository keeps as refs rather than files. It asks the same for `MERGE_HEAD` as a safeguard, though it stays a file there. To name a cherry-pick or revert of several commits after its stopped commit is committed, it reads the first command of Git's sequence file (`sequencer/todo`). Its reads are only `rev-parse`, `status`, `for-each-ref`, `log` and `show`. Its writes are `fetch`, `add -- <path>`, `restore --staged -- <path>` and `branch -m -- <old> <new>`.

The pane reads the repository when it opens, after each turn and with **Refresh**. While it is open, it also reads again after each Bash or PowerShell call. It never calls a model to read.

The per-branch counts come from a second `git for-each-ref` with `%(ahead-behind:HEAD)`, after the pane has drawn, so the first paint does not wait for them.

## Add a language

All of the pane's words are in `hooks/register.tsx`. `EN` holds the English table and `ES` the Spanish one.

1. Copy `ES`, name it after the language, such as `PT`, and type it `typeof EN`. Then the type check names any key you missed.
2. Translate every value. Set `locale` to the language's code, such as `pt`, so dates and numbers follow it too.
3. Add it to `STRINGS` under its ISO 639-1 code: `{ en: EN, es: ES, pt: PT }`.

Nothing else changes. The pane then picks the language from a tag such as `pt-BR` or a name such as `Português` or `Portuguese`.

## Install

In Claude Code (2.1.275 or later):

```text
/plugin marketplace add V-Songbird/mod-works
/plugin install git-pane@mod-works
```

Or from a terminal:

```bash
claude plugin marketplace add V-Songbird/mod-works
claude plugin install git-pane@mod-works
claude plugin list
# The list returns git-pane@mod-works with Status: ✔ enabled
```
