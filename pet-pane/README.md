# pet-pane

A small low-poly 3D pet that sits in the band above the prompt, in the Claude desktop app and in the terminal. It reacts to what the session does, reading event names only, never the text of a prompt or a tool. Point at it and it looks your way; click it, press Enter after a click, or press **Pet** to pet it.

## What it reacts to

Measured from a real session's event trace: one turn with a Bash call and a subagent, then `/compact`.

| Event | The pet |
| --- | --- |
| `turn.start` of the main loop | looks around, looping, until the turn ends |
| `tool.call` starts, in any loop | hops while a tool runs, held 0.8 s after the last one ends so quick calls do not flicker |
| `tool.call` ends with an error | shakes its head once |
| `agent.spawn` | spins once, then looks around while subagents run (they can outlive the main turn) |
| `turn.complete` of a subagent | one fewer subagent running |
| `turn.complete` of the main loop | bounces once, then rests, or looks around while subagents run |
| `session.compact` | squeezes, looping, while the context compacts; bounces once when it ends |
| `prompt.submit` | nothing: a task notification also submits one, and `turn.start` follows |
| pointer over the pet | turns toward the pointer while it rests or looks around; back when the pointer leaves |
| click, Enter or space after a click, or **Pet** | a happy hop; the count is kept across sessions |

When two apply, the first wins: compaction, then a one-off (spin, bounce, shake, pet), then hopping, then looking around, then rest. At rest nothing moves and no timer runs.

## Settings

Press **Settings** in the band, or open `/config`:

- **Pet**: cat, fox or blob.
- **Pet color**: theme (follows light and dark), orange, slate or mint.
- **Pet size**: small, medium or large. In the terminal the pet leaves room in the band for other mods.
- **Pet reacts to** turns, tools, subagents, compaction and the pointer, each on or off.
- **Pet reduced motion**: one still frame per state.

`/pet` hides the pet or brings it back.

## How it draws

The hooks render the mesh in software, once per animation. On Desktop each animation is one image whose frames a CSS `steps()` animation plays, so the app does the work. In the terminal the frames are cells repainted while an animation plays.

## License

MIT. The interface-language detection follows `usage-ribbon` in this repository.
