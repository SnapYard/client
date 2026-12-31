import { PLATE, STUD } from '../units.ts'
import { addTo, box, none, prism } from './part.ts'
import type { PartDef } from './types.ts'

/** Aircraft and rough-country fittings: wings, a tail, a skid, a cage. */
export const AIRCRAFT: PartDef[] = []
const part = addTo(AIRCRAFT)

/** Swept wings: the leading edge runs back from three studs out. Studs wherever a whole one fits. `hand` is 1 for the right wing. */
const sweep = (x: number) => (x < -1 ? -2 : -2 + (x + 1) * 0.4)
for (const [id, name, hand] of [
  ['wing-left', 'Swept Wing Left 4×8', -1],
  ['wing-right', 'Swept Wing Right 4×8', 1],
] as const) {
  const fits = (ix: number, iz: number) => iz - 2 >= sweep((hand > 0 ? ix : 7 - ix) - 3) - 1e-6
  part(id, name, 'Flying', 'wing', 8, 4, 1, 'plane airplane aircraft jet fly airfoil', {
    studs: fits,
    tubes: fits,
    p: { hand },
    volume: 26 * STUD * STUD * PLATE,
    shapes: [
      {
        kind: 'hull',
        link: 0,
        points: [
          [-4, -2],
          [-1, -2],
          [4, 0],
          [4, 2],
          [-4, 2],
        ].flatMap(([x, z]) => [0, PLATE].flatMap(y => [x * hand * STUD, y, z * STUD])),
      },
    ],
  })
}
part(
  'wing-dragonfly',
  'Dragonfly Wing',
  'Flying',
  'dragonfly',
  2,
  2,
  4,
  'insect clear membrane gossamer glider fly desert',
  {
    p: { reach: 9, half: 1.55, rise: 5 },
    volume: 10 * STUD * STUD * PLATE,
    tint: 'Brown',
    shapes: [
      box(2, 2, 0, 4),
      {
        kind: 'hull',
        link: 0,
        points: [
          [1, 0.5, 4.05],
          [4, 1.5, 4.7],
          [8, 1.2, 5.6],
          [10, 0.2, 6.05],
        ].flatMap(([x, z, y]) =>
          [-1, 1].flatMap(s => [0, 0.5].flatMap(o => [x * STUD, (y + o) * PLATE, z * s * STUD])),
        ),
      },
    ],
  },
)
part('tail-fin', 'Tail Fin', 'Flying', 'fin', 1, 4, 9, 'plane airplane aircraft jet rudder shark spoiler', {
  studs: none,
  volume: 9 * STUD * STUD * PLATE,
  shapes: [
    box(1, 4, 0, 1),
    prism(0.4, [
      [-1.9, 1],
      [1.9, 1],
      [1.9, 9],
      [0.7, 9],
    ]),
  ],
})
part('skid', 'Long Skid', 'Flying', 'skid', 1, 10, 4, 'ski runner sled helicopter plane airplane landing gear leg', {
  studs: (_x, z) => z === 1 || z === 8,
  tubes: none,
  volume: 10 * STUD * STUD * PLATE,
  tint: 'Orange',
  // One smooth runner. A join along the underside catches on the steps of a dune.
  runner: true,
  shapes: [
    prism(0.71, [
      [4.97, 1.15],
      [4.65, 0.45],
      [4, 0],
      [-3, 0],
      [-4.1, 0.5],
      [-4.8, 1.6],
      [-4.98, 2.5],
      [-4.75, 2.9],
    ]),
    box(0.6, 0.8, 0.8, 4, 0, -3.5),
    box(0.6, 0.8, 0.8, 4, 0, 3.5),
  ],
})
part('roll-cage', 'Roll Cage 4×6', 'Panels', 'cage', 4, 6, 12, 'buggy frame bars roof safety offroad tubes', {
  studs: (x, z) => (x === 0 || x === 3) && (z === 0 || z === 5),
  tubes: (x, z) => (x === 0 || x === 3) && (z === 0 || z === 5),
  volume: 9 * STUD * STUD * PLATE,
  tint: 'Dark Gray',
  shapes: [
    ...[-1.5, 1.5].flatMap(x => [box(0.4, 0.4, 0, 12, x, -2.5), box(0.4, 0.4, 0, 12, x, 2.5), box(0.5, 6, 11, 12, x)]),
    box(3, 0.5, 11, 12, 0, -2.5),
    box(3, 0.5, 11, 12, 0, 2.5),
  ],
})
part('jerrycan', 'Fuel Can', 'Panels', 'jerrycan', 1, 2, 4, 'jerry petrol gas water cargo supplies', {
  studs: none,
  density: 120,
  tint: 'Green',
})
