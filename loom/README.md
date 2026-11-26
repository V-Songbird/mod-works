# Loom

A backstrap loom behind the conversation in the Claude desktop app. The cloth hangs just under the title bar with no wood: its warp runs out above and below it, fading into the window. A turn's loose threads lie just under the cloth. Each tool call Claude makes weaves one more thread.

The cloth frames the conversation: it is woven in two widths, one each side of the chat column, each ending in a selvage, and between them only the warp runs, so no figure lies behind the words. The frame follows the message box as the window or the sidebar changes. Where the motion does not play (Reduce Motion, `/loom motion off`, a weak GPU) the cloth shows whole.

The app wears the cloth too: its sidebar, panels and text take grays tinted with the cloth's ground, and its accent and code colors take the cloth's brightest dye. Danger, success and warning keep the app's own colors. A dye set the app would refuse keeps the app's own colors.

Every session gets its own cloth, fixed by the session's seed before a thread is laid:

- A set of natural dyes: indigo with gold, oat linen with madder and walnut, natural cotton with indigo, cochineal red with black, jade with marigold, black wool with magenta and turquoise, marigold with purple, or undyed grey wool with rust; or one of 77 more, each a ground and a figure dye from a dyer's shelf of 14 grounds and 18 dyes that stand well apart and whose hues go together, close or opposite. Every dye set keeps its ground calm and lets the figures carry the color; where a ground would clash with its figures it turns nearly neutral. In dark mode the ground is a deep, low tone and the figures stay lit.
- Or, in about half of all cloths, a theme: a dye set with figures of its own, each a nod to a kind of game world. There are 17: forest hero, ash and ember, block meadow, drowned deco city, beehive, mushroom kingdom, speed, tiki island, armor and visor, bounty suit, pink puff, falling blocks, moth knight, twin portals, night castle, arcade night and bridal lace. A themed cloth opens with its signature figure, weaves mostly its own figures after it, and now and then one from the whole set.
- A weave, plain, twill or basket, and figures woven fine or bold.
- A run of bands: thin stripes, and figures such as ducks, diamonds, stars, step frets, flowers, birds in flight, crosses, hourglasses, chevrons, serpents, mountain landscapes, triangles, swords, puzzle pieces, toadstools, feathers, clouds, spotted eggs, hearts, flames, falling blocks, earth blocks, sunbursts, honeycomb, hexagon shields, bricks, rings, checks and crates, and openwork lace: eyelet lozenges, scallops, hemstitch, lace fans, tulle with darned dots and hexagonal bobbinet, where the window shows through between the warp ends.

As the session works, the design comes into view row by row:

- While a turn runs, its threads lie loose under the woven edge, one more for each tool call.
- When the turn ends, the reed beats them in and they join the cloth.
- In a long session, or after a compaction, the oldest cloth runs up out of sight.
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

The loom moves gently all the time. The warp sways above and below the cloth, the loose threads flutter, and a soft light crosses the cloth every few seconds. A lit shuttle runs at the head of each new thread.

It answers your pointer on the bare backdrop at once:

- On the cloth, a press pulls the rows under it like guitar strings, and letting go plucks them: they ring and die away in about two seconds. Hold the button and drag up or down to pluck each row you cross.
- Over the bare warp, the threads are strings. Sweep across them and they follow, then swing back. Letting go of a press plucks them; hold the button and drag sideways to pluck each one you cross.

All of it runs on the graphics card, with no timers in the mod.

When your system asks for reduced motion, nothing waves or ripples, and the cloth rests as a finished picture. `/loom motion off` does the same for you alone. In the still picture a turn's threads appear when the turn ends.

## What it stores

- Your choices: on or off, motion, sound, colors and seed.
- For each of the last 30 sessions, the kinds of its threads, one letter each, and where each turn ends. Nothing about what a tool call did: no file names, no commands, no text.

To pick the language of its few words, it reads the `locale` of the desktop app's own settings file, or the `language` setting of Claude Code. It sends nothing anywhere.

## Known limits

- Made for Claude Code 2.1.330 in Claude Desktop 6.28899.
- A session has one theme. Another theme mod that sets its own replaces the loom, and the loom's `/loom on` replaces it. `/loom off` clears whatever theme stands. When the sound grows, at the third and the eighth turn, the loom sets its theme again and replaces any theme set since.
- After a compaction the turns before it are counted in the fold, not kept as threads.
- A press lands in steps of 1/64 of the window's height, about three threads tall, so a turn of fewer threads may not be pressable.
- Threads laid by subagents are not woven; the agent's own call is.
- The cloth was looked at as a picture on its own. How it reads under the app's frosted panels, and how the motion and the sound come across in the app, is not yet checked.
