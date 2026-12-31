import type RAPIER_NS from '@dimforge/rapier3d-compat'
import { Quaternion, Vector3 } from 'three'
import { Ground } from '../terrain.ts'
import { GRAVITY } from '../units.ts'
import type { Vehicles } from '../vehicle.ts'
import { suspend } from './suspension.ts'
import type { Controls, Machine } from './types.ts'

const GEARS = [3.4, 2.1, 1.45, 1.08, 0.84]
const SURFACE: Record<number, [grip: number, roll: number]> = {
  [Ground.Grass]: [0.82, 0.03],
  [Ground.Sand]: [0.66, 0.07],
  [Ground.Rock]: [0.92, 0.02],
  [Ground.Snow]: [0.42, 0.04],
  [Ground.Yard]: [0.95, 0.014],
  [Ground.Road]: [1.0, 0.011],
  [Ground.Dirt]: [0.78, 0.03],
}
const SUBSTEPS = 6
/** Meters a tire rolls while its contact patch builds up force. */
const RELAX = 0.26
/** Force per unit slip, relative to load. */
const STIFFNESS = 15

// Scratch objects for zero-allocation 120 Hz physics stepping.
const _q = new Quaternion()
const _forward = new Vector3(),
  _right = new Vector3(),
  _force = new Vector3(),
  _drag = new Vector3(),
  _at = new Vector3(),
  _linvel = new Vector3()

export function steer(m: Machine, c: Controls, dt: number): RAPIER_NS.RigidBody {
  const link = m.frameLink,
    body = link.group.body
  const br = body.rotation()
  _q.set(br.x, br.y, br.z, br.w)
  if (m.seat) _q.multiply(link.quat)
  _forward.set(0, 0, -1).applyQuaternion(_q)
  const lv = body.linvel()
  m.speed = lv.x * _forward.x + lv.y * _forward.y + lv.z * _forward.z
  // A rudder needs more travel than a tire, especially when leaving a slip.
  const v = Math.abs(m.speed),
    grip = 9.5
  const afloat = m.marine.length > 0 && !m.wheels.length
  const lock = afloat
    ? 0.35 + 0.65 / (1 + v * v * 0.016)
    : Math.min(0.58, Math.atan((m.wheelbase * grip) / Math.max(v * v, 1)) + 0.035)
  // Spring back to center more quickly than we reach full lock.
  const target = c.steer * lock,
    returning = Math.abs(target) < Math.abs(m.steer),
    rate = (afloat ? (returning ? 11 : 3.45) : Math.min(lock * 10, returning ? 3.2 : 1.9)) * dt
  m.steer += Math.max(-rate, Math.min(rate, target - m.steer))
  const k = Math.tan(m.steer) / m.wheelbase
  const mul = m.allSteer ? 2 : 1
  for (let i = 0; i < m.wheels.length; i++) {
    const w = m.wheels[i]
    if (!w.steered) {
      w.steer = 0
      continue
    }
    // Ackermann: every wheel points along the same turning circle. Positive steer is right.
    const ahead = w.center.dot(m.localForward) - m.middle,
      across = w.center.dot(m.localRight) - m.midRight
    w.steer = Math.atan2(ahead * k * mul, 1 - across * k)
  }
  return body
}

