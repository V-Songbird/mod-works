// What can be buried. Since 0.2.0 a find is one part of a creature; a part's id in the store is `<creature>.<part>`.
// The 24 fossils of 0.1.0 stay as LEGACY: a 0.1.0 dig still ends in one, eleven of them count as parts, and the
// others sit on the first-season shelf. Each drawing fits a 200 by 100 box: class `b` is a bone stroke, `f` a bone
// fill, `a` an amber fill. Ids never change once released: a stored count is found by its id.
import type { Rarity, Size } from '../types'

/** Anything that can lie in the dune: a part, or a 0.1.0 fossil. */
export type Fossil = { id: string; size: Size; rarity: Rarity; en: string; es: string; art: string }

/** The 0.1.0 fossils. Their ids are read in stored 0.1.0 collections and digs. */
export const LEGACY: readonly Fossil[] = [
  {
    id: 'ammonite', size: 'small', rarity: 'common', en: 'Ammonite', es: 'Amonita',
    art: '<path class="b" d="M96 50a4 4 0 0 1 8 0a8 8 0 0 1 -16 0a12 12 0 0 1 24 0a16 16 0 0 1 -32 0a20 20 0 0 1 40 0a24 24 0 0 1 -48 0a28 28 0 0 1 56 0a32 32 0 0 1 -64 0"/>',
  },
  {
    id: 'trilobite', size: 'small', rarity: 'common', en: 'Trilobite', es: 'Trilobite',
    art: '<path class="b" d="M58 50q0-30 42-32q42 2 42 32q0 30-42 32q-42-2-42-32z"/><path class="b" d="M100 22v56M82 26v48M118 26v48M66 38h68M64 50h72M66 62h68"/>',
  },
  {
    id: 'shark-tooth', size: 'small', rarity: 'common', en: 'Shark tooth', es: 'Diente de tiburón',
    art: '<path class="f" d="M72 26h56l-28 60z"/><path class="b" d="M66 22q34-10 68 0"/>',
  },
  {
    id: 'fern', size: 'small', rarity: 'common', en: 'Fern leaf', es: 'Hoja de helecho',
    art: '<path class="b" d="M40 80q60-20 120-60"/><path class="b" d="M60 74l-6-14M60 74l10 8M80 66l-6-16M80 66l12 8M100 56l-4-16M100 56l14 6M120 44l-2-14M120 44l14 4M140 32l0-12M140 32l12 2"/>',
  },
  {
    id: 'snail', size: 'small', rarity: 'rare', en: 'Sea snail', es: 'Caracol marino',
    art: '<path class="b" d="M90 54a3 3 0 0 1 6 0a6 6 0 0 1 -12 0a9 9 0 0 1 18 0a12 12 0 0 1 -24 0a15 15 0 0 1 30 0a18 18 0 0 1 -36 0"/><path class="b" d="M110 74q26 4 50-6"/>',
  },
  {
    id: 'raptor-claw', size: 'small', rarity: 'rare', en: 'Raptor claw', es: 'Garra de raptor',
    art: '<path class="f" d="M70 82q2-58 66-62q-34 14-42 62z"/><circle class="f" cx="82" cy="84" r="8"/>',
  },
  {
    id: 'amber-mosquito', size: 'small', rarity: 'epic', en: 'Mosquito in amber', es: 'Mosquito en ámbar',
    art: '<path class="a" d="M100 14q40 10 38 44q-4 30-38 32q-34-2-38-32q-2-34 38-44z"/><path class="b" d="M88 52h26M114 52l8-10M114 52l8 8M96 52l-8-12M100 52l2 12M94 52l-6 12"/>',
  },
  {
    id: 'rubber-duck', size: 'small', rarity: 'absurd', en: 'Jurassic rubber duck', es: 'Patito de hule jurásico',
    art: '<path class="f" d="M62 66q0 22 40 22q44 0 44-26q0-12-14-10q-6 2-10 0q10-10 4-24q-8-14-24-12q-18 4-16 22l-12-2q0 8 10 12q-22 0-22 18z"/>',
  },
  {
    id: 'fish', size: 'medium', rarity: 'common', en: 'Fish skeleton', es: 'Esqueleto de pez',
    art: '<path class="b" d="M44 50h104M148 50l20-16M148 50l20 16"/><path class="b" d="M44 50l12-18M44 50l12 18M56 32q-10 18 0 36"/><path class="b" d="M72 38v24M86 34v32M100 32v36M114 34v32M128 38v24"/>',
  },
  {
    id: 'crab', size: 'medium', rarity: 'common', en: 'Fossil crab', es: 'Cangrejo fósil',
    art: '<ellipse class="f" cx="100" cy="56" rx="34" ry="22"/><path class="b" d="M70 46q-18-14-10-30M130 46q18-14 10-30M54 18l12 2M146 18l-12 2M72 66l-22 12M76 72l-16 16M128 66l22 12M124 72l16 16"/>',
  },
  {
    id: 'raptor-skull', size: 'medium', rarity: 'rare', en: 'Raptor skull', es: 'Cráneo de raptor',
    art: '<path class="b" d="M40 52q20-26 70-26q40 0 52 22q-14 20-60 22q-44 2-62-18z"/><circle class="b" cx="128" cy="42" r="8"/><path class="b" d="M58 60l4 10M72 64l4 10M86 66l3 10M100 66l3 10"/>',
  },
  {
    id: 'sea-scorpion', size: 'medium', rarity: 'rare', en: 'Sea scorpion', es: 'Escorpión marino',
    art: '<path class="b" d="M40 50q10-16 28-16h40q30 4 50 16q-20 12-50 16h-40q-18 0-28-16z"/><path class="b" d="M158 50h24M64 36v28M84 34v32M104 34v32M124 38v24M56 34l-14-14M56 66l-14 14"/>',
  },
  {
    id: 'dragonfly', size: 'medium', rarity: 'rare', en: 'Giant dragonfly', es: 'Libélula gigante',
    art: '<path class="b" d="M30 50h140"/><circle class="f" cx="170" cy="50" r="7"/><ellipse class="b" cx="130" cy="32" rx="34" ry="9"/><ellipse class="b" cx="130" cy="68" rx="34" ry="9"/><ellipse class="b" cx="96" cy="34" rx="28" ry="8"/><ellipse class="b" cx="96" cy="66" rx="28" ry="8"/>',
  },
  {
    id: 'pterosaur-wing', size: 'medium', rarity: 'epic', en: 'Pterosaur wing', es: 'Ala de pterosaurio',
    art: '<path class="b" d="M30 74l40-10l40-26l64-22"/><path class="b" d="M30 74q60 6 144-58"/><path class="b" d="M70 64l-8 16M70 64l6 16"/>',
  },
  {
    id: 'keyboard', size: 'medium', rarity: 'absurd', en: 'Fossilized keyboard', es: 'Teclado fosilizado',
    art: '<rect class="b" x="30" y="24" width="140" height="56" rx="8"/><path class="b" d="M44 40h6M60 40h6M76 40h6M92 40h6M108 40h6M124 40h6M140 40h16M44 54h6M60 54h6M76 54h6M92 54h6M108 54h6M124 54h6M140 54h16M60 68h80"/>',
  },
  {
    id: 'trex-skull', size: 'large', rarity: 'epic', en: 'Tyrannosaur skull', es: 'Cráneo de tiranosaurio',
    art: '<path class="b" d="M30 46q10-30 70-32q60 0 74 30q-4 14-30 16h-100q-14-4-14-14z"/><path class="b" d="M44 60q30 26 110 10"/><circle class="b" cx="142" cy="34" r="8"/><ellipse class="b" cx="108" cy="40" rx="12" ry="8"/><path class="b" d="M50 60l3 10M64 60l3 12M78 60l3 12M92 60l3 12M106 60l2 10"/>',
  },
  {
    id: 'ichthyosaur', size: 'large', rarity: 'rare', en: 'Ichthyosaur', es: 'Ictiosaurio',
    art: '<path class="b" d="M20 52l24-2q30-20 70-14q40 6 56 16l20-16v34l-20-16q-20 10-56 14q-40 4-70-14z"/><path class="b" d="M60 46v14M76 42v20M92 40v24M108 40v24M124 42v20M140 46v12M80 64l-10 16M126 60l-6 14"/><circle class="f" cx="38" cy="50" r="3"/>',
  },
  {
    id: 'mammoth-tusk', size: 'large', rarity: 'rare', en: 'Mammoth tusk', es: 'Colmillo de mamut',
    art: '<path class="b" d="M26 74q30 14 80 2q60-16 70-60"/><path class="b" d="M26 86q36 10 86-6q56-20 64-64"/><path class="b" d="M26 74v12"/>',
  },
  {
    id: 'coffee-mug', size: 'large', rarity: 'absurd', en: 'Cretaceous coffee mug', es: 'Taza de café cretácica',
    art: '<path class="b" d="M66 30h60v44q0 12-12 12h-36q-12 0-12-12z"/><path class="b" d="M126 40q22 0 22 16t-22 16"/><path class="b" d="M82 22q-6-8 0-14M98 22q-6-8 0-14M114 22q-6-8 0-14"/>',
  },
  {
    id: 'archaeopteryx', size: 'large', rarity: 'legendary', en: 'Archaeopteryx', es: 'Arqueoptérix',
    art: '<path class="b" d="M40 60q30-6 60 0q20 4 40-6l26-20"/><path class="b" d="M166 34l10-4M166 34l8 6M96 58l-6 28M110 60l4 26M40 60l-18 10M40 60l-16-4"/><path class="b" d="M86 56q10-40 50-46M96 56q16-30 54-30M106 56q22-16 54-12"/>',
  },
  {
    id: 'sauropod', size: 'colossal', rarity: 'epic', en: 'Long-necked giant', es: 'Gigante de cuello largo',
    art: '<path class="b" d="M178 14q-20-2-30 14q-14 28-40 32h-40q-30 0-60 20"/><path class="b" d="M70 56q20-14 40 0M84 60v30M120 60v30M76 60l-4 30M112 60l4 30"/><circle class="f" cx="180" cy="14" r="6"/>',
  },
  {
    id: 'whale', size: 'colossal', rarity: 'epic', en: 'Ancient whale', es: 'Ballena ancestral',
    art: '<path class="b" d="M20 50h150l16-14M170 50l16 14"/><path class="b" d="M20 50q6-24 30-24M20 50q6 24 30 24"/><path class="b" d="M58 34v32M72 32v36M86 32v36M100 34v32M114 36v28M128 40v20M142 44v12M64 66l-8 18"/>',
  },
  {
    id: 'plesiosaur', size: 'colossal', rarity: 'legendary', en: 'Plesiosaur', es: 'Plesiosaurio',
    art: '<ellipse class="b" cx="110" cy="58" rx="38" ry="18"/><path class="b" d="M74 52q-30-6-34-24q-2-12-14-12M148 58q20 2 32 10"/><path class="b" d="M90 70l-20 18M130 70l20 18M92 46l-22-14M128 46l20-14"/><circle class="f" cx="24" cy="16" r="5"/>',
  },
  {
    id: 'ufo', size: 'colossal', rarity: 'absurd', en: 'Fossilized flying saucer', es: 'Platillo volador fosilizado',
    art: '<ellipse class="f" cx="100" cy="58" rx="74" ry="16"/><path class="b" d="M70 50q2-30 30-30t30 30"/><path class="b" d="M60 82l-10 12M100 76v16M140 82l10 12"/>',
  },
]

