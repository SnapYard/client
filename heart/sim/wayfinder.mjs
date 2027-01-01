// A short-lived map of reachable ground. No Green Isle coordinates or
// authored routes. The neural pilot still handles passing obstacles. Search
// is only for the longer detours it can't see from one pose.
import { clamp, xyz } from './parts.mjs'
import { rotation } from './math.mjs'

const flat = rotation()
export const gap = (a, b) => Math.hypot(a.x - b.x, a.z - b.z)
export const bearing = (a, b) => Math.atan2(a.x - b.x, a.z - b.z)
export const together = 0x0002fffd
const directions = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
  [1, 1],
  [-1, 1],
  [1, -1],
  [-1, -1],
]
const id = (i, j) => i * 512 + j
const push = (h, v) => {
  let n = h.length
  while (n > 0) {
    const k = (n - 1) >> 1
    if (h[k].score <= v.score) break
    h[n] = h[k]
    n = k
  }
  h[n] = v
}
const pop = h => {
  const root = h[0],
    v = h.pop()
  if (!h.length) return root
  let i = 0
  while (i * 2 + 1 < h.length) {
    let a = i * 2 + 1
    if (a + 1 < h.length && h[a + 1].score < h[a].score) a++
    if (v.score <= h[a].score) break
    h[i] = h[a]
    i = a
  }
  h[i] = v
  return root
}

