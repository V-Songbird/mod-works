# mods-foundry

Mods for Claude Code: small plugins that draw in the Claude desktop app and the terminal, beside the conversation. Each mod lives in its own folder and installs from the `songbird-mods` marketplace this repository defines.

| Mod | What it does |
| --- | --- |
| [usage-ribbon](usage-ribbon/README.md) | A slim band above the prompt: usage left, reset times, whether the prompt cache is warm, and the session's effort. |
| [task-note-keeper](task-note-keeper/README.md) | Asks the model once to checkpoint the task note in `docs/tasks/` after 15 edits without writing it. |
| [git-pane](git-pane/README.md) | A side pane with the session's Git repository: branch, changes, branches and the commit graph. |
| [pet-pane](pet-pane/README.md) | A small 3D pet above the prompt that reacts to turns, tools, subagents and compaction. Deferred: built, not yet tried in the terminal. |

## Requirements

- Claude Code with mod support. The mods were last tried on Claude Code 2.1.330.

## Install

Add the marketplace from a local copy of this repository, then install the mods you want:

```bash
claude plugin marketplace add <path to this repository>
```

```bash
claude plugin install usage-ribbon@songbird-mods
```

```bash
claude plugin list
# The list returns usage-ribbon@songbird-mods with Status: ✔ enabled
```

Replace `usage-ribbon` with any mod name from the table. Each mod's README says what it draws and how to configure it.

## License

No license has been chosen for the repository yet. Until one is, no rights are granted beyond what a mod's own `LICENSE` file or README states.
