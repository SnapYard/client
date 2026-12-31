// How somebody at rest on rough land finds a place for each boot that both legs reach.
import { seat, type Boot, type Ground, type Hips, type Spot } from './boot.ts'
import { mix, turned, wrap } from './math.ts'

/** Two legs stand on places that are no farther apart in height than this. */
const BOTH = 0.15,
  /** Side by side they just do not touch: so many times as far as one of them stands from the middle. */
  BESIDE = 1.5,
  /** Or one is so far ahead of the other one. */
  ASTRIDE = [0.1, -0.1, 0.2, -0.2],
  /** Nor does either go farther than this from under its hip. */
  OFF = 0.34,
  /** So much of that farther out there is ground under a boot too, or it would mostly hang over the edge. */
  FIRM = 0.75,
  /** To make room for its mate by the edge of a rock, a boot goes aside by so much of that, the least that will do. */
  ASIDE = [0.4, 0.7, 1, 1.3, 1.6, 1.9]

/**
 * Seats a boot whose hip is above `hip` and `out` from the middle, at `goal` or near there. It does not go down farther than both legs
 * reach, but rather comes close to its mate. Then it stands farther from under its hip.
 */
export function rest(
  b: Boot,
  goal: Spot,
  mate: Boot,
  hip: [number, number],
  out: [number, number],
  ground: Ground,
  near: number,
) {
  const { to } = b,
    [x0, z0] = out,
    off = () => Math.hypot(to.x - hip[0], to.z - hip[1]),
    fits = () => Math.abs(to.y - mate.y) <= BOTH && off() < OFF,
    firm = () => {
      if (!fits()) return false
      const under = ground(to.x + x0 * FIRM, to.z + z0 * FIRM, near)
      return under !== null && Math.abs(under - to.y) < BOTH
    },
    go = (x: number, z: number) => {
      to.x = x
      to.z = z
      seat(to, ground, near, true)
    }
  if (mate.room === 2)
    for (const by of ASIDE) {
      go(goal.x + x0 * by, goal.z + z0 * by)
      const beside = ground(to.x - x0 * (BESIDE + FIRM), to.z - z0 * (BESIDE + FIRM), near)
      if (beside !== null && Math.abs(beside - to.y) < BOTH) break
    }
  else seat(to, ground, near, true)
  // The higher one stays by the feet of the figure, and the lower one comes up to it.
  const keeps = to.y > mate.y && to.y - near < BOTH / 2,
    x = mate.x + x0 * BESIDE,
    z = mate.z + z0 * BESIDE
  b.lacks = false
  if (mate.down && !keeps) {
    let good = fits()
    for (let n = 1; n < 6 && !good; n++) {
      go(mix(goal.x, x, n / 5), mix(goal.z, z, n / 5))
      good = firm()
    }
    // Right beside the other one there is no room: a little ahead of it there may be, or behind it.
    for (let n = 0; n < ASTRIDE.length && !good; n++) {
      const [ax, az] = turned(0, -ASTRIDE[n], to.yaw)
      go(x + ax, z + az)
      good = firm()
    }
    // Once its mate has made room it takes what there is.
    if (!good && b.room === 2) {
      go(x, z)
      good = fits()
    }
    // The other one stands on an edge. Until it has made room this one stays at its height.
    b.lacks = !good
    if (b.lacks) Object.assign(to, { x, y: mate.y, z, slope: 0 })
  }
  b.rest = Math.max(b.rest, off())
}
/** A boot at rest has come down. If it has found no place even after its mate has made room, it stays. */
export const rested = (b: Boot) => (b.room = !b.lacks ? 0 : b.room > 1 ? 3 : 1)
/** Which boot goes for one that has found no place: first its mate, to make room, and then itself. */
function makesRoom(boots: [Boot, Boot]) {
  const i = boots.findIndex(b => b.room === 1 || b.room === 2)
  if (i < 0) return null
  if (boots[i].room === 2) return boots[i]
  boots[i].room = 2
  return boots[1 - i]
}
/** Which boot of somebody who stands goes next, where one is not where it should be. `far` says how far it is from under its hip. */
export function goes(boots: [Boot, Boot], h: Hips, far: (b: Boot, i: number) => number) {
  if (!boots.every(b => b.down && b.age > 0.05)) return null
  const first = makesRoom(boots)
  if (first) return first
  const need = boots.map((b, i) => {
      // Leave the boot on the tread it found. Allow a little drift as the body settles over the lip.
      const room = b.way?.up && Math.abs(b.y - h.y) < 0.07 ? 0.125 : 0.06 + b.rest
      return Math.max(far(b, i) / room, Math.abs(wrap(b.yaw - h.yaw)) / 0.16)
    }),
    // One after the other, where both have to go: neither gets past the other one.
    i = Math.min(...need) > 1 ? (boots[0].age > boots[1].age ? 0 : 1) : need[0] > need[1] ? 0 : 1
  return need[i] > 1 ? boots[i] : null
}
