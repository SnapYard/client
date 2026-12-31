import { it, NONE, slot } from './slot.ts'
import type { Slot } from './types.ts'

/** Armor, from the chest to the legs. */
export const ARMOR: Slot[] = [
  slot('chest', 'Chest', 'Armor', [
    NONE,
    it('plate', 'Breastplate', 'steel', 'gold'),
    it('knight', 'Knight’s Plate', 'steel', 'gold'),
    it('samurai', 'Samurai Do', 'maroon', 'black'),
    it('muscle', 'Muscle Cuirass', 'gold', 'red'),
    it('scale', 'Scale Mail', 'green', 'gold'),
    it('harness', 'Fighter’s Harness', 'brown', 'steel'),
    it('space', 'Space Suit', 'white', 'light-gray'),
    it('reactor', 'Reactor Armor', 'teal', 'steel', { light: 0xff9a2e }),
    it('vest', 'Safety Vest', 'orange', 'white'),
    it('lifejacket', 'Life Jacket', 'orange', 'midnight', { prize: true }),
    it('carrier', 'Water Carrier', 'brown', 'teal'),
    it('padded', 'Padded Dune Armor', 'tan', 'copper'),
    it('apron', 'Forge Apron', 'brown', 'gold'),
    it('furnace', 'Furnace Plate', 'black', 'gold', { prize: true, light: 0xffc04a }),
  ]),
  slot('shoulders', 'Shoulders', 'Armor', [
    NONE,
    it('round', 'Round', 'steel', 'gold'),
    it('layered', 'Layered', 'steel', 'gold'),
    it('spiked', 'Spiked', 'gunmetal', 'steel'),
    it('samurai', 'Samurai Sode', 'maroon', 'black'),
    it('fur', 'Fur', 'brown', 'tan'),
    it('epaulettes', 'Epaulettes', 'gold', 'gold'),
    it('tech', 'Powered', 'white', 'dark-gray'),
    it('mantle', 'Sand Mantle', 'tan', 'teal'),
    it('funnels', 'Funnel Pauldrons', 'black', 'gold', { prize: true, light: 0xff7a1c }),
  ]),
  slot('arms', 'Forearms', 'Armor', [
    NONE,
    it('gauntlets', 'Gauntlets', 'steel', 'gold'),
    it('bracers', 'Bracers', 'brown', 'tan'),
    it('spiked', 'Spiked Cuffs', 'black', 'steel'),
    it('wraps', 'Wraps', 'white'),
    it('tech', 'Powered', 'white', 'dark-gray'),
  ]),
  slot('legs', 'Legs', 'Armor', [
    NONE,
    it('greaves', 'Greaves', 'steel', 'gold'),
    it('kneepads', 'Knee Pads', 'black', 'yellow'),
    it('kilt', 'Kilt', 'brown', 'maroon'),
    it('robe', 'Long Robe', 'purple', 'gold', { stow: true, robe: true }),
    it('tech', 'Powered', 'white', 'dark-gray'),
    it('wraps', 'Leg Wraps', 'tan', 'brown'),
  ]),
]
