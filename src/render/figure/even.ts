// Evens out how a figure gets along. On stairs its place stops at every edge and jumps ahead over it, and somebody far away comes along
// in jumps when the line is poor. Nobody's hips move like that. They keep going, and are never far from where the figure is said to be.

/** How far the hips are ever drawn from the place of the figure. */
export const NEAR = 0.13
/** How fast the hips catch up with it on stairs. */
const SOFT = 9,
  /** A figure picks up no more speed than this in a moment, by the rate and the most that its own legs give it. */
  FASTEST = 15.5,
  QUICK = 14

export class Even {
  /** From the place of the figure to where its hips are. */
  x = 0
  z = 0
  private vx = 0
  private vz = 0
  /** How fast the figure has gone lately. */
  private mx = 0
  private mz = 0
  private px = 0
  private pz = 0
  private known = false
  /** From 0 to 1: how much there is to even out. */
  private rough = 0
  /** Whether it goes on by itself like anybody on legs. */
  get calm() {
    return this.rough < 0.05
  }
  forget() {
    this.known = false
    this.x = this.z = this.rough = 0
  }
  /** Goes on to a place. `steps` says from 0 to 1 whether it is on stairs. If it is `sure`, only a stair ever holds it up without a reason. */
  move(x: number, z: number, dt: number, steps: number, sure: boolean) {
    if (dt <= 0) return
    const dx = x - this.px,
      dz = z - this.pz,
      far = Math.hypot(dx, dz)
    this.px = x
    this.pz = z
    if (!this.known || far > 0.4 + dt * 20) {
      this.forget()
      this.known = true
      this.vx = this.vz = this.mx = this.mz = 0
      return
    }
    const wx = dx / dt,
      wz = dz / dt,
      odd = !sure && Math.hypot(wx - this.vx, wz - this.vz) > FASTEST * (1 - Math.exp(-QUICK * dt)) + 0.4
    this.rough = Math.max(odd ? 1 : this.rough * Math.exp(-2.5 * dt), 0)
    const soft = Math.max(steps, this.rough > 0.05 ? this.rough : 0)
    if (!soft) {
      this.x = this.z = 0
      this.vx = this.mx = wx
      this.vz = this.mz = wz
      return
    }
    // Follows with the same speed, so that it lags behind nobody who goes on evenly, and like a spring that never swings.
    const rate = SOFT / Math.max(0.12, soft),
      e = Math.exp(-rate * dt),
      even = 1 - Math.exp(-SOFT * dt)
    this.mx += (wx - this.mx) * even
    this.mz += (wz - this.mz) * even
    const cx = this.vx - this.mx + rate * this.x,
      cz = this.vz - this.mz + rate * this.z,
      ox = (this.x + cx * dt) * e + this.mx * dt - dx,
      oz = (this.z + cz * dt) * e + this.mz * dt - dz
    this.vx = this.mx + (this.vx - this.mx - rate * cx * dt) * e
    this.vz = this.mz + (this.vz - this.mz - rate * cz * dt) * e
    const off = Math.hypot(ox, oz),
      k = off > NEAR ? NEAR / off : 1
    this.x = ox * k
    this.z = oz * k
  }
}
