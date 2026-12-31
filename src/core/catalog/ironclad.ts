import { PLATE, STUD } from '../units.ts'
import { addTo, box, none, side } from './part.ts'
import type { Connector, PartDef, Shape } from './types.ts'

/** The forged flagship: a hull in sections that meet end to end, what drives it and what steers it. The models are in `blender/parts_ironclad_hull.py` and `parts_ironclad_dress.py`, which follow the same curves. */
export const IRONCLAD: PartDef[] = []
const part = addTo(IRONCLAD)
const tags = 'ironclad forge flagship warship battleship ship boat iron armor '

export type Point = [x: number, y: number, z: number]
/** A solid between corners given in studs and plates. */
export const solid = (points: Point[]): Shape => ({
  kind: 'hull',
  link: 0,
  points: points.flatMap(([x, y, z]) => [x * STUD, y * PLATE, z * STUD]),
})
export const both = (points: Point[]): Point[] =>
  points.flatMap(([x, y, z]): Point[] => [
    [x, y, z],
    [-x, y, z],
  ])

/** Plates from the keel to the deck, and how much of that is under water with the whole ship on it. */
const DECK = 18,
  DRAFT = 1.47
/** Half the breadth amidships, in studs: a flat floor, a belt that stands out at the waterline, and sides that lean in to the deck. */
const SIDE: [x: number, y: number][] = [
  [4, 0],
  [6.4, 2],
  [7.7, 6.6],
  [7.98, 8],
  [7.98, 13],
  [7, DECK],
]
const ACROSS = [-4.5, -3.5, -2.5, -1.5, -0.5, 0.5, 1.5, 2.5, 3.5, 4.5]
/** Studs or sockets in two rows on the flat end of a section, where another goes on. */
const joint = (z: number, facing: 1 | -1, type: 'stud' | 'tube'): Connector[] =>
  ACROSS.flatMap(x => [6, 12].map(y => side(x * STUD, y * PLATE, z * STUD, [0, 0, facing], type)))
/** Sockets for a jack along the middle of the floor. */
const floor = (x: number) => x > 5 && x < 10
/** The outer rows of the deck are studded iron from end to end. What stands on the planks between them has studs of its own. */
const stringer = (x: number) => x === 2 || x === 13
/** How high the sides stand, in plates, `z` studs aft of the middle of the ship: least abaft the bridge, and most at the stem. */
const sheer = (z: number) =>
  DECK - 0.1 + (z < 5 ? 0.23 + 1.17 * ((5 - z) / 32.4) ** 2.1 : 0.23 + 0.42 * ((z - 5) / 21.5) ** 2) / PLATE
/** The bulwark along both sides, between places along a section. `half` is how far out it stands there, and `at` where in the ship the section lies. */
const bulwark = (places: number[], half: (z: number) => number, at: number): Shape[] =>
  places.slice(1).flatMap((b, i) =>
    [1, -1].map(hand =>
      solid(
        [places[i], b].flatMap(z =>
          [DECK - 0.4, sheer(at + z)].flatMap((y): Point[] => [
            [hand * half(z), y, z],
            [hand * Math.max(0, half(z) - 0.35), y, z],
          ]),
        ),
      ),
    ),
  )

// The rail runs in one curve from end to end, so the section before the middle is not the same as the one abaft it.
for (const [id, name, at] of [
  ['ironclad-hull', 'Ironclad Fore Hull 16×12', -6],
  ['ironclad-hull-aft', 'Ironclad After Hull 16×12', 6],
] as const)
  part(id, name, 'Boats', 'ironclad_hull', 16, 12, DECK, tags + 'middle section deck floor waist coal ladder', {
    tint: 'Dark Gray',
    bodywork: true,
    light: 'lamp',
    mass: 1500,
    volume: 4.1,
    marine: 'hull',
    p: { draft: DRAFT, at },
    tubes: floor,
    studs: x => stringer(x) || x === 4 || x === 11,
    extra: [...joint(-6, -1, 'stud'), ...joint(6, 1, 'tube')],
    shapes: [
      solid([-6, 6].flatMap(z => both(SIDE.map(([x, y]): Point => [x, y, z])))),
      ...bulwark([-6, 0, 6], () => 7, at),
    ],
  })

