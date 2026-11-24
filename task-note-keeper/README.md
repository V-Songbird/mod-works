# task-note-keeper

A mod for Claude Code. In a project that has a `docs/tasks/` folder, it counts each successful Write or Edit call since the task note there was last written.

After 15 edits with no note write, it adds one hidden message. The message asks the model to update the task note's checklist, changed files and next action. Writing any `docs/tasks/*.md` file starts the count again. Projects without `docs/tasks/` are left alone.

It draws nothing and never calls a model.

## Install

```bash
claude plugin marketplace add <path to this repository>
claude plugin install task-note-keeper@songbird-mods
claude plugin list
# The list returns task-note-keeper@songbird-mods with Status: ✔ enabled
```
