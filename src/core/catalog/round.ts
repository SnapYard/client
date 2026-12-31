import { PLATE, STUD } from '../units.ts'
import { addTo, cyl, none } from './part.ts'
import type { PartDef } from './types.ts'

/** Round bricks and plates, cones and domes. */
export const ROUND: PartDef[] = []
const part = addTo(ROUND)

part('round-1x1', 'Round Brick 1×1', 'Round', 'round', 1, 1, 3, 'cylinder post', { shapes: [cyl(0.49, 0, 3)] })
part('round-plate-1x1', 'Round Plate 1×1', 'Round', 'round', 1, 1, 1, 'dot button', { shapes: [cyl(0.49, 0, 1)] })
part('round-2x2', 'Round Brick 2×2', 'Round', 'round', 2, 2, 3, 'cylinder barrel', { shapes: [cyl(0.99, 0, 3)] })
part('round-plate-2x2', 'Round Plate 2×2', 'Round', 'round', 2, 2, 1, 'disc', { shapes: [cyl(0.99, 0, 1)] })
part('round-plate-4x4', 'Round Plate 4×4', 'Round', 'round', 4, 4, 1, 'disc circle', {
  shapes: [cyl(1.99, 0, 1)],
  studs: (x, z) => Math.hypot(x - 1.5, z - 1.5) < 2,
  tubes: (x, z) => Math.hypot(x - 1.5, z - 1.5) < 2,
})
part('cone-1x1', 'Cone 1×1', 'Round', 'cone', 1, 1, 3, 'spike nose traffic', {
  shapes: [cyl(0.42, 0, 3)],
  p: { top: 0.3 },
})
part('cone-2x2', 'Cone 2×2', 'Round', 'cone', 2, 2, 6, 'rocket nose spike', {
  studs: none,
  density: 80,
  p: { top: 0.3 },
  shapes: [
    {
      kind: 'hull',
      link: 0,
      points: Array.from({ length: 12 }, (_, i) => (i / 12) * Math.PI * 2).flatMap(a => [
        Math.cos(a) * 0.99 * STUD,
        0,
        Math.sin(a) * 0.99 * STUD,
        Math.cos(a) * 0.3 * STUD,
        6 * PLATE,
        Math.sin(a) * 0.3 * STUD,
      ]),
    },
  ],
})
part('dome-2x2', 'Dome 2×2', 'Round', 'dome', 2, 2, 3, 'ball half sphere', {
  studs: none,
  shapes: [cyl(0.95, 0, 1.6), cyl(0.6, 1.6, 2.8)],
  density: 90,
})