/** How many typed characters uncovered a 0.1.0 fossil of each size; a dig adopted from 0.1.0 keeps it. */
export const LEGACY_NEED: Record<Size, number> = { small: 150, medium: 600, large: 2000, colossal: 6000 }

/** The 0.1.0 fossils that count as parts, with the part each one is. */
export const MIGRATED: Readonly<Record<string, string>> = {
  trilobite: 'trilobite.body',
  fish: 'fish.spine',
  'sea-scorpion': 'sea-scorpion.body',
  'raptor-skull': 'raptor.skull',
  'raptor-claw': 'raptor.claw',
  'pterosaur-wing': 'pterosaur.wing-left',
  ichthyosaur: 'ichthyosaur.spine',
  'mammoth-tusk': 'mammoth.tusk-left',
  'trex-skull': 'tyrannosaur.skull',
  sauropod: 'sauropod.neck',
  'rubber-duck': 'rubber-duck.body',
}

type PartName = { en: string; es: string }

/** Part names, by the part's own id. */
const PART_NAMES: Record<string, PartName> = {
  head: { en: 'head', es: 'Cabeza' },
  body: { en: 'body', es: 'Cuerpo' },
  tail: { en: 'tail', es: 'Cola' },
  skull: { en: 'skull', es: 'Cráneo' },
  spine: { en: 'spine', es: 'Columna' },
  fins: { en: 'fins', es: 'Aletas' },
  claws: { en: 'claws', es: 'Pinzas' },
  jaw: { en: 'jaw', es: 'Mandíbula' },
  claw: { en: 'claw', es: 'Garra' },
  arm: { en: 'arm', es: 'Brazo' },
  leg: { en: 'leg', es: 'Pata' },
  crest: { en: 'crest', es: 'Cresta' },
  'wing-left': { en: 'left wing', es: 'Ala izquierda' },
  'wing-right': { en: 'right wing', es: 'Ala derecha' },
  ribs: { en: 'ribs', es: 'Costillas' },
  flipper: { en: 'flipper', es: 'Aleta' },
  'tusk-left': { en: 'left tusk', es: 'Colmillo izquierdo' },
  'tusk-right': { en: 'right tusk', es: 'Colmillo derecho' },
  foreleg: { en: 'foreleg', es: 'Pata delantera' },
  hindleg: { en: 'hind leg', es: 'Pata trasera' },
  hip: { en: 'hip', es: 'Cadera' },
  neck: { en: 'neck', es: 'Cuello' },
  squeaker: { en: 'squeaker', es: 'Silbato' },
}

