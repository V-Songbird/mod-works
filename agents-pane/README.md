# agents-pane

![Preview of agents-pane with sample data: the Overview tab in light mode with a workflow's progress and its pixel crew, and the Graph tab in dark mode replaying a message between agents](../assets/agents-pane.png)

*Overview in light, Graph in dark, with sample data.*

A mod for Claude Code. It shows everything a session started in one side pane: subagents, teammates, workflow agents and other sessions. An **Agents** button appears beside the mode labels at the right of the prompt footer once there is something to show. It opens and closes the pane. `/agents-pane` opens it at any time.

The pane only watches. It never starts, stops, changes or messages an agent, and it never calls a model.

## The four tabs

- **Overview**: how many finished out of the total, how many run now, and how many failed. Under that come the running ones, each with its time and its latest tool call. Then come the groups: one card for this session and one per workflow, with its phases. Press a group to see who is in it; one group is open at a time.
- **Messages**: each task, each answer and each message between agents, newest first. Search the text or the names, or pick one person to see only their messages.
- **Agents**: the active and finished ones. Press a name to open its card. It shows the task, the latest answer, and who started it. It also shows the type, phase, model and tokens when they are known.
- **Graph**: who started whom, as a drawing on Desktop. In the terminal, and where the drawing would be too small to read, it is an indented list. **Previous**, **Next** and **Play** go through the messages in order. **Live** returns to the latest one. During a replay the status marks are hidden, since the pane does not keep past states. Anyone no message has reached yet is dimmed.

Pressing a name in any list, or on a message, opens its card in **Agents**.

| Mark | Meaning |
| --- | --- |
| `●` | Running |
| `○` | Idle, or a session that started and whose state could not be read |
| `✓` | Done |
| `✕` | Failed |
| `–` | Stopped, or ended with an outcome the pane could not read |

Two more signs belong to controls, not to agents. `▸` after a group's name means it is closed, and `▾` that it is open. In **Graph**, `◉ Live` follows the latest message, and `○ Live` means a replay is on an earlier one.

Idle is not done. A teammate or a session rests between turns and never reports that it finished, so neither counts toward "done of total". With nothing else to count, the total and its bar are hidden.

The pane speaks English or Spanish. On the desktop app it follows the app's interface language. Elsewhere it follows Claude Code's `language` setting. Any other language gets English. To add one, write its table in `hooks/strings.ts`, typed `Strings`, and list it in `STRINGS`.

## The pixel crew

On Desktop, each agent is a small pixel creature. Its color follows the order in which it joined, and the six colors repeat. Its head says what it is. A subagent or teammate has an antenna, a workflow agent has ears and a session has a hat. This session wears a crown, and a workflow itself has ears too. These two use the app's text color. So does a sender the pane does not know, with an antenna.

| It | Means |
| --- | --- |
| Hops and blinks | Running |
| Looks aside | A session that started and whose state could not be read |
| Sleeps | Idle |
| Smiles with its arms up | Done |
| Frowns | Failed |
| Faded, with small dot eyes | Stopped, or ended with an outcome the pane could not read |

In **Overview**, up to 10 of them stand together, or fewer in a narrow pane. The active ones come first, then the newest. In **Graph**, when a message is new or the replay steps to one, its sender walks over to its receiver with the letter. If the pane updates during those first seconds, the walk can start again. On a message, and in a replay, the creatures show no state, since the pane does not keep past ones. In lists and messages they never move. Each row in a list keeps its mark, so no state there depends on the drawing.

If your system asks for less motion, nothing moves. The terminal shows faces in **Overview** instead: `[o_o]` running, `[._.]` started, `[-_-]` idle, `[^_^]` done, `[x_x]` failed, `[=_=]` stopped and `[~_~]` ended.

## What it adds to the host

Desktop's Background tasks card and panel already show each workflow run. They show its title, number of agents, elapsed time, phases with done of total, each agent's duration and the next phase (Desktop 4.16336). Use them to follow one workflow's progress.

This pane adds the task each agent got, its answer, the messages between agents, the graph with its replay, and the sessions started from this one. It keeps them together with the subagents and workflows.

## Where it reads

| What | Source |
| --- | --- |
| Subagents and teammates | Claude Code's own list of agents, and its events as they start, act and finish |
| Workflow agents | The same events, plus the run's `journal.jsonl` for names, phases and structured answers, and its end record |
| Sessions started from here | The result of the tool that starts them. On Desktop, also the app's own `get_session` and `list_sessions` tools, at most every 15 seconds. Both only read. |

It reads when the pane opens, after each turn and with **Refresh**. While the pane is open, it also reads every 6 seconds. If a source cannot be read, the pane says which one. It keeps what it had, and the other sources go on.

Claude Code does not document the workflow files. If their layout changes, names, phases and structured answers can go missing.

## Limits

- Messages and tool calls from before the mod loaded are missing. If the mod loads while a workflow runs, an agent that already failed can show as running until the workflow ends.
- `/clear` and resuming another conversation start the pane empty, and what it showed before stays out. If the pane had never read a session from before, that session can still appear, because the app lists sessions without saying which conversation started them.
- A session you start from a suggestion card shows up on Desktop only, and without its task. Its own messages and tool calls are not read. Its replies to this session are not shown either, because Claude Code does not say which session sent them.
- When the pane learns of an end only by reading a list, it shows no duration, because the time of the read is not when it ended.
- The pane keeps 300 agents and 200 messages, with up to 4,000 characters each. When the list of agents is full, a new one replaces the oldest finished one. A list draws up to 60 rows; search finds the rest. The graph draws up to 40 names.
- When a workflow agent is tried again, its newest attempt takes over the row and the messages of the earlier ones. This happens on the next read.
- Everything stays in the session's own state. The mod writes no files and sends nothing over the network.

## Install

In Claude Code (2.1.330 or later):

```text
/plugin marketplace add V-Songbird/mod-works
/plugin install agents-pane@mod-works
```

Or from a terminal:

```bash
claude plugin marketplace add V-Songbird/mod-works
claude plugin install agents-pane@mod-works
claude plugin list
# The list returns agents-pane@mod-works with Status: ✔ enabled
```
