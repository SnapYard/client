// Motor layer. Players teach priorities. This policy only picks a clear
// bearing for the body in front of it. Neither the weights nor the local
// planner see stage numbers, switch coordinates or a map solution.
import { sector, readFan, distanceTo, activations, infer } from './rays.mjs'
import { weights } from './steering-weights.mjs'
import { len, clamp, spar, wrap } from './parts.mjs'
import { dir } from './math.mjs'
import { sidelong } from './fit.mjs'

const gap = (p, q) => len(q.x - p.x, q.z - p.z)
const inside = (p, b) => Math.abs(p.x - b.x) < b.u && Math.abs(p.z - b.z) < b.v
const heading = (p, q) => Math.atan2(p.x - q.x, p.z - q.z)
const sight = (p, q, boxes) => {
  const x = q.x - p.x,
    z = q.z - p.z
  return !boxes.some(b => distanceTo(b, p.x, p.z, x, z, 1) < 0.9999)
}
const floorTypes = new Set(['paving', 'step', 'meadow', 'outpost', 'drawbridge'])
const footprints = new WeakMap()
export function clearance(pet, load = 0) {
  let size = footprints.get(pet)
  if (!size) {
    let radius = 0,
      span = 0
    for (const b of pet.design.cells) {
      const s = b.kind === 'wing' ? spar(b) : { ...b, rx: 0.5, rz: 0.5 }
      const width = Math.abs(s.x) + s.rx,
        length = Math.abs(s.z) + s.rz
      radius = Math.max(radius, Math.hypot(width, length))
      span = Math.max(span, width)
    }
    const u = pet.a.u
    size = { radius: radius * u, span: span * u }
    footprints.set(pet, size)
  }
  // A long tail can turn in a corridor, but needs space on the outside
  // of the turn. A wing's full leading spar still has to fit in the gap.
  const margin = 0.035 + pet.a.u * 0.16
  return Math.max(load * 1.08, Math.min(size.radius, size.span * 1.22)) + margin
}

// Fixed scenery shares the Rapier colliders. Also notice unlabelled objects
// dropped in a test world, without duplicating every limb on every frame.
function scenery(w) {
  const count = w.world.colliders.len()
  if (!w.scans || w.scans.world !== w.world || w.scans.count !== count) {
    const blocks = w.course.boxes.filter(b => !floorTypes.has(b.type))
    w.world.forEachCollider(c => {
      const body = c.parent()
      if (body && (body.handle === w.course.base.handle || !body.isFixed())) return
      if (c.isSensor() || c.shapeType() !== w.R.ShapeType.Cuboid) return
      const e = c.halfExtents(),
        p = c.translation(),
        q = c.rotation()
      const sx = Math.abs(1 - 2 * (q.z * q.z + q.y * q.y)),
        sz = Math.abs(2 * (q.x * q.z + q.y * q.w))
      blocks.push({
        x: p.x,
        y: p.y,
        z: p.z,
        w: 2 * (e.x * sx + e.z * sz),
        d: 2 * (e.z * sx + e.x * sz),
        h: e.y * 2,
      })
    })
    w.scans = { count, world: w.world, blocks }
  }
  return w.scans.blocks
}
function obstacles(w, m, p, goal, margin, altitude) {
  const a = m.pet.a,
    floor = p.y - a.stance
  const low = floor + Math.min(0.21, a.u * 0.6),
    high = floor + a.height + 0.025
  const reach = Math.min(28, gap(p, goal) + 6 + margin * 2)
  const boxes = []
  function add(b, dy = 0) {
    // Fly toward a landing surface from above. Steering around its supporting
    // pedestal would hold a weak flyer in an accidental climbing pattern.
    if (altitude != null && altitude - a.stance >= b.y + dy + b.h * 0.5 - 0.014) return
    if (b.y + dy + b.h * 0.5 < low || b.y + dy - b.h * 0.5 > high) return
    const u = b.w * 0.5 + margin,
      v = b.d * 0.5 + margin
    if (Math.abs(b.x - p.x) > reach + u || Math.abs(b.z - p.z) > reach + v) return
    boxes.push({ x: b.x, z: b.z, u, v, vx: b.vx || 0, vz: b.vz || 0, rail: b.rail, sweep: b.sweep })
  }
  for (const b of scenery(w)) add(b)
  for (const part of w.course.moving || []) add(part.b, part.rb.translation().y - part.b.y)
  for (const b of w.course.visitors || []) {
    add(b)
    if (b.rail)
      add({
        ...b,
        x: b.rail.center,
        w: b.w + 2 * b.rail.span + 0.21,
        d: b.d + 0.21,
        vx: 0,
        vz: 0,
        rail: null,
        sweep: true,
      })
  }
  return boxes
}

