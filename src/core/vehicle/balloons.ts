import { Quaternion, Vector3 } from 'three'
import type { Part } from '../build.ts'
import { GRAVITY, PLATE, STEP } from '../units.ts'
import type { Vehicles } from '../vehicle.ts'
import type { Controls, BalloonState, Machine } from './types.ts'

/** Where balloons stop climbing: well clear of the mountain. */
const CEILING = 94
/** An antigravity core holds a build as if from this far above itself, in meters, so that it can go under the floor without tipping everything over. */
const HANGS = 1.5
/** What brakes the swinging of a build that hangs from its lift: so much for each kilogram, or for a broad one this share of its moment of inertia, each second. */
const SWAY = 2.5,
  BROAD = 4.5
/** Seconds before a balloon that has been torn off bursts. */
export const BURST = 15

// Scratch objects for zero-allocation 120 Hz physics stepping.
const _q = new Quaternion()
const _forward = new Vector3(),
  _right = new Vector3(),
  _cross = new Vector3(),
  _force = new Vector3(),
  _at = new Vector3()
const _poseTmp = { pos: new Vector3(), quat: new Quaternion() }

/** Finds each balloon a place of its own, as if they were jostling on their ropes. */
export function bunch(vehicles: Vehicles, m: Machine) {
  const bags = m.balloons.filter(p => !p.def.gravity),
    at = bags.map((p, i) =>
      new Vector3(0, p.def.h * PLATE, 0)
        .applyQuaternion(p.links[0].quat)
        .add(p.links[0].pos)
        .add(new Vector3(0, p.def.p!.rope + (i % 3) * 0.35, 0)),
    )
  const base = bags.map((_, i) => at[i].clone()),
    floor = at.map(v => v.y),
    d = new Vector3()
  for (let n = 0; n < 60; n++) {
    let tight = false
    for (let i = 0; i < at.length; i++)
      for (let j = i + 1; j < at.length; j++) {
        // Compare the middles of the envelopes, which sit higher on bigger ones.
        const a = bags[i].def.p!,
          b = bags[j].def.p!,
          gap = (a.radius + b.radius) * 1.03
        d.subVectors(at[j], at[i])
        d.y += b.center - a.center
        let l = d.length()
        if (l >= gap - 0.01) continue
        tight = true
        if (Math.hypot(d.x, d.z) < 0.05) {
          d.x += Math.cos(j * 2.4) * 0.1
          d.z += Math.sin(j * 2.4) * 0.1
          l = d.length()
        }
        d.multiplyScalar((gap - l) / l / 2)
        at[i].sub(d)
        at[j].add(d)
        at[i].y = Math.max(at[i].y, floor[i])
        at[j].y = Math.max(at[j].y, floor[j])
      }
    if (!tight) break
  }
  for (const p of m.balloons) {
    if (m.seat) p.up ??= false
    if (p.def.gravity && !vehicles.balloons.has(p.id))
      vehicles.balloons.set(p.id, {
        fill: wanted(p, m) ? 1 : 0,
        spread: new Vector3(),
        lean: new Vector3(),
        ball: null,
        size: 0,
      })
  }
  bags.forEach((p, i) => {
    const spread = at[i].sub(base[i])
    spread.y += p.def.p!.rope + (i % 3) * 0.35
    const old = vehicles.balloons.get(p.id)
    if (old) old.spread.copy(spread)
    else vehicles.balloons.set(p.id, { fill: wanted(p, m) ? 1 : 0, spread, lean: new Vector3(), ball: null, size: 0 })
  })
}

export function wanted(p: Part, m: Machine) {
  return p.up ?? (!m.seat && !p.links[0].group.fixed)
}

/** Enough support to cushion a landing, without lifting the craft on its own. */
export const landingCores = (lift: number, weight: number) => lift >= weight * 0.65 && lift < weight

