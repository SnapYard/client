// One foot of somebody on foot, in the space of the figure: where its boot is, how that is tipped, and where its leg hangs from.
import { Euler, Quaternion, Vector3 } from 'three'
import { BODY } from '../body.ts'
import type { Boot, Spot } from './boot.ts'
import { clamp, turned, wrap } from './math.ts'
import type { Stride } from './stride.ts'

export interface Foot {
  ankle: Vector3
  sole: Quaternion
  hip: Vector3
  at: Spot
  heading: number
  back: number
  roll: number
  lifted: number
}
export const foot = (): Foot => ({
  ankle: new Vector3(),
  sole: new Quaternion(),
  hip: new Vector3(),
  at: { x: 0, y: 0, z: 0 },
  heading: 0,
  back: 0,
  roll: 0,
  lifted: 0,
})
/** How far a boot rolls at a time, in radians. */
const ROLLS = 0.06,
  _e = new Euler(),
  _p = new Vector3()
export const turn = (out: Quaternion, yaw: number, pitch: number, roll: number) =>
  out.setFromEuler(_e.set(pitch, yaw, roll, 'YXZ'))

/** Tips a boot as far as its roll says and the ground lets it, about the edge of the sole that it stands on. */
export function tip(f: Foot, { slope, toe, heel, dips, rears }: Boot) {
  f.roll = clamp(f.roll, -dips, rears)
  const edge = f.roll < 0 ? -toe : heel
  turn(f.sole, f.heading, slope, 0)
  f.ankle.set(0, 0, edge).applyQuaternion(f.sole)
  f.ankle.add(_p.set(f.at.x, f.at.y, f.at.z))
  turn(f.sole, f.heading, slope + f.roll, 0)
  f.ankle.add(_p.set(0, BODY.ankle, -edge).applyQuaternion(f.sole))
}
/**
 * Rolls a boot on the ground over its toe (`way` -1) or onto its heel (1) as far as `to`, a little at a time and `most` times at most, for as
 * long as its leg is `short`. `rolled` lays the sole down again each time. Both are told the leg and `on`, so that nobody has to make a new
 * function for every boot in every frame.
 */
export function rollToReach<F extends { roll: number }, T>(
  f: F,
  on: T,
  way: 1 | -1,
  to: number,
  most: number,
  short: (f: F, on: T) => boolean,
  rolled: (f: F, on: T) => void,
) {
  for (let n = 0; n < most && (way < 0 ? f.roll > to : f.roll < to) && short(f, on); n++) {
    f.roll += way * ROLLS
    rolled(f, on)
  }
}
/** How far out from under its hip a boot is, for the leg on the side `s`. */
const outOf = (f: Foot, s: number, twist: number) => turned(f.ankle.x - f.hip.x, f.ankle.z - f.hip.z, -twist)[0] * s
/** Moves the hips and what hangs from them over the boots that carry. `on` is false for a figure that does not go by lanes now. */
export function shift(feet: readonly Foot[], hips: Vector3, { boots, lanes, twist }: Stride, on: boolean, dt: number) {
  lanes.over(
    feet.map((f, i) => (on && lanes.narrow && boots[i].down ? outOf(f, i ? 1 : -1, twist) : null)),
    dt,
  )
  if (!lanes.shift) return
  const [x, z] = turned(lanes.shift, 0, twist)
  for (const p of [hips, feet[0].hip, feet[1].hip]) {
    p.x += x
    p.z += z
  }
}
/** Keeps the boot of a leg in the lane under its hip, for a figure that is turned by `yaw`. One on the ground that has left it is let go of. */
export function keep(f: Foot, i: number, { boots, lanes, twist }: Stride, yaw: number, release: (i: number) => void) {
  const b = boots[i],
    s = i ? 1 : -1,
    out = () => outOf(f, s, twist),
    askew = wrap(f.heading - twist)
  if (b.down && lanes.strays(out(), askew)) release(i)
  if (b.down) return
  // First it turns, which moves the ankle over its toe, and then it goes over.
  const by = wrap(lanes.points(askew) - askew)
  if (by) {
    f.heading += by
    b.yaw += by
    tip(f, b)
  }
  const off = out(),
    [x, z] = turned((lanes.nearest(off) - off) * s, 0, twist)
  if (!x && !z) return
  f.at.x += x
  f.at.z += z
  const [wx, wz] = turned(x, z, yaw)
  b.x += wx
  b.z += wz
  tip(f, b)
}
