import { PLATE, STUD } from '../units.ts'
import { addTo, none, prism } from './part.ts'
import type { PartDef, Shape } from './types.ts'

/** Slopes: the low edge faces -z (forward). */
export const SLOPES: PartDef[] = []
const part = addTo(SLOPES)

for (const w of [1, 2, 3, 4])
  part(`slope45-2x${w}`, `Slope 45° 2×${w}`, 'Slopes', 'slope', w, 2, 3, 'roof wedge angle', {
    studs: (_x, z) => z === 1,
    shapes: [
      prism(w, [
        [-1, 0],
        [1, 0],
        [1, 3],
        [0, 3],
        [-1, 0.55],
      ]),
    ],
    p: { lip: 0.55, top: 1 },
    density: 110,
  })
for (const w of [1, 2, 4])
  part(`slope33-3x${w}`, `Slope 33° 3×${w}`, 'Slopes', 'slope', w, 3, 3, 'roof wedge bonnet hood', {
    studs: (_x, z) => z === 2,
    shapes: [
      prism(w, [
        [-1.5, 0],
        [1.5, 0],
        [1.5, 3],
        [0.5, 3],
        [-1.5, 0.55],
      ]),
    ],
    p: { lip: 0.55, top: 1 },
    density: 105,
  })
for (const w of [2, 4])
  part(`ramp-6x${w}`, `Ramp 6×${w}`, 'Slopes', 'slope', w, 6, 3, 'jump wedge launch smooth', {
    studs: none,
    shapes: [
      prism(w, [
        [-3, 0],
        [3, 0],
        [3, 3],
        [-3, 0.55],
      ]),
    ],
    p: { lip: 0.55, top: 0 },
    density: 90,
  })
for (const w of [1, 2])
  part(`slope-inv-2x${w}`, `Inverted Slope 2×${w}`, 'Slopes', 'invslope', w, 2, 3, 'under overhang reverse', {
    tubes: (_x, z) => z === 1,
    shapes: [
      prism(w, [
        [0, 0],
        [1, 0],
        [1, 3],
        [-1, 3],
        [-1, 2.55],
      ]),
    ],
    density: 110,
  })
for (const w of [1, 2, 4])
  part(`curve-3x${w}`, `Curved Slope 3×${w}`, 'Slopes', 'curve', w, 3, 3, 'round fender bonnet hood aero', {
    studs: none,
    density: 105,
    shapes: [
      prism(w, [
        [-1.5, 0],
        [1.5, 0],
        [1.5, 3],
        [0.5, 2.83],
        [-0.4, 2.25],
        [-1.1, 1.25],
        [-1.5, 0.55],
      ]),
    ],
  })
export const noseShape: Shape = {
  kind: 'hull',
  link: 0,
  points: (
    [
      [-2, 0, 2],
      [2, 0, 2],
      [-2, 3, 2],
      [2, 3, 2],
      [-2, 3, 1],
      [2, 3, 1],
      [-1, 0, -2],
      [1, 0, -2],
      [-1, 0.55, -2],
      [1, 0.55, -2],
    ] as const
  ).flatMap(([x, y, z]) => [x * STUD, y * PLATE, z * STUD]),
}

part('wedge-nose-4x4', 'Nose Wedge 4×4', 'Slopes', 'nose', 4, 4, 3, 'front bonnet spaceship plane', {
  studs: (_, z) => z === 3,
  density: 90,
  shapes: [noseShape],
})
