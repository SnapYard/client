import { PLATE, STUD } from '../units.ts'
import { both, solid, type Point } from './ironclad.ts'
import { STEERING } from './machines.ts'
import { addTo, box, cyl, none, side } from './part.ts'
import type { PartDef, Shape } from './types.ts'

/** What stands on the decks of the forged flagship. The models are in `blender/parts_ironclad_house.py` and `parts_ironclad_dress.py`. */
export const IRONCLAD_DRESS: PartDef[] = []
const part = addTo(IRONCLAD_DRESS)
const tags = 'ironclad forge flagship warship battleship ship boat iron '

/** The top of a citadel, in plates over the deck. */
const ROOF = 8
part(
  'ironclad-citadel',
  'Furnace Citadel 8×20',
  'Boats',
  'ironclad_citadel',
  8,
  20,
  ROOF,
  tags + 'armor casemate deckhouse cabin furnace ports glow lamp light steps',
  {
    tint: 'Dark Gray',
    light: 'lamp',
    bodywork: true,
    mass: 380,
    volume: 1,
    tubes: x => x === 0 || x === 7,
    // Its edges, two funnels and a bridge. The steps are behind.
    studs: (x, z) => z < 17 && (x === 0 || x === 7 || z < 8 || (x > 1 && x < 6 && z !== 12)),
    shapes: [
      box(8, 17, 0, ROOF, 0, -1.5),
      ...[6, 4, 2].map((h, i): Shape => box(4, 1, 0, h, 0, 7.5 + i)),
      // Its casemates, on both sides.
      ...[-4.3, 1.3].flatMap(z => [1, -1].map(s => box(0.9, 2, 0.6, 6.3, s * 4.4, z))),
    ],
  },
)

/** The floor of the bridge, over the conning tower. The steps up to it are behind. */
const BRIDGE = 8
const BREAST: [x: number, z: number][] = [
  [4.85, 1.4],
  [4.85, -1.86],
  [3.26, -3.54],
  [1.58, -4.35],
]
part(
  'ironclad-tower',
  'Conning Tower 10×9',
  'Boats',
  'ironclad_tower',
  10,
  9,
  17,
  tags + 'bridge pilot house armor slits brass rail searchlight binnacle telegraph steps lamp light glow',
  {
    tint: 'Dark Gray',
    light: 'lamp',
    bodywork: true,
    mass: 140,
    volume: 0.6,
    tubes: (x, z) => (x === 1 || x === 8) && z > 1 && z < 6,
    studs: none,
    // What a helm stands on.
    extra: [-0.5, 0.5].flatMap(x => [-1, 0].map(z => side(x * STUD, BRIDGE * PLATE, z * STUD, [0, 1, 0]))),
    shapes: [
      solid(
        both(
          [0, BRIDGE - 0.8].flatMap(y => [
            [3.6, y, 1.46],
            [3.65, y, -1.3],
            [2.95, y, -2.5],
            [1.62, y, -3.3],
          ]),
        ),
      ),
      solid(
        both(
          [BRIDGE - 0.8, BRIDGE].flatMap(y => [
            [3.7, y, 1.49],
            [4.95, y, 0.7],
            [4.95, y, -1.9],
            [3.3, y, -3.6],
            [1.6, y, -4.45],
          ]),
        ),
      ),
      // The breastwork and its rail.
      ...BREAST.slice(1).flatMap(([x, z], i) =>
        [1, -1].map(s =>
          solid(
            [[x, z] as const, BREAST[i]].flatMap(([a, b]) =>
              [BRIDGE, BRIDGE + 6].flatMap((y): Point[] => [
                [s * a, y, b],
                [s * a * 0.94, y, b * 0.94],
              ]),
            ),
          ),
        ),
      ),
      box(3.2, 0.3, BRIDGE, BRIDGE + 6, 0, -4.2),
      ...[1, -1].flatMap(s => [
        box(2.2, 0.2, BRIDGE, BRIDGE + 6, s * 2.85, 1.42),
        box(1, 1, BRIDGE, BRIDGE + 8.2, s * 4.05, -1.15),
      ]),
      ...[6, 4, 2].map((h, i) => box(3, 1, 0, h, 0, 2 + i)),
    ],
  },
)
part(
  'ironclad-mast',
  'Mast and Fighting Top',
  'Boats',
  'ironclad_mast',
  8,
  3,
  47,
  tags + 'pole yard signal flags pennants crow nest lookout lamp light glow',
  {
    tint: 'Dark Gray',
    light: 'lamp',
    bodywork: true,
    mass: 26,
    volume: 0.1,
    studs: none,
    tubes: (x, z) => (x === 0 || x === 7) && z === 1,
    shapes: [
      ...[1, -1].flatMap(s => [
        box(0.9, 1, 0, 0.6, s * 3.5, 0),
        solid(
          [
            [3.6, 0.6, 0.2],
            [3.2, 0.6, 0.2],
            [3.4, 0.6, -0.25],
            [0.5, 27.2, -0.5],
            [0.1, 27.2, -0.5],
            [0.3, 27.2, -0.95],
          ].map(([x, y, z]): Point => [s * x, y, z]),
        ),
      ]),
      box(2.4, 2.1, 27.2, 30.6, 0, -0.45),
      box(0.45, 0.45, 30.6, 46.4, 0, -0.5),
      box(7.6, 0.25, 37.8, 38.5, 0, -0.75),
    ],
  },
)
/** It is hung over the side deck, high enough to walk under. The boat is on the left of its davits' feet. */
part(
  'ironclad-boat',
  "Ship's Boat on Davits",
  'Boats',
  'ironclad_boat',
  3,
  9,
  20,
  tags + 'lifeboat dinghy rowing tender davit crane oars',
  {
    tint: 'Red',
    bodywork: true,
    mass: 34,
    volume: 0.1,
    studs: none,
    tubes: (x, z) => x === 1 && (z === 1 || z === 7),
    shapes: [
      box(2, 7.6, 13.4, 17, -0.2, 0),
      ...[-3, 3].flatMap(z => [
        box(0.86, 0.9, 0, 0.5, 0, z),
        box(0.4, 0.3, 0.5, 10, 0.25, z),
        box(0.4, 0.3, 10, 19.8, 0.85, z),
        box(1.2, 0.3, 19, 19.9, 0.2, z),
      ]),
    ],
  },
)
part('ironclad-crane', 'Anchor Crane', 'Boats', 'ironclad_crane', 2, 4, 10, tags + 'cat davit jib hook winch anchor', {
  tint: 'Dark Gray',
  bodywork: true,
  mass: 11,
  volume: 0.04,
  studs: none,
  tubes: (_, z) => z === 3,
  shapes: [box(1.9, 1, 0, 0.7, 0, 1.5), box(0.5, 0.6, 0.7, 7, 0, 1.6), box(0.3, 3, 7, 9.7, 0, 0.1)],
})

