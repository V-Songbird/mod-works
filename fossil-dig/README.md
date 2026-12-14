# fossil-dig

![Preview of fossil-dig: the pixel-art collection pane in light mode and the night dune dig behind a sample conversation in dark mode](../assets/fossil-dig.png)

*Collection pane in light mode with sample data; night dune dig in dark mode.*

A pixel-art dig site behind the conversation in the Claude desktop app. A part of a prehistoric creature lies buried in a night dune, and what you type in the prompt box uncovers it layer by layer. Bigger parts take longer, rarer creatures turn up less often, and some are strange. Each part you uncover joins your collection.

## How it plays

- **Type as usual.** Every character you type or paste into the prompt box moves sand off the part, at most 40 characters for one paste.
- **Creatures in parts.** 10 creatures, 51 parts, from a trilobite's head to a sauropod's neck and a Jurassic rubber duck's squeaker. Your collection shows which parts of each creature you have and which are missing.
- **Trophy case.** Once you own every part of a creature, an Assemble button in your collection puts it in your trophy case, drawn as one skeleton, and the dune shows it for a moment. Assembling keeps the parts; duplicates raise its grade from bronze to silver and gold.
- **Condition and amber morphs.** Every part you uncover comes out cracked, sound or, now and then, pristine, and a few are amber morphs, drawn in amber. Your collection keeps the best condition of each part you own, so duplicates are worth keeping.
- **Sets.** The ten creatures live in three biomes: seas, plains, and sky and pond. Put every creature of a biome in your case and its set is complete, at the lowest grade among them.
- **The museum.** Once your case is gold, the dune goes on burying the parts your museum still lacks: a pristine copy of every part, and an amber morph of every creature, 61 places in all. It is a long way after gold.
- **Size sets the effort.** A small part takes about 200 characters, a medium one 500, a large one 1,200 and a colossal one 2,500.
- **Rarity.** Common, rare, epic, legendary and absurd. Parts your collection still needs turn up more often, and a new collection starts with the trilobite.
- **The sand comes back.** Each part is uncovered in 10 layers. After 10 minutes without typing, the sand slowly covers the active unfinished layer again, while every completed layer stays. The parts in your collection stay.
- **One find per session.** Each session uncovers at most one part. Once it has its find, the dune keeps showing it and that session digs no more; a new session (or `/clear`) picks up the dig where it was.
- **It keeps.** Your dig and your collection carry over between sessions and conversations, and two windows typing at once both count.

Only the number of characters you type counts. What you write is never kept.

## Coming from 0.1.0

Nothing you found is lost. Eleven of the 24 first-season fossils are now creature parts, with their counts: a trilobite is a trilobite's body, a raptor skull a raptor's skull, a sauropod its neck. The other 13 stay in your saved collection but are no longer shown or buried. A fossil you were digging is finished as before, and the next dig is a part.

## Use

- `/fossils` (alias `/fosiles`) opens your pixel-art collection in a pane: your trophy case first, then your sets and the museum, then the creatures in progress, the ones ready to assemble leading. Press a creature’s name to see its parts found and missing, and the condition of each.
- `/fossils off` hides the dune and brings back the app's own look; your dig goes on. `/fossils on` brings the dune back.

The dune shows in the desktop app, in dark mode by night and in light mode by moonlight. In the terminal the dig is a line under the prompt.

## Install

```
/plugin install fossil-dig@mod-works
```

## License

MIT
