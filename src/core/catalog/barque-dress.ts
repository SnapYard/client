import { PLATE, STUD } from '../units.ts'
import { addTo, box, none, side } from './part.ts'
import type { PartDef, Shape } from './types.ts'

/** What the sun barge is dressed with, and what its drives are built into. The models are in `blender/parts_barque_dress.py` and `parts_barque_helm.py`. */
export const BARQUE_DRESS: PartDef[] = []
const part = addTo(BARQUE_DRESS)
const tags = 'sun barge barque sunbarque ship boat desert ceremonial '

/** A flat piece one plate thick with this half breadth at each depth, in studs. */
const deck = (outline: [z: number, x: number][]): Shape => ({
  kind: 'hull',
  link: 0,
  points: outline.flatMap(([z, x]) => [-x, x].flatMap(q => [0, 1].flatMap(y => [q * STUD, y * PLATE, z * STUD]))),
})

for (const [w, name] of [
  [2, 'Barge Deck 2×4'],
  [1, 'Barge Deck 1×4'],
] as const)
  part(`barque-deck-${w}x4`, name, 'Boats', 'barque_deck', w, 4, 1, tags + 'planks boards floor tile smooth inlaid', {
    tint: 'Tan',
    bodywork: true,
    studs: none,
    mass: 2 * w,
  })
/** Both have their tip toward -z. */
part(
  'barque-deck-bow',
  'Prow Deck 8×6',
  'Boats',
  'barque_deck_end',
  8,
  6,
  1,
  tags + 'bow planks floor tile sun inlay',
  {
    tint: 'Tan',
    bodywork: true,
    mass: 14,
    tubes: (x, z) => x > 0 && x < 7 && (z > 1 || (x > 1 && x < 6)),
    // Four in the middle for a brazier, two at the sides for standards and two at the tip for lanterns.
    studs: (x, z) =>
      ((x === 3 || x === 4) && (z === 2 || z === 3)) ||
      ((x === 1 || x === 6) && z === 2) ||
      ((x === 2 || x === 5) && z === 0),
    shapes: [
      deck([
        [3, 3.55],
        [1, 3.5],
        [-1.1, 3.1],
        [-2.2, 2.45],
        [-3, 1.9],
      ]),
    ],
  },
)
part(
  'barque-deck-mast',
  'Barge Mast Deck 2×4',
  'Boats',
  'barque_deck',
  2,
  4,
  1,
  tags + 'planks floor step stud pole flag',
  {
    tint: 'Tan',
    bodywork: true,
    // Along one side, in the middle, so that it can be turned about for the other side of the barge.
    studs: (x, z) => x === 1 && (z === 1 || z === 2),
    mass: 4,
  },
)
part('barque-deck-stern', 'Stern Deck 6×2', 'Boats', 'barque_deck_end', 6, 2, 1, tags + 'back planks floor tile', {
  tint: 'Tan',
  bodywork: true,
  mass: 4,
  tubes: x => x > 0 && x < 5,
  studs: none,
  shapes: [
    deck([
      [1, 2.98],
      [-0.2, 2.45],
      [-1, 1.9],
    ]),
  ],
})
part(
  'barque-runner',
  'Barge Runner 2×4',
  'Boats',
  'barque_runner',
  2,
  4,
  1,
  tags + 'carpet rug aisle cloth tile smooth',
  {
    tint: 'Teal',
    bodywork: true,
    studs: none,
    mass: 4,
  },
)
part('barque-dais', 'Throne Dais 4×8', 'Boats', 'barque_dais', 4, 8, 2, tags + 'platform steps podium stage floor', {
  tint: 'White',
  bodywork: true,
  mass: 24,
  studs: (x, z) => (x === 1 || x === 2) && (z === 4 || z === 5),
  shapes: [box(4, 8, 0, 1), box(4, 6.9, 1, 2, 0, 0.55)],
})
part('barque-standard', 'Sun Standard', 'Boats', 'barque_standard', 1, 6, 21, tags + 'flag banner pennant pole cloth', {
  tint: 'Teal',
  light: 'lamp',
  bodywork: true,
  mass: 4,
  volume: 0.02,
  studs: none,
  tubes: (_, z) => z === 0,
  // The pole, and the cloth that streams behind it.
  shapes: [box(1, 1, 0, 1, 0, -2.5), box(0.3, 0.3, 1, 20.6, 0, -2.5), box(0.4, 4.5, 10.4, 16, 0, -0.05)],
})
part(
  'barque-brazier',
  'Offering Brazier',
  'Boats',
  'barque_brazier',
  4,
  4,
  8,
  tags + 'fire flame bowl lamp light glow',
  {
    tint: 'White',
    light: 'lamp',
    bodywork: true,
    mass: 18,
    volume: 0.1,
    studs: none,
    tubes: (x, z) => x > 0 && x < 3 && z > 0 && z < 3,
    shapes: [box(2.7, 2.7, 0, 1), box(0.8, 0.8, 1, 3.4), box(2.4, 2.4, 3.4, 5.1), box(1.2, 1.2, 5.1, 8)],
  },
)
part('barque-rail-long', 'Barge Rail 1×8', 'Boats', 'barque_rail', 1, 8, 3, tags + 'gunwale railing side fence edge', {
  tint: 'White',
  bodywork: true,
  mass: 16,
  volume: 0.13,
  studs: none,
  shapes: [box(1, 8, 0, 1), box(0.7, 7.2, 1, 3.2)],
})
/** A small thruster in all but looks, across a section of rail. The fire leaves through its face, along +z. */
part(
  'barque-side-drive',
  'Rail Drive 4×1',
  'Boats',
  'barque_side_drive',
  4,
  1,
  3,
  tags + 'thruster jet engine lotus steer turn rail',
  {
    thrust: 2000,
    tint: 'White',
    light: 'lamp',
    studs: none,
    mass: 14,
    volume: 0.08,
    p: { scale: 0.5 },
    shapes: [box(4, 1, 0, 1), box(3.2, 0.7, 1, 3.2), box(0.86, 0.4, 0.1, 2.3, 0, 0.7)],
  },
)
/** Stands on the deck inside the bulwark and holds a drive outside it, five plates lower. Turn it about for the other side. */
part(
  'barque-outrigger',
  'Drive Outrigger 5×4',
  'Boats',
  'barque_outrigger',
  5,
  4,
  7,
  tags + 'sponson mount cradle bracket engine',
  {
    tint: 'White',
    light: 'lamp',
    bodywork: true,
    mass: 30,
    volume: 0.25,
    studs: none,
    tubes: none,
    extra: [
      ...[-2, -1].flatMap(x =>
        [-1.5, -0.5, 0.5, 1.5].map(z => side(x * STUD, 5 * PLATE, z * STUD, [0, -1, 0], 'tube')),
      ),
      // What stands at the corners of the foot, and the drive.
      ...[-1.5, 1.5].map(z => side(-1 * STUD, 6 * PLATE, z * STUD, [0, 1, 0])),
      ...[1, 2].flatMap(x => [-1.5, -0.5, 0.5, 1.5].map(z => side(x * STUD, 2 * PLATE, z * STUD, [0, 1, 0]))),
    ],
    shapes: [box(2, 4, 5, 6, -1.5), box(0.9, 2.7, 6.25, 6.7, 0.05), box(1.94, 3.6, 0, 2, 1.5)],
  },
)

