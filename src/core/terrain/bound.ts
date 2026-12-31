import type { Pier } from './offshore.ts'

type Point = { x: number; z: number }
/** Slower than this, in m/s, a flier is hovering or drifting, and is heading nowhere. */
const HOVER = 2,
  /** Within so many meters of its middle a flier is at a place, until they fly straight away from it. */
  BESIDE = 200,
  /** How far off the line ahead a pier may lie, in radians, and how much nearer to it than the one named. */
  AHEAD = 0.87,
  CLEARLY = 0.17
/** The angle between two directions, 0 to half a turn. */
const between = (ax: number, az: number, bx: number, bz: number) =>
  Math.abs(Math.atan2(ax * bz - az * bx, ax * bx + az * bz))

/** The pier that a flier is bound for: `now`, until the way they move over the ground, `over`, says another. */
export function boundFor(piers: readonly Pier[], here: Point, over: Point, now: Pier | undefined) {
  const moving = Math.hypot(over.x, over.z) > HOVER,
    at = piers.find(p => p.land && Math.hypot(here.x - p.land.x, here.z - p.land.z) < BESIDE)
  if (at) {
    // Whoever circles a place is not leaving it. Between the two angles the name stays as it is.
    const away = between(over.x, over.z, here.x - at.land!.x, here.z - at.land!.z)
    if (!moving || away > (now === at ? 0.7 : 1.05)) return at
  }
  if (!moving) return now
  const off = (p: Pier) => between(over.x, over.z, p.x - here.x, p.z - here.z)
  let best = now,
    least = now && now !== at ? Math.min(AHEAD, off(now) - CLEARLY) : AHEAD
  for (const p of piers)
    if (p !== at && off(p) < least) {
      least = off(p)
      best = p
    }
  return best
}