/** The commanded lift can change before the cells have finished powering down. */
export function swell(vehicles: Vehicles, m: Machine) {
  let lift = 0,
    requested = 0,
    cores = true,
    moving = false
  for (const p of m.balloons) {
    const s = vehicles.balloons.get(p.id)!,
      l = p.links[0],
      want = wanted(p, m) ? 1 : 0
    if (s.fill !== want) {
      s.fill = want ? Math.min(1, s.fill + STEP / 1.5) : Math.max(0, s.fill - STEP / 0.9)
      moving = true
    }
    if (s.fill) {
      const v = l.group.body.linvel(),
        k = Math.min(1, STEP * 3)
      s.lean.x += (Math.max(-0.7, Math.min(0.7, v.x * -0.045)) - s.lean.x) * k
      s.lean.z += (Math.max(-0.7, Math.min(0.7, v.z * -0.045)) - s.lean.z) * k
    }
    if (!p.def.gravity) {
      cores = false
      shell(vehicles, p, s)
    }
    if (!l.group.fixed) {
      lift += p.def.lift! * s.fill
      requested += p.def.lift! * want
    }
  }
  return { lift, moving, commanded: cores ? requested : 0 }
}

export function float(vehicles: Vehicles, m: Machine, c: Controls, awake: boolean) {
  // A balloon torn off in a crash floats away for a while, then bursts and drops its pod.
  if (!m.seat)
    for (const p of m.balloons)
      if (p.loose !== undefined && vehicles.build.time - p.loose > BURST && wanted(p, m)) {
        for (const g of m.groups) if (!g.fixed) g.body.wakeUp()
        vehicles.balloons.get(p.id)!.fill = 0
        vehicles.build.pop(p)
      }
  m.aloft = false
  const { lift, moving, commanded } = swell(vehicles, m)
  if (!lift || (!awake && !moving)) return
  let mass = 0,
    touching = false
  for (const g of m.groups)
    if (!g.fixed) {
      if (moving) g.body.wakeUp()
      mass += g.body.mass()
    }
  // One that hangs from its lift at the top of its climb may have fallen asleep. Then the brake would not reach it.
  if (c.brake && lift >= mass * GRAVITY) for (const g of m.groups) if (!g.fixed && g.body.isSleeping()) g.body.wakeUp()
  for (const w of m.wheels)
    if (w.contact) {
      touching = true
      break
    }
  m.aloft = !touching

  const body = m.frameLink.group.body,
    v = body.linvel(),
    // Not the body's own origin, which stays where the build was made.
    { x, y, z } = body.worldCom()
  let climb = 4.5 * Math.max(-1, Math.min(1, (CEILING - y) / 12)),
    cushion = 0
  if (m.seat && !m.occupied) climb = -2
  else if (!touching && m.occupied && landingCores(commanded, mass * GRAVITY)) {
    // Throttle back as soon as the main cores switch off. Damping grows over five meters and is
    // full by six above ground or water. All force still comes from the remaining cells.
    const surface = Math.max(0, vehicles.build.terrain?.heightAt(x, z) ?? 0)
    cushion = Math.max(0, Math.min(1, (10.9 - (y - surface)) / 5))
    climb = -(c.brake ? 3.5 : 3.2) + 2 * cushion
  } else if (c.brake && !touching) climb = -3.5
  const drag = v.y * v.y * (0.03 + (v.y < 0 ? cushion * 0.1 : 0)),
    most = lift * (v.y < 0 ? 1 + Math.min(1.5, drag) : lift < mass * GRAVITY ? Math.max(0, 1 - drag) : 1)
  let still = 0
  const pull = Math.max(0, Math.min(most, mass * (GRAVITY + 1.4 * (climb - v.y))))
  for (const p of m.balloons) {
    const s = vehicles.balloons.get(p.id)!,
      l = p.links[0]
    if (l.group.fixed || !s.fill) continue
    // Each pulls on its own rope, and nothing else holds the build level: lose one and it hangs from the rest.
    const w = vehicles.build.worldPose(l, _poseTmp)
    _at
      .set(0, p.def.h * PLATE + (p.def.gravity ? HANGS : 0), 0)
      .applyQuaternion(w.quat)
      .add(w.pos)
    const share = (pull * p.def.lift! * s.fill) / lift
    if (p.def.gravity) {
      // The field lifts from above. Drag acts on the solid core itself, or it flips a fast flyer.
      l.group.body.addForceAtPoint(_force.set(0, share, 0), _at, false)
      _at
        .set(0, p.def.h * PLATE * 0.5, 0)
        .applyQuaternion(w.quat)
        .add(w.pos)
    }
    const vp = l.group.body.velocityAtPoint(_at),
      drag = -s.fill * (5 + 1.8 * Math.hypot(vp.x, vp.z))
    still += 10 + 4.2 * Math.hypot(v.x, v.z)
    _force.set(vp.x * drag, p.def.gravity ? 0 : share, vp.z * drag)
    l.group.body.addForceAtPoint(_force, _at, false)
  }
  // The air resists swinging, spinning and sliding sideways, but never pushes.
  const spin = body.angvel(),
    carried = Math.min(1, pull / (mass * GRAVITY))
  _cross.set(-spin.x, 0, -spin.z).multiplyScalar(mass * SWAY * carried)
  if (!touching) {
    body.addForce(_force.set(-v.x * still, 0, -v.z * still), false)
    const r = body.rotation()
    _forward
      .set(0, 0, -1)
      .applyQuaternion(_q.set(r.x, r.y, r.z, r.w).multiply(m.frameLink.quat))
      .setY(0)
    if (_forward.lengthSq() > 0.01) {
      _forward.normalize()
      _right.set(-_forward.z, 0, _forward.x)
      body.addForce(
        _force.copy(_right).multiplyScalar(-(v.x * _right.x + v.z * _right.z) * mass * 0.8 * carried),
        false,
      )
    }
    _cross.y = -spin.y * mass * 3 * carried
  }
  body.addTorque(_cross, false)
  steadyBroad(m, spin, mass * SWAY, carried)
}

