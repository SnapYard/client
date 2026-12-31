// Where a swimmer's hand is, stroke by stroke. All of it is told from the water: `x` out from the middle of the body, `y` up from the
// surface and `z` ahead of the shoulders, in meters, and the same for the elbow, which points along the pole.
import { BODY } from '../body.ts'
import { clamp, ease, mix } from '../figure/math.ts'

export interface Reach {
  x: number
  y: number
  z: number
  /** Which way the elbow points: out, up and ahead. */
  out: number
  up: number
  on: number
  /** The turn of the hand about the forearm: 0 for a palm that lies on the water when the arm is held out over it. */
  palm: number
}
export const reach = (): Reach => ({ x: 0, y: 0, z: 0, out: 0, up: 1, on: 0, palm: 0 })

const SHOULDER = BODY.shoulder[0],
  /** How far ahead of the shoulder a hand is when it takes hold of the water, and how far behind when it lets go. */
  FRONT = 0.43,
  REAR = -0.33,
  /** Taking hold and letting go, as shares of the pull. Between them the hand stands still in the water. */
  HOLD = 0.22,
  /** The hand goes on ahead under water for this share of a cycle after it goes in. */
  SLIDE = 0.1

/** How many cycles a second, both arms once each, at a speed in meters a second. */
export const rate = (speed: number) => 0.42 + 0.175 * Math.min(speed, 5)

/** From 0 to 1 with an even speed but for its first and last `HOLD`. */
function haul(s: number) {
  const r = HOLD,
    whole = 1 - r
  if (s < r) return (s * s) / (2 * r * whole)
  if (s > 1 - r) return 1 - (1 - s) ** 2 / (2 * r * whole)
  return (s - r / 2) / whole
}

/** The share of a cycle that the pull takes, for the hand to go back exactly as fast as the body goes ahead. A slow arm slips. */
export const pullFor = (speed: number) =>
  clamp(((FRONT - REAR) * rate(speed)) / ((1 - HOLD) * Math.max(speed, 0.1)), 0.24, 0.46)

/**
 * One hand at `u` of its cycle, from 0 to 1: in at 0, on ahead, then back under the body and forward again over the water.
 * `vigor` is 0 for an easy stroke and 1 for a fast one, and `pull` is the share of the cycle that the hand pulls.
 */
export function crawl(u: number, pull: number, vigor: number, r: Reach) {
  const under = Math.max(0.58, pull + SLIDE + 0.03),
    from = under - pull,
    // The way back over the water goes from where the pull ends to a little after the hand is in.
    way = (u < SLIDE ? u + 1 - under : u - under) / (1 + SLIDE - under),
    long = 0.02 * vigor
  if (u >= under || u < SLIDE) {
    const at = way * way * (3 - 2 * way),
      top = Math.sin(Math.PI * way),
      // The hand comes out by the hip, hangs from a high elbow and goes in ahead of the shoulder.
      lift = ease(0, 0.28, way) * ease(1.02, 0.72, way)
    r.x = SHOULDER + mix(0.05, -0.035, at) + 0.255 * top
    r.y = -0.09 + 0.18 * lift + (0.09 + 0.05 * vigor) * top * top
    r.z = mix(REAR, FRONT + long, at)
    r.out = 0.5
    r.up = 1
    r.on = -0.1
    r.palm = 0.3 * top
    return r
  }
  const s = clamp((u - from) / pull, 0, 1),
    deep = Math.sin(Math.PI * s),
    k = haul(s),
    hold = ease(0, 0.3, s) * ease(1, 0.72, s)
  r.x = SHOULDER + mix(-0.035, 0.05, k) - 0.13 * deep
  r.y = -0.09 - 0.31 * deep
  r.z = mix(FRONT + long, REAR, k)
  // High and out, with the forearm upright below it.
  r.out = mix(0.5, 1, hold)
  r.up = mix(1, 0.45, hold)
  r.on = mix(-0.1, 0.35, hold)
  r.palm = 1.35 * hold
  return r
}
/** One hand of somebody who stays in one place, at `t` of an angle: out and in again just under the surface, the palm leading. */
export function scull(t: number, r: Reach) {
  const swing = Math.sin(t),
    lead = Math.cos(t)
  r.x = SHOULDER + 0.2 + 0.16 * swing
  r.y = -0.045 + 0.03 * Math.cos(2 * t)
  r.z = 0.22 - 0.1 * swing
  r.out = 0.75
  r.up = -0.25
  r.on = -0.6
  r.palm = Math.PI + 0.5 * lead
  return r
}
/** One hand of somebody who wades: out on the water to the side, and forward against the leg on that side. */
export function wade(swing: number, r: Reach) {
  r.x = SHOULDER + 0.24
  r.y = 0.02 + 0.03 * Math.abs(swing)
  r.z = 0.1 + 0.13 * swing
  r.out = 1
  r.up = -0.2
  r.on = -0.5
  r.palm = 2.6
  return r
}
/** One hand thrown up by the water that somebody falls into. */
export function flung(r: Reach) {
  r.x = SHOULDER + 0.2
  r.y = 0.36
  r.z = 0.06
  r.out = 1
  r.up = -0.1
  r.on = -0.5
  r.palm = 2.6
  return r
}
/** Goes `k` of the way from one to another. */
export function blend(r: Reach, to: Reach, k: number) {
  for (const n of ['x', 'y', 'z', 'out', 'up', 'on', 'palm'] as const) r[n] += (to[n] - r[n]) * k
  return r
}
/** Every third stroke they turn their head for air, to the side of the arm that comes forward: so to either side in turn. The right is positive. */
export function breath(beat: number) {
  const n = Math.floor(beat * 2),
    into = beat * 2 - n
  if (n % 3) return 0
  return (n % 2 ? 1 : -1) * Math.sin(Math.PI * into) ** 2
}