// A turn policy can get trapped in a U. Only when progress stalls, connect
// the visible corners of locally observed shapes. The shortest visible escape
// is another *goal*, never a position change or a collision exception.
export function escapeRoute(p, goal, boxes, pad = 0.09) {
  const walls = boxes.filter(b => !b.vx && !b.vz)
  if (walls.some(b => inside(goal, b))) return null
  if (sight(p, goal, walls)) return []
  const nodes = [
    { x: p.x, z: p.z },
    { x: goal.x, z: goal.z },
  ]
  for (const b of walls) {
    for (const sx of [-1, 1])
      for (const sz of [-1, 1]) {
        const r = { x: b.x + sx * (b.u + pad), z: b.z + sz * (b.v + pad) }
        if (gap(r, p) > gap(p, goal) + 9 || walls.some(o => inside(r, o))) continue
        if (nodes.length < 110) nodes.push(r)
      }
  }
  const cost = nodes.map(() => Infinity),
    visited = new Set(),
    prev = []
  cost[0] = 0
  for (let i = 0; i < nodes.length; i++) {
    let k = -1,
      low = Infinity
    for (let j = 0; j < nodes.length; j++) {
      if (!visited.has(j) && cost[j] < low) {
        k = j
        low = cost[j]
      }
    }
    if (k < 0) return null
    if (k === 1) {
      const steps = []
      for (let j = prev[1]; j; j = prev[j]) steps.unshift(nodes[j])
      return steps
    }
    visited.add(k)
    for (let j = 1; j < nodes.length; j++) {
      if (visited.has(j)) continue
      const alt = low + gap(nodes[k], nodes[j])
      if (alt < cost[j] && sight(nodes[k], nodes[j], walls)) {
        cost[j] = alt
        prev[j] = k
      }
    }
  }
  return null
}
function planEscape(nav, p, to, boxes) {
  const route = escapeRoute(p, to, boxes, nav.padding)
  if (route == null) {
    nav.misses++
    nav.dir = null
  } else {
    nav.route = route
    nav.misses = 0
    nav.recoveries++
  }
  nav.progress = nav.time
  nav.best = gap(p, to)
}
function sense(nav, m, p, to, boxes, velocity) {
  const dist = gap(p, to)
  if (dist < nav.best - 0.13) {
    nav.best = dist
    nav.progress = nav.time
  }
  const stalled = nav.time - nav.progress > 1.06
  const clear = sight(p, to, boxes)
  if (clear) {
    nav.route = []
    nav.misses = 0
    nav.sign = 0
    nav.dir = null
    nav.progress = nav.time
    return
  }
  if (!nav.route?.length && (stalled || (nav.misses > 0 && nav.time - nav.progress > 0.32)))
    planEscape(nav, p, to, boxes)
  if (nav.misses > 0) return
  let target = to
  if (nav.route?.length) {
    while (nav.route.length > 1 && sight(p, nav.route[1], boxes)) nav.route.shift()
    if (gap(p, nav.route[0]) < nav.padding * 0.78) nav.route.shift()
    target = nav.route[0] || to
    if (stalled && nav.time - nav.progress > 1.56) planEscape(nav, p, to, boxes)
  }
  const bearing = heading(p, target),
    forward = dir(0, -1, bearing)
  const reach = Math.max(1.27, m.pet.a.maxWalk * 1.13 + nav.padding)
  const previous = nav.dir == null ? 0 : clamp(wrap(bearing - nav.dir) / (Math.PI * 0.5), -1, 1)
  const style = 1 - (m.brain.approach?.values[0] ?? 0.5)
  const preference = nav.sign || nav.side
  const rays = readFan(
    nav.layers[0],
    boxes,
    p.x,
    p.z,
    forward.x,
    forward.z,
    reach,
    gap(p, target),
    previous,
    style,
    velocity * 0.033,
    preference,
  )
  const scores = infer(weights, nav.layers)
  nav.inferences++
  // Disallow directions which would make contact before the next brake.
  const safe = Math.min(0.56 * reach, 0.098 + velocity * 0.15)
  let score = -Infinity,
    pick = -1
  for (let i = 0; i < scores.length; i++) {
    const space = rays[i + 2] * reach
    if (space < safe) continue
    const rank = scores[i] - ((i - 6) * nav.sign < 0 && rays[8] < 0.6 ? 0.21 : 0)
    if (rank > score) {
      pick = i
      score = rank
    }
  }
  if (pick < 0) {
    planEscape(nav, p, to, boxes)
    nav.dir = nav.route?.length ? heading(p, nav.route[0]) : null
    nav.pace = 0.5
    return
  }
  if (pick !== 6) {
    nav.turns++
    nav.sign = Math.sign(pick - 6)
  }
  nav.dir = bearing - sector * (pick - 6)
  nav.pace = clamp((rays[pick + 2] * reach) / (0.62 + velocity * 0.28), 0.53, 0.97)
  if (nav.route?.length) nav.pace = Math.min(nav.pace, 0.67)
}