/** A driver's seat in all but looks: the figure's hands find the helm where `STEERING` has the wheel. */
part(
  'ironclad-helm',
  "Captain's Helm",
  'Boats',
  'ironclad_helm',
  2,
  2,
  7,
  tags + 'seat chair drive pilot control wheel throne',
  {
    seat: true,
    tint: 'Red',
    light: 'lamp',
    studs: none,
    mass: 30,
    // There is room to stand beside it on a narrow bridge.
    p: { ...STEERING, clear: 0.86 },
    volume: 4 * 2 * STUD * STUD * PLATE,
    shapes: [box(2, 2, 0, 1.2), box(2, 0.4, 1.2, 6.8, 0, 0.75)],
  },
)

/** How far aft a funnel leans for each plate that it rises, in studs. */
const RAKE = 0.0897
part(
  'ironclad-funnel',
  'Raked Funnel',
  'Boats',
  'ironclad_funnel',
  4,
  5,
  20,
  tags + 'chimney smokestack stack steam ember fire lamp light glow',
  {
    tint: 'Dark Gray',
    light: 'lamp',
    bodywork: true,
    mass: 70,
    volume: 0.3,
    studs: none,
    tubes: (x, z) => x > 0 && x < 3 && z < 4,
    shapes: [
      box(3.6, 4, 0, 1.6, 0, -0.5),
      solid(
        [1, 19.6].flatMap(y =>
          Array.from({ length: 10 }, (_, i) => (i * Math.PI) / 5).map((a): [number, number, number] => [
            1.3 * Math.cos(a),
            y,
            -0.6 + 1.62 * Math.sin(a) + RAKE * (y - 1),
          ]),
        ),
      ),
    ],
  },
)
/** The house is over the last eight rows, and its guns reach forward over the rest. They only look like guns. */
part(
  'ironclad-turret',
  'Gunhouse',
  'Boats',
  'ironclad_turret',
  8,
  14,
  7,
  tags + 'turret gun cannon barrel dome armor statue sculpture',
  {
    tint: 'Dark Gray',
    light: 'lamp',
    bodywork: true,
    mass: 185,
    volume: 0.5,
    studs: none,
    tubes: (x, z) => x > 1 && x < 6 && z > 7 && z < 12,
    shapes: [
      solid(
        [
          [0, 3.45],
          [2.2, 3.45],
          [5.2, 3],
          [7, 1.7],
        ].flatMap(([y, r]) =>
          Array.from({ length: 12 }, (_, i) => (i * Math.PI) / 6).map((a): [number, number, number] => [
            r * Math.cos(a),
            y,
            3 + r * Math.sin(a),
          ]),
        ),
      ),
      ...[-1, 1].map(x => box(0.75, 5, 3.1, 5, x * 1.05, -2.4)),
    ],
  },
)
part(
  'ironclad-crest',
  "Ram's Head Crest",
  'Boats',
  'ironclad_crest',
  4,
  5,
  8,
  tags + 'figurehead horns forged statue bow stem emblem lamp light glow',
  {
    tint: 'Dark Gray',
    light: 'lamp',
    bodywork: true,
    mass: 60,
    volume: 0.1,
    studs: none,
    tubes: (x, z) => (x === 1 || x === 2) && z > 2,
    shapes: [
      // Its neck, its head and its horns.
      solid(
        both([
          [1.05, 0, 2.45],
          [0.6, 0, 1.6],
          [0.6, 2.4, 0.6],
          [0.95, 4.2, 1.6],
          [0.95, 4.2, -0.7],
        ]),
      ),
      solid(
        both([
          [0.8, 7.6, 0.3],
          [0.8, 6.6, -1.1],
          [0.75, 4.2, 0],
          [0.4, 2.6, -2.35],
          [0.4, 0.4, -1.8],
        ]),
      ),
      ...[-1, 1].map(s => box(0.9, 2.2, 2, 7.6, s * 1.45, 0.4)),
    ],
  },
)
part(
  'ironclad-windlass',
  'Anchor Windlass',
  'Boats',
  'ironclad_windlass',
  4,
  3,
  5,
  tags + 'anchor chain capstan winch cable',
  {
    tint: 'Dark Gray',
    bodywork: true,
    mass: 60,
    volume: 0.1,
    studs: none,
    shapes: [box(4, 3, 0, 0.8), box(3.6, 1.7, 0.8, 4.8, 0, 0.4)],
  },
)
part(
  'ironclad-bollards',
  'Mooring Bollards',
  'Boats',
  'ironclad_bollards',
  1,
  3,
  3,
  tags + 'bitts rope mooring cleat',
  {
    tint: 'Black',
    bodywork: true,
    mass: 9,
    volume: 0.03,
    studs: none,
    shapes: [box(1, 3, 0, 0.6), ...[-0.85, 0.85].map(z => box(0.7, 0.7, 0.6, 3, 0, z))],
  },
)
part(
  'ironclad-hatch',
  'Stokehold Hatch',
  'Boats',
  'ironclad_hatch',
  4,
  3,
  2,
  tags + 'grating grate ember lamp light glow skylight',
  {
    tint: 'Dark Gray',
    light: 'lamp',
    bodywork: true,
    mass: 24,
    volume: 0.08,
    studs: none,
    shapes: [box(4, 3, 0, 1.8)],
  },
)
part('ironclad-lantern', 'Ember Lantern', 'Boats', 'ironclad_lantern', 1, 1, 7, tags + 'lamp light glow post', {
  tint: 'Black',
  light: 'lamp',
  mass: 6,
  volume: 0.02,
  studs: none,
  shapes: [box(1, 1, 0, 1), box(0.76, 0.76, 1, 7)],
})
for (const [id, name, h] of [
  ['ironclad-cowl', 'Cowl Ventilator', 8],
  ['ironclad-cowl-tall', 'Tall Cowl Ventilator', 14],
] as const)
  part(id, name, 'Boats', 'ironclad_cowl', 2, 2, h, tags + 'vent funnel air pipe trumpet', {
    tint: 'Dark Gray',
    light: 'lamp',
    bodywork: true,
    mass: 12,
    volume: 0.04,
    studs: none,
    shapes: [cyl(0.8, 0, 0.8), cyl(0.5, 0.8, h - 3), box(1.5, 1.7, h - 3.4, h - 0.2, 0, -0.1)],
  })
/** The staff stands over its first stud, and the ensign streams behind it, too soft to catch on a quay. */
part(
  'ironclad-ensign',
  'Forge Ensign',
  'Boats',
  'ironclad_ensign',
  1,
  4,
  20,
  tags + 'flag banner staff pole cloth jack flame',
  {
    tint: 'Red',
    light: 'lamp',
    bodywork: true,
    mass: 8,
    volume: 0.02,
    studs: none,
    tubes: (_, z) => z === 0,
    shapes: [box(1, 1, 0, 1, 0, -1.5), box(0.3, 0.3, 1, 19.6, 0, -1.5)],
  },
)