export class Trail {
  constructor(home) {
    this.home = home
    const {
      r,
      self: { a, design },
    } = home
    // Measure around the actual pivot. A long snout or an off-center
    // Heart sweeps a larger circle than a centered scout when turning.
    const extent = k => a.u * Math.max(...design.cells.map(b => Math.abs(b[k]) + 0.48))
    this.radius = Math.max(extent('x'), Math.min(extent('z'), a.width * 0.74)) + 0.035
    this.grid = clamp(this.radius * 0.82, 0.325, 0.53)
    this.top = a.height + 0.03
    // How high a step the body clears at a walk. Anything up to `step` above that takes a hop: the ground itself goes up and down
    // in steps of 0.14, and a body that could not get up those would be shut in by them.
    this.stride = a.stance + a.low - a.u * 0.21
    this.step = Math.min(0.29, Math.max(0.15, this.top * 0.62))
    this.drop = clamp(a.stance * 0.84, this.step, 0.58)
    this.flags = r.QueryFilterFlags.EXCLUDE_SENSORS
    this.body = new r.Cylinder((this.top - this.step) / 2, this.radius)
    this.near = new r.Cylinder(this.body.halfHeight, this.radius * 0.82)
    this.lookout = new r.Ball(5 + this.radius)
    this.queries = 0
    this.plans = 0
    this.expanded = 0
    this.reset()
  }
  reset() {
    this.path = []
    this.search = null
    this.state = 'clear'
    this.pause = 0
    this.target = null
    this.still = 0
    this.marker = null
  }
  // Look to both sides before crossing. Rays in front cannot see a cart
  // about to enter the lane. Sweep in relative time, with its real shape.
  crossing(p, yaw, speed, bold) {
    const h = this.home
    const x = -Math.sin(yaw),
      z = -Math.cos(yaw)
    const stride = xyz(x * speed, 0, z * speed)
    const horizon = 0.64 - 0.14 * bold
    const flags = h.r.QueryFilterFlags.EXCLUDE_FIXED | h.r.QueryFilterFlags.EXCLUDE_SENSORS
    let wait = false,
      checks = 0
    h.world.intersectionsWithShape(
      p,
      flat,
      this.lookout,
      c => {
        const b = c.parent()
        if (!b || b.isSleeping() || b === h.life.fetch.body) return true
        const v = b.linvel()
        // Only yield for objects moving across the path. A rolling wheel
        // ahead or a moving floor is handled by ordinary steering.
        if (Math.abs(v.x * z - v.z * x) < 0.8) return true
        const t = c.castShape(v, this.body, p, flat, stride, 0.06, horizon, false)
        if (t) {
          const atRest = c.castShape(v, this.body, p, flat, xyz(0, 0, 0), 0.01, horizon, false)
          if (!atRest) {
            wait = true
            return false
          }
        }
        return ++checks < 28
      },
      flags,
      together,
      h.player,
      h.self.rb,
      h.obstacle,
    )
    return wait
  }
  ground(p) {
    const { a } = this.home.self
    const y = this.home.floor(p, 0.11, a.stance + 0.67)
    return xyz(p.x, Number.isFinite(y) ? y : p.y - a.stance, p.z)
  }
  // The height of a step right in front that is too high to walk up, or 0.
  ledge(p, yaw, speed) {
    const from = this.ground(p),
      r = this.radius,
      s = -Math.sin(yaw),
      c = -Math.cos(yaw)
    let rise = 0
    // Across the whole width: a corner that only a shoulder meets stops the body as well.
    for (const side of [0, r - 0.04, 0.04 - r])
      for (const on of [r * 0.45, r, r + 0.08 + 0.1 * speed, r + 0.16 + 0.1 * speed]) {
        const q = xyz(p.x + s * on - c * side, from.y, p.z + c * on + s * side)
        rise = Math.max(rise, this.home.floor(q, this.step + 0.007, this.step) - from.y)
      }
    return rise > this.stride - 0.04 && rise > 0.03 ? rise : 0
  }
  check(from, to, shape = this.body) {
    // Sweep between two treads to reject thin walls, including diagonal
    // shortcuts. Start at the higher floor so small steps stay traversable.
    this.queries++
    const { world, player, self } = this.home
    const c = xyz(from.x, Math.max(from.y, to.y) + (this.step + this.top) * 0.5, from.z)
    const v = xyz(to.x - from.x, 0, to.z - from.z)
    return !world.castShape(c, flat, v, shape, 0, 1, false, this.flags, together, player, self.rb, this.home.obstacle)
  }
  sample(from, x, z) {
    this.queries++
    const q = xyz(x, from.y, z)
    q.y = this.home.floor(q, this.step + 0.007, this.step + this.drop + 0.015)
    if (!Number.isFinite(q.y) || q.y < this.home.water - 0.03 || q.y - from.y > this.step + 0.003) return null
    return q
  }
  line(from, to, shape = this.body) {
    const n = Math.max(1, Math.ceil(gap(from, to) / this.grid))
    // A single long sweep rejects most blocked rays. Follow the contour
    // in smaller pieces wherever the ground goes up or down.
    let floor = from,
      last = from
    for (let i = 1; i <= n; i++) {
      const q = this.sample(floor, from.x + ((to.x - from.x) * i) / n, from.z + ((to.z - from.z) * i) / n)
      if (!q) return false
      if (Math.abs(q.y - last.y) > 0.04 || i === n) {
        if (!this.check(last, q, shape)) return false
        last = q
      }
      floor = q
    }
    return true
  }
  start(p, goal, preference) {
    this.target = xyz(goal.x, goal.y, goal.z)
    this.plans++
    this.path = []
    const origin = { ...p, i: 0, j: 0, score: 0, cost: 0 }
    this.search = { origin, preference, heap: [origin], best: new Map([[0, 0]]), map: new Map(), count: 0 }
    this.state = 'searching'
  }
  // A little work per physics slice, with a hard ceiling even for a sealed
  // box. Ground and clearance belong to this search alone, never a save.
  advance(budget = 9) {
    const job = this.search
    if (!job) return
    const { origin: o, heap, map, best } = job
    const g = this.grid,
      dest = this.target,
      { world, player, self } = this.home
    while (budget-- > 0) {
      const n = pop(heap)
      if (!n || job.count++ >= 1140) {
        this.search = null
        this.pause = 13
        this.state = 'blocked'
        return
      }
      if (n.cost !== best.get(id(n.i, n.j))) continue
      this.expanded++
      if (gap(n, dest) < g * 1.58 && this.line(n, dest, this.near)) {
        const path = []
        for (let q = n; q !== o; q = q.prev) path.push(xyz(q.x, q.y, q.z))
        this.path = path.reverse()
        this.path.push(dest)
        this.search = null
        this.state = 'detour'
        return
      }
      for (let k = 0; k < 8; k++) {
        const [dx, dz] = directions[k],
          i = n.i + dx,
          j = n.j + dz,
          key = id(i, j)
        if (Math.abs(i) > 66 || Math.abs(j) > 66) continue
        // An equally short detour on either side is a choice, not a
        // compass tie to always break east. At the first few samples favor
        // the turn picked by the eye. A clear exit always takes precedence.
        const bias =
          job.preference != null && n.cost < 3
            ? (1 - Math.cos(job.preference - Math.atan2(-dx, -dz))) * 0.39 * (1 - n.cost / 3)
            : 0
        const cost = n.cost + (k < 4 ? 1 : Math.SQRT2) + (n.prev && n.dir !== k ? 0.13 : 0) + bias
        if (best.get(key) <= cost) continue
        let v = map.get(key)
        if (v === undefined) {
          v = this.sample(n, o.x + i * g, o.z + j * g)
          if (v) {
            this.queries++
            const c = xyz(v.x, v.y + (this.step + this.top) * 0.5, v.z)
            if (
              world.intersectionWithShape(c, flat, this.body, this.flags, together, player, self.rb, this.home.obstacle)
            )
              v = null
          }
          map.set(key, v)
        }
        if (!v || v.y - n.y > this.step + 0.004 || n.y - v.y > this.drop + 0.004) continue
        // Every first stride must pass the same sweep we use to start
        // walking. Two safe endpoints can still straddle the tiny sliver
        // of a rotated corner. Replanning that same step never moves us.
        if ((n === o || k >= 4 || Math.abs(v.y - n.y) > 0.035) && !this.check(n, v)) continue
        best.set(key, cost)
        push(heap, { ...v, i, j, prev: n, cost, dir: k, score: cost + (gap(v, dest) * 1.22) / g })
      }
    }
  }
  // Return the farthest safe visible bend. Re-test it as a player builds,
  // so a door closing midway through a run invalidates the old plan.
  toward(p, goal, moving = false, preference) {
    if (this.target && gap(this.target, goal) > (moving ? 1.55 : 0.64)) this.reset()
    const floor = this.ground(p)
    if (this.line(floor, goal)) {
      this.reset()
      return goal
    }
    if (this.search) return null
    if (this.pause > 0) {
      this.pause--
      return null
    }
    if (this.path.length) {
      if (!this.marker || gap(p, this.marker) > 0.13) {
        this.marker = { ...p }
        this.still = 0
      } else this.still++
      if (this.still < 13) {
        for (let i = Math.min(10, this.path.length - 1); i >= 0; i--) {
          const q = this.path[i]
          if (gap(p, q) < this.grid * 0.38 || !this.line(floor, q)) continue
          if (i) this.path.splice(0, i)
          return q
        }
      }
    }
    this.marker = null
    this.start(floor, goal, preference)
    return null
  }
}
