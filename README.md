# mod-works

Mods for Claude Code built with [Mod Kit](https://github.com/V-Songbird/mod-kit): small plugins that draw in the Claude desktop app and the terminal, beside the conversation. Each mod lives in its own folder and installs from the `mod-works` marketplace this repository defines.

| Mod | Site | What it does |
| --- | --- | --- |
| [usage-ribbon](usage-ribbon/README.md) | `AbovePrompt` band | Live plan usage left, reset times, prompt-cache warm/cold countdown, auto-compact switch, manual `⇊` compact button and 5-segment effort pill. |
| [git-pane](git-pane/README.md) | `Pane` + footer chip | Session Git side pane: current branch, Stage/Unstage lists, conflict guidance, branch folders, SVG commit-lane graph and Haiku Commit. |
| [agents-pane](agents-pane/README.md) | `Pane` + footer chip | Four-tab monitor for subagents, teammates, workflows and child sessions, with message replay and an accessible pixel-art crew. |
| [loom](loom/README.md) | `$.theme.set` + `Shader` | Generative backstrap loom woven live behind Claude Desktop with OKLCH-tinted app colors, GPU cloth physics, pentatonic audio and a terminal status line. |
| [decision-guard](decision-guard/README.md) | `AbovePrompt` band | Quiet safety guard that holds a fast (`<5s`) click approving a high-stakes action in Desktop's next-step box and asks once more. |
| [task-note-keeper](task-note-keeper/README.md) | Hooks only (no UI) | Asks the model once to checkpoint the task note in `docs/tasks/` after 15 edits without writing it. |

## Requirements

- Claude Code with mod support (tested on Claude Code 2.1.330 and later).

## Install

In Claude Code, add the marketplace once and install the mods you want:

```text
/plugin marketplace add V-Songbird/mod-works
/plugin install git-pane@mod-works
```

Or install any mod in one step on Claude Code 2.1.275 or later:

```text
/plugin install loom --marketplace V-Songbird/mod-works
```

From a terminal:

```bash
claude plugin marketplace add V-Songbird/mod-works
claude plugin install usage-ribbon@mod-works
claude plugin list
# The list returns usage-ribbon@mod-works with Status: ✔ enabled
```

Replace the mod name with any entry from the table above. Each mod's README describes what it draws, what it reads and its limits.

## Built with Mod Kit

Every mod in this catalog was built and audited with [Mod Kit](https://github.com/V-Songbird/mod-kit) — see [Built with Mod Kit: case studies](https://github.com/V-Songbird/mod-kit/blob/main/docs/knowledge/examples.md) for walkthroughs and the renderer traps they uncovered.

## License

MIT, in [LICENSE](LICENSE). Each mod carries its own copy. `usage-ribbon` also keeps the copyright notice of the project it started from.
