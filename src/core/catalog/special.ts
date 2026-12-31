import { BRICK, PLATE, STUD } from '../units.ts'
import { addTo, box, h2, side } from './part.ts'
import type { PartDef } from './types.ts'

/** Special connections: studs on the sides, and arches. */
export const SPECIAL: PartDef[] = []
const part = addTo(SPECIAL)

const mid = BRICK / 2

part('side-stud-1x1', 'Side Stud Brick 1×1', 'Special', 'box', 1, 1, 3, 'snot bracket sideways headlight', {
  extra: [side(0, mid, -h2, [0, 0, -1])],
})
part('side-stud-1x2', 'Side Stud Brick 1×2', 'Special', 'box', 2, 1, 3, 'snot bracket sideways', {
  extra: [side(-h2, mid, -h2, [0, 0, -1]), side(h2, mid, -h2, [0, 0, -1])],
})
part('side-stud-4', 'Four-Way Stud Brick 1×1', 'Special', 'box', 1, 1, 3, 'snot all sides sideways', {
  extra: [
    side(0, mid, -h2, [0, 0, -1]),
    side(0, mid, h2, [0, 0, 1]),
    side(h2, mid, 0, [1, 0, 0]),
    side(-h2, mid, 0, [-1, 0, 0]),
  ],
})
part('arch-1x4', 'Arch 1×4', 'Special', 'arch', 4, 1, 6, 'bridge door curve', {
  tubes: x => x === 0 || x === 3,
  shapes: [box(1, 1, 0, 6, -1.5), box(1, 1, 0, 6, 1.5), box(2, 1, 4, 6)],
  volume: 4 * 6 * STUD * STUD * PLATE * 0.65,
})
part('arch-1x6', 'Arch 1×6', 'Special', 'arch', 6, 1, 6, 'bridge door curve tunnel', {
  tubes: x => x === 0 || x === 5,
  shapes: [box(1, 1, 0, 6, -2.5), box(1, 1, 0, 6, 2.5), box(4, 1, 5, 6)],
  volume: 6 * 6 * STUD * STUD * PLATE * 0.5,
})