/** Half the breadth of the bow `u` studs from its joint: at the deck, at the belt and at the floor. */
const bowDeck = (u: number) => 6.8 * (1 - (u / 15.4) ** 2.7) + 0.2,
  bowBelt = (u: number) => 7.78 * (1 - (u / 16) ** 2.1) + 0.2,
  bowFloor = (u: number) => 3.8 * (1 - (u / 13.6) ** 1.7) + 0.2,
  fore = (u: number) => 9 - u
/** The head of the stem, in plates. */
const HEAD = 26
part(
  'ironclad-bow',
  'Ironclad Ram Bow 16×18',
  'Boats',
  'ironclad_bow',
  16,
  18,
  DECK,
  tags + 'front ram stem prow nose anchor',
  {
    tint: 'Dark Gray',
    bodywork: true,
    light: 'lamp',
    mass: 1500,
    volume: 3.85,
    marine: 'hull',
    p: { draft: DRAFT },
    tubes: (x, z) => floor(x) && z > 9,
    studs: (x, z) => {
      const u = 17.5 - z,
        far = Math.abs(x - 7.5)
      return (
        (stringer(x) && far + 0.5 < bowDeck(u + 0.5) - 0.4) ||
        // What a pair of anchor cranes stands on.
        ((x === 3 || x === 12) && u > 7 && u < 9) ||
        // And a gunhouse, a windlass and a hatch.
        (far < 2 && (u < 3 || (u > 6 && u < 11)))
      )
    },
    extra: [
      ...joint(9, 1, 'tube'),
      // The head of the stem, for a crest.
      ...[-0.5, 0.5].flatMap(x => [13.5, 14.5].map(u => side(x * STUD, HEAD * PLATE, fore(u) * STUD, [0, 1, 0]))),
    ],
    shapes: [
      solid([
        ...[0, 5, 9, 13.4].flatMap(u => both([[bowFloor(u), u > 12 ? 1 : 0, fore(u)]])),
        ...[0, 5, 9, 12.5, 15].flatMap(u =>
          both([
            [bowBelt(u), 8, fore(u)],
            [bowBelt(u), 13, fore(u)],
          ]),
        ),
        ...[0, 5, 9, 12.5, 15].flatMap(u => both([[bowDeck(u), DECK, fore(u)]])),
      ]),
      // The ram.
      solid([
        ...both([
          [2, 5.6, fore(13.6)],
          [2, 12.4, fore(13.6)],
          [0.8, 7.2, fore(16.6)],
          [0.8, 12, fore(16.6)],
        ]),
        [0, 9.9, fore(18.55)],
      ]),
      ...bulwark([0, 5, 8, 10.5, 12.6, 14.2, 15.5].map(fore), z => bowDeck(Math.min(15.3, 9 - z)), -21),
      solid(
        both([
          [1.9, DECK, fore(12.1)],
          [1.9, DECK, fore(13.6)],
          [1.05, HEAD, fore(13.03)],
          [1.05, HEAD, fore(14.4)],
          [0.4, DECK, fore(15.2)],
          [0.35, HEAD, fore(15.3)],
        ]),
      ),
    ],
  },
)

/** The same of the stern, which is round, and where the hull rises clear of the screws. */
const sternDeck = (u: number) => 7 * Math.sqrt(Math.max(0, 1 - (u / 14.6) ** 4)),
  sternBelt = (u: number) => 7.95 * Math.sqrt(Math.max(0, 1 - (u / 15) ** 3.4)),
  aft = (u: number) => u - 7.5
/** The underside of the counter, in plates, and the row where it begins. */
const COUNTER = 10,
  RISE = 7