/** A creature: its rarity, its name (Spanish as it reads after "de"), and its parts in drawing order. */
export type Creature = { id: string; rarity: Rarity; en: string; es: string; parts: readonly { id: string; size: Size }[] }

/** The catalog: 10 creatures, 51 parts, as docs/knowledge/fossil-dig-design.md decides. */
export const CREATURES: readonly Creature[] = [
  { id: 'trilobite', rarity: 'common', en: 'Trilobite', es: 'trilobite', parts: [{ id: 'head', size: 'small' }, { id: 'body', size: 'small' }, { id: 'tail', size: 'small' }] },
  { id: 'fish', rarity: 'common', en: 'Fish', es: 'pez', parts: [{ id: 'skull', size: 'small' }, { id: 'spine', size: 'medium' }, { id: 'fins', size: 'small' }, { id: 'tail', size: 'small' }] },
  { id: 'sea-scorpion', rarity: 'common', en: 'Sea scorpion', es: 'escorpión marino', parts: [{ id: 'head', size: 'small' }, { id: 'claws', size: 'small' }, { id: 'body', size: 'medium' }, { id: 'tail', size: 'medium' }] },
  { id: 'raptor', rarity: 'rare', en: 'Raptor', es: 'raptor', parts: [{ id: 'skull', size: 'medium' }, { id: 'jaw', size: 'small' }, { id: 'claw', size: 'small' }, { id: 'arm', size: 'small' }, { id: 'leg', size: 'medium' }, { id: 'tail', size: 'medium' }] },
  { id: 'pterosaur', rarity: 'rare', en: 'Pterosaur', es: 'pterosaurio', parts: [{ id: 'skull', size: 'medium' }, { id: 'crest', size: 'small' }, { id: 'wing-left', size: 'large' }, { id: 'wing-right', size: 'large' }, { id: 'body', size: 'medium' }, { id: 'leg', size: 'small' }] },
  { id: 'ichthyosaur', rarity: 'rare', en: 'Ichthyosaur', es: 'ictiosaurio', parts: [{ id: 'skull', size: 'medium' }, { id: 'spine', size: 'large' }, { id: 'ribs', size: 'medium' }, { id: 'flipper', size: 'small' }, { id: 'tail', size: 'medium' }] },
  { id: 'mammoth', rarity: 'epic', en: 'Mammoth', es: 'mamut', parts: [{ id: 'skull', size: 'large' }, { id: 'tusk-left', size: 'large' }, { id: 'tusk-right', size: 'large' }, { id: 'ribs', size: 'large' }, { id: 'foreleg', size: 'medium' }, { id: 'hindleg', size: 'medium' }] },
  { id: 'tyrannosaur', rarity: 'epic', en: 'Tyrannosaur', es: 'tiranosaurio', parts: [{ id: 'skull', size: 'large' }, { id: 'jaw', size: 'medium' }, { id: 'arm', size: 'small' }, { id: 'ribs', size: 'large' }, { id: 'hip', size: 'large' }, { id: 'leg', size: 'large' }, { id: 'tail', size: 'large' }] },
  { id: 'sauropod', rarity: 'legendary', en: 'Sauropod', es: 'saurópodo', parts: [{ id: 'skull', size: 'medium' }, { id: 'neck', size: 'colossal' }, { id: 'ribs', size: 'colossal' }, { id: 'hip', size: 'large' }, { id: 'foreleg', size: 'large' }, { id: 'hindleg', size: 'large' }, { id: 'tail', size: 'colossal' }] },
  { id: 'rubber-duck', rarity: 'absurd', en: 'Jurassic rubber duck', es: 'patito de hule jurásico', parts: [{ id: 'head', size: 'small' }, { id: 'body', size: 'medium' }, { id: 'squeaker', size: 'small' }] },
]

