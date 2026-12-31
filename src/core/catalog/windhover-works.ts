import { PLATE, STUD } from '../units.ts'
import { both, solid, type Point } from './ironclad.ts'
import { STEERING } from './machines.ts'
import { addTo, box, none, side } from './part.ts'
import type { Connector, PartDef } from './types.ts'
import { ENGINE_SIDES } from './windhover.ts'

/** What drives the Windhover, what it stands on, and what its pilot uses. The models are in `blender/parts_windhover_works.py`. */
export const WINDHOVER_WORKS: PartDef[] = []
const part = addTo(WINDHOVER_WORKS)
const tags = 'windhover kestrel racing clipper plane airplane aircraft '

/** Studs on top of a piece that hangs under a wing. It has nothing below. */
const hung = { tubes: none }
/** A barrel along the piece: `[studs aft, radius in studs]`, about a line `y` plates up. */
const barrel = (y: number, rings: [z: number, r: number][], sides = 10) =>
  solid(
    rings.flatMap(([z, r]) =>
      Array.from({ length: sides }, (_, i) => ((i + 0.5) * 2 * Math.PI) / sides).map((a): Point => [
        r * Math.cos(a),
        y + (r * Math.sin(a) * STUD) / PLATE,
        z,
      ]),
    ),
  )

/** The size of the engine beside a rocket thruster: where its fire leaves, and how big it is. */
const ENGINE = 1.6
part(
  'windhover-engine',
  'Kestrel Engine 3×9',
  'Flying',
  'windhover_engine',
  3,
  9,
  7,
  tags + 'thruster jet nacelle turbine rocket boost thrust fire flame',
  {
    thrust: 13000,
    tint: 'Slate',
    light: 'lamp',
    mass: 20,
    volume: 0.8,
    p: { scale: ENGINE },
    studs: none,
    tubes: none,
    extra: ENGINE_SIDES,
    shapes: [
      barrel(3.77, [
        [-4.4, 1.12],
        [-3, 1.25],
        [0.5, 1.25],
        [4.3, 0.85],
      ]),
      box(3, 5, 3.9, 5.6, 0, 0.6),
    ],
  },
)

/** The big pair carries it up, and the small pair, which nearly holds it, sets it down. */
for (const [id, name, w, lift, mass] of [
  ['windhover-core', 'Lift Stone 3×3', 3, 9000, 14],
  ['windhover-core-small', 'Small Lift Stone 2×2', 2, 4900, 14],
] as const)
  part(
    id,
    name,
    'Flying',
    'windhover_core',
    w,
    w,
    2,
    tags + 'antigravity anti gravity antigrav core lift float hover levitate light glow',
    {
      lift,
      gravity: true,
      tint: 'Slate',
      mass,
      ...hung,
      shapes: [
        solid(
          [0.15, 1.95].flatMap(y =>
            Array.from({ length: 10 }, (_, i) => ((i + 0.5) * Math.PI) / 5).map((a): Point => [
              ((w * 0.97) / 2) * Math.cos(a),
              y,
              ((w * 0.97) / 2) * Math.sin(a),
            ]),
          ),
        ),
      ],
    },
  )

part(
  'windhover-jet',
  'Wingtip Jet 1×4',
  'Flying',
  'windhover_jet',
  1,
  4,
  4,
  tags + 'thruster steer turn bank roll nudge maneuvering tilted',
  {
    thrust: 1300,
    raise: 40,
    tint: 'Slate',
    light: 'lamp',
    mass: 2,
    volume: 0.03,
    p: { scale: 0.6 },
    ...hung,
    shapes: [box(1, 4, 3.4, 4), box(0.7, 1.8, 0.8, 3.4, 0, 0.2)],
  },
)
part(
  'windhover-retro',
  'Braking Jet 1×3',
  'Flying',
  'windhover_retro',
  1,
  3,
  3,
  tags + 'thruster brake reverse slow stop small',
  {
    thrust: 2200,
    tint: 'Slate',
    light: 'lamp',
    mass: 8,
    volume: 0.03,
    p: { scale: 0.6 },
    studs: none,
    shapes: [box(1, 3, 0, 0.45), box(0.74, 2.7, 0.45, 2.4)],
  },
)