export function drive(vehicles: Vehicles, m: Machine, c: Controls, dt: number) {
  const { terrain } = vehicles.build
  let mass = 0
  for (const g of m.groups) if (!g.fixed) mass += g.body.mass()
  if (!m.wheels.length || !mass) return
  const share = mass / m.wheels.length
  const patches = suspend(vehicles, m, share, dt)
  const reversing = c.throttle < 0 && m.speed < 1,
    braking = c.brake || (c.throttle < 0 && m.speed >= 1) || (c.throttle > 0 && m.speed < -1.5)
  const parked = !!m.seat && !m.occupied
  const drivers = m.drivenWheels,
    dCount = drivers.length
  let spinSum = 0
  for (let i = 0; i < dCount; i++) spinSum += Math.abs(drivers[i].omega)
  const spin = spinSum / (dCount || 1)
  let torque = 0
  if (m.power && !braking && c.throttle) {
    torque =
      Math.min(m.torque, m.power / Math.max(spin, 1)) *
      (reversing ? 0.45 * Math.max(0, 1 + m.speed / 9) : 1) *
      c.throttle
    const top = (m.redline * Math.PI) / 30 / 3.1 // redline in top gear
    if (spin > top) torque = 0
  } else if (m.power) torque = -Math.sign(m.speed) * Math.min(1, Math.abs(m.speed) / 3) * m.torque * 0.035
  torque /= dCount || 1

  for (let wi = 0; wi < m.wheels.length; wi++) {
    const w = m.wheels[wi]
    const g = w.part.links[0].group,
      body = g.body
    const spec = w.part.def.wheel!,
      R = spec.radius
    const I = 0.7 * w.part.def.mass * R * R
    if (g.fixed) {
      w.omega += (torque / I) * dt * 0.2
      w.omega *= 0.99
      w.angle += w.omega * dt
      continue
    }
    if (!w.contact) {
      w.dx = w.dy = 0
      w.slip = 0
      if (c.throttle || braking)
        w.omega += braking
          ? -Math.sign(w.omega) * Math.min(Math.abs(w.omega), 40 * dt * 4)
          : w.driven
            ? (torque / I) * dt
            : 0
      w.omega = Math.max(-150, Math.min(150, w.omega * (1 - 0.15 * dt)))
      w.angle += w.omega * dt
      continue
    }
    const { axis, velocity, height, push, built } = patches[wi],
      n = w.normal,
      load = w.load
    // ---- tire: a brush of rubber that deflects, relaxes as it rolls and slides at the friction limit
    _right.copy(axis).addScaledVector(n, -axis.dot(n)).normalize()
    _forward.crossVectors(n, _right)
    const vl = velocity.dot(_forward),
      vt = velocity.dot(_right)
    const ground =
      built || !terrain || w.point.y > terrain.heightAt(w.point.x, w.point.z) + 0.5
        ? null
        : terrain.ground[Math.max(0, terrain.tileIndex(w.point.x, w.point.z))]
    const surf = ground === null ? null : SURFACE[ground]
    const grip = surf ? surf[0] : 0.92,
      roll = surf ? surf[1] : 0.012
    const K = (STIFFNESS * load) / RELAX,
      C = Math.min(0.12 * Math.sqrt(K * share), (I / (R * R * dt)) * 2)
    const stop =
      (braking ? load * R * (c.brake && !w.steered ? 1.6 : 1.15) : 0) +
      (parked ? load * R * 1.2 : 0) +
      load * R * roll +
      0.4
    const h = dt / SUBSTEPS
    let fx = 0,
      fy = 0,
      slide = 0
    for (let i = 0; i < SUBSTEPS; i++) {
      const sx = vl - w.omega * R
      const decay = Math.exp((-Math.max(Math.abs(w.omega * R), Math.abs(vl)) * h) / RELAX)
      w.dx = (w.dx + sx * h) * decay
      w.dy = (w.dy + vt * h) * decay
      let x = -(K * w.dx + C * sx),
        y = -(K * w.dy + C * vt)
      slide = Math.sqrt(sx * sx + vt * vt)
      const mu = spec.grip * grip * (0.8 + 0.2 * Math.exp(-((slide * 0.2) ** 2)))
      const f = Math.sqrt(x * x + y * y),
        limit = mu * load
      if (f > limit && f > 0) {
        const s = limit / f
        x *= s
        y *= s
        const e = Math.sqrt(w.dx * w.dx + w.dy * w.dy) * K
        if (e > limit) {
          const es = limit / e
          w.dx *= es
          w.dy *= es
        }
      }
      fx += x
      fy += y
      let t = w.driven ? torque : 0
      const overS = Math.abs(w.omega * R) - Math.abs(vl)
      if (t * w.omega > 0 && overS > 1 + 0.12 * Math.abs(vl)) t *= 0.12 // traction control
      w.omega += ((t - x * R) / I) * h
      // Brakes, eased off just before the wheel locks.
      let b = stop
      if (braking && !c.brake && Math.abs(vl) > 2 && Math.abs(w.omega * R) < Math.abs(vl) * 0.82) b *= 0.1
      const d = (b / I) * h
      w.omega = Math.abs(w.omega) <= d ? 0 : w.omega - Math.sign(w.omega) * d
    }
    fx /= SUBSTEPS
    fy /= SUBSTEPS
    w.slip = slide * Math.min(1, load / (share * GRAVITY))
    w.angle += w.omega * dt
    _force.copy(n).multiplyScalar(load)
    body.addForceAtPoint(_force, w.point, false)
    _drag.copy(_forward).multiplyScalar(fx).addScaledVector(_right, fy)
    _at.copy(w.point).addScaledVector(n, height)
    body.addForceAtPoint(_drag, _at, !!c.throttle)
    if (push) {
      _force.negate().sub(_drag)
      push.addForceAtPoint(_force, w.point, true)
    }
  }
}

/** The air holds back everything that moves, with or without wheels. */
export function resist(m: Machine, frameBody: RAPIER_NS.RigidBody) {
  const lv = frameBody.linvel()
  const s2 = lv.x * lv.x + lv.y * lv.y + lv.z * lv.z
  if (s2 > 4) {
    const k = -0.6 * m.area * Math.sqrt(s2)
    _linvel.set(lv.x * k, lv.y * k, lv.z * k)
    frameBody.addForce(_linvel, false)
  }
}

/** Gearbox model for sound and the rev counter. */
export function powertrain(m: Machine, c: Controls, dt: number) {
  const drivers = m.drivenWheels,
    n = drivers.length
  let spin = 0,
    anyContact = false
  for (let i = 0; i < n; i++) {
    const w = drivers[i]
    spin += Math.abs(w.omega)
    if (w.contact) anyContact = true
  }
  if (n) spin /= n
  const rpmAt = (g: number) => (spin * GEARS[g] * 3.6 * 30) / Math.PI
  if (rpmAt(m.gear) > m.redline * 0.93 && m.gear < GEARS.length - 1) m.gear++
  else if (m.gear > 0 && rpmAt(m.gear - 1) < m.redline * 0.68) m.gear--
  const airborne = m.wheels.length > 0 && !anyContact
  const target = Math.min(m.redline, Math.max(850, rpmAt(m.gear), Math.abs(c.throttle) * (airborne ? m.redline : 2200)))
  m.rpm += (target - m.rpm) * Math.min(1, dt * 11)
  m.load += (Math.abs(c.throttle) - m.load) * Math.min(1, dt * 9)
}