/**
 * A drawing for each kind of part, until the art pass draws each one: the 0.1.0 drawing where a 0.1.0 fossil became
 * the part, else the kind's shape.
 */
const SHAPES: Record<string, string> = {
  skull: '<path class="b" d="M44 54q14-30 62-30q42 0 52 26q-12 20-56 22q-44 2-58-18z"/><circle class="b" cx="130" cy="44" r="8"/>',
  head: '<path class="b" d="M60 60q0-34 40-36q40 2 40 36q-20 14-40 14t-40-14z"/><circle class="f" cx="84" cy="48" r="4"/><circle class="f" cx="116" cy="48" r="4"/>',
  jaw: '<path class="b" d="M36 40q50 34 128 6"/><path class="b" d="M56 52l3 10M74 58l3 10M92 60l3 10M110 58l3 10"/>',
  tail: '<path class="b" d="M30 40q60 40 140 10"/><path class="b" d="M60 54v-10M84 62v-10M108 64v-10M132 60v-10M152 54v-8"/>',
  spine: '<path class="b" d="M24 50h152"/><path class="b" d="M40 40v20M60 38v24M80 36v28M100 36v28M120 36v28M140 38v24M160 40v20"/>',
  ribs: '<path class="b" d="M30 30h140"/><path class="b" d="M50 30q-10 30 0 56M74 30q-10 32 0 60M98 30q-10 34 0 62M122 30q-10 32 0 60M146 30q-10 30 0 56"/>',
  limb: '<path class="b" d="M60 24q-6 30 34 34q30 4 30 30"/><circle class="f" cx="60" cy="22" r="8"/><circle class="f" cx="124" cy="88" r="8"/>',
  claw: '<path class="f" d="M70 82q2-58 66-62q-34 14-42 62z"/><circle class="f" cx="82" cy="84" r="8"/>',
  wing: '<path class="b" d="M30 74l40-10l40-26l64-22"/><path class="b" d="M30 74q60 6 144-58"/>',
  fin: '<path class="b" d="M50 70q30-50 100-40q-30 20-40 50z"/><path class="b" d="M70 66l30-26M90 70l30-28"/>',
  body: '<ellipse class="b" cx="100" cy="52" rx="56" ry="26"/><path class="b" d="M70 32v40M100 26v52M130 32v40"/>',
  tusk: '<path class="b" d="M26 74q30 14 80 2q60-16 70-60"/><path class="b" d="M26 86q36 10 86-6q56-20 64-64"/>',
  hip: '<path class="b" d="M50 40q50-30 100 0q-10 30-50 40q-40-10-50-40z"/><circle class="b" cx="100" cy="50" r="10"/>',
  neck: '<path class="b" d="M20 84q60-10 100-40t60-30"/><path class="b" d="M40 74v12M70 66v12M98 54v12M124 40v12M150 28v12"/>',
  crest: '<path class="b" d="M40 70q60-60 130-50q-40 20-60 50z"/>',
  squeaker: '<circle class="b" cx="100" cy="50" r="22"/><circle class="f" cx="100" cy="50" r="6"/>',
}
const KIND: Record<string, string> = {
  skull: 'skull', head: 'head', jaw: 'jaw', tail: 'tail', spine: 'spine', ribs: 'ribs', claw: 'claw', claws: 'claw',
  arm: 'limb', leg: 'limb', foreleg: 'limb', hindleg: 'limb', 'wing-left': 'wing', 'wing-right': 'wing', fins: 'fin',
  flipper: 'fin', body: 'body', 'tusk-left': 'tusk', 'tusk-right': 'tusk', hip: 'hip', neck: 'neck', crest: 'crest',
  squeaker: 'squeaker',
}

