import { PLATE, STUD } from '../units.ts'
import { addTo, cyl, none, prism } from './part.ts'
import type { PartDef, Shape } from './types.ts'

/** Big pieces that the islands' own buildings are made of: `src/core/blueprints.ts` puts them together. */
export const LANDMARKS: PartDef[] = []
const part = addTo(LANDMARKS)

const within = (n: number, r: number) => (x: number, z: number) => Math.hypot(x - (n - 1) / 2, z - (n - 1) / 2) < r
for (const [n, h] of [
  [6, 9],
  [8, 12],
  [12, 14],
])
  part(`dome-${n}x${n}`, `Dome ${n}×${n}`, 'Round', 'bigdome', n, n, h, 'roof cupola temple half sphere large', {
    studs: none,
    tubes: within(n, n / 2),
    density: 40,
    shapes: [0, 1, 2, 3].map(i => {
      const r = (n / 2) * Math.cos((i / 4) * (Math.PI / 2)),
        top = Math.sin(((i + 1) / 4) * (Math.PI / 2))
      return cyl(r * 0.98, h * Math.sin((i / 4) * (Math.PI / 2)), h * top)
    }),
  })
part('cone-6x6', 'Cone 6×6', 'Round', 'cone', 6, 6, 6, 'roof spire lighthouse large', {
  studs: none,
  tubes: within(6, 3),
  density: 40,
  p: { top: 0.3 },
  shapes: [cyl(2.7, 0, 2), cyl(1.8, 2, 4), cyl(0.9, 4, 6)],
})

/** A third of a quarter ring: `r` studs to the outside, two studs thick. */
const wedge = (r: number, h: number, i: number): Shape => ({
  kind: 'hull',
  link: 0,
  points: [0, 1, 2, 3].flatMap(k => {
    const a = ((i + k / 3) / 3) * (Math.PI / 2)
    return [r - 2, r].flatMap(q =>
      [0, h].flatMap(y => [(q * Math.cos(a) - r / 2) * STUD, y * PLATE, (q * Math.sin(a) - r / 2) * STUD]),
    )
  }),
})
for (const [r, h] of [
  [4, 6],
  [5, 6],
  [6, 6],
  [7, 3],
])
  part(
    `curved-wall-${r}`,
    `Curved Wall ${r}×${r}`,
    'Round',
    'quarter',
    r,
    r,
    h,
    'quarter round corner tower macaroni',
    {
      studs: (x, z) => Math.abs(Math.hypot(x + 0.5, z + 0.5) - r + 1) <= 0.72,
      tubes: (x, z) => Math.abs(Math.hypot(x + 0.5, z + 0.5) - r + 1) <= 1.05,
      volume: ((Math.PI / 4) * (r * r - (r - 2) ** 2) * STUD * STUD * h * PLATE) / 2,
      shapes: [0, 1, 2].map(i => wedge(r, h, i)),
    },
  )

part('lantern-room', 'Lantern Room', 'Special', 'lantern', 8, 8, 11, 'lighthouse lamp light balcony railing', {
  studs: within(8, 2.6),
  tubes: within(8, 4),
  mass: 160,
  light: 'lamp',
  tint: 'Dark Gray',
  shapes: [cyl(4.4, 0, 1), cyl(2.5, 1, 11)],
})
part('sky-dish', 'Sky Dish', 'Special', 'dish', 2, 2, 32, 'water collector dew bowl antenna satellite', {
  studs: none,
  mass: 140,
  tint: 'Teal',
  shapes: [cyl(1, 0, 18), cyl(4.6, 19, 24), cyl(7.6, 24, 29)],
})

/** Flat things that hold on to a wall behind them. */
const flat = (w: number, h: number, thick: number): Shape => ({
  kind: 'box',
  link: 0,
  half: [w / 2, h / 2, thick / 2],
  pos: [0, h / 2, STUD / 2 - thick / 2],
})
part('narrow-window', 'Narrow Window', 'Panels', 'slit', 2, 1, 6, 'arrow castle tower wall', {
  studs: none,
  tubes: none,
  mass: 4,
  light: 'lamp',
  tint: 'Rust',
  shapes: [flat(0.5, 0.82, 0.12)],
})
part('sun-emblem', 'Sun Emblem', 'Panels', 'emblem', 6, 1, 15, 'gold star sign crest badge wall decoration', {
  studs: none,
  tubes: none,
  mass: 10,
  tint: 'Red',
  shapes: [flat(1.5, 2.1, 0.12)],
})
for (const [id, name, w, wide, h] of [
  ['door-small', 'Door', 3, 0.92, 13],
  ['door-double', 'Double Door', 6, 1.9, 17],
] as const)
  part(id, name, 'Panels', 'door', w, 1, h, 'gate entrance wall', {
    studs: none,
    tubes: none,
    mass: 12 * wide * wide,
    tint: 'Teal',
    p: { wide },
    shapes: [flat(wide, h * PLATE, 0.2)],
  })
part('awning', 'Awning', 'Panels', 'awning', 8, 4, 4, 'shade canopy market shop stripes wall', {
  studs: none,
  tubes: none,
  mass: 14,
  shapes: [
    prism(8, [
      [-2, 0],
      [2, 3.6],
      [2, 4],
      [-2, 0.4],
    ]),
  ],
})
