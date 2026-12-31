import type RAPIER_NS from '@dimforge/rapier3d-compat'
import { Quaternion, Vector3 } from 'three'
import type { Part } from '../build.ts'
import { GRAVITY, STEP } from '../units.ts'
import type { Vehicles } from '../vehicle.ts'
import { NO_ROOFS } from '../calm.ts'
import { waterHeight } from '../water.ts'
import type { Controls, Machine } from './types.ts'

/** Seconds to rise from the ground, and to settle on it. */
const RISE = 1.3,
  SETTLE = 2.4
/** How much more a pad pushes on the ground than at its ride height, as a share of what it carries there. */
const SPRING = 1.6
const DAMPING = 0.8
/** It rides higher as it goes faster, by so many meters for each meter a second, up to so many of those. */
const TRIM = 0.015,
  FAST = 25
/** A pad pressed to the ground holds this much more than its rated load, and catching a fall or a dune, this many times it. */
const PRESSED = 0.5,
  SURGE = 3.4
/** How far to each side a pad feels the lie of the land, in meters: the steps of an island are finer than that. */
const FEEL = 0.8
/** How soon ahead it looks for rising ground, in seconds, from so many meters in front of it: there may be more hull there. */
const AHEAD = [0.2, 0.4, 0.6, 0.8, 1],
  BOW = 2
/** Rises steeper than this are walls: the hull has to deal with those. */
const WALL = 1.3
/** What the cushion takes off each meter a second, every second: gliding along, gliding sideways and hardly moving. */
const GLIDE = 0.05,
  SLIDE = 1.1,
  SPILL = 0.27,
  HOLD = 2
/** The speed at which it holds on hardest, and how hard it brakes, in meters and seconds. */
const SLOW = 2.5,
  BRAKE = 4.5
/**
 * With nothing driving it and hardly moving, a build stays where it is: a spring to that spot and its damping, for each
 * kilogram, up to a force that slips on more than about 16 degrees. Braking, it holds on as hard as it brakes.
 */
const STAY = 30,
  STILL = 11,
  GRIP = 2.9
/** Each pad has a gyro too. They turn the build to lie along the ground, or level in the air, and damp its swinging. */
const RIGHTING = 14,
  STEADY = 6

// Scratch objects for zero-allocation 120 Hz physics stepping.
const _pose = { pos: new Vector3(), quat: new Quaternion() },
  _q = new Quaternion(),
  _up = new Vector3(),
  _at = new Vector3(),
  _push = new Vector3(),
  _drag = new Vector3(),
  _ahead = new Vector3(),
  _com = new Vector3(),
  _lie = new Vector3(),
  _turn = new Vector3()
/** What a pad feels beneath it: `x`, `z` and `rise` are how fast it moves, and `y` is its height. */
const ground = { gap: 0, normal: new Vector3(), push: null as RAPIER_NS.RigidBody | null, x: 0, y: 0, z: 0, rise: 0 }
let ray: RAPIER_NS.Ray | null = null

/** Pads work while somebody sits at the controls, until they are switched off. */
export const hovers = (p: Part, m: Machine) => m.occupied && !!m.seat && p.up !== false

/** Powers pads up and down. A pad that has come off stops at once. */
export function charge(vehicles: Vehicles, m: Machine) {
  m.hovering = false
  for (const p of m.pads) {
    if (m.seat) p.up ??= true
    let s = vehicles.pads.get(p.id)
    if (!s) vehicles.pads.set(p.id, (s = { fill: 0, gap: Infinity }))
    s.fill = hovers(p, m) ? Math.min(1, s.fill + STEP / RISE) : m.seat ? Math.max(0, s.fill - STEP / SETTLE) : 0
    if (s.fill && !p.links[0].group.fixed) m.hovering = true
  }
}

/** In a copy of somebody else's world: how far the lit pads are from what is under them, to draw them by. */
export function measure(vehicles: Vehicles, m: Machine, time: number) {
  if (!m.hovering) return
  vehicles.activeMachine = m
  for (const p of m.pads) {
    const s = vehicles.pads.get(p.id)!
    if (!s.fill) continue
    const { pos, quat } = vehicles.build.worldPose(p.links[0], _pose)
    _up.set(0, 1, 0).applyQuaternion(quat)
    _at.copy(pos)
    if (_up.y <= 0.35) s.gap = Infinity
    else {
      feel(vehicles, p.def.hover!.ride * 2, time)
      s.gap = ground.gap
    }
  }
}

