// A den is negative space in a real build. Nobody needs a doghouse part.
// Test the roof, walls, access and clearance again when a nap begins.
import { rotation } from './math.mjs'
import { xyz, clamp } from './parts.mjs'
import { together, gap } from './wayfinder.mjs'

export class Shelter {
  constructor(h) {
    this.h = h
    this.ray = new h.r.Ray(xyz(0, 0, 0), xyz(0, 1, 0))
    const a = h.self.a
    this.radius = h.route.radius
    this.clearance = a.height + 0.06
    // How high a roof and how far off a wall may be and still belong to the den.
    this.reach = { up: this.clearance + 1.62, out: 1.85 + this.radius }
    this.route = h.route
    this.shape = new h.r.Cylinder((this.clearance - 0.08) * 0.5, this.radius)
    this.site = null
    this.probe = 0
    this.walls = new Float64Array(8)
  }
  // `slack` is how much further off a wall may be than for choosing a bed.
  read(p, slack = 0) {
    const { h, ray, radius: r, clearance: t, reach } = this
    const cast = (x, y, z, d) => {
      Object.assign(ray.dir, { x, y, z })
      const hit = h.world.castRayAndGetNormal(
        ray,
        d,
        true,
        h.r.QueryFilterFlags.EXCLUDE_SENSORS,
        together,
        h.player,
        h.self.rb,
        h.shelterPart,
      )
      return hit
    }
    const here = xyz(p.x, h.floor(p, 0.33, 0.81), p.z)
    if (!Number.isFinite(here.y) || here.y <= h.water) return null
    Object.assign(ray.origin, here)
    ray.origin.y += 0.11
    const ceiling = cast(0, 1, 0, reach.up)
    if (!ceiling || ceiling.timeOfImpact + 0.11 < t) return null
    // A single aerial beam, the ground and a tree canopy do not count.
    let coverage = 0,
      blocked = 0,
      margin = 4
    const walls = this.walls
    walls.fill(NaN)
    const span = clamp(r * 0.76, 0.18, 1.28)
    for (let k = 0; k < 8; k++) {
      const a = (Math.PI * k) / 4,
        x = Math.sin(a),
        z = Math.cos(a)
      Object.assign(ray.origin, here)
      ray.origin.y += t * 0.49
      const hit = cast(x, 0, z, reach.out + slack)
      if (hit) {
        blocked |= 1 << k
        if (hit.timeOfImpact < r - 0.01) return null
        margin = Math.min(margin, hit.timeOfImpact)
        // A single broad panel can intercept three rays. Only credit a
        // side when the surface actually faces back along that bearing.
        const n = hit.normal
        if (-n.x * x - n.z * z > 0.76) walls[k] = Math.atan2(n.x, n.z)
      }
      if (k % 2 === 0) {
        ray.origin.x += span * x
        ray.origin.z += span * z
        if (cast(0, 1, 0, reach.up)) coverage++
      }
    }
    if (blocked === 255 || coverage < 3) return null
    const center = xyz(here.x, here.y + (t + 0.08) / 2, here.z)
    if (
      h.world.intersectionWithShape(
        center,
        rotation(),
        this.shape,
        h.r.QueryFilterFlags.EXCLUDE_SENSORS,
        together,
        h.player,
        h.self.rb,
      )
    )
      return null
    // The two side walls and the back must frame one traversable exit.
    // Try the actual surface normal so a rotated house still works. Use
    // the same full-body sweep and floor checks as a walking companion.
    for (let k = 0; k < 8; k++) {
      if (blocked & (1 << k)) continue
      const door = walls[(k + 4) % 8]
      if (!Number.isFinite(door + walls[(k + 2) % 8] + walls[(k + 6) % 8])) continue
      // A tiny body against one end of a closed room can see beyond
      // its short wall probes. Follow the opening all the way past the
      // eaves instead of accepting a free spot still inside the same box.
      const dx = Math.sin(door),
        dz = Math.cos(door)
      let exit
      for (let d = r + 0.4; d <= 4.6; d += 0.35) {
        Object.assign(ray.origin, { x: here.x + dx * d, y: here.y + 0.11, z: here.z + dz * d })
        if (cast(0, 1, 0, reach.up)) continue
        exit = xyz(here.x + dx * (d + r * 0.5), here.y, here.z + dz * (d + r * 0.5))
        break
      }
      if (!exit || !this.route.line(here, exit)) continue
      here.exit = exit
      here.door = door
      here.margin = margin
      return here
    }
    return null
  }
  // The same search for a body so small that any real den is large enough.
  // It looks as far for a roof and walls as the one that did not fit.
  smaller() {
    const { h } = this,
      radius = Math.min(this.radius, 0.22),
      clearance = Math.min(this.clearance, 0.5)
    const top = clearance - 0.03,
      body = new h.r.Cylinder((top - h.route.step) / 2, radius)
    const route = Object.assign(Object.create(h.route), { radius, top, body })
    const shape = new h.r.Cylinder((clearance - 0.08) * 0.5, radius)
    return Object.assign(Object.create(this), { radius, clearance, shape, route })
  }
  // Why there is no bed for this body where `look` has just found none.
  issue(look) {
    const { name } = this.h.identity
    return look(this.smaller()) ? name + ' needs a larger home.' : name + ' needs a roof, three walls and a doorway.'
  }
  // Search the player's line of sight first. A child can stand outside
  // and just face the doorway. Repeated automatic checks are staggered.
  find(p, yaw, quick = false) {
    const r = this.radius,
      s = Math.max(r * 0.52, 0.32)
    let best,
      merit = -Infinity
    const rows = quick ? 1 : 16
    const sides = quick
      ? [0]
      : Array.from({ length: 2 * Math.ceil(5.8 / s) + 1 }, (_, j) => (j % 2 ? -1 : 1) * Math.ceil(j * 0.5) * s)
    for (let i = 0; i < rows; i++) {
      const seq = quick ? this.probe++ : 0
      const d = quick ? 1.14 + 0.81 * (seq % 8) : i * 0.465
      const ang = quick ? yaw + [0, 0.58, -0.58, 1.09, -1.09][Math.floor(seq / 8) % 5] : yaw
      for (const side of sides) {
        if (Math.abs(side) > Math.max(0.85, d * 1.23) || Math.hypot(side, d) > 7.8) continue
        const near = xyz(
          p.x - d * Math.sin(ang) + side * Math.cos(ang),
          p.y,
          p.z - d * Math.cos(ang) - side * Math.sin(ang),
        )
        const candidate = this.read(near)
        if (!candidate) continue
        const score = (candidate.margin || 0) - Math.abs(side) * 0.12 - Math.abs(d - 2.73) * 0.07
        if (score > merit) {
          best = candidate
          merit = score
        }
      }
    }
    return best || null
  }
  check(p) {
    return this.site && gap(p, this.site) < 17 ? this.read(this.site) : null
  }
}
