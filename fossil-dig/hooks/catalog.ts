// The fossils that can be buried. Each drawing fits a 200 by 100 box: class `b` is a bone stroke, `f` a bone fill,
// `a` an amber fill. Changing an id loses it from collections already stored, so ids never change.
import type { Rarity, Size } from '../types'

export type Fossil = { id: string; size: Size; rarity: Rarity; en: string; es: string; art: string }

export const FOSSILS: readonly Fossil[] = [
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

/** How many typed characters uncover a fossil of each size. */
export const NEED: Record<Size, number> = { small: 150, medium: 600, large: 2000, colossal: 6000 }

/** How often each size is buried, as weights. */
export const SIZE_WEIGHT: Record<Size, number> = { small: 45, medium: 32, large: 16, colossal: 7 }

/** How often each rarity is picked among the fossils of one size, as weights. */
export const RARITY_WEIGHT: Record<Rarity, number> = { common: 100, rare: 40, epic: 15, legendary: 5, absurd: 8 }

/** How large a fossil of each size is drawn, against the small one. */
export const SCALE: Record<Size, number> = { small: 0.75, medium: 1, large: 1.3, colossal: 1.65 }

export const SIZES: readonly Size[] = ['small', 'medium', 'large', 'colossal']
export const RARITIES: readonly Rarity[] = ['common', 'rare', 'epic', 'legendary', 'absurd']

const BY_ID = new Map(FOSSILS.map(f => [f.id, f]))
export const fossilOf = (id: string): Fossil | undefined => BY_ID.get(id)
