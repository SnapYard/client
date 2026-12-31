// How high the hips go over treads and rough land: along a line over the places where boots stand and land.
import { AHEAD, type Boot, type Hips, type Spot } from './boot.ts'
import { ease, mix } from './math.ts'
import { along, route } from './steps.ts'

/** How far the hips go up and down over each tread on the way up. */
const PULSE = 0.045,
  TAU = 2 * Math.PI

interface Steps {
  boots: readonly Boot[]
  /** Where boots have lately come down. */
  prints: readonly Spot[]
  vx: number
  vz: number
  speed: number
}
const lane = ({ vx, vz, speed }: Steps, h: Hips) => {
  const s = Math.max(0.01, speed)
  return { x: h.x, z: h.z, wx: vx / s, wz: vz / s }
}

/** The way over the places where boots stand and land, whose middle is so far ahead. */
export function over(steps: Steps, h: Hips, ahead: number) {
  const w = lane(steps, h),
    { prints, boots } = steps
  return route(
    [...prints, ...boots.map(b => (b.down ? b : b.to))].map(p => ({ s: along(w, p) + ahead, y: p.y })),
    0,
  )
}
/** How high the hips go over treads, and how steep that is. */
export function rise(steps: Steps, h: Hips) {
  const w = lane(steps, h),
    { boots } = steps,
    { y, grade } = over(steps, h, AHEAD),
    // Going up, a leg that carries straightens as the hips come over it, and makes room for the other one to pass.
    under = Math.max(...boots.filter(b => b.down).map(b => along(w, b) + AHEAD), -1),
    far = Math.max(0.3, ...boots.map(b => (b.way ? (b.way.on - b.way.off) / 2 : 0)))
  // The hips do not sink toward a far tread before the body does, nor stay far below it.
  // Stay a little low through a long, shallow stride. Lifting as for a tall riser would make the hips dip again at every footfall.
  const high =
    grade > 0 && boots.some(b => b.way?.up)
      ? Math.max(y + mix(-0.05, 0.18, ease(0.2, 0.66, grade)) * ease(0, 0.2, grade), h.y - 0.35)
      : Math.max(y, h.y - (grade < 0 ? 0.18 : 0.4)) +
        (under > -1 ? PULSE * Math.cos((TAU * (under + 0.03)) / far) * ease(0.3, 0.7, grade) : 0)
  return { high, grade }
}