/** Closes round two large hover pads that stand side by side: it plugs onto the studs of theirs that show beside the hull, and into the hull's floor in front of and behind them. */
const corners = (points: [x: number, z: number][], low: number, high: number): Shape => ({
  kind: 'hull',
  link: 0,
  points: points.flatMap(([x, z]) => [low, high].flatMap(y => [x * STUD, y * PLATE, z * STUD])),
})
part(
  'barque-skirt',
  'Barge Pad Skirt 10×6',
  'Boats',
  'barque_skirt',
  10,
  6,
  4,
  tags + 'sponson hover pad cover fairing bilge cowl',
  {
    tint: 'White',
    bodywork: true,
    mass: 24,
    volume: 0.2,
    studs: none,
    tubes: none,
    extra: [1, -1].flatMap(s => [
      ...[-1.5, -0.5, 0.5, 1.5].map(x => side(x * STUD, 2 * PLATE, s * 2.5 * STUD, [0, 1, 0])),
      ...[-1.5, -0.5, 0.5, 1.5].map(z => side(s * 3.5 * STUD, 2 * PLATE, z * STUD, [0, -1, 0], 'tube')),
    ]),
    shapes: [1, -1].flatMap(s => [
      // In front of the pads or behind them, beside them, and the shoulder under the bilge.
      corners(
        [-1, 1].flatMap((h): [number, number][] => [
          [4.4 * h, 2.02 * s],
          [3.6 * h, 2.6 * s],
          [2.4 * h, 2.95 * s],
        ]),
        0,
        2,
      ),
      corners(
        [-1, 1].flatMap((h): [number, number][] => [
          [4.02 * s, 2 * h],
          [4.4 * s, 2 * h],
          [4.75 * s, h],
        ]),
        0,
        2,
      ),
      {
        kind: 'hull',
        link: 0,
        points: [-2, 2].flatMap(z =>
          [
            [3.05, 2.02],
            [4.6, 2.02],
            [3.72, 3.1],
          ].flatMap(([x, y]) => [s * x * STUD, y * PLATE, z * STUD]),
        ),
      },
    ]),
  },
)