/** How far out the runner lies from the middle of a pair of legs, in studs. */
const RUNNER = 1.6
const rows = (z: number) => z === 3 || z === 4 || z === 7 || z === 8
part(
  'windhover-talon',
  'Talon Skid 4×12',
  'Flying',
  'windhover_talon',
  4,
  12,
  8,
  tags + 'landing gear undercarriage leg skid ski runner claw foot',
  {
    runner: true,
    tint: 'Slate',
    bodywork: true,
    mass: 14,
    volume: 0.15,
    studs: (x, z) => (x === 1 || x === 2) && rows(z),
    tubes: none,
    shapes: [
      // One smooth runner, turned up at both ends, and two legs.
      solid(
        [-0.24, 0.24].flatMap(x =>
          (
            [
              [-5.85, 2.1],
              [-4.9, 0.6],
              [-3.8, 0],
              [3.8, 0],
              [4.9, 0.6],
              [5.85, 2.1],
              [5.6, 2.8],
              [-5.6, 2.8],
            ] as const
          ).map(([z, y]): Point => [RUNNER + x, y * (y > 2.5 ? 0.42 : 1), z]),
        ),
      ),
      ...[-2, 2].flatMap(z => [
        box(2, 2, 7.5, 8, 0, z),
        solid(
          [-0.5, 0.5].flatMap((q): Point[] => [
            [-0.5, 7.5, z + q],
            [0.5, 7.5, z + q],
            [RUNNER - 0.3, 1.1, z + q * 0.6],
            [RUNNER + 0.2, 1.1, z + q * 0.6],
          ]),
        ),
      ]),
    ],
  },
)
part(
  'windhover-stacks',
  'Exhaust Stacks 1×6',
  'Flying',
  'windhover_stacks',
  1,
  6,
  4,
  tags + 'pipes chimney fire flame engine smoke light',
  {
    tint: 'Slate',
    light: 'lamp',
    bodywork: true,
    mass: 30,
    volume: 0.06,
    studs: none,
    shapes: [
      box(1, 6, 0, 0.9),
      solid(
        both([
          [0.2, 0.9, -2.7],
          [0.2, 0.9, 2],
          [0.2, 3.4, -1.9],
          [0.2, 2.5, 2.7],
        ]),
      ),
    ],
  },
)
part('windhover-lamp', 'Kestrel Lamp 1×2', 'Flying', 'windhover_lamp', 1, 2, 3, tags + 'headlight light beam front', {
  tint: 'Slate',
  light: 'head',
  mass: 1,
  volume: 0.02,
  studs: none,
  shapes: [box(1, 2, 0, 0.45), box(0.8, 1.8, 0.45, 2.85)],
})

const front = (z: number) => z === 0
part(
  'windhover-screen',
  'Raked Windshield 4×3',
  'Flying',
  'windhover_screen',
  4,
  3,
  4,
  tags + 'screen glass window cockpit canopy',
  {
    tint: 'Slate',
    bodywork: true,
    mass: 2,
    volume: 0.02,
    studs: none,
    tubes: (x, z) => (x === 1 || x === 2) && front(z),
    shapes: [
      box(2, 0.8, 0, 0.4, 0, -1),
      ...[1, -1].map(s =>
        solid([
          [0, 0.3, -1.45],
          [0, 0.3, -1.25],
          [0, 3, -0.6],
          [0, 3, -0.4],
          [s * 1.3, 0.1, -0.7],
          [s * 1.3, 0.1, -0.5],
          [s * 1.05, 2.3, 0.1],
          [s * 1.05, 2.3, 0.3],
        ]),
      ),
    ],
  },
)
/** A driver's seat in all but looks: the figure's hands find the yoke where `STEERING` has the wheel. */
part(
  'windhover-seat',
  'Flyer’s Seat',
  'Flying',
  'windhover_seat',
  2,
  2,
  6,
  tags + 'chair cockpit drive pilot control yoke stick leather',
  {
    seat: true,
    tint: 'Slate',
    studs: none,
    mass: 20,
    p: { ...STEERING, clear: 0.86 },
    volume: 4 * 2 * STUD * STUD * PLATE,
    shapes: [box(2, 2, 0, 1.2), box(1.8, 0.4, 1.2, 5.8, 0, 0.75)],
  },
)
const pole: Connector[] = [side(0, 0, -2.5 * STUD, [0, -1, 0], 'tube')]
part(
  'windhover-streamer',
  'Long Streamer 1×6',
  'Flying',
  'windhover_streamer',
  1,
  6,
  4,
  tags + 'pennant flag cloth ribbon banner staff',
  {
    tint: 'Rust',
    bodywork: true,
    mass: 0.5,
    volume: 0.01,
    studs: none,
    tubes: none,
    extra: pole,
    // The staff alone: the cloth gives way.
    shapes: [box(1, 1, 0, 0.5, 0, -2.5), box(0.24, 0.5, 0.5, 4, 0, -2.35)],
  },
)
