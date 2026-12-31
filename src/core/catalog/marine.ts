import { PLATE, STUD } from '../units.ts'
import { addTo, box, none, prism } from './part.ts'
import type { PartDef } from './types.ts'

export const BOATS: PartDef[] = []
const part = addTo(BOATS)
const tags = 'boat water ship raft speedboat sea ocean marine '
/** The wet end hangs past the edge of the deck, behind the last two rows. */
export const SCREW = { y: -0.82, z: 0.72, r: 0.224 }
export const FIN = { z: 0.465, y: -0.62 }
for (const length of [8, 14]) {
  const l = length / 2
  part(
    'pontoon-2x' + length,
    'Pontoon 2×' + length,
    'Boats',
    'pontoon',
    2,
    length,
    5,
    tags + 'hull float buoyancy catamaran inflatable',
    {
      tint: 'Teal',
      density: 64,
      marine: 'float',
      runner: true,
      bodywork: true,
      volume: 2 * length * 5 * STUD * STUD * PLATE * 0.82,
      tubes: (_, z) => z >= 2 && z < length - 1,
      shapes: [
        prism(2, [
          [-l, 4],
          [-l + 1, 1.1],
          [-l + 2, 0],
          [l - 1, 0],
          [l, 1.6],
          [l, 5],
          [-l, 5],
        ]),
      ],
    },
  )
}
part('boat-deck', 'Boat Deck 8×14', 'Boats', 'marine_deck', 8, 14, 1, tags + 'floor platform raft plate hull', {
  tint: 'White',
  mass: 105,
  bodywork: true,
})
part('outboard', 'Outboard Motor', 'Boats', 'outboard', 2, 2, 5, tags + 'engine propeller power thrust transom stern', {
  tint: 'Orange',
  mass: 104,
  volume: 0.25,
  studs: none,
  p: SCREW,
  marine: 'motor',
  shapes: [
    box(2, 2, 0, 1),
    box(1.84, 2.34, 1, 5, 0, 0.76),
    box(0.72, 0.78, -5.85, 1, 0, 1.5),
    box(1.29, 1.04, -7.45, -4.24, 0, 1.93),
  ],
})
part('rudder', 'Steering Rudder', 'Boats', 'rudder', 1, 2, 2, tags + 'steer turn keel fin blade transom stern', {
  tint: 'Dark Gray',
  mass: 15,
  volume: 0.045,
  studs: none,
  p: FIN,
  marine: 'rudder',
  shapes: [box(1, 2, 0, 2), box(0.32, 1.53, -7, 1, 0, 1.81)],
})
part('boat-bow', 'Wave Cutter Bow', 'Boats', 'marine_bow', 8, 3, 3, tags + 'pointed prow speed hull front nose', {
  studs: none,
  tint: 'Orange',
  bodywork: true,
  mass: 62,
  volume: 0.39,
  shapes: [
    {
      kind: 'hull',
      link: 0,
      points: [
        [4, 1.5],
        [4, -1.5],
        [1.1, -4],
      ].flatMap(([x, z]) => [-1, 1].flatMap(i => [0, 3].flatMap(h => [x * STUD * i, h * PLATE, z * STUD]))),
    },
  ],
})
part('boat-screen', 'Spray Screen 6×2', 'Boats', 'marine_screen', 6, 2, 5, tags + 'windshield glass cabin', {
  studs: none,
  tint: 'White',
  volume: 0.1,
  mass: 27,
  bodywork: true,
  shapes: [
    prism(6, [
      [-1, 0],
      [1, 0],
      [1, 5],
      [0.5, 5],
      [-1, 1],
    ]),
  ],
})
part('boat-rail', 'Deck Rail 1×6', 'Boats', 'marine_rail', 1, 6, 4, tags + 'railings safety rail bar fence sides', {
  studs: none,
  mass: 19,
  tint: 'Orange',
  bodywork: true,
  volume: 0.06,
  shapes: [box(1, 6, 0, 1), box(0.56, 5.9, 1, 4)],
})
part(
  'boat-arch',
  'Navigation Arch 8×2',
  'Boats',
  'marine_arch',
  8,
  2,
  16,
  tags + 'radar cabin lights mast canopy port starboard',
  {
    tubes: x => x === 0 || x === 7,
    studs: x => x >= 2 && x <= 5,
    tint: 'White',
    volume: 0.22,
    mass: 38,
    bodywork: true,
    shapes: [box(1, 2, 0, 15, -3.5), box(1, 2, 0, 15, 3.5), box(8, 2, 14.8, 16)],
  },
)
