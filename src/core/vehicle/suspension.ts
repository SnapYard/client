import type RAPIER_NS from '@dimforge/rapier3d-compat'
import { Quaternion, Vector3 } from 'three'
import type { Part } from '../build.ts'
import { GRAVITY } from '../units.ts'
import type { Vehicles } from '../vehicle.ts'
import type { Machine } from './types.ts'

const SIDEWAYS = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -Math.PI / 2)
const ROUND = 0.03

// Reused for one machine at a time, from measuring travel to applying tire forces.
interface Patch {
  axis: Vector3
  velocity: Vector3
  height: number
  push: RAPIER_NS.RigidBody | null
  built: boolean
}
const patches: Patch[] = []
const _rot = new Quaternion(),
  _turn = new Quaternion(),
  _pose = new Quaternion()
const _up = new Vector3(),
  _right = new Vector3(),
  _negUp = new Vector3(),
  _origin = new Vector3(),
  _com = new Vector3(),
  _center = new Vector3(),
  _start = new Vector3(),
  _arm = new Vector3(),
  _cross = new Vector3()

function castShape(vehicles: Vehicles, p: Part) {
  let s = vehicles.casts.get(p.def.id)
  if (!s)
    vehicles.casts.set(
      p.def.id,
      (s = new vehicles.build.rapier.RoundCylinder(p.def.wheel!.width / 2 - ROUND, p.def.wheel!.radius - ROUND, ROUND)),
    )
  return s
}

/** Measure both sides before applying any tire forces. */
export function suspend(vehicles: Vehicles, m: Machine, share: number, dt: number) {
  const { physics, byCollider } = vehicles.build
  vehicles.activeMachine = m
  for (let wi = 0; wi < m.wheels.length; wi++) {
    const w = m.wheels[wi]
    const link0 = w.part.links[0],
      g = link0.group,
      body = g.body
    const spec = w.part.def.wheel!,
      axle = w.axle.part.def.axle!,
      R = spec.radius

    w.contact = false
    w.load = 0

    if (g.fixed) continue
    const br = body.rotation(),
      bt = body.translation(),
      bc = body.worldCom()
    _rot.set(br.x, br.y, br.z, br.w)
    _origin.set(bt.x, bt.y, bt.z)
    _com.set(bc.x, bc.y, bc.z)
    _up.copy(w.up).applyQuaternion(_rot)
    _center.copy(w.center).applyQuaternion(_rot).add(_origin)
    _turn.setFromAxisAngle(w.up, -w.steer)
    _right.set(w.side, 0, 0).applyQuaternion(link0.quat).applyQuaternion(_turn).applyQuaternion(_rot)
    const droop = axle.sag,
      bump = axle.travel - axle.sag
    _start.copy(_center).addScaledVector(_up, bump)
    _pose.copy(_rot).multiply(_turn).multiply(link0.quat).multiply(SIDEWAYS)
    _negUp.copy(_up).negate()
    const hit = physics.castShape(
      _start,
      _pose,
      _negUp,
      castShape(vehicles, w.part),
      0,
      axle.travel,
      true,
      undefined,
      undefined,
      undefined,
      undefined,
      vehicles.wheelFilter,
    )
    const n = w.normal
    let compression = 0
    if (hit) {
      n.set(hit.normal1.x, hit.normal1.y, hit.normal1.z)
      compression = axle.travel - hit.time_of_impact
      if (hit.time_of_impact < 1e-4 && (n.lengthSq() < 0.5 || n.dot(_up) < 0.1)) n.copy(_up)
      // The load moves toward the shoulder as a sprung wheel leans. The cast's own
      // contact point can jump between the two edges even on flat ground.
      const camber = n.dot(_right)
      const shoulder = axle.springs ? Math.max(-1, Math.min(1, camber * 10)) * (spec.width / 2 - ROUND) : 0
      w.point
        .copy(n)
        .addScaledVector(_right, -camber)
        .normalize()
        .multiplyScalar(-R)
        .addScaledVector(_right, -shoulder)
        .add(_start)
        .addScaledVector(_up, -hit.time_of_impact)
      // A wall is for the solid core to deal with, not the spring.
      if (n.dot(_up) < 0.12) compression = 0
    }
    w.stroke = compression - droop
    w.lift += (w.stroke - w.lift) * (axle.springs ? 0.8 : 0.5)
    if (!hit || compression <= 0) continue
    w.contact = true
    const patch = (patches[wi] ??= {
      axis: new Vector3(),
      velocity: new Vector3(),
      height: 0,
      push: null,
      built: false,
    })
    patch.axis.copy(_right)
    patch.built = byCollider.has(hit.collider.handle)
    const other = hit.collider.parent()
    patch.push = other?.isDynamic() ? other : null
    const velocity = patch.velocity
    const vp = body.velocityAtPoint(w.point)
    velocity.set(vp.x, vp.y, vp.z)
    if (patch.push) {
      const op = patch.push.velocityAtPoint(w.point)
      velocity.x -= op.x
      velocity.y -= op.y
      velocity.z -= op.z
    }

    // Effective mass at this wheel limits the spring force on small, light builds.
    _arm.copy(w.point).sub(_com)
    const height = Math.max(0, -_arm.dot(n))
    // The suspension links carry tire forces into the frame just below the hub.
    patch.height = axle.springs ? Math.min(height, Math.max(0.22 * height, 0.8 * R)) : height * 0.22
    const inertia = body.effectiveWorldInvInertia().elements
    _cross.crossVectors(_arm, n)
    const ix = inertia[0] * _cross.x + inertia[1] * _cross.y + inertia[2] * _cross.z
    const iy = inertia[1] * _cross.x + inertia[3] * _cross.y + inertia[4] * _cross.z
    const iz = inertia[2] * _cross.x + inertia[4] * _cross.y + inertia[5] * _cross.z
    const meff = 1 / (body.invMass() + _cross.x * ix + _cross.y * iy + _cross.z * iz)
    const lean = Math.max(0.35, n.dot(_up))
    const k = Math.min((share * GRAVITY) / axle.sag, (0.2 * meff) / (dt * dt))
    const damp = Math.min(2 * axle.damping * Math.sqrt(k * share), (0.45 * meff) / dt)
    const closing = -velocity.dot(n) / lean
    // A damper resists body roll, then its valve opens on a sharp bump.
    const speed = axle.springs ? closing / (1 + Math.abs(closing) / 4) : closing
    let load = k * compression + damp * speed * (closing > 0 ? 0.7 : 1.15)
    const over = compression - axle.travel * 0.85
    if (over > 0) load += Math.min(k * 5, (0.25 * meff) / (dt * dt)) * over
    w.load = Math.max(0, Math.min(load / lean, share * GRAVITY * 9))
  }

  // The anti-roll bar shifts load across a pair of tires. It cannot add weight,
  // pull on the road or work across a missing wheel.
  for (const w of m.wheels) {
    const other = w.opposite
    if (!other || !w.contact || !other.contact) continue
    const axle = w.axle.part.def.axle!
    const rate = (share * GRAVITY) / axle.sag
    const transfer = Math.max(-w.load, Math.min(other.load, (w.stroke - other.stroke) * rate * axle.bar!))
    w.load += transfer
    other.load -= transfer
  }
  return patches
}
