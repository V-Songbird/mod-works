# usage-ribbon

A mod for Claude Code. It adds a slim band above the prompt that shows:

- How much usage is left in each window the plan reports (7-day, 5-hour, a gateway's spend limit), and when each resets. A plan without a 5-hour window, such as Ultra, gets the 7-day meter alone.
- Whether the prompt cache is warm or cold. While warm, the minutes it has left. Once cold, how long the session has been idle.
- A switch beside the cache: a dim `○` while off, a `◉` while on, blue in the terminal. It is off until you press it, and stays as you left it in later sessions. On Desktop, hovering it shows a card saying what it does and whether it is on. When on, a session idle for 55 minutes with more than 100k tokens of context runs `/compact`, once, 5 minutes before the cache goes cold. Your next prompt then rewrites a short summary into the cache instead of the whole context. The cost: one compaction request, and the detail a summary drops.
- The session's effort, at the band's right end. It is a thin pill of five segments, one per level, filled in blue up to the current one. Press a segment to jump straight to its level. On Desktop, hovering a segment shows a card naming its level. Moving the pointer fast across the segments leaves a short trail of fading cards, since Desktop fades each one late. The band does not write the current level's name, since Claude Code's footer already shows it.

On one row the band writes each window as `41% · 4d 5h`, without a `Usage` label. On Desktop the band always uses that row. Each block that does not fit moves to the next line: a window, the cache or the effort. In a terminal under 78 columns the band stacks each window under a `Usage` label and spells out `41% left`.

<kbd>Alt</kbd>+<kbd>1</kbd> to <kbd>Alt</kbd>+<kbd>5</kbd> in the prompt pick low, medium, high, extra high and max the same way as a press, and type nothing. On Windows, Desktop receives those keys as the glyphs `☺ ☻ ♥ ♦ ♣`, so the band takes those glyphs as the shortcut and never types them. A terminal that sends <kbd>Alt</kbd> as meta passes the digit.

A press runs `/effort` once with the new level, so Claude Code's own footer, picker and spinner agree with the pill. That run leaves one line in the chat, which says where the change came from. The pill also follows a level set any other way: a typed `/effort`, or Desktop's own picker.

The effort control has these limits:

- In the terminal there is no hover, so the segments carry no names.
- `/effort` sets the level for this session only.
- While a turn runs, Claude Code may refuse the command. The pill then keeps the old level.
- It shows all five levels, unless `/effort`'s hint lists fewer for the session's model. That hint arrives only when the typeahead lists the command.
- Until the settings or a first request say the level, no segment is filled.

On some models, changing the effort rewrites the whole cached prompt. Claude Code already has an effort picker. The band adds a one-glance view beside the cache, and a jump straight to any level in one press.

The band speaks Spanish when Claude Code's `language` setting names Spanish, such as `Español` or `es-MX`. Otherwise it speaks English.

The band itself never calls a model. It reads the app's own numbers and draws them. Only the switch, when on, starts a compaction, which is a model request. An effort choice changes the level of requests you already send; it sends none of its own.

## Origin

This project started as a copy of [robonuggets/ribbon](https://github.com/robonuggets/ribbon), commit `eecb8f9`, released under the MIT license. It is now maintained on its own and has no link to that repository. The original copyright notice stays in [LICENSE](LICENSE), as the license requires.

## Install

```bash
claude plugin marketplace add <path to this repository>
claude plugin install usage-ribbon@songbird-mods
claude plugin list
# The list returns usage-ribbon@songbird-mods with Status: ✔ enabled
```
