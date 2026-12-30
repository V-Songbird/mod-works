# Loom

![Preview of Loom behind a sample conversation, light and dark: a brown cloth with bands of cat faces, snails, feathers and spotted eggs, with the warp running out above and below it](../assets/loom.png)

*A cloth after nine turns, light and dark. It starts as one band and grows with each tool call.*

A backstrap loom behind the conversation in the Claude desktop app. The cloth hangs centred in the window with no wood, and grows up and down alike: its warp runs out above and below it, fading into the window. A turn's loose threads lie just under the cloth. Each tool call Claude makes weaves one more thread.

The cloth runs the whole width of the window, faint behind the conversation's glass. A press on it beside the chat column pulls it taut and lets it snap back; the column holds it still, and follows the message box as the window or the sidebar changes.

The app wears the cloth too: its sidebar, panels and text take grays tinted with the cloth's ground, and its accent and code colors take the cloth's brightest dye. Danger, success and warning keep the app's own colors. A dye set the app would refuse keeps the app's own colors.

Every session gets its own cloth, fixed by the session's seed before a thread is laid:

- A theme. Every cloth weaves one, and only that theme's figures. Half of all cloths take a game's theme, half one of four others.
  - The 16 game themes: The Legend of Zelda, Dark Souls, Minecraft, BioShock, Banjo-Kazooie, Super Mario, Sonic the Hedgehog, Crash Bandicoot, Halo, Metroid, Kirby, Tetris, Hollow Knight, Portal, Castlevania and Pac-Man. Each is dyed in its game's recognizable colors. Its figures are the game's items and symbols as small pixel art in their own colors, drawn for the loom: a triforce, an ocarina and a hero's shield, a question block and a green pipe, gold rings and emeralds, the seven falling pieces, a bonfire and a ring of fire, a diamond pickaxe and a chest, a brass porthole and a hypo, a backpack and red feathers, a fire flower and a castle, a palm and a sunflower, a crystal and a stopwatch, a reticle and a skull, a saucer and a ringed planet, a shortcake slice and a parasol, a falling T piece and an onion dome, a bench and a pale key, a companion cube, a cake and a radio, a throwing axe, a coffin and a stained-glass chapel, a strawberry, a bell and a joystick, and more. None is a character, a logo or a sprite taken from the game.
  - The four others: textile tradition, lace, nature and animals. Their dyes come from a dyer's shelf. The textile tradition takes the eight sets chosen by hand: indigo with gold, oat linen with madder and walnut, natural cotton with indigo, cochineal red with black, jade with marigold, black wool with magenta and turquoise, marigold with purple, and undyed grey wool with rust. The four split 77 more sets between them, each theme on grounds of its own. Each set is a ground and a figure dye from 14 grounds and 18 dyes that stand well apart and whose hues go together, close or opposite.
  - A cloth opens with its theme's signature figure, and never weaves the same figure twice in a row. Every dye set keeps its ground calm and lets the figures carry the color; where a ground would clash with its figures it turns nearly neutral. In dark mode the ground is a deep, low tone and the figures stay lit.
- A weave, plain, twill or basket, and figures woven fine or bold.
- A run of bands: thin stripes, and figures such as ducks, diamonds, stars, step frets, flowers, birds in flight, crosses, hourglasses, chevrons, serpents, mountain landscapes, triangles, swords, puzzle pieces, toadstools, feathers, clouds, spotted eggs, pines, maple leaves, acorns, snowflakes, tulips, fish, butterflies, snails, cat faces, hearts, flames, falling blocks, earth blocks, sunbursts, honeycomb, hexagon shields, bricks, rings, checks and crates, and openwork lace: eyelet lozenges, scallops, hemstitch, tulle with darned dots, hexagonal bobbinet, and eyelet hearts, stars, flowers, leaves and butterflies. Lace is see-through: the window shows through its holes between the warp ends, and the net around them is a sheer veil. Every figure, fine or bold, keeps a little bare cloth above and below it, so none fills its band edge to edge.

As the session works, the design comes into view row by row:

- While a turn runs, its threads lie loose under the woven edge, one more for each tool call. They wear the dyes of the cloth just above them.
- When the turn ends, the reed beats them in and they join the cloth, in the design's own figures.
- At the woven edge, a figure shows once half its rows are in, then grows one whole row of its pixels at a time, so it never shows as specks or as a pixel cut in half.
- The cloth grows from the middle until it fills the middle 80% of the window, leaving a tenth above and below. Past that, or after a compaction, the oldest cloth runs up out of sight.
- Press the cloth on the bare backdrop to see the turn there: how many threads it has and what most of them are (reads, edits, commands, agents, external tools or other tools). The line shows for eight seconds under the prompt.

The cloth stops above the message box, which keeps bare warp.

In the terminal there is no backdrop. There the cloth is a line under the prompt: how many threads, in how many turns.