/** What stands on the ground and can hold up a cushion. The ground itself comes from its heights, and figures are too small. */
const solid = (vehicles: Vehicles) => (vehicles.padFilter ??= filterOf(vehicles))
function filterOf(vehicles: Vehicles) {
  const { build } = vehicles
  return (o: RAPIER_NS.Collider) => {
    if (o.isSensor()) return false
    const link = build.byCollider.get(o.handle)
    return link ? !vehicles.activeMachine!.groups.has(link.group) : (build.terrain?.solid.has(o.handle) ?? true)
  }
}

/** The land or the sea at a point, whichever is higher. */
function surface(vehicles: Vehicles, x: number, z: number, time: number) {
  const land = vehicles.build.terrain?.heightAt(x, z) ?? -99
  return land > 1 ? land : Math.max(land, waterHeight(x, z, time, vehicles.build.terrain?.roofs ?? NO_ROOFS))
}

/** Finds what is under `_at`, up to `reach` away. */
function feel(vehicles: Vehicles, reach: number, time: number) {
  const { x, y, z } = _at,
    mid = surface(vehicles, x, z, time),
    side = (dx: number, dz: number) => Math.max(-FEEL, Math.min(FEEL, surface(vehicles, x + dx, z + dz, time) - mid)),
    e = side(FEEL, 0),
    w = side(-FEEL, 0),
    s = side(0, FEEL),
    n = side(0, -FEEL),
    g = ground
  // A smooth lie of the land, so that a stepped hillside is as good as a slope.
  g.y = mid + (e + w + s + n) / 6
  g.normal.set((w - e) / (2 * FEEL), 1, (n - s) / (2 * FEEL)).normalize()
  g.gap = Math.max(0, y - g.y) * g.normal.y
  g.push = null
  g.x = g.z = g.rise = 0
  const up = 0.05
  ray ??= new vehicles.build.rapier.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 })
  Object.assign(ray.origin, { x: x + _up.x * up, y: y + _up.y * up, z: z + _up.z * up })
  Object.assign(ray.dir, { x: -_up.x, y: -_up.y, z: -_up.z })
  const hit = vehicles.build.physics.castRayAndGetNormal(
    ray,
    Math.min(reach, g.gap) + up,
    true,
    undefined,
    undefined,
    undefined,
    undefined,
    solid(vehicles),
  )
  // It gets no hold on the side of anything, or from inside it.
  if (!hit || hit.normal.y < 0.3) return
  g.gap = Math.max(0, hit.timeOfImpact - up)
  g.y = y - g.gap
  g.normal.copy(hit.normal as Vector3)
  const body = hit.collider.parent()
  if (body && !body.isFixed()) {
    const v = body.velocityAtPoint(_at)
    g.x = v.x
    g.z = v.z
    g.rise = v.y
    if (body.isDynamic()) g.push = body
  }
}

/** How fast to climb, at least, to be over the ground that is coming. Leaves the way that ground faces in `_ahead`. */
function foresee(vehicles: Vehicles, vx: number, vz: number, clear: number, time: number) {
  const speed = Math.hypot(vx, vz)
  let need = -Infinity
  // Standing still, it may sag under its load.
  if (speed < 3) clear = Math.min(clear, ground.gap)
  const lead = BOW / Math.max(speed, 2)
  let before = ground.y,
    was = 0
  for (const t of AHEAD) {
    const y = surface(vehicles, _at.x + vx * (t + lead), _at.z + vz * (t + lead), time)
    if (y - before > WALL * speed * (t - was + (was ? 0 : lead)) + 0.2) break
    const climb = (y + clear - _at.y) / t
    if (climb > need) {
      need = climb
      const slope = Math.max(0, y - ground.y) / (speed * (t + lead) + 0.1)
      _ahead.set((-vx * slope) / (speed + 0.01), 1, (-vz * slope) / (speed + 0.01)).normalize()
    }
    before = y
    was = t
  }
  return need
}

