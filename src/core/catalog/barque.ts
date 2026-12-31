import { PLATE, STUD } from '../units.ts'
import { STEERING } from './machines.ts'
import { addTo, box, none, side } from './part.ts'
import type { Connector, PartDef, Shape } from './types.ts'

/** The sun barge: a hull in sections that meet end to end, and what stands on its deck. The models are in `blender/parts_barque.py`, `parts_barque_deck.py` and `parts_barque_helm.py`. */
export const BARQUE: PartDef[] = []
const part = addTo(BARQUE)
const tags = 'sun barge barque sunbarque ship boat desert hover temple ceremonial '

type Point = [x: number, y: number, z: number]
/** A solid between corners given in studs and plates. */
const solid = (points: Point[]): Shape => ({
  kind: 'hull',
  link: 0,
  points: points.flatMap(([x, y, z]) => [x * STUD, y * PLATE, z * STUD]),
})
const both = (points: Point[]): Point[] =>
  points.flatMap(([x, y, z]): Point[] => [
    [x, y, z],
    [-x, y, z],
  ])

const ACROSS = [-2.5, -1.5, -0.5, 0.5, 1.5, 2.5]
/** Studs or sockets in two rows on the flat end of a section, where another goes on. */
const joint = (z: number, facing: 1 | -1, type: 'stud' | 'tube'): Connector[] =>
  ACROSS.flatMap(x => [1.5, 4.5].map(y => side(x * STUD, y * PLATE, z * STUD, [0, 0, facing], type)))
const DECK = 6
const middle = (x: number) => x > 0 && x < 7

part('barque-hull', 'Barge Hull 8×8', 'Boats', 'barque_hull', 8, 8, DECK, tags + 'middle section deck planks floor', {
  tint: 'White',
  bodywork: true,
  mass: 130,
  volume: 2.4,
  tubes: middle,
  extra: [...joint(-4, -1, 'stud'), ...joint(4, 1, 'tube')],
  shapes: [
    solid(
      [-4, 4].flatMap(z =>
        both([
          [3, 0, z],
          [3.7, 1.2, z],
          [4, 3.4, z],
          [4, DECK, z],
        ]),
      ),
    ),
  ],
})

/** A stem as boxes from point to point, each `[studs from the joint, plates up, half its depth in studs]`. */
const stem = (s: number, line: [number, number, number][]) =>
  line.slice(1).map((b, i) => {
    const a = line[i],
      far = Math.hypot((b[0] - a[0]) * STUD, (b[1] - a[1]) * PLATE),
      // Square to the line, in studs one way and plates the other.
      nz = (((b[1] - a[1]) * PLATE) / far) * 1,
      ny = ((-(b[0] - a[0]) * STUD) / far) * (STUD / PLATE)
    return solid(
      both(
        [a, b].flatMap(([u, y, deep]) => [-deep, deep].map((o): Point => [0.3, y + ny * o, s * (u + nz * o - 4.5)])),
      ),
    )
  })
/** Half the breadth of an end `u` studs from the joint, and how high its side stands there. */
type Station = [u: number, x: number, y: number]
function end(s: 1 | -1, stations: Station[], keel: [number, number, number][], line: [number, number, number][]) {
  const at = (u: number) => s * (u - 4.5)
  return [
    // All of it up to the deck, flat on top.
    solid([
      ...keel.flatMap(([u, x, y]) => both([[x, y, at(u)]])),
      ...both([[4, 3.4, at(0)]]),
      ...stations.flatMap(([u, x]) => both([[x, DECK, at(u)]])),
    ]),
    // The sides that rise above it.
    ...stations.slice(2).flatMap((b, i) => {
      const a = stations[i + 1]
      return [1, -1].map(hand =>
        solid(
          [a, b].flatMap(([u, x, y]) =>
            [DECK - 0.4, y].flatMap((h): Point[] => [
              [hand * x, h, at(u)],
              [hand * Math.max(0, x - 0.3), h, at(u)],
            ]),
          ),
        ),
      )
    }),
    ...stem(s, line),
  ]
}
/** Six studs across for four rows from the joint, then four for two more. `row` counts from the joint. */
const ends = (row: (z: number) => number) => ({
  studs: (x: number, z: number) => middle(x) && (row(z) < 4 || (row(z) < 6 && x > 1 && x < 6)),
  tubes: (x: number, z: number) => middle(x) && (row(z) < 2 || (row(z) < 4 && x > 1 && x < 6)),
})
const KEEL: [number, number, number][] = [
  [0, 3, 0],
  [3, 2.8, 0],
  [5.4, 0.6, 0.5],
]

