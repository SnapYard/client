import { PLATE, STUD } from '../units.ts'
import { both, solid, type Point } from './ironclad.ts'
import { addTo, box, none, side } from './part.ts'
import type { Connector, PartDef } from './types.ts'

/**
 * The Windhover: a racing aircraft in a kestrel's colors. Its hull is in four sections that meet end to end, and each wing
 * runs through an engine out to a fan of feathers. What drives it is in `windhover-works.ts`. The models are in
 * `blender/parts_windhover_hull.py` and `parts_windhover_wings.py`, and follow the same tables as the shapes here.
 * It flies level because of what its pieces weigh: most of it is in the middle, just behind the lift and in line with the engines,
 * and little is out in the wings. After a change of any weight, tests/windhover.test.ts says whether it still does.
 */
export const WINDHOVER: PartDef[] = []
const part = addTo(WINDHOVER)
const tags = 'windhover kestrel falcon hawk bird racing clipper plane airplane aircraft '

/** Along the hull from its nose: studs aft of its middle, half its breadth in studs, and its keel and back in plates. */
type Station = [z: number, half: number, low: number, high: number]
const station = (z: number, half: number, low: number, high: number): Station => [
  z,
  half / STUD,
  low / PLATE,
  high / PLATE,
]
const HULL: Station[] = [
  station(-18.9, 0.05, 0.37, 0.5),
  station(-18, 0.14, 0.43, 0.745),
  station(-17, 0.232, 0.385, 0.91),
  station(-15.5, 0.345, 0.285, 1.07),
  station(-13.5, 0.455, 0.17, 1.19),
  station(-10, 0.588, 0.05, 1.315),
  station(-6.5, 0.665, 0, 1.375),
  station(-3, 0.69, 0, 1.4),
  station(5, 0.648, 0.03, 1.36),
  station(8, 0.545, 0.14, 1.255),
  station(10, 0.45, 0.265, 1.15),
  station(12, 0.35, 0.42, 1.06),
  station(14.9, 0.16, 0.7, 0.95),
]
/** A round solid through some stations, `at` studs from the middle of the hull, as high as `top` of the way. */
const body = (stations: Station[], at: number, top = 1) =>
  solid(
    stations.flatMap(([z, half, low, high]) => {
      const mid = (low + high) / 2,
        tall = (high - low) / 2
      return both(
        [
          [0.42, -1],
          [0.84, -0.7],
          [0.99, -0.2],
          [0.99, 0.2],
          [0.84, 0.7],
          [0.42, 1],
        ]
          .filter(([, y]) => y <= top)
          .map(([x, y]): Point => [half * x, mid + tall * y, z - at]),
      )
    }),
  )
const STERN = HULL.filter(([z]) => z >= 5).map(([z, half, low, high]): Station => [
  z,
  half,
  low,
  z < 10 ? high : Math.min(high, 8),
])
const from = (a: number, b: number) => HULL.filter(([z]) => z >= a && z <= b)

const ACROSS = [-1.5, -0.5, 0.5, 1.5]
/** Studs or sockets in two rows on the flat end of a section, where another goes on. */
const joint = (z: number, facing: 1 | -1, type: 'stud' | 'tube'): Connector[] =>
  ACROSS.flatMap(x => [4, 6].map(y => side(x * STUD, y * PLATE, z * STUD, [0, 0, facing], type)))
/** Studs that stand at a height of their own: in two rows along the back. */
const back = (y: number, zs: number[]): Connector[] =>
  zs.flatMap(z => [-0.5, 0.5].map(x => side(x * STUD, y * PLATE, z * STUD, [0, 1, 0])))
const DECK = 10

part(
  'windhover-prow',
  'Kestrel Prow 4×9',
  'Flying',
  'windhover_prow',
  4,
  9,
  DECK,
  tags + 'nose bow front beak head figurehead',
  {
    tint: 'Slate',
    light: 'head',
    bodywork: true,
    mass: 20,
    volume: 0.9,
    studs: none,
    tubes: none,
    extra: joint(4.5, 1, 'tube'),
    shapes: [body(from(-15.5, -10), -14.5), body(from(-19, -15.5), -14.5)],
  },
)

/** The sill of the cockpit, in plates, and its floor. */
const SILL = 8.7,
  FLOOR = 3
