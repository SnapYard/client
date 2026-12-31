import { it, NONE, slot } from './slot.ts'
import type { Slot } from './types.ts'

/** Shirts, emblems, trousers, boots and gloves. Shirts are drawn in render/prints/shirts.ts and emblems in emblems.ts. */
export const CLOTHES: Slot[] = [
  slot(
    'shirt',
    'Shirt',
    'Clothes',
    [
      it('plain', 'Plain', 'blue', 'blue'),
      it('dungarees', 'Overalls', 'orange', 'navy'),
      it('stripes', 'Striped Jersey', 'white', 'red'),
      it('suit', 'Suit and Tie', 'black', 'red'),
      it('jacket', 'Biker Jacket', 'black', 'white'),
      it('hoodie', 'Hoodie', 'teal', 'white'),
      it('racer', 'Race Suit', 'red', 'white'),
      it('hero', 'Hero Suit', 'blue', 'yellow'),
      it('tunic', 'Laced Tunic', 'forest', 'tan'),
      it('quartered', 'Quartered Tabard', 'blue', 'gold'),
      it('robe', 'Wrapped Robe', 'purple', 'gold'),
      it('captain', 'Captain’s Coat', 'maroon', 'gold'),
      it('gi', 'Training Gi', 'white', 'black'),
      it('sailor', 'Sailor', 'white', 'navy'),
      it('check', 'Plaid Shirt', 'red', 'black'),
      it('flowers', 'Vacation Shirt', 'sky', 'yellow'),
      it('robot', 'Control Panel', 'light-gray', 'orange'),
      it('ribs', 'Bones', 'black', 'white'),
      it('scrubs', 'Chef’s Whites', 'white', 'dark-gray'),
      it('quilted', 'Quilted Suit', 'tan', 'teal'),
    ],
    { labels: ['Shirt color', 'Detail color'] },
  ),
  slot(
    'emblem',
    'Emblem',
    'Clothes',
    [
      NONE,
      ...(
        [
          ['bolt', 'Bolt', 'yellow'],
          ['star', 'Star', 'gold'],
          ['lion', 'Lion', 'gold'],
          ['dragon', 'Dragon', 'red'],
          ['skull', 'Skull', 'white'],
          ['crown', 'Crown', 'gold'],
          ['brick', 'Brick', 'red'],
          ['wheel', 'Wheel', 'white'],
          ['flame', 'Flame', 'orange'],
          ['moon', 'Moon', 'white'],
          ['anchor', 'Anchor', 'white'],
          ['heart', 'Heart', 'red'],
          ['paw', 'Paw', 'white'],
          ['rocket', 'Rocket', 'white'],
          ['leaf', 'Leaf', 'lime'],
          ['cross', 'Cross', 'white'],
          ['sun', 'Sun', 'gold'],
          ['worm', 'Hoopworm', 'teal'],
        ] as const
      ).map(([id, name, a]) => it(id, name, a)),
    ],
    { labels: ['Emblem color', ''] },
  ),
  slot('trousers', 'Pants', 'Clothes', [it('plain', 'Pants', 'navy', 'blue')], {
    labels: ['Pants', 'Cuffs'],
  }),
  slot('boots', 'Boots', 'Clothes', [it('plain', 'Boots', 'brown')], { labels: ['Boots and belt', ''] }),
  slot(
    'gloves',
    'Gloves',
    'Clothes',
    [it('gloves', 'Gloves', 'dark-gray'), { ...NONE, id: 'bare', name: 'Bare Hands' }],
    { labels: ['Gloves', ''] },
  ),
]