part('barque-bow', 'Barge Prow 8×9', 'Boats', 'barque_bow', 8, 9, DECK, tags + 'bow front stem lotus curl nose', {
  tint: 'White',
  bodywork: true,
  mass: 90,
  volume: 1.4,
  ...ends(z => 8 - z),
  extra: joint(4.5, 1, 'tube'),
  shapes: end(
    -1,
    [
      [0, 4, 6],
      [2, 3.92, 6.2],
      [4.1, 3.55, 7.2],
      [6.4, 2.05, 9.2],
      [7.3, 0.9, 10],
      [7.9, 0.25, 11],
    ],
    KEEL,
    [
      [5.6, 1.4, 0.3],
      [6.8, 3, 0.36],
      [7.66, 6.1, 0.36],
      [8.17, 10, 0.34],
      [8.34, 14, 0.3],
      [8.1, 17.3, 0.3],
      [7.4, 19.5, 0.3],
      [5.9, 19.2, 0.4],
    ],
  ),
})
/** The arms that the sternpost forks into: `[studs across, plates up, studs from the joint]`. */
const HORN: Point[] = [
  [0.2, 9.9, 8.23],
  [1.31, 10.9, 8.39],
  [2.8, 14, 8.46],
  [3.45, 18, 8.35],
  [3.68, 21.8, 7.97],
  [3.64, 23.8, 7.4],
  [3.4, 24.2, 6.7],
  [2.65, 22.9, 5.98],
]
const horns = [1, -1].flatMap(hand =>
  HORN.slice(1).map((b, i) =>
    solid(
      [HORN[i], b].flatMap(([x, y, u]) =>
        [-1, 1].flatMap(p =>
          [-1, 1].flatMap((q): Point[] => [
            [hand * (x + 0.2 * p), y + 0.5 * q, u - 4.5 - 0.22],
            [hand * (x + 0.2 * p), y + 0.5 * q, u - 4.5 + 0.22],
          ]),
        ),
      ),
    ),
  ),
)
part(
  'barque-stern',
  'Barge Stern 8×9',
  'Boats',
  'barque_stern',
  8,
  9,
  DECK,
  tags + 'back rear sternpost lotus curl tail',
  {
    tint: 'White',
    bodywork: true,
    mass: 95,
    volume: 1.4,
    ...ends(z => z),
    extra: joint(-4.5, -1, 'stud'),
    shapes: [
      ...end(
        1,
        [
          [0, 4, 6],
          [2, 3.92, 6.2],
          [4.1, 3.55, 7.2],
          [6.4, 2.05, 9.2],
          [7.3, 0.9, 10],
          [7.9, 0.25, 11],
        ],
        KEEL,
        [
          [5.6, 1.4, 0.3],
          [6.86, 3.3, 0.36],
          [7.71, 6.3, 0.36],
          [8.2, 9.6, 0.34],
        ],
      ),
      ...horns,
    ],
  },
)

