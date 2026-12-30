# fossil-dig

![Preview of fossil-dig: interactive Dig tab in light mode on the left, and the Museum gallery, trophy case, and top-down museum and excavation trench backdrop in dark mode on the right](../assets/fossil-dig.png)

*Interactive Dig tab in light mode; Museum gallery, trophy case, and live top-down backdrop in dark mode.*

A pixel-art fossil expedition and museum game built into Claude Code. As you write prompts, your typing earns dig strokes and uncovers buried prehistoric creature parts in a top-down excavation site behind the conversation. Open the panel to dig through layered 6×5 pits, upgrade your tools, unlock deeper biome sites, assemble complete skeletons, and curate a two-floor museum that earns ticket coins while you work.

## How it plays

- **Type as usual to earn strokes.** Every 20 characters you type or paste into the prompt box banks a dig stroke (up to 200 banked, starting with 12; at most 40 characters per paste). Only character counts are tracked—what you write is never kept.
- **Interactive 6×5 excavation pits (`Dig` tab).** Spend strokes to dig through sand, clay, and rock strata (depths 1–5) to expose buried creature parts and hidden coin pockets. Switch between your **shovel** (wide clearing in soft sand and clay) and **pickaxe** (heavy rock breaker in deep limestone and bedrock).
- **Three tiered dig sites (`Gear` tab).** Start in the **Coastal shallows** (sea creatures), then use coins to unlock **Amber cliffs** (sky and pond) and the **Badlands quarry** (deep plains giants) for rarer fossils and higher coin multipliers. Changing sites opens a new pit and drops the one you were digging. Upgrade both your shovel and pickaxe across four tiers.
- **10 creatures, 51 parts.** From a trilobite's head to a sauropod's neck and a Jurassic rubber duck's squeaker. Once you own every part of a creature, press **Assemble** to build its full pixel-art skeleton without consuming parts. Duplicates raise each trophy's grade from **Bronze** to **Silver** and **Gold**.
- **Two-floor museum (`Museum` tab).** Mount assembled skeletons on pedestals in the **Ground hall** (4 pedestals) and unlock the **Upper gallery** (6 more pedestals, 10 total) so all ten creatures can stand on display together. Visitors arrive and generate hourly ticket coins—mount every creature of a biome together for a **+25% set bonus**.
- **Conditions, amber morphs, and the 61-slot archive.** Every part you uncover comes out cracked, sound, or pristine, with a rare chance of an amber morph. Your collection always keeps your best condition and morph per part; after reaching a Gold case, drops focus on the pristine parts and amber morphs your archive still lacks.
- **Background dig and carryover.** Alongside the interactive pit, a shared background dig slowly uncovers one part per session across 10 layers (completed layers never fill back in, and `/clear` lets the new conversation find a part of its own). Everything carries over safely across sessions and multiple open windows.

## Coming from 0.1.0 or 0.2.0

Nothing you found is lost. All saved parts, trophies, and first-season counts carry over automatically: eleven of the 24 original 0.1.0 fossils count directly as creature parts, prior dig progress converts into banked strokes, existing trophies auto-mount into your museum (unlocking the Upper gallery automatically if you already have more than four), and retroactive coins credit your past finds.

## Use

- Press **Fossils** in the footer bar or run `/fossils` (alias `/fosiles`) to open the interactive **Dig · Museum · Gear** panel.
- `/fossils off` hides the desktop backdrop and restores the app's own look while your dig continues; `/fossils on` brings the backdrop back.

The top-down museum courtyard and excavation trench sit along the margins of the desktop app in both dark and light mode, staying clear of the sidebar and conversation column. In the terminal, the pane adapts to text controls and the dig shows as a status line under the prompt.

## With loom

A session has one backdrop, and [loom](../loom/README.md) sets one too. With both installed, only one shows at a time. To see the dig site, run `/loom off` and then `/fossils on`. To see the loom, run `/fossils off` and then `/loom on`; the dig and the **Fossils** panel keep working.

## Install

In Claude Code (2.1.330 or later):

```text
/plugin marketplace add V-Songbird/mod-works
/plugin install fossil-dig@mod-works
```

## License

MIT