## Use

The loom turns on by itself in every session. `/loom` says how it is set.

- `/loom off` takes the loom away and brings back the app's own look. `/loom on` brings it back.
- `/loom motion off` keeps the cloth as a still picture: no loose threads running, no beat, no ripple. `/loom motion on` brings the motion back.
- `/loom sound off` makes the loom silent. `/loom sound on` gives it its sound again.
- `/loom colors off` keeps the cloth behind the conversation and leaves the app its own colors. `/loom colors on` gives the app a hint of the cloth's dyes again.
- `/loom seed <number>` draws the cloth from a seed of your own. `/loom seed session` goes back to one taken from the session.

Your choices are kept for every session.

## Sound

The loom has a quiet sound, made by the app from numbers, never a recording. It plays only once you turn on the speaker in the session's title bar; the app keeps that choice, and the menu beside the speaker sets the volume or keeps the short sounds without the background.

- In the background, a low hush. At the third woven turn a held low fifth joins it, and at the eighth a sparse pluck.
- A message sent is the shuttle passing. Each tool call is a small wooden tick. The end of a turn is the reed's soft thud and an open chord. A compaction is a long low slide. A question or a permission prompt is two falling notes. An error is a low, muted pair. A press on the backdrop makes no sound: the app would play it on a click anywhere on the backdrop, not only on the cloth.

All of it comes from one five-note scale. If your app does not play theme sound, the loom is silent and works the same.

## Motion and comfort

The loom moves gently while a turn runs. The warp sways above and below the cloth, the loose threads flutter, and a soft light crosses the cloth every few seconds. A lit shuttle runs at the head of each new thread. Once the turn is over the loom rests, so an idle window asks next to nothing of your graphics card.

It answers your pointer on the bare backdrop at once:

- The threads move like cloth. Each one bends where you touch it and pulls its neighbours along, so a touch ripples out across the loom.
- On the cloth, a press grabs it and pulls it a little, and letting go snaps it back like tensioned cloth, still again in about a third of a second. Hold the button and drag up or down to carry the cloth along and pluck each stretch you leave.
- Over the bare warp, sweep across the threads and they follow, then swing back. Letting go of a press plucks them; hold the button and drag sideways to pluck each one you cross.

All of it runs on the graphics card, with no timers in the mod.

When your system asks for reduced motion, nothing waves or ripples, and the cloth rests as a finished picture. `/loom motion off` does the same for you alone, and there a turn's threads lie apart, parted by bare warp, until the turn ends.

## What it stores

- Your choices: on or off, motion, sound, colors and seed.
- For each of the last 30 sessions, the kinds of its threads, one letter each, and where each turn ends. Nothing about what a tool call did: no file names, no commands, no text.

To pick the language of its few words, it reads the `locale` of the desktop app's own settings file, or the `language` setting of Claude Code. It sends nothing anywhere.

## Add a language

The loom speaks English or Spanish; any other language gets English. All of its words are in `hooks/register.tsx`. `EN` holds the English table and `ES` the Spanish one.

1. Copy `ES`, name it after the language, such as `PT`, and type it `typeof EN`. Then the type check names any key you missed.
2. Translate every value.
3. Add it to `STRINGS` under its ISO 639-1 code: `{ en: EN, es: ES, pt: PT }`.

Nothing else changes. The loom then picks the language from a tag such as `pt-BR` or a name such as `Português` or `Portuguese`.

## Known limits

- Made for Claude Code 2.1.330 in Claude Desktop 6.28899.
- A session has one theme. Another theme mod that sets its own replaces the loom, and the loom's `/loom on` replaces it. [fossil-dig](../fossil-dig/README.md) is one: with both installed, only one backdrop shows at a time. To keep the loom, run `/fossils off` and then `/loom on`; the dig goes on without its backdrop. `/loom off` clears whatever theme stands. When the sound grows, at the third and the eighth turn, the loom sets its theme again only while its own still stands. While the loom is on, it also sets its theme when a desktop window opens the session, and when you change its sound, colors or seed; those replace another mod's theme.
- After a compaction the turns before it are counted in the fold, not kept as threads.
- The conversation sits on a thick glass over the cloth, which shows through only faintly. Under that glass the app draws links in a reply in the text's color, not the accent.
- A press lands in steps of 1/64 of the window's height, about three threads tall, so a turn of fewer threads may not be pressable.
- Threads laid by subagents are not woven; the agent's own call is.
- Under the app's frosted panels the cloth can read differently from the pictures here.

## Install

In Claude Code (2.1.330 or later):

```text
/plugin marketplace add V-Songbird/mod-works
/plugin install loom@mod-works
```

Or from a terminal:

```bash
claude plugin marketplace add V-Songbird/mod-works
claude plugin install loom@mod-works
claude plugin list
# The list returns loom@mod-works with Status: ✔ enabled
```