const foot = (x: number, z: number) => (x === 1 || x === 6) && (z === 1 || z === 2 || z === 7 || z === 8)
part(
  'barque-pavilion',
  'Sun Pavilion 8×10',
  'Boats',
  'barque_pavilion',
  8,
  10,
  22,
  tags + 'roof canopy shade cabin posts columns gazebo',
  {
    tint: 'Teal',
    bodywork: true,
    mass: 60,
    volume: 0.5,
    tubes: foot,
    studs: (x, z) => (x === 3 || x === 4) && z > 1 && z < 8,
    shapes: [
      ...[-2.5, 2.5].flatMap(x => [-3, 3].flatMap(z => [box(1, 2, 0, 1, x, z), box(0.6, 0.6, 1, 16, x, z)])),
      solid(
        [-5, 5].flatMap(z =>
          both([
            [3.2, 16, z * 0.76],
            [4, 17.7, z],
            [4, 19.2, z],
            [1, 22, z * 0.6],
          ]),
        ),
      ),
    ],
  },
)
part(
  'sun-disc',
  'Sun Disc',
  'Boats',
  'sun_disc',
  8,
  4,
  20,
  tags + 'ring rays emblem crest lamp light glow round standard',
  {
    tint: 'Teal',
    light: 'lamp',
    bodywork: true,
    mass: 40,
    volume: 0.3,
    studs: none,
    tubes: x => x === 3 || x === 4,
    shapes: [
      box(2, 4, 0, 1),
      box(1.6, 3.6, 1, 2.4),
      // Eight sides, as deep as the ring.
      solid(
        Array.from({ length: 8 }, (_, i) => ((i + 0.5) * Math.PI) / 4).flatMap(a =>
          [-0.35, 0.35].map((z): Point => [4 * Math.cos(a), 10 + (4 * Math.sin(a) * STUD) / PLATE, z]),
        ),
      ),
    ],
  },
)
/** Along the shaft of the oar, which leans 15 degrees about its pin: `[meters from the pin, half the breadth]`. */
const leaning = (x: number, outline: [number, number][]) => {
  const c = Math.cos(Math.PI / 12),
    s = Math.sin(Math.PI / 12)
  return solid(
    both(
      outline.flatMap(([l, w]) =>
        [w, -w].map((v): Point => [x, (0.91 - l * s + v * c) / PLATE, (l * c + v * s) / STUD - 3.5]),
      ),
    ),
  )
}
part('barque-oar', 'Steering Oar', 'Boats', 'barque_oar', 1, 9, 6, tags + 'rudder paddle blade stern quarter', {
  tint: 'White',
  bodywork: true,
  mass: 14,
  volume: 0.05,
  studs: none,
  tubes: (_, z) => z < 2,
  // The post, the shaft that slopes down behind it, and the blade.
  shapes: [
    box(1, 2, 0, 1, 0, -3.5),
    box(0.6, 0.6, 1, 7, 0, -3.5),
    leaning(0.13, [
      [-0.7, 0.05],
      [1.75, 0.05],
    ]),
    leaning(0.11, [
      [1.83, 0.13],
      [2.48, 0.29],
      [2.85, 0.15],
    ]),
  ],
})
part('barque-rail', 'Barge Rail 1×6', 'Boats', 'barque_rail', 1, 6, 3, tags + 'gunwale railing side fence edge', {
  tint: 'White',
  bodywork: true,
  mass: 12,
  volume: 0.1,
  studs: none,
  shapes: [box(1, 6, 0, 1), box(0.7, 5.2, 1, 3.2)],
})
part('sun-lantern', 'Sun Lantern', 'Boats', 'sun_lantern', 1, 1, 7, tags + 'lamp light glow post', {
  tint: 'Navy',
  light: 'lamp',
  mass: 3,
  volume: 0.02,
  studs: none,
  shapes: [box(1, 1, 0, 1), box(0.86, 0.86, 1, 7)],
})

/** A driver's seat in all but looks: the figure's hands find the helm where `STEERING` has the wheel. */
part(
  'barque-throne',
  'Pilot Throne',
  'Boats',
  'barque_throne',
  2,
  2,
  11,
  tags + 'seat chair drive pilot control helm wheel',
  {
    seat: true,
    tint: 'Teal',
    light: 'lamp',
    studs: none,
    mass: 22,
    p: STEERING,
    volume: 4 * 2 * STUD * STUD * PLATE,
    // The seat, its back, and the ring behind the head.
    shapes: [
      box(2, 2, 0, 1.2),
      box(2, 0.4, 1.2, 5.6, 0, 0.75),
      solid(
        [0.65, 0.85].flatMap(z =>
          both([
            [0.6, 5.6, z],
            [0.97, 7, z],
            [0.97, 8.6, z],
            [0.35, 10.9, z],
          ]),
        ),
      ),
    ],
  },
)
/** Rocket thrusters in all but looks. The fire leaves where theirs does. */
part('sun-drive', 'Sun Drive', 'Boats', 'sun_drive', 2, 4, 5, tags + 'thruster jet engine rocket lotus boost thrust', {
  thrust: 9000,
  tint: 'White',
  light: 'lamp',
  studs: none,
  mass: 48,
  shapes: [box(1.9, 4, 0, 4.8)],
})
part(
  'sun-drive-small',
  'Small Sun Drive',
  'Boats',
  'sun_drive',
  1,
  2,
  3,
  tags + 'thruster jet engine lotus steer turn nudge maneuvering',
  {
    thrust: 900,
    tint: 'White',
    light: 'lamp',
    studs: none,
    mass: 8,
    p: { scale: 0.5 },
    shapes: [box(0.9, 2, 0, 2.4)],
  },
)