/** Shares the weight out so that a load off the middle rides level, within reason. */
function share(vehicles: Vehicles, m: Machine) {
  let load = 0,
    mx = 0,
    mz = 0
  for (const p of m.pads) {
    if (p.links[0].group.fixed) continue
    const s = vehicles.pads.get(p.id)!,
      { pos } = vehicles.build.worldPose(p.links[0], _pose),
      q = p.def.hover!.load
    s.x = pos.x - _com.x
    s.z = pos.z - _com.z
    load += q
    mx += q * s.x
    mz += q * s.z
  }
  mx /= load
  mz /= load
  let xx = 0.02,
    xz = 0,
    zz = 0.02
  for (const p of m.pads) {
    if (p.links[0].group.fixed) continue
    const s = vehicles.pads.get(p.id)!,
      q = p.def.hover!.load / load
    s.x! -= mx
    s.z! -= mz
    xx += q * s.x! * s.x!
    xz += q * s.x! * s.z!
    zz += q * s.z! * s.z!
  }
  const det = xx * zz - xz * xz,
    a = (xz * mz - zz * mx) / det,
    b = (xz * mx - xx * mz) / det
  for (const p of m.pads) {
    if (p.links[0].group.fixed) continue
    const s = vehicles.pads.get(p.id)!
    s.share = (p.def.hover!.load / load) * Math.max(0.4, Math.min(1.8, 1 + a * s.x! + b * s.z!))
  }
}

/**
 * Each pad holds up its share of the build on a soft, damped cushion, square to the ground beneath it. The cushion slows
 * what slides over it and never pushes it along. With no ground in reach there is nothing to push on.
 */
export function hover(vehicles: Vehicles, m: Machine, c: Controls, time: number) {
  charge(vehicles, m)
  if (!m.hovering) {
    m.spot = null
    return
  }
  if (m.occupied && !m.wheels.some(w => w.contact)) m.aloft = true
  let mass = 0
  _com.set(0, 0, 0)
  for (const { fixed, body } of m.groups) {
    if (fixed) continue
    body.wakeUp()
    const k = body.mass(),
      at = body.worldCom()
    mass += k
    _com.x += at.x * k
    _com.y += at.y * k
    _com.z += at.z * k
  }
  _com.divideScalar(mass)
  share(vehicles, m)
  vehicles.activeMachine = m
  const r = m.frameLink.group.body.rotation(),
    // Which way it glides rather than slides.
    ahead = _drag.set(0, 0, -1).applyQuaternion(_q.set(r.x, r.y, r.z, r.w).multiply(m.frameLink.quat)),
    flat = Math.hypot(ahead.x, ahead.z),
    fx = flat > 0.2 ? ahead.x / flat : 0,
    fz = flat > 0.2 ? ahead.z / flat : 0,
    reversing = m.backs && m.speed < 1,
    driven = c.boost || c.on || m.auto || reversing,
    braking = c.brake || (m.backs && !reversing)
  let working = 0
  _lie.set(0, 0.3, 0)
  for (const p of m.pads) {
    const l = p.links[0],
      { body, fixed } = l.group,
      s = vehicles.pads.get(p.id)!,
      { ride, load } = p.def.hover!
    if (fixed || !s.fill) continue
    vehicles.build.worldPose(l, _pose)
    _up.set(0, 1, 0).applyQuaternion(_pose.quat)
    _at.copy(_pose.pos)
    // On its side or its back, it blows at nothing.
    const facing = Math.min(1, (_up.y - 0.35) * 2.9)
    s.gap = Infinity
    if (facing <= 0) continue
    working += s.fill * facing * load
    const v = body.velocityAtPoint(_at),
      high = ride + TRIM * Math.min(FAST, Math.hypot(v.x, v.z))
    feel(vehicles, high * 2, time)
    const vx = v.x - ground.x,
      vz = v.z - ground.z,
      vy = v.y - ground.rise,
      n = ground.normal,
      carried = mass * GRAVITY * s.share!,
      follow = -(n.x * vx + n.z * vz) / n.y,
      need = foresee(vehicles, vx, vz, high * 0.75, time) - ground.rise,
      // On its way up or down.
      swell = s.fill === 1 ? 0 : hovers(p, m) ? high / RISE : -high / SETTLE,
      sees = need > (ground.gap < high * 2 ? follow : vy)
    s.gap = ground.gap
    if (ground.gap >= high * 2 && !sees) continue
    const near = Math.max(0, Math.min(1, 2 * (2 - ground.gap / high))),
      press = 1 - ground.gap / ride,
      spring = Math.min(
        carried * (1 + SPRING * (s.fill - ground.gap / high)),
        load * (1 + PRESSED * Math.max(0, press)),
      ),
      // A light body carrying a heavy one on a joint cannot take a stiff damper.
      damp = Math.min(2 * DAMPING * Math.sqrt(SPRING / (high * GRAVITY)) * carried, (0.15 * body.mass()) / STEP),
      climb = (sees ? need : follow + swell) - vy,
      lift =
        Math.min(1, s.fill * 5) *
        facing *
        Math.max(0, Math.min(load * SURGE, near * Math.max(0, spring) + (sees ? 1 : near) * damp * climb))
    _lie.addScaledVector(sees ? _ahead : n, (sees ? 1 : near) * s.share!)
    _push.copy(sees ? _ahead : n).multiplyScalar(lift)
    body.addForceAtPoint(_push, _at, false)
    if (ground.push) ground.push.addForceAtPoint(_push.negate(), _at, true)

    // The cushion drags a little, more so sideways, and holds on when nothing drives it.
    const speed = Math.hypot(vx, vz)
    if (speed < 1e-4) continue
    const held = (Math.min(1.2, lift / carried) * carried) / GRAVITY,
      hold = (driven ? 0.2 : 1) * (HOLD / (1 + (speed / SLOW) ** 2)),
      along = vx * fx + vz * fz,
      brake = braking ? Math.min(BRAKE / speed, 3) : 0,
      both = GLIDE + SPILL * (speed / 30) ** 3 + hold + brake,
      side = flat > 0.2 ? SLIDE : 0
    _drag.set(-vx * (both + side) + along * fx * side, 0, -vz * (both + side) + along * fz * side).multiplyScalar(held)
    // It takes hold of the hull near the middle of its weight, or braking would tip it on its nose and no jet could turn it.
    _at.lerp(_com, 0.9)
    body.addForceAtPoint(_drag, _at, false)
    if (ground.push) ground.push.addForceAtPoint(_drag.negate(), _at, true)
  }
  const strength = Math.min(1, working / (mass * GRAVITY))
  steady(m, strength, c.steer ? 0.45 * Math.min(2, Math.abs(m.frameLink.group.body.angvel().y)) : 3)
  if (driven || c.steer) m.spot = null
  else stay(m, mass * strength, braking ? BRAKE : GRIP)
}

