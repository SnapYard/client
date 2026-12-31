import { addTo, box, none, prism } from './part.ts'
import { noseShape } from './slopes.ts'
import { PLATE, STUD } from '../units.ts'
import type { PartDef } from './types.ts'

/** Bodywork is separate from the chassis. The fender turns around to fit on either side. */
export const RACING: PartDef[] = []
const part = addTo(RACING)
const front = (x: number) => x > 0 && x < 5

part('skiff-nose', 'Compass Bow', 'Racing', 'skiffnose', 4, 4, 3, 'sand skiff star nose front wedge flyer glider', {
  tint: 'Orange',
  studs: (_, z) => z === 3,
  density: 90,
  shapes: [noseShape],
})
// Turns end for end to carry the other lift cell, two studs clear of the cockpit.
part(
  'skiff-outrigger',
  'Core Outrigger',
  'Flying',
  'outrigger',
  3,
  4,
  3,
  'lift antigravity support wing bracket skiff side',
  {
    tint: 'Teal',
    tubes: x => x === 0,
    studs: (x, z) => x === 0 || z === 1 || z === 2,
    volume: 12 * STUD * STUD * PLATE,
    shapes: [box(1, 4, 0, 3, -1), box(2, 2, 2, 3, 0.5), box(1, 1.7, 1, 2, 0)],
  },
)
// The rear pair puts the mounting pad one stud aft to clear the cage. Fuel cans sit on it.
function arch(id: string, name: string, offset: number) {
  const fits = (z: number) => z === 1 + offset || z === 2 + offset
  part(id, name, 'Racing', 'fender', 3, 4, 4, 'car rally mudguard fender tire cover', {
    tint: offset ? 'Teal' : 'Red',
    p: { offset },
    bodywork: true,
    volume: 0.113,
    tubes: (x, z) => x === 0 && fits(z),
    studs: (x, z) => x < (offset ? 1 : 2) && fits(z),
    shapes: [
      box(1, 2, 0, 4, -1, offset),
      box(1.48, 2.4, 3.18, 4, 0.24),
      ...[-1, 1].flatMap(s => [
        box(1.48, 0.45, 2.05, 3.65, 0.24, s * 1.42),
        box(1.48, 0.36, 0.82, 2.58, 0.24, s * 1.82),
      ]),
    ],
  })
}
arch('rally-fender', 'Wheel Arch', 0)
arch('dune-arch-left', 'Dune Arch Left', -1)
arch('dune-arch-right', 'Dune Arch Right', 1)
for (const hand of [-1, 1]) {
  const side = hand < 0 ? 'Left' : 'Right'
  const fits = (x: number, z: number) => x === (hand < 0 ? 1 : 0) && z > 1
  part(
    'rally-door-' + side.toLowerCase(),
    'Number 7 ' + side,
    'Racing',
    'racepanel',
    2,
    5,
    3,
    'rally door side car running board step stripe',
    {
      p: { hand },
      tint: 'Red',
      bodywork: true,
      volume: 0.124,
      tubes: fits,
      studs: fits,
      shapes: [
        box(1, 3, 0, 3, -0.5 * hand, 1),
        box(0.29, 3.96, 0, 2.75, 0.145 * hand, -0.5),
        box(0.87, 3.75, 0, 0.67, 0.435 * hand, -0.5),
      ],
    },
  )
}
part('rally-hood', 'Striped Hood', 'Racing', 'bonnet', 2, 3, 3, 'car bonnet pinstripe sport slope', {
  tint: 'Red',
  bodywork: true,
  studs: (_, z) => z === 2,
  volume: 0.192,
  shapes: [
    prism(2, [
      [-1.5, 0],
      [1.5, 0],
      [1.5, 3],
      [0.5, 3],
      [-1.5, 0.55],
    ]),
  ],
})
part('rally-screen', 'Rally Windshield', 'Racing', 'cockpit', 6, 2, 6, 'car cockpit screen glass side mirrors', {
  tint: 'Red',
  bodywork: true,
  tubes: front,
  studs: none,
  volume: 0.17,
  shapes: [
    prism(4, [
      [-1, 0],
      [1, 0],
      [1, 6],
      [-0.06, 6],
      [-1, 1],
    ]),
    ...[-1, 1].map(s => box(1, 0.48, 3.63, 4.8, s * 2.5, -0.68)),
  ],
})
part('rally-bar', 'Roll Bar', 'Racing', 'rollbar', 4, 1, 4, 'rally car safety cage hoop frame', {
  tint: 'Black',
  volume: 0.032,
  studs: none,
  tubes: x => x === 0 || x === 3,
  shapes: [...[-1, 1].map(s => box(0.55, 0.62, 0, 4, s * 1.5)), box(3, 0.38, 3.2, 4)],
})
part('rally-wing', 'Spoiler', 'Racing', 'spoiler', 6, 2, 1, 'car racing rear wing tail fin', {
  tint: 'Black',
  bodywork: true,
  volume: 0.078,
  studs: front,
  tubes: front,
  shapes: [box(4, 2, 0, 1), ...[-1, 1].map(s => box(0.24, 2, 0, 2.55, s * 2.12))],
})
part('rally-bumper', 'Tow Bumper', 'Racing', 'bumper', 4, 2, 1, 'car rally guard hooks grille truck winch', {
  tint: 'Red',
  bodywork: true,
  volume: 0.106,
  studs: (x, z) => z === 1 || x === 0 || x === 3,
  shapes: [box(4, 2, 0, 1), box(4.6, 0.96, 0.04, 0.94, 0, -0.5), box(2, 0.72, 1, 1.85, 0, -0.48)],
})
part('rally-fog', 'Fog Light', 'Racing', 'foglight', 1, 1, 1, 'car amber bulb marker beacon', {
  tint: 'Orange',
  studs: none,
})

// A narrow printed sill fits beside the seat, inside either side of the roll cage.
part('dune-side', 'Sunset Panel', 'Racing', 'duneside', 1, 4, 3, 'dune buggy desert door sun mountains stripe', {
  tint: 'Teal',
  bodywork: true,
})
part('dune-hood', 'Vented Hood', 'Racing', 'dunehood', 2, 3, 3, 'dune buggy engine cover bonnet scoop', {
  tint: 'Orange',
  bodywork: true,
  studs: none,
  density: 105,
  shapes: [
    prism(2, [
      [-1.5, 0],
      [1.5, 0],
      [1.5, 3],
      [-0.55, 2.4],
      [-1.5, 0.55],
    ]),
  ],
})
const rack = (_: number, z: number) => z === 0 || z === 5
part('dune-roof', 'Sun Roof', 'Racing', 'duneroof', 4, 6, 1, 'dune buggy roll cage canopy roof rack skylight', {
  tint: 'Teal',
  bodywork: true,
  studs: rack,
  tubes: rack,
  density: 105,
})
for (const rear of [false, true])
  part(
    rear ? 'dune-stop' : 'dune-beam',
    rear ? 'Rear Light Bar' : 'Spotlight Bar',
    'Racing',
    'lightbar',
    4,
    1,
    1,
    'dune buggy car lamp LED light strip rooflight',
    {
      p: { rear: rear ? 1 : 0 },
      tint: 'Black',
      light: rear ? 'tail' : 'head',
      studs: none,
    },
  )