/** One part, ready to bury and draw: `creature` is its creature's id, and the rarity is its creature's. */
export type Part = Fossil & { creature: string }

const LEGACY_ART = new Map(Object.entries(MIGRATED).map(([old, part]) => [part, LEGACY.find(f => f.id === old)!.art]))

export const PARTS: readonly Part[] = CREATURES.flatMap(c =>
  c.parts.map(p => {
    const id = `${c.id}.${p.id}`
    const name = PART_NAMES[p.id]!
    return { id, creature: c.id, size: p.size, rarity: c.rarity, en: `${c.en} ${name.en}`, es: `${name.es} de ${c.es}`, art: LEGACY_ART.get(id) ?? SHAPES[KIND[p.id]!]! }
  }),
)

const r2 = (n: number): string => (Math.round(n * 100) / 100).toString()

/**
 * A creature drawn whole for the trophy case and the dune: its parts' drawings in a grid inside the same 200 by 100
 * box, the strokes kept thick at the smaller scale. Its id is `trophy:<creature>`, never a part's or a 0.1.0 fossil's.
 * Given `has`, a part it says is not owned is drawn faint (class `g`), so the collection shows what is missing.
 */
export function wholeOf(c: Creature, has?: (partId: string) => boolean): Fossil {
  const ps = PARTS.filter(p => p.creature === c.id)
  const cols = ps.length <= 3 ? ps.length : Math.ceil(ps.length / 2)
  const rows = Math.ceil(ps.length / cols)
  const s = Math.min(1 / cols, 1 / rows)
  const art = ps
    .map((p, i) => {
      const row = Math.floor(i / cols)
      // A shorter last row is centred under the one above.
      const inRow = row === rows - 1 ? ps.length - row * cols : cols
      const x = (200 - inRow * 200 * s) / 2 + (i % cols) * 200 * s
      const y = (100 - rows * 100 * s) / 2 + row * 100 * s
      // The class sets a 5-unit stroke; at the grid's scale it is drawn 3 units wide, so the bones still read.
      const bones = p.art.replaceAll('class="b"', `class="b" style="stroke-width:${r2(3 / s)}"`)
      return `<g${has && !has(p.id) ? ' class="g"' : ''} transform="translate(${r2(x)} ${r2(y)}) scale(${r2(s)})">${bones}</g>`
    })
    .join('')
  return { id: `trophy:${c.id}`, size: 'colossal', rarity: c.rarity, en: c.en, es: c.es.charAt(0).toUpperCase() + c.es.slice(1), art }
}