/**
 * A broad build is as hard to stop as it is to set swinging, and what brakes each kilogram alike would let it rock on and on.
 * So its pitching and its rolling, each by itself, are braked by a share of what it takes to turn it that way, wherever
 * that is more than the `least` that brakes every build. Its turning on the spot is left alone.
 */
function steadyBroad(m: Machine, spin: { x: number; z: number }, least: number, carried: number) {
  const { body, fixed } = m.frameLink.group
  if (fixed) return
  const r = body.rotation(),
    // Taken out at once: the physics uses that memory again at the next call.
    [xx, , xz, , , zz] = body.effectiveAngularInertia().elements
  _forward
    .set(0, 0, -1)
    .applyQuaternion(_q.set(r.x, r.y, r.z, r.w).multiply(m.frameLink.quat))
    .setY(0)
  if (_forward.lengthSq() < 0.01) return
  _forward.normalize()
  _right.set(-_forward.z, 0, _forward.x)
  for (const { x, z } of [_forward, _right]) {
    const more = BROAD * (xx * x * x + 2 * xz * x * z + zz * z * z) - least
    if (more > 0) {
      const brake = -more * carried * (spin.x * x + spin.z * z)
      body.addTorque(_force.set(x * brake, 0, z * brake), false)
    }
  }
}

/** The envelope is solid: it bumps off trees and bridges, but weighs nothing. */
export function shell(vehicles: Vehicles, p: Part, s: BalloonState) {
  const l = p.links[0],
    b = vehicles.build,
    size = l.group.fixed || s.fill < 0.2 ? 0 : p.def.p!.radius * 0.96 * s.fill
  const live = s.ball && l.colliders.includes(s.ball)
  if (!live) {
    s.ball = null
    s.size = 0
  }
  if (size === s.size) return
  if (!size) {
    l.colliders.splice(l.colliders.indexOf(s.ball!), 1)
    b.byCollider.delete(s.ball!.handle)
    b.physics.removeCollider(s.ball!, true)
    s.ball = null
    s.size = 0
    return
  }
  _at
    .set(0, p.def.h * PLATE, 0)
    .applyQuaternion(l.quat)
    .add(l.pos)
    .addScaledVector(s.spread, s.fill)
  _at.y += p.def.p!.center * s.fill
  if (!s.ball) {
    s.ball = b.physics.createCollider(
      b.rapier.ColliderDesc.ball(size).setMass(0).setFriction(0.1).setRestitution(0.4),
      l.group.body,
    )
    l.colliders.push(s.ball)
    b.byCollider.set(s.ball.handle, l)
  }
  s.ball.setRadius(size)
  s.ball.setTranslationWrtParent(_at)
  s.size = size
}
