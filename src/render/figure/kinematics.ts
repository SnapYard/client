// How a figure gets along, from nothing but where it is in every moment: how fast, how steep, how far it turns, and how hard it sets off or
// brakes. The stride goes by all of this.
import type { Hips, Spot } from './boot.ts'
import { clamp, ease, mix, near, turned, wrap } from './math.ts'

/** The longest moment that is worked out in one go. */
const LONGEST = 1 / 50,
  /** Somebody who goes up without getting ahead is taken to go this fast. */
  RISES = 0.55

export class Kinematics {
  /** Where the figure was a moment ago. */
  protected readonly was: Spot & { yaw: number } = { x: 0, y: 0, z: 0, yaw: 0 }
  vx = 0
  vz = 0
  speed = 0
  /** Radians a second, to the left, and how hard the speed changes: ahead of 0 while setting off, and below while braking. */
  turn = 0
  push = 0
  /** How steep the way is: 0 on the level, 1 on stairs. Above 0 going up, and below going down. */
  steep = 0

  /** Stands here. */
  protected halt(h: Hips) {
    this.now(h)
    this.vx = this.vz = this.speed = this.turn = this.push = this.steep = 0
  }
  private now({ x, y, z, yaw }: Hips) {
    Object.assign(this.was, { x, y, z, yaw })
  }
  /** Whether nobody gets from where it was to here in this time: it has been put here. */
  protected jumps(h: Hips, dt: number) {
    return Math.hypot(h.x - this.was.x, h.z - this.was.z) > 0.4 + dt * 20 || Math.abs(h.y - this.was.y) > 1.2
  }
  /** Goes on to a place in moments that are short enough. */
  protected moments(h: Hips, dt: number, each: (h: Hips, dt: number) => void) {
    const n = Math.min(8, Math.ceil(dt / LONGEST - 1e-6)),
      from = { ...this.was },
      spin = wrap(h.yaw - from.yaw)
    for (let i = 1; i <= n; i++) {
      const k = i / n
      each(
        {
          x: mix(from.x, h.x, k),
          y: mix(from.y, h.y, k),
          z: mix(from.z, h.z, k),
          yaw: from.yaw + spin * k,
          robe: h.robe,
        },
        dt / n,
      )
    }
  }
  /** Goes on through the air, turning by `spin`. */
  protected flies(h: Hips, dt: number, spin: number) {
    const { was } = this
    if (dt > 0) {
      this.vx += ((h.x - was.x) / dt - this.vx) * near(34, dt)
      this.vz += ((h.z - was.z) / dt - this.vz) * near(34, dt)
      this.speed = Math.hypot(this.vx, this.vz)
      this.turn += (spin / dt - this.turn) * near(20, dt)
    }
    this.now(h)
  }
  /** Goes on on foot. `wish` is which way somebody means to go, and `wanted` how fast. Gives the speed. */
  protected goes(
    h: Hips,
    dt: number,
    spin: number,
    wish: { x: number; z: number } | null,
    wanted: number,
    rough: boolean,
  ) {
    const { was, speed: before } = this,
      // Every step of a stair is a jerk. The way over several of them is not.
      even = near(mix(34, 7, ease(0.12, 0.4, Math.abs(this.steep))), dt)
    this.vx += ((h.x - was.x) / dt - this.vx) * even
    this.vz += ((h.z - was.z) / dt - this.vz) * even
    const up = clamp((h.y - was.y) / dt / Math.max(1, 0.8 * before), -4, 4)
    this.steep = clamp(this.steep + (up - this.steep) * near(9, dt), -1, 1)
    this.turn += (spin / dt - this.turn) * near(20, dt)
    this.now(h)
    // Against the short vertical face of a full brick the hips may already be rising before there is
    // enough horizontal speed to start the walk. Take the first step in the direction of travel.
    if (up > 0.12 && (wish || (rough && up > 0.5)) && Math.hypot(this.vx, this.vz) < RISES) {
      // Up a tall rock the body may be stopped by its face altogether. Then the way is where it looks.
      const [x, z] = wish ? [wish.x / wanted, wish.z / wanted] : turned(0, -1, h.yaw)
      this.vx = x * RISES
      this.vz = z * RISES
    }
    this.speed = Math.hypot(this.vx, this.vz)
    this.push += (clamp((this.speed - before) / dt / 34, -1, 1) - this.push) * near(13, dt)
    return this.speed
  }
}