/**
 * A creature assembled, drawn as one skeleton in the 200 by 100 box.
 * The trilobite and the fish are their 0.1.0 drawings; a creature with none here is drawn by `wholeOf`.
 */
const SKELETONS: Readonly<Record<string, string>> = {
  trilobite: LEGACY.find(f => f.id === 'trilobite')!.art,
  fish: LEGACY.find(f => f.id === 'fish')!.art,
  raptor:
    '<path class="b" d="M12 38q34-12 72 6q26 6 50-4q10-12 16-18"/>' +
    '<path class="b" d="M146 12q16-10 38-2q6 4 0 9q-18 6-38 1z"/><circle class="b" cx="166" cy="13" r="3"/><path class="b" d="M150 22q16 8 32 2"/>' +
    '<path class="b" d="M96 46q-3 12 2 20M106 47q-3 12 2 20M116 46q-3 11 2 18M126 44q-3 8 2 14"/>' +
    '<circle class="b" cx="86" cy="46" r="6"/><path class="b" d="M86 52l-8 18l12 14l-8 12M90 84l10 12M136 42l6 12l8 0"/>',
}

/** A creature as the trophy case shows it once assembled: its skeleton where one is drawn, else `wholeOf`. */
export const assembledOf = (c: Creature): Fossil => (SKELETONS[c.id] ? { ...wholeOf(c), art: SKELETONS[c.id]! } : wholeOf(c))