part(
  'windhover-cockpit',
  'Open Cockpit 4×7',
  'Flying',
  'windhover_cockpit',
  4,
  7,
  DECK,
  tags + 'pilot tub middle section dials leather',
  {
    tint: 'Slate',
    light: 'lamp',
    bodywork: true,
    mass: 219,
    volume: 0.7,
    studs: none,
    tubes: x => x === 1 || x === 2,
    extra: [
      ...joint(-3.5, -1, 'stud'),
      ...joint(3.5, 1, 'tube'),
      // The floor that a seat stands on, and the deck in front for a screen.
      ...back(FLOOR, [0, 1, 2]),
      ...back(DECK, [-3]),
    ],
    shapes: [
      solid(
        both([
          [1.68, FLOOR, -3.5],
          [0.7, 0.4, -3.5],
          [1.9, FLOOR, 0],
          [1.95, FLOOR, 3.5],
          [0.8, 0, 0],
          [0.8, 0, 3.5],
        ]),
      ),
      // Its sides, which lean out and in again.
      ...[1, -1].map(s =>
        solid(
          [-3.5, 0, 3.5].flatMap((z, i) => {
            const half = [1.68, 1.9, 1.97][i]
            return [
              [s * half, FLOOR, z],
              [s * half, 6.5, z],
              [s * (half - 0.42), SILL, z],
              [s * (half - 0.5), FLOOR, z],
              [s * (half - 0.62), SILL, z],
            ] as Point[]
          }),
        ),
      ),
      // The decks before and behind.
      box(2.1, 1.2, 6.6, DECK, 0, -2.9),
      box(2.1, 0.7, FLOOR, DECK, 0, 3.15),
    ],
  },
)

/** Where a wing goes on: heights in plates and places along the waist in studs. */
const ROOT = [3, 4.5].flatMap(y => [-2.5, -1.5, -0.5, 0.5, 1.5, 2.5].map(z => [y, z] as const))
part(
  'windhover-waist',
  'Winged Waist 4×8',
  'Flying',
  'windhover_waist',
  4,
  8,
  DECK,
  tags + 'middle section wing root engine room',
  {
    tint: 'Slate',
    light: 'lamp',
    bodywork: true,
    mass: 435,
    volume: 1.2,
    studs: none,
    tubes: (_, z) => z < 6,
    extra: [
      ...joint(-4, -1, 'stud'),
      ...joint(4, 1, 'tube'),
      ...back(DECK, [-3.5, -2.5, -1.5, -0.5]),
      ...[1, -1].flatMap(s => ROOT.map(([y, z]) => side(s * 2 * STUD, y * PLATE, z * STUD, [s, 0, 0]))),
    ],
    shapes: [body(from(-3, 5), 1)],
  },
)
part(
  'windhover-stern',
  'Kestrel Stern 4×10',
  'Flying',
  'windhover_stern',
  4,
  10,
  DECK,
  tags + 'back rear tail boom section',
  {
    tint: 'Slate',
    light: 'lamp',
    bodywork: true,
    mass: 18,
    volume: 0.8,
    studs: none,
    tubes: none,
    extra: [...joint(-5, -1, 'stud'), ...back(8, [0.5, 1.5, 2.5, 3.5])],
    // Cut flat where the tail stands.
    shapes: [body(STERN.slice(0, 3), 10), body(STERN.slice(2), 10), box(2, 4, 7, 8, 0, 2)],
  },
)

/** The right wing: studs out, its leading and trailing edges in studs, its height and its thickness in meters. */
type Rib = [x: number, lead: number, trail: number, y: number, thick: number]
const RIBS: Rib[] = [
  [2, -3, 4.9, 0.5, 0.4],
  [5.5, -4.25, 3.4, 0.74, 0.32],
  [8, -4.75, 2.6, 0.945, 0.26],
  [11, -3.95, 2.45, 1, 0.22],
  [14, -1.9, 3.35, 1.115, 0.165],
  [17, 0.85, 4.6, 1.255, 0.1],
]
/** Solid between two ribs, for a piece that stands at `at` in the aircraft: studs out, plates up, studs aft. */
const panel = (a: Rib, b: Rib, at: Point, hand: number) =>
  solid(
    [a, b].flatMap(([x, lead, trail, y, thick]) => {
      const long = trail - lead,
        low = thick / 2 / PLATE
      return [
        [0, 0],
        [0.25, 1],
        [0.25, -1],
        [0.55, 0.8],
        [0.55, -0.7],
        [1, 0.12],
        [1, -0.12],
      ].map(([c, up]): Point => [hand * (x - at[0]), y / PLATE + up * low - at[1], lead + c * long - at[2]])
    }),
  )
