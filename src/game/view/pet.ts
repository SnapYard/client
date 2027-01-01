import { Vector3, MathUtils } from 'three'
import type { Game } from '../game.ts'

const difference = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b))
const { clamp } = MathUtils
const across = new Vector3()

/** Ease away from the shoulder without changing where WASD points.
 * Include the wheel in a three-quarter view, then let the turn back to
 * the owner bring the face into shot. Orbit remains live throughout. */
export class PetView {
  private weight = 0
  private lead = 0
  private margin = 0
  private yaw = 0
  private pitch = 0
  private lastScale = 0
  private readonly subject = new Vector3()
  private side = 0
  private far = 0
  private wasHome = false
  private craning = 0
  private entry?: number
  private delay = 0
  private aim = 0
  private readonly test = new Vector3()
  private readonly dir = new Vector3()

  /** The next view may be across the ocean. Never pan back through the previous world. */
  rest() {
    this.weight = this.margin = this.craning = this.delay = 0
    this.entry = undefined
    this.wasHome = false
  }

  // Check the route of the camera, too. A doorway is often less than
  // half a meter from the face we want to see. Favor the previous side.
  private clear(g: Needs, angle: number, pitch: number, home: boolean) {
    const room = g.view.room,
      dist = this.far
    let best = angle,
      worth = -Infinity
    for (const swing of [0, 0.26, -0.26, 0.55, -0.55, 1, -1, 1.42, -1.42, 1.96, -1.96, 2.84]) {
      const a = angle + swing
      const back = this.dir.set(Math.sin(a) * Math.cos(pitch), -Math.sin(pitch), Math.cos(a) * Math.cos(pitch))
      const reach = room.clear(this.subject, back, dist, 0.056) ?? dist
      const near = room.clear(this.test, back, dist * 0.92, 0.028) ?? dist
      const roominess = Math.min(reach, near)
      const score = roominess / dist - Math.abs(swing) * 0.109 - Math.abs(difference(a, this.aim)) * 0.053
      if (score > worth) {
        worth = score
        best = a
      }
      if (!swing && roominess > dist * 0.92 && (home || Math.abs(difference(a, this.aim)) < 0.2)) break
    }
    return best
  }
  private obstructed(g: Needs, x: number, y: number, z: number) {
    const d = this.dir.set(x, y, z).sub(this.test).length()
    return d > 0.5 && g.view.room.clear(this.test, this.dir.normalize(), d - 0.29, 0.019) !== null
  }
  get on() {
    return this.weight > 0.18
  }
  update(g: Needs, dt: number) {
    const traveler = g.sanctuary?.traveler
    const pip = traveler?.focus
    const margin = pip ? traveler?.sidebar || 0 : 0
    this.margin += (margin - this.margin) * (1 - Math.exp(-dt * 7))
    const entering = this.weight < 0.02
    this.weight += ((pip ? 1 : 0) - this.weight) * (1 - Math.exp(-dt * (pip ? 5.3 : 7)))
    if (this.weight < 0.0005) {
      this.weight = 0
      return
    }
    if (!pip) return
    const { p, scale, wheel, home, returning } = pip
    const owner = g.sim.character.pos
    const restart = entering || this.subject.distanceTo(p) > 10 || this.lastScale !== scale
    const dir = difference(Math.atan2(owner.x - p.x, owner.z - p.z), g.yaw)
    if (restart || (this.wasHome && !home)) this.side = dir > 0 ? -1 : 1
    this.wasHome = home
    this.entry = pip.sleeping ? pip.door : undefined
    const t = restart ? 1 : 1 - Math.exp(-dt * 6.5)
    const side = home
      ? difference(pip.door ?? dir + g.yaw, g.yaw)
      : pip.cuddle
        ? clamp(dir + this.side * (scale < 0.29 ? 1.42 : 1.14), -2.42, 2.42)
        : this.side * (wheel || returning ? 0.84 : margin ? 0.27 : 0.59)
    // A gentle pitch bias keeps the ground in view, retaining manual orbit.
    // A throw over a wall must not pull the focal point into the brick.
    // Rise to show the detour, then ease down once the path opens again.
    this.test.copy(p)
    this.test.y += scale * 0.1
    if (restart) this.craning = 0
    this.craning = Math.max(0, this.craning - dt)
    // At pickup the wheel is attached to the jaw. The far end of the
    // route is now the builder. Hold the wide shot through the last turn.
    if (wheel || returning) {
      if (wheel && this.obstructed(g, wheel.x, wheel.y, wheel.z)) this.craning = 2.08
      if (this.obstructed(g, owner.x, owner.y + 0.6, owner.z)) this.craning = Math.max(this.craning, 0.98)
    } else if (pip.cuddle || home) this.craning = 0
    // Keep a full turn in frame on broad wings. For a den we need
    // the closer look through the door even with a large body.
    const width = home ? 0 : Math.min(11, pip.extent * (0.95 + 1.25 / Math.min(2, g.stage.camera.aspect)))
    const room = clamp(1.35 + scale * (home ? 2.22 : 2.44), 1.65, 6.6)
    const down = clamp((width - room) * 0.066, 0, 0.155)
    const up = home
      ? -0.097
      : clamp((this.craning ? -0.75 : wheel || returning ? -0.31 : -0.174 - down) + g.pitch * 0.39, -1.12, 0.12)
    this.pitch += (up - g.pitch - this.pitch) * (restart ? 1 : 1 - Math.exp(-dt * 4.2))
    this.lastScale = scale
    let { x, z } = p
    let y = p.y + scale * 0.17,
      extra = 0
    if (pip.cuddle) {
      x += (owner.x - x) * 0.39
      z += (owner.z - z) * 0.39
      y += (owner.y + 0.92 - y) * 0.48
      extra = Math.max(0.39, 1.18 - scale * 1.42, Math.hypot(p.x - owner.x, p.z - owner.z) * 0.92 - 0.92)
    }
    if (wheel) {
      const dx = wheel.x - p.x,
        dz = wheel.z - p.z
      const length = Math.hypot(dx, dz)
      const share = this.craning ? 0 : Math.min(0.38, 2.04 / Math.max(length, 0.01))
      x += dx * share
      z += dz * share
      y += Math.max(0, wheel.y - p.y) * share
      extra = Math.min(3.1, length * 0.48)
    }
    if (this.craning) {
      extra = Math.max(extra, 2.78)
      y += Math.min(0.46, scale * 0.73)
    }
    // When both friends are nearby leave room for the builder, too.
    // Keep Pip as the focus for long shots and for the smallest bodies.
    if (margin && !home) {
      const distance = Math.hypot(p.x - owner.x, p.z - owner.z)
      if (!wheel && !pip.cuddle && scale > 0.34 && distance < 2.9) {
        const share = 0.41 * clamp((2.9 - distance) / 0.95, 0, 1)
        x += (owner.x - p.x) * share
        z += (owner.z - p.z) * share
        y += (owner.y + 0.94 - y) * share
      }
      extra += margin * (1.6 + scale * 1.36)
    }
    this.lead += (extra - this.lead) * t
    this.far = (Math.max(width, room) + this.lead) * g.zoom
    const near = this.subject
    const ease = restart ? 1 : 1 - Math.exp(-dt * 18)
    near.x += (x - near.x) * ease
    near.z += (z - near.z) * ease
    near.y += (y - near.y) * (restart ? 1 : 1 - Math.exp(-dt * 6))
    // Also constrain the intermediate positions of the damped pan.
    const ray = this.dir.copy(near).sub(this.test)
    const span = ray.length()
    if (span > 0.075) {
      const stop = g.view.room.clear(this.test, ray.normalize(), span, 0.033)
      if (stop !== null) near.copy(this.test).addScaledVector(ray, Math.max(0, stop - 0.07))
    }
    this.delay -= dt
    if (restart) this.aim = side + g.yaw
    if (restart || this.delay <= 0) {
      this.delay = 0.105
      this.aim = this.clear(g, g.yaw + side, up, home)
    }
    const turn = difference(this.aim - g.yaw, this.yaw)
    this.yaw += restart ? turn : clamp(turn * (1 - Math.exp(-dt * 6.5)), -dt * 2.62, dt * 2.62)
  }
  /** Frame the subject in the unobstructed region of the screen. The
   * world's aim and collision queries keep the original orbit directions. */
  compose(camera: Needs['stage']['camera']) {
    if (this.margin < 0.0005) return
    const span = Math.tan(MathUtils.degToRad(camera.fov / 2)) * camera.aspect
    camera.rotateY(-Math.atan(this.margin * span * 0.97))
  }
  pan(yaw: number) {
    return yaw + this.weight * this.yaw
  }
  tilt(pitch: number) {
    return pitch + this.weight * this.pitch
  }
  frame(focus: Vector3, want: number) {
    if (!this.weight) return want
    // Interpolate through the open side of the den. Going straight to
    // the builder cuts through a side wall as the camera pulls out.
    const t = this.weight
    if (this.entry !== undefined && t < 0.999) {
      const arc = Math.min(2.92, this.subject.distanceTo(focus) * 0.56) * 4 * t * (1 - t)
      focus.lerp(this.subject, t)
      focus.x += Math.sin(this.entry) * arc
      focus.z += Math.cos(this.entry) * arc
    } else focus.lerp(this.subject, t)
    return want + (this.far - want) * this.weight
  }
  /** In narrow frames the builder's back can entirely cover a little
   * scout dropping the toy at their feet. Look through them only then. */
  behind(g: Needs) {
    if (this.weight < 0.45 || g.sanctuary?.traveler.focus?.cuddle) return false
    const { eye } = g
    const ray = across.copy(this.subject).sub(eye)
    const { x, y, z } = g.figure.root.position
    const t = ((x - eye.x) * ray.x + (z - eye.z) * ray.z) / (ray.x * ray.x + ray.z * ray.z + 0.001)
    if (t < -0.16 || t > 0.98 || eye.y + ray.y * t > y + 2.16) return false
    return Math.hypot(x - eye.x - t * ray.x, z - eye.z - t * ray.z) < 0.63 || Math.hypot(x - eye.x, z - eye.z) < 0.59
  }
}

type Needs = Readonly<Pick<Game, 'eye' | 'figure' | 'pitch' | 'sanctuary' | 'sim' | 'stage' | 'view' | 'yaw' | 'zoom'>>