// Reciprocating machinery. A moving object with a visible straight
// rail occupies a strip. An ordinary ray can see a gap that will be
// gone by the time four paws are in it. Use the observed displacement
// and stroke rate to predict a safe time interval. A tiny or limping
// body that cannot cross in one interval goes around instead.
function gapTime(r, x, s) {
  const { rate, center } = r.rail
  const a = r.x - center,
    b = (r.vx + a * (1 - Math.cos(rate * 0.27))) / Math.sin(rate * 0.27)
  const co = r.u + Math.min(0.19, Math.hypot(a, b) * rate * 0.046)
  let safe = Infinity
  for (let i = 0; i <= Math.ceil(s * 14); i++) {
    const angle = (rate * i) / 14
    safe = Math.min(safe, Math.abs(center + a * Math.cos(angle) + b * Math.sin(angle) - x) - co)
  }
  return safe
}
function findCrossing(p, to, r, boxes, speed, strip) {
  const sign = Math.sign(p.z - r.z),
    dz = Math.abs(p.z - r.z)
  if (dz > r.v + 2.85 || dz < r.v - 0.04 || sign * (to.z - r.z) > -r.v - 0.4) return null
  const reach = r.v + 0.23
  const seconds = (2 * reach) / speed + 0.32
  if (seconds > 4.3) return null
  const center = p.x + ((to.x - p.x) * (p.z - r.z)) / (p.z - to.z)
  if (Math.abs(center - r.rail.center) > r.rail.span + 1.65) return null
  const options = []
  for (let i = 0; i <= 28; i++) {
    const x = p.x + Math.ceil(i * 0.5) * 0.18 * (i % 2 === 1 ? 1 : -1)
    const far = Math.abs(x - r.rail.center) + r.u + 0.18
    if (far >= r.rail.span * (1 + Math.cos(seconds * r.rail.rate * 0.5))) continue
    const start = { x, z: r.z + sign * reach }
    const end = { x, z: r.z - sign * (reach + 0.44) }
    if (!sight(p, start, boxes) || !sight(start, end, boxes)) continue
    const cost = gap(p, start) + gap(end, to) + 0.17 * Math.abs(center - x)
    options.push({ start, end, sign, seconds, commit: false, cost })
  }
  // A gap between two planters can be a dead end. Before committing,
  // check there's an exit on the far side without crossing back.
  const walls = boxes.concat(strip)
  const tried = []
  for (const option of options.sort((a, b) => a.cost - b.cost)) {
    if (tried.some(p => sight(p, option.end, boxes))) continue
    if (escapeRoute(option.end, to, walls, 0.096)) return option
    tried.push(option.end)
  }
  return null
}
function yieldOrPass(w, m, cmd, nav, p, to, boxes, pace) {
  const r = boxes.find(b => b.rail)
  if (!r) return
  const pet = m.pet,
    held = m.brain
  if (!nav.crossing) {
    if (w.t < (nav.crossCheck || 0)) return
    nav.crossCheck = w.t + 0.126
    const speed = pet.a.maxWalk * 0.76 * clamp(1 - Math.abs(pet.a.limp) * 0.4, 0.4, 1)
    nav.crossing = findCrossing(
      p,
      to,
      r,
      boxes.filter(b => !b.rail && !b.sweep),
      speed,
      boxes.filter(b => b.sweep),
    )
  }
  const cross = nav.crossing
  if (!cross) return
  const { start, end, sign, seconds } = cross
  if (sign * (p.z - end.z) < 0.13) {
    nav.crossing = null
    nav.route = []
    nav.next = 0
    return
  }
  const ready = gap(p, start) < 0.135 || sign * (p.z - start.z) < -0.07
  if (!cross.commit && ready) {
    cross.wait ??= w.t
    if (gapTime(r, p.x, seconds) > 0) {
      cross.commit = true
      nav.passes = (nav.passes || 0) + 1
    } else {
      if (w.t - cross.wait > (Math.PI * 2) / r.rail.rate) {
        nav.crossing = null
        nav.passBlocked = true
        nav.next = 0
        return
      }
      nav.waits = (nav.waits || 0) + 1
      held.phase = 'Waiting for a gap'
      held.detour = w.t
      return { ...cmd, x: 0, z: 0, yaw: heading(p, end) + sidelong(pet.a) }
    }
  }
  const goal = cross.commit ? end : start
  const angle = heading(p, goal)
  const yaw = angle + sidelong(pet.a)
  const speed = cross.commit ? Math.max(0.88, pace) : clamp(gap(p, goal) * 2.8, 0.25, pace)
  const a = dir(0, -speed, angle - yaw)
  held.detour = w.t
  return { ...cmd, x: a.x, z: a.z, yaw }
}