/** Studs up or sockets down that lie on a wing, given where they are in the aircraft. */
const on = (at: Point, hand: number, y: number, up: boolean, cells: [x: number, z: number][]): Connector[] =>
  cells.map(([x, z]) =>
    side(hand * (x - at[0]) * STUD, (y - at[1]) * PLATE, (z - at[2]) * STUD, [0, up ? 1 : -1, 0], up ? 'stud' : 'tube'),
  )
const grid = (xs: number[], zs: number[]) => xs.flatMap(x => zs.map((z): [number, number] => [x, z]))
/** The rows of studs that a wing and an engine share, over the foot of each. */
const ENGINE_AT: Point = [9.5, 2, -1.5]
const SHARED = [6.5, 7.5].flatMap(y => [-3, -2, -1, 0, 1].map(z => [y, z - 0.5] as const))
/** What an engine has in both of its sides. */
export const ENGINE_SIDES: Connector[] = [1, -1].flatMap(s =>
  SHARED.map(([y, z]) =>
    side(s * 1.5 * STUD, (y - ENGINE_AT[1]) * PLATE, (z - ENGINE_AT[2]) * STUD, [s, 0, 0], 'tube'),
  ),
)
const TIP = [1.5, 2.5, 3.5]

for (const [name, hand] of [
  ['left', -1],
  ['right', 1],
] as const) {
  const Name = name === 'left' ? 'Left' : 'Right',
    inner: Point = [5, 1, 0],
    outer: Point = [14, 5, 0.5],
    tip: Point = [19.5, 7, 4]
  part(
    `windhover-wing-${name}`,
    `Kestrel Wing ${Name} 6×10`,
    'Flying',
    'windhover_wing',
    6,
    10,
    7,
    tags + 'gull wing inner feathers fly',
    {
      tint: 'Slate',
      bodywork: true,
      mass: 30,
      volume: 0.45,
      p: { hand },
      studs: none,
      tubes: none,
      extra: [
        ...ROOT.map(([y, z]) => side(-hand * 3 * STUD, (y - inner[1]) * PLATE, (z + 1) * STUD, [-hand, 0, 0], 'tube')),
        ...SHARED.map(([y, z]) => side(hand * 3 * STUD, (y - inner[1]) * PLATE, z * STUD, [hand, 0, 0])),
        // Exhausts beside the hull, then a jet, and a lamp by the engine.
        ...on(inner, hand, 6, true, [
          ...grid([2.5], [-2.5, -1.5, -0.5, 0.5, 1.5, 2.5]),
          ...grid([3.5], [-2.5, -1.5, -0.5]),
        ]),
        ...on(inner, hand, 7, true, grid([6.5], [-3.5, -2.5])),
        // Legs, and a lift stone.
        ...on(inner, hand, 2, false, grid([2.5, 3.5], [-2.5, -1.5, 1.5, 2.5])),
        ...on(inner, hand, 4, false, grid([5.5, 6.5, 7.5], [-2.5, -1.5, -0.5])),
      ],
      shapes: [panel(RIBS[0], RIBS[1], inner, hand), panel(RIBS[1], RIBS[2], inner, hand)],
    },
  )
  part(
    `windhover-outer-${name}`,
    `Swept Wing ${Name} 6×9`,
    'Flying',
    'windhover_outer',
    6,
    9,
    5,
    tags + 'outer wing feathers fly swept',
    {
      tint: 'Slate',
      bodywork: true,
      mass: 6,
      volume: 0.25,
      p: { hand },
      studs: none,
      tubes: none,
      extra: [
        ...SHARED.map(([y, z]) => side(-hand * 3 * STUD, (y - outer[1]) * PLATE, (z - outer[2]) * STUD, [-hand, 0, 0])),
        ...TIP.map(z => side(hand * 3 * STUD, (9 - outer[1]) * PLATE, (z - outer[2]) * STUD, [hand, 0, 0])),
        // A streamer above, and a lift stone and a jet below.
        ...on(outer, hand, 9, true, grid([14.5], [2.5])),
        ...on(outer, hand, 6, false, grid([12.5, 13.5], [-1.5, -0.5])),
        ...on(outer, hand, 7, false, grid([15.5], [0.5, 1.5, 2.5, 3.5])),
      ],
      shapes: [panel(RIBS[3], RIBS[4], outer, hand), panel(RIBS[4], RIBS[5], outer, hand)],
    },
  )
  part(
    `windhover-tip-${name}`,
    `Feathered Wingtip ${Name} 5×8`,
    'Flying',
    'windhover_tip',
    5,
    8,
    4,
    tags + 'wing tip feathers fan fly',
    {
      tint: 'Slate',
      bodywork: true,
      mass: 1.5,
      volume: 0.05,
      p: { hand },
      studs: none,
      tubes: none,
      extra: TIP.map(z => side(-hand * 2.5 * STUD, (9 - tip[1]) * PLATE, (z - tip[2]) * STUD, [-hand, 0, 0], 'tube')),
      shapes: [
        solid(
          [1.7, 2.7].flatMap((y): Point[] => [
            [hand * -2.48, y, -3],
            [hand * -1.2, y, -2.2],
            [hand * 1.9, y + 0.6, -1.3],
            [hand * 1.7, y + 0.6, 0.4],
            [hand * 0.6, y + 0.4, 2],
            [hand * -1.4, y, 3.4],
            [hand * -2.48, y, 0.6],
          ]),
        ),
      ],
    },
  )
}