part(
  'ironclad-stern',
  'Ironclad Stern 16×15',
  'Boats',
  'ironclad_stern',
  16,
  15,
  DECK,
  tags + 'back rear counter round transom quarter',
  {
    tint: 'Dark Gray',
    bodywork: true,
    light: 'lamp',
    mass: 1450,
    volume: 4.15,
    marine: 'hull',
    p: { draft: DRAFT },
    tubes: (x, z) => floor(x) && z < 2,
    studs: (x, z) => {
      const u = z + 0.5,
        far = Math.abs(x - 7.5)
      return (stringer(x) && far + 0.5 < sternDeck(u + 0.5) - 0.4) || (far < 2 && u < 5)
    },
    extra: [
      ...joint(-7.5, -1, 'stud'),
      // A flagstaff stands in the middle of the taffrail.
      side(0, DECK * PLATE, aft(12.5) * STUD, [0, 1, 0]),
      // Two screws and a rudder hang from the counter.
      ...[-4, -3, -2, 2, 3, 4].flatMap(x =>
        [7.5, 8.5, 9.5, 10.5].map(u => side(x * STUD, COUNTER * PLATE, aft(u) * STUD, [0, -1, 0], 'tube')),
      ),
      ...[11.5, 12.5, 13.5].map(u => side(0, COUNTER * PLATE, aft(u) * STUD, [0, -1, 0], 'tube')),
    ],
    shapes: [
      solid([
        ...both(SIDE.map(([x, y]): Point => [x, y, aft(0)])),
        ...both([
          [3.4, 0, aft(2.5)],
          [4.6, COUNTER, aft(RISE)],
          [7.6, 8, aft(4)],
          [sternDeck(RISE), DECK, aft(RISE)],
          [sternBelt(RISE), 13, aft(RISE)],
        ]),
      ]),
      solid(
        [RISE, 10, 12.5, 14, 14.55].flatMap(u =>
          both([
            [sternBelt(u) * 0.86, COUNTER, aft(u)],
            [sternBelt(u), 13, aft(u)],
            [sternDeck(u), DECK, aft(u)],
          ]),
        ),
      ),
      ...bulwark([0, 4, 8, 11, 13, 14.4].map(aft), z => sternDeck(z + 7.5), 19.5),
      // The sternwalk, as high as its rail.
      solid(
        [10, 12.6, 14.4, 15.5].flatMap(u => {
          const half = [6.9, 5.9, 3.7, 1][[10, 12.6, 14.4, 15.5].indexOf(u)]
          return both([
            [half, 13.8, aft(u)],
            [half, 17.8, aft(u)],
          ])
        }),
      ),
      // The deadwood, which the rudder follows.
      box(0.7, 7, 0.6, COUNTER, 0, aft(7.4)),
    ],
  },
)

/** Where the blades turn, in meters from the middle of its underside, and what it can do beside an outboard motor. */
export const SHIP_SCREW = { y: 0.47, z: 0.52, r: 0.47, push: 2.6, spool: 0.9 }
part(
  'ironclad-screw',
  'Ship Screw',
  'Boats',
  'ironclad_screw',
  3,
  4,
  8,
  tags + 'propeller engine motor power thrust shaft bronze',
  {
    tint: 'Dark Gray',
    mass: 160,
    volume: 0.12,
    studs: (_, z) => z < 4,
    tubes: none,
    p: SHIP_SCREW,
    marine: 'motor',
    shapes: [
      box(3, 4, 7, 8),
      box(0.5, 2.4, 4, 7, 0, 0),
      box(0.8, 3, 2, 4.6, 0, -0.4),
      box(2.7, 0.9, 0.05, 6.7, 0, 1.5),
    ],
  },
)
/** Where the blade hangs, its size beside a boat's own, how far ahead of it the hull turns against it at rest, and how high it pushes. */
export const SHIP_FIN = { y: 0.55, z: 0.1, area: 26, lever: 7, lift: 1.5 }
part('ironclad-rudder', 'Ship Rudder', 'Boats', 'ironclad_rudder', 1, 3, 9, tags + 'steer turn blade fin', {
  tint: 'Dark Gray',
  mass: 120,
  volume: 0.08,
  tubes: none,
  p: SHIP_FIN,
  marine: 'rudder',
  shapes: [box(1, 3, 8, 9), box(0.36, 2.9, 0.2, 8)],
})
