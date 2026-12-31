export interface Dye {
  id: string
  name: string
  hex: number
  /** Everything else is plastic. */ finish?: 'metal' | 'glow'
}

/** How much a hat covers: 0 nothing, 1 the top of the hair, 2 also the ears, 3 the whole head except the eyes, 4 everything. */
export type Cover = 0 | 1 | 2 | 3 | 4
/** One thing to wear. What kind of thing it is, it says here, on its own line, and the drawing code asks: do not list ids there. */
export interface Item {
  id: string
  name: string
  /** Colors it comes in: main, trim. */ a: string
  b: string
  cover?: Cover
  /** Put away while sitting. */ stow?: boolean
  /** Only offered to those who have earned an outfit that has it. */ prize?: boolean
  /** How many of the two colors it uses. */ dyes: 0 | 1 | 2
  /** A word on what it is like. */ about?: string
  /** The color of its own light, for a model that has `glow` in it. Otherwise that is icy blue. */ light?: number
  /** `hair`: too tall for a glass dome, so short hair is worn under that. */ tall?: true
  /** `gaze`: already shut, so it never blinks. */ still?: true
  /** `gaze` and `mouth`: part of a mask or a machine, so an emote does not change it. */ keeps?: true
  /** `marks`: drawn under the eyes. The rest lie over them. */ under?: true
  /** `back`: cloth that moves, drawn and not modeled. Its cut is in `CUT` in render/cape.ts. */ cape?: true
  /** `back`: wings, which need more room in the wardrobe. */ wide?: true
  /** `glider`: has no two halves to fold, so it closes up. */ pleated?: true
  /** `glider`: a dome on ribs, which closes like an umbrella. */ furled?: true
  /** `legs`: one long stiff piece, so the steps are short. */ robe?: true
  /** `held`: a shield on the left arm, which holds it up. */ shield?: true
  /** `held`: something in the left hand, alone or as well. */ both?: true
  /** `held`: a long pole, which stands upright in pictures. */ pole?: true
}

export interface Slot {
  id: SlotId
  name: string
  tab: Tab
  items: Item[]
  /** Which colors to offer. */ palette: 'dye' | 'skin' | 'hair'
  labels: [string, string]
}
export const TABS = ['Outfits', 'Head', 'Hair', 'Face', 'Clothes', 'Armor', 'Back', 'Glider', 'Hands'] as const
export type Tab = (typeof TABS)[number]
export type SlotId =
  | 'head'
  | 'hair'
  | 'beard'
  | 'skin'
  | 'gaze'
  | 'brows'
  | 'mouth'
  | 'marks'
  | 'eyes'
  | 'shirt'
  | 'emblem'
  | 'trousers'
  | 'boots'
  | 'gloves'
  | 'chest'
  | 'shoulders'
  | 'arms'
  | 'legs'
  | 'back'
  | 'glider'
  | 'held'

/** Item, main color, second color. */
export type Choice = [item: string, a: string, b: string]
export type Look = Record<SlotId, Choice>

/** Notes for `outfit` in look.ts to fill in: `item main second` for each slot. */
export type Brief = Partial<Record<SlotId, string>>