const fan = (r: number, y: number): Point[] =>
  [-54, -30, -10, 10, 30, 54].map(a => {
    const t = (a * Math.PI) / 180
    return [Math.sin(t) * r, y + (Math.abs(a) > 40 ? 0.6 : 0), -1.6 + Math.cos(t) * r]
  })
part(
  'windhover-tail',
  'Kestrel Tail 12×10',
  'Flying',
  'windhover_tail',
  12,
  10,
  2,
  tags + 'tail fan feathers rear stabilizer fly',
  {
    tint: 'Slate',
    bodywork: true,
    mass: 5,
    volume: 0.2,
    studs: (x, z) => (x === 5 || x === 6) && z < 4,
    tubes: (x, z) => (x === 5 || x === 6) && z < 4,
    shapes: [
      box(2, 4, 0, 2, 0, -3),
      solid([
        ...fan(6.3, 0.8),
        ...fan(6.3, 1.4),
        ...both([
          [0.9, 0.8, -1.6],
          [0.9, 1.6, -1.6],
        ]),
      ]),
    ],
  },
)
part(
  'windhover-fin',
  'Plumed Fin 2×6',
  'Flying',
  'windhover_fin',
  2,
  6,
  12,
  tags + 'tail fin rudder feathers crest streamer pennant flag cloth mast lamp light',
  {
    tint: 'Slate',
    light: 'lamp',
    bodywork: true,
    mass: 4,
    volume: 0.1,
    studs: none,
    tubes: (_, z) => z < 4,
    shapes: [
      box(2, 4, 0, 0.7, 0, -1),
      solid(
        both([
          [0.2, 0.7, -2],
          [0.2, 0.7, 1.6],
          [0.2, 3, 1.7],
          [0.2, 7.2, 1.2],
          [0.2, 9.4, 0.2],
        ]),
      ),
    ],
  },
)
part(
  'windhover-crest',
  'Plumed Headrest 2×6',
  'Flying',
  'windhover_crest',
  2,
  6,
  5,
  tags + 'headrest fairing plume crest feathers spine',
  {
    tint: 'Slate',
    bodywork: true,
    mass: 118,
    volume: 0.12,
    studs: none,
    tubes: (_, z) => z < 4,
    shapes: [
      box(2, 4, 0, 0.6, 0, -1),
      solid([
        ...both([
          [0.6, 0.6, -2.9],
          [0.72, 3, -2.9],
          [0.4, 4.4, -2.8],
          [0.6, 0.6, -1],
          [0.5, 3.6, -1],
          [0.1, 0.6, 2.4],
          [0.1, 1.2, 2.4],
        ]),
      ]),
    ],
  },
)