export function navigate(w, m, cmd) {
  const { pet, brain: b } = m,
    to = cmd.aim
  const pace = len(cmd.x, cmd.z)
  if (!to || pace < 0.06 || !b.canSee || pet.a.eye?.r === 2 || pet.sleep || w.pier || b.cross || b.mode === 'wait')
    return cmd
  const p = pet.rb.translation()
  if (gap(p, to) < 0.21) return cmd
  let nav = b.nav
  if (!nav || gap(nav.goal, to) > 0.73) {
    nav = b.nav = {
      goal: { x: to.x, z: to.z },
      best: Infinity,
      progress: w.t,
      time: w.t,
      next: 0,
      dir: null,
      side: m.who.seed % 2 ? 1 : -1,
      sign: 0,
      misses: 0,
      turns: 0,
      inferences: 0,
      recoveries: 0,
      layers: activations(),
      route: [],
      padding: Math.max(0.119, pet.a.u * 0.83),
    }
  }
  if (w.t >= nav.next) {
    nav.time = w.t
    nav.next = w.t + 0.078
    const margin = clearance(pet, w.key?.holder === m.id ? w.key.radius : 0)
    const boxes = obstacles(w, m, p, to, margin, cmd.altitude)
    nav.boxes = boxes
    if (!nav.crossing) sense(nav, m, p, to, boxes, pet.speed || 0)
  }
  if (w.course.visitors?.length && !nav.passBlocked) {
    const yielding = yieldOrPass(w, m, cmd, nav, p, to, nav.boxes, pace)
    if (yielding) return yielding
  }
  if (nav.misses) {
    b.phase = 'Looking for another way'
    return { ...cmd, x: 0, z: 0, yaw: pet.heading + Math.sin(w.t * 4) * 0.34 }
  }
  if (nav.dir == null) return cmd
  const turn = wrap(nav.dir - pet.heading)
  const yaw = nav.dir + sidelong(pet.a)
  const a = dir(0, -pace * nav.pace * clamp(1 - Math.abs(turn) * 0.16, 0.53, 1), nav.dir - yaw)
  if (nav.turns || nav.route?.length) b.detour = nav.time
  return { ...cmd, x: a.x, z: a.z, yaw }
}