/** Holds a build that has come to rest to its spot. It gives way to anything stronger, and to ground that moves. */
function stay(m: Machine, mass: number, most: number) {
  const { body, fixed } = m.frameLink.group,
    v = body.linvel()
  if (fixed || ground.push || ground.x || ground.z || Math.hypot(v.x, v.z) > (m.spot ? 1.5 : 0.8)) {
    m.spot = null
    return
  }
  const spot = (m.spot ??= { x: _com.x, z: _com.z })
  let x = STAY * (spot.x - _com.x) - STILL * v.x,
    z = STAY * (spot.z - _com.z) - STILL * v.z
  const pull = Math.hypot(x, z)
  if (pull > most) {
    x *= most / pull
    z *= most / pull
    // It slips, and will hold on from wherever it ends up.
    spot.x = _com.x + (x + STILL * v.x) / STAY
    spot.z = _com.z + (z + STILL * v.z) / STAY
  }
  body.addForceAtPoint(_push.set(x, 0, z).multiplyScalar(mass), _com, false)
}

/** Turns the build to lie along `_lie`. `spin` is how hard it stops turning on the spot. */
function steady(m: Machine, strength: number, spin: number) {
  const { body, fixed } = m.frameLink.group
  if (fixed || !strength) return
  const w = body.angvel(),
    r = body.rotation(),
    i = body.effectiveAngularInertia().elements
  _up.set(0, 1, 0).applyQuaternion(_q.set(r.x, r.y, r.z, r.w).multiply(m.frameLink.quat))
  _turn.crossVectors(_up, _lie.normalize()).multiplyScalar(RIGHTING)
  const x = _turn.x - w.x * STEADY,
    y = -w.y * spin,
    z = _turn.z - w.z * STEADY
  _turn
    .set(i[0] * x + i[1] * y + i[2] * z, i[1] * x + i[3] * y + i[4] * z, i[2] * x + i[4] * y + i[5] * z)
    .multiplyScalar(strength)
  body.addTorque(_turn, false)
}
