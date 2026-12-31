import { BROWN, it, NONE, slot, type Row } from './slot.ts'
import type { Slot } from './types.ts'

/** Hats, hair and beards. */
export const HEAD: Slot[] = [
  slot('head', 'Hats and helmets', 'Head', [
    NONE,
    it('hardhat', 'Hard Hat', 'yellow', 'white', { cover: 1 }),
    it('knight', 'Knight’s Visor', 'steel', 'red', { cover: 4 }),
    it('great', 'Great Helm', 'steel', 'gold', { cover: 4 }),
    it('viking', 'Horned Helm', 'steel', 'gold', { cover: 1 }),
    it('spartan', 'Crested Helm', 'gold', 'red', { cover: 2 }),
    it('samurai', 'Samurai Kabuto', 'maroon', 'black', { cover: 2 }),
    it('dragon', 'Dragon Helm', 'green', 'gold', { cover: 2, light: 0xff5a1c }),
    it('ninja', 'Ninja Hood', 'black', 'red', { cover: 3 }),
    it('space', 'Space Helmet', 'white', 'orange', { cover: 2 }),
    it('racer', 'Racing Helmet', 'red', 'white', { cover: 4 }),
    it('diver', 'Diving Bell', 'copper', 'gold', { cover: 4 }),
    it('robot', 'Robot Head', 'light-gray', 'orange', { cover: 4, light: 0x4fd8ff }),
    it('hood', 'Traveler’s Hood', 'forest', 'brown', { cover: 2 }),
    it('wizard', 'Wizard Hat', 'midnight', 'gold', { cover: 1 }),
    it('pirate', 'Captain’s Hat', 'black', 'gold', { cover: 1 }),
    it('cowboy', 'Cowhand Hat', 'brown', 'tan', { cover: 1 }),
    it('tophat', 'Top Hat', 'black', 'red', { cover: 1 }),
    it('crown', 'Crown', 'gold', 'red', { cover: 1 }),
    it('jester', 'Jester’s Cap', 'purple', 'lime', { cover: 1 }),
    it('cap', 'Ball Cap', 'blue', 'white', { cover: 1 }),
    it('beanie', 'Pom-Pom Hat', 'teal', 'white', { cover: 1 }),
    it('chef', 'Chef’s Hat', 'white', 'light-gray', { cover: 1 }),
    it('pumpkin', 'Pumpkin Head', 'orange', 'forest', { cover: 4, light: 0xffb52e }),
    it('phones', 'Headphones', 'red', 'white', { cover: 0 }),
    it('ears', 'Cat Ears', 'black', 'pink', { cover: 0 }),
    it('wrap', 'Desert Wrap', 'tan', 'teal', { cover: 2 }),
    it('dustmask', 'Dust Mask', 'brown', 'copper', { cover: 4 }),
    it('sunhelm', 'Sun Guard Helm', 'copper', 'teal', { cover: 2 }),
    it('cinder', 'Cinder Crown', 'midnight', 'lava-glow', { cover: 1, prize: true }),
    it('ramhelm', 'Ram Helm', 'black', 'gold', { cover: 2, prize: true }),
    it('skipper', 'Pilot’s Cap', 'white', 'navy', { cover: 1, prize: true }),
    it('clocksmith', 'Clockwork Helm', 'gold', 'teal', { cover: 1, prize: true }),
    it('halo', 'Halo', 'gold', null, { cover: 0, dyes: 0, light: 0xffcf5a }),
  ]),
  slot(
    'hair',
    'Hair',
    'Hair',
    [
      NONE,
      ...(
        [
          ['curls', 'Curls'],
          ['short', 'Short'],
          ['swept', 'Swept'],
          ['spiky', 'Spiky', { tall: true }],
          ['mohawk', 'Mohawk', { tall: true }],
          ['long', 'Long'],
          ['bob', 'Bob'],
          ['ponytail', 'Ponytail'],
          ['bun', 'Top Knot', { tall: true }],
          ['afro', 'Afro', { tall: true }],
          ['braids', 'Braids'],
        ] satisfies Row[] as Row[]
      ).map(([id, name, more]) => it(id, name, BROWN, ['ponytail', 'bun', 'braids'].includes(id) ? 'red' : null, more)),
    ],
    { palette: 'hair', labels: ['Hair color', 'Tie color'] },
  ),
  slot(
    'beard',
    'Beard',
    'Hair',
    [
      NONE,
      ...(
        [
          ['tache', 'Mustache'],
          ['handlebar', 'Handlebar'],
          ['goatee', 'Goatee'],
          ['full', 'Full Beard'],
          ['long', 'Long Beard'],
          ['plaits', 'Braided Beard'],
        ] as const
      ).map(([id, name]) => it(id, name, BROWN)),
    ],
    { palette: 'hair', labels: ['Beard color', ''] },
  ),
]
