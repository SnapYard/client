// What a boot finds to stand on: where it comes down, and whether its leg gets that far. The stride says when a boot goes and where to.
import { land, seat, type Boot, type Ground, type Hips, type Spot } from './boot.ts'
import { APART } from './lanes.ts'
import { turned } from './math.ts'
import { rest } from './rest.ts'

/** Whether a leg gets down to a height, so far from under the hips. */
export type Reaches = (y: number, far: number) => boolean
type Room = (at: Spot) => number

/** The ground, and the room over it, in the lengths of a body of this size: that is how its steps are measured. */
export function scaled(ground: Ground, room: Room, size: number): [Ground, Room] {
  return [
    (x, z, y) => {
      const at = ground(x * size, z * size, y * size)
      return at === null ? null : at / size
    },
    at => room({ x: at.x * size, y: at.y * size, z: at.z * size }) / size,
  ]
}
/** Sets a boot down right where it is, or as near to that as there is room for it. */
export function stands(b: Boot, h: Hips, ground: Ground) {
  b.rest = land(b, b, h, ground)
}
/** Finds the ground at the place that a boot of somebody on the move goes to, `along` their way. `sure`, on rough land, it is laid down there. */
export function lands(b: Boot, h: Hips, along: [number, number], ground: Ground, sure: boolean) {
  b.rest = land(b.to, b.to, h, ground, along)
  if (sure) seat(b.to, ground, h.y, true)
}
/** The same for somebody at rest, for a boot whose hip is `out` from the middle of the body and which is to stand at `goal`, or near there. */
export function beside(
  b: Boot,
  mate: Boot,
  h: Hips,
  goal: Spot,
  out: [number, number],
  ground: Ground,
  onTread: boolean,
  sure: boolean,
) {
  b.rest = land(b.to, onTread ? goal : b.to, h, ground)
  if (sure) rest(b, goal, mate, [h.x + out[0], h.z + out[1]], out, ground, h.y)
}
/** Whether the leg of a boot in the air gets down to its place, for hips that lean over by `aside`. */
export function bears({ to }: Boot, h: Hips, aside: number, reaches: Reaches) {
  const [x, z] = turned(aside, 0, h.yaw)
  return reaches(to.y, Math.hypot(to.x - h.x - x, to.z - h.z - z) - APART * 0.5)
}
