# fossil-dig

A dig site behind the conversation in the Claude desktop app. A fossil lies buried in a night dune, and what you type in the prompt box uncovers it a little at a time. Bigger fossils take longer and can be rarer, and some are strange. Each fossil you uncover joins your collection.

## How it plays

- **Type as usual.** Every character you type or paste into the prompt box moves sand off the fossil, at most 40 characters for one paste.
- **Size sets the effort.** A small fossil takes about 150 characters, a medium one 600, a large one 2,000 and a colossal one 6,000. Bigger ones are buried less often.
- **Rarity.** Common, rare, epic, legendary and absurd. 24 fossils to find, from ammonites to a Jurassic rubber duck.
- **The sand comes back.** After 10 minutes without typing, the sand slowly covers an unfinished fossil again, a whole fossil in 8 hours. The fossils in your collection stay.
- **It keeps.** Your dig and your collection carry over between sessions and conversations, and two windows typing at once both count.

Only the number of characters you type counts. What you write is never kept.

## Use

- `/fosiles` opens your collection in a pane: every fossil you found, how often, and how many of each size are still buried.
- `/fosiles off` hides the dune and brings back the app's own look; your dig goes on. `/fosiles on` brings the dune back.

The dune shows in the desktop app, in dark mode by night and in light mode by moonlight. In the terminal the dig is a line under the prompt.

## Install

```
/plugin install fossil-dig@mod-works
```

## License

MIT
