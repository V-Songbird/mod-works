# mod-works

**Small add-ons that make Claude Code show you more: your usage, your Git, your agents, and a theme that weaves while Claude works.**

Claude Code lets you add your own panels, bars and themes. They are called **mods**. Each one here is free, installs with two lines, can be turned off any time and looks like part of the app in light and dark mode.

## Try one in a minute

In Claude Code, type these two lines, one at a time, then start a new session:

```text
/plugin marketplace add V-Songbird/mod-works
/plugin install usage-ribbon@mod-works
```

Swap `usage-ribbon` for any mod below. To remove one later: `/plugin uninstall usage-ribbon@mod-works`.

## The mods

### usage-ribbon: see your usage before you run out

A slim bar above the prompt: how much of your plan is left, when it resets, whether the prompt cache is still warm, and your effort level, one press to change it.

![usage-ribbon above the prompt, light and dark](assets/usage-ribbon.png)

[Read more](usage-ribbon/README.md) · `/plugin install usage-ribbon@mod-works`

### git-pane: your Git, beside the chat

Press **Git** at the bottom right to open a side panel with your branch, your changes, your branches and the commit graph. Commit, fetch and stage from there; anything riskier is written into the prompt for you to send.

![git-pane side panel, light and dark](assets/git-pane.png)

[Read more](git-pane/README.md) · `/plugin install git-pane@mod-works`

### agents-pane: watch your helper agents work

When Claude starts helper agents, workflows or other sessions, **Agents** opens a panel that shows each one, what it was asked, what it answered and the messages between them, with a pixel-art crew and a replay.

![agents-pane overview in light and message graph in dark](assets/agents-pane.png)

[Read more](agents-pane/README.md) · `/plugin install agents-pane@mod-works`

### loom: a cloth that weaves while Claude works

A theme for the Claude desktop app. A loom hangs behind the conversation and weaves one thread for every tool call, with soft sound you can turn off. The app's colors follow the cloth.

![Loom behind the conversation, light and dark](assets/loom.png)

[Read more](loom/README.md) · `/plugin install loom@mod-works`

### fossil-dig: dig up fossils as you type

A game behind the conversation in the Claude desktop app. A fossil lies buried in a night dune, and what you type uncovers it; bigger fossils take longer and can be rarer. `/fosiles` opens your collection. The dig carries over between sessions, and the sand slowly comes back while you are away.

[Read more](fossil-dig/README.md) · `/plugin install fossil-dig@mod-works`

### decision-guard: a second look at a too-fast "yes"

When Claude asks an important question in the desktop app and you click "yes" in under 5 seconds, it holds the reply, says what it would change and asks once more. Routine questions pass untouched.

![decision-guard holding a fast reply, light and dark](assets/decision-guard.png)

[Read more](decision-guard/README.md) · `/plugin install decision-guard@mod-works`

### task-note-keeper: keep your task notes current

If your project keeps task notes, it reminds Claude to update the note after 15 edits without one. It draws nothing and never calls a model.

[Read more](task-note-keeper/README.md) · `/plugin install task-note-keeper@mod-works`

*The pictures show each mod in light and dark mode. The real app can differ slightly by version.*

## Requirements

- Claude Code with mod support (tested on Claude Code 2.1.330 and later).
- The panels and bars show in the Claude desktop app and in the terminal; loom's cloth, fossil-dig's dune and decision-guard need the desktop app, and in the terminal loom and fossil-dig are a line under the prompt.

## Make your own

With [Mod Kit](https://github.com/V-Songbird/mod-kit) installed, Claude builds a mod from a sentence, using the app's real colors, spacing and controls. Install it and describe what you want:

```text
/plugin marketplace add V-Songbird/mod-kit
/plugin install mod-kit@mod-kit
```
## License

MIT, in [LICENSE](LICENSE). Each mod carries its own copy.