/** How many typed characters uncover a part of each size. */
export const NEED: Record<Size, number> = { small: 200, medium: 500, large: 1200, colossal: 2500 }

/** A part's weight in the roll, by its creature's rarity. */
export const WEIGHT: Record<Rarity, number> = { common: 10, rare: 6, epic: 4, legendary: 3, absurd: 2 }

/** The factor on a part's weight while the whole case needs it for its next grade. */
export const BOOST = 10
/** The factor on the first creature's parts until the first full set, so a new collection completes one early. */
export const STARTER = 20
/** Grades a creature can reach: one full set of its parts per grade (bronze, silver, gold). */
export const GRADES = 3
/** What the very first dig of a new collection buries, so the first session ends with a find. */
export const FIRST_PART = 'trilobite.head'

/** How large a fossil of each size is drawn, against the small one. */
export const SCALE: Record<Size, number> = { small: 0.75, medium: 1, large: 1.3, colossal: 1.65 }

export const SIZES: readonly Size[] = ['small', 'medium', 'large', 'colossal']
export const RARITIES: readonly Rarity[] = ['common', 'rare', 'epic', 'legendary', 'absurd']

/** A part's own name, without its creature's: "head", "Cabeza". */
export const partNameOf = (p: Part): PartName => PART_NAMES[p.id.slice(p.creature.length + 1)]!

const PART_BY_ID = new Map(PARTS.map(p => [p.id, p]))
const LEGACY_BY_ID = new Map(LEGACY.map(f => [f.id, f]))
export const partOf = (id: string): Part | undefined => PART_BY_ID.get(id)
export const legacyOf = (id: string): Fossil | undefined => LEGACY_BY_ID.get(id)
/** What a stored dig names: a part, or a 0.1.0 fossil. */
export const buriedOf = (id: string): Fossil | undefined => PART_BY_ID.get(id) ?? LEGACY_BY_ID.get(id)
