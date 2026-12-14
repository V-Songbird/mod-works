// What can be buried. Since 0.2.0 a find is one part of a creature; a part's id in the store is `<creature>.<part>`.
// The 24 fossils of 0.1.0 stay as LEGACY: a 0.1.0 dig still ends in one, eleven of them count as parts, and the others
// stay in the 0.1.0 collection. Every fossil is drawn from its hand-drawn pixel sprite in art.ts. Ids never change once
// released: a stored count is found by its id.
import type { Rarity, Size } from '../types'

/** Anything that can lie in the dune: a part, an assembled creature, or a 0.1.0 fossil. */
export type Fossil = { id: string; size: Size; rarity: Rarity; en: string; es: string }

/** The 0.1.0 fossils. Their ids are read in stored 0.1.0 collections and digs. */
export const LEGACY: readonly Fossil[] = [
  { id: 'ammonite', size: 'small', rarity: 'common', en: 'Ammonite', es: 'Amonita' },
  { id: 'trilobite', size: 'small', rarity: 'common', en: 'Trilobite', es: 'Trilobite' },
  { id: 'shark-tooth', size: 'small', rarity: 'common', en: 'Shark tooth', es: 'Diente de tiburón' },
  { id: 'fern', size: 'small', rarity: 'common', en: 'Fern leaf', es: 'Hoja de helecho' },
  { id: 'snail', size: 'small', rarity: 'rare', en: 'Sea snail', es: 'Caracol marino' },
  { id: 'raptor-claw', size: 'small', rarity: 'rare', en: 'Raptor claw', es: 'Garra de raptor' },
  { id: 'amber-mosquito', size: 'small', rarity: 'epic', en: 'Mosquito in amber', es: 'Mosquito en ámbar' },
  { id: 'rubber-duck', size: 'small', rarity: 'absurd', en: 'Jurassic rubber duck', es: 'Patito de hule jurásico' },
  { id: 'fish', size: 'medium', rarity: 'common', en: 'Fish skeleton', es: 'Esqueleto de pez' },
  { id: 'crab', size: 'medium', rarity: 'common', en: 'Fossil crab', es: 'Cangrejo fósil' },
  { id: 'raptor-skull', size: 'medium', rarity: 'rare', en: 'Raptor skull', es: 'Cráneo de raptor' },
  { id: 'sea-scorpion', size: 'medium', rarity: 'rare', en: 'Sea scorpion', es: 'Escorpión marino' },
  { id: 'dragonfly', size: 'medium', rarity: 'rare', en: 'Giant dragonfly', es: 'Libélula gigante' },
  { id: 'pterosaur-wing', size: 'medium', rarity: 'epic', en: 'Pterosaur wing', es: 'Ala de pterosaurio' },
  { id: 'keyboard', size: 'medium', rarity: 'absurd', en: 'Fossilized keyboard', es: 'Teclado fosilizado' },
  { id: 'trex-skull', size: 'large', rarity: 'epic', en: 'Tyrannosaur skull', es: 'Cráneo de tiranosaurio' },
  { id: 'ichthyosaur', size: 'large', rarity: 'rare', en: 'Ichthyosaur', es: 'Ictiosaurio' },
  { id: 'mammoth-tusk', size: 'large', rarity: 'rare', en: 'Mammoth tusk', es: 'Colmillo de mamut' },
  { id: 'coffee-mug', size: 'large', rarity: 'absurd', en: 'Cretaceous coffee mug', es: 'Taza de café cretácica' },
  { id: 'archaeopteryx', size: 'large', rarity: 'legendary', en: 'Archaeopteryx', es: 'Arqueoptérix' },
  { id: 'sauropod', size: 'colossal', rarity: 'epic', en: 'Long-necked giant', es: 'Gigante de cuello largo' },
  { id: 'whale', size: 'colossal', rarity: 'epic', en: 'Ancient whale', es: 'Ballena ancestral' },
  { id: 'plesiosaur', size: 'colossal', rarity: 'legendary', en: 'Plesiosaur', es: 'Plesiosaurio' },
  { id: 'ufo', size: 'colossal', rarity: 'absurd', en: 'Fossilized flying saucer', es: 'Platillo volador fosilizado' },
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

/** One part, ready to bury and draw: `creature` is its creature's id, and the rarity is its creature's. */
export type Part = Fossil & { creature: string }

export const PARTS: readonly Part[] = CREATURES.flatMap(c =>
  c.parts.map(p => {
    const id = `${c.id}.${p.id}`
    const name = PART_NAMES[p.id]!
    return { id, creature: c.id, size: p.size, rarity: c.rarity, en: `${c.en} ${name.en}`, es: `${name.es} de ${c.es}` }
  }),
)

/** Every part of each creature, in drawing order, pre-indexed by creature id. */
export const PARTS_BY_CREATURE: Readonly<Record<string, readonly Part[]>> = Object.fromEntries(
  CREATURES.map(c => [c.id, PARTS.filter(p => p.creature === c.id)]),
)

/** A creature as the trophy case and dune show it once assembled: its `trophy:<creature>` pixel sprite. */
export const assembledOf = (c: Creature): Fossil => ({
  id: `trophy:${c.id}`,
  size: 'colossal',
  rarity: c.rarity,
  en: c.en,
  es: c.es.charAt(0).toUpperCase() + c.es.slice(1),
})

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

/**
 * The odds of one copy's condition, worked out in variants.ts from the copy's own place and never stored: pristine,
 * else sound, else cracked.
 */
export const PRISTINE = 0.15
export const SOUND = 0.3
/** The odds that a copy is the amber morph, whatever its condition. */
export const MORPH = 0.06
/** The factor on a part's weight once the case is gold, while the museum still needs it. */
export const MUSEUM_BOOST = 100

/** A set of creatures that share a biome: it is complete when every one of them is in the trophy case. */
export type Biome = { id: string; en: string; es: string; creatures: readonly string[] }

/** The 10 creatures in 3 biomes, each creature in exactly one. */
export const BIOMES: readonly Biome[] = [
  { id: 'sea', en: 'Seas', es: 'Mares', creatures: ['trilobite', 'fish', 'sea-scorpion', 'ichthyosaur'] },
  { id: 'land', en: 'Plains', es: 'Llanuras', creatures: ['raptor', 'tyrannosaur', 'sauropod', 'mammoth'] },
  { id: 'sky', en: 'Sky and pond', es: 'Cielo y estanque', creatures: ['pterosaur', 'rubber-duck'] },
]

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
