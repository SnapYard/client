import type RAPIER from '@dimforge/rapier3d-compat'
import { Quaternion, Vector3 } from 'three'
import { BuildWorld } from '../build.ts'
import { colorIndex, def } from '../catalog.ts'
import { GRAVITY, PLATE, STEP } from '../units.ts'
import { Vehicles } from '../vehicle.ts'
import { NO_ROOFS } from '../calm.ts'
import { float } from '../water.ts'
import { fitPose, frame, hull, wheelsFor, sailing, tireKey } from './rig.ts'
import type { Job } from './sites.ts'

export type Physics = typeof RAPIER
/** Whole percentages. Keep each set of bridge readings immutable so a replay sample can hold it. */
export type Run = ReturnType<typeof fresh> & {
  bays?: readonly number[]
  peaks?: readonly number[]
  walls?: readonly (readonly number[])[]
  /** Position and quaternion of each released bridge panel, starting one bay before the break. */
  panels?: readonly number[]
  /** Left then right on each axle, front first. Lift, steering, spin and slip per wheel. */
  tires?: readonly number[]
}
export type Trial = { run: Run; step: () => void; dispose: () => void }
export const fresh = () => ({
  t: 0,
  time: 0,
  x: 0,
  y: 0,
  z: 0,
  qx: 0,
  qy: 0,
  qz: 0,
  qw: 1,
  roll: 0,
  front: 0,
  back: 0,
  steer: 0,
  contact: false,
  rpm: 0,
  load: 0,
  progress: 0,
  speed: 0,
  measure: 0,
  peak: 0,
  stage: 0,
  detail: 0,
  done: false,
  pass: false,
  bonus: false,
  note: '',
})
export function finish(r: Run, pass: boolean, bonus: boolean, note = '') {
  if (r.done) return
  if (pass) r.progress = 1
  r.time ||= r.t
  r.done = true
  r.pass = pass
  r.bonus = pass && bonus
  r.note = note
}
export const tilt = (r: Run) => (Math.acos(Math.min(1, Math.max(-1, 1 - 2 * (r.qx ** 2 + r.qz ** 2)))) * 180) / Math.PI
export function measure(r: Run, body: RAPIER.RigidBody) {
  const p = body.translation(),
    q = body.rotation()
  r.x = p.x
  r.y = p.y
  r.z = p.z
  r.qx = q.x
  r.qy = q.y
  r.qz = q.z
  r.qw = q.w
  if (!Number.isFinite(r.x + r.y + r.z + r.qw)) {
    Object.assign(r, fresh())
    finish(r, false, false, 'The rig came apart. Try a more balanced build.')
  }
}
export const wheelSlot = (front: boolean, side: number) => (front ? 0 : 8) + (side < 0 ? 0 : 4)
export const limit = (x: number) => Math.max(-1, Math.min(1, x))

/** The build board and the test use exactly the same catalog assembly and wheel pins. */
export function assemble(build: BuildWorld, job: Job, design: number[]) {
  const d = wheelsFor(job, design)
  const water = sailing(job)
  const jack = build.place(
    'jack',
    2,
    { pos: new Vector3(0, -def('jack').h * PLATE, 0), quat: new Quaternion() },
    null,
    'ground',
    false,
  )!
  const up = new Vector3(0, 1, 0)
  for (const f of water ? hull(job, d) : frame(job, design)) {
    const { x, y, z, yaw } = fitPose(f)
    const pose = { pos: new Vector3(x, y, z), quat: new Quaternion().setFromAxisAngle(up, yaw) }
    const p = build.place(f[0], colorIndex(f[1]), pose, null, null, false)
    if (!p) throw new Error('Detached fitting: ' + f[0])
    if (p.def.axle)
      for (const pin of p.def.connectors) {
        if (pin.type !== 'pin') continue
        const quat = new Quaternion().setFromAxisAngle(up, pin.dir.x < 0 ? Math.PI : 0)
        const id = tireKey(d[z < 0 ? 2 : 4])
        if (!build.place(id, colorIndex('Light Gray'), { pos: pin.pos.clone().add(pose.pos), quat }, null, null, false))
          throw new Error('Loose wheel')
      }
  }

  return jack
}

/** A private set of test bodies. Same physics and motors as free build. Nothing else on the island can push a test vehicle. */
export class Rig {
  readonly run: Run = fresh()
  readonly world: RAPIER.World
  readonly api: Physics
  readonly body: RAPIER.RigidBody
  private wing = 0
  readonly vehicles: Vehicles
  readonly machine: NonNullable<ReturnType<Vehicles['machineOf']>>
  constructor(api: Physics, job: Job, design: number[]) {
    this.api = api
    const world = (this.world = new api.World({ x: 0, y: -GRAVITY, z: 0 }))
    world.timestep = STEP
    world.numSolverIterations = 6
    const build = new BuildWorld(api, world, null)
    const d = wheelsFor(job, design)
    const water = sailing(job)
    const jack = assemble(build, job, design)
    build.release(jack.links[0])
    this.vehicles = new Vehicles(build)
    const machine = (this.machine = this.vehicles.machines[0])
    if (!machine?.seat || machine.groups.size !== 1 || machine.parts.size !== build.parts.size)
      throw new Error('Disconnected kit')
    const b = (this.body = machine.frameLink.group.body)
    b.setTranslation({ x: 0, y: water ? 0.69 : 1.06, z: 0 }, true)
    machine.occupied = true
    this.mass(65, 0, 0.43, 0.26, 0.32, 0.52, 0.32)
    if (!water) {
      if (d[6] === 1) this.wing = d[3] === 3 ? 1.4 : 1.75
      // Low range on the driven trail tires. The reduction raises torque, not engine power.
      if (d[4] === 3) {
        machine.torque *= 1.48
        machine.redline /= 1.48
      }
      // The compact Breakaway Yard chassis gets the shorter final drive.
      // Trade top speed for pull between walls, without adding engine power.
      if (job === 'derby' && d[1] === 3 && d[3] === 3) {
        machine.torque *= 1.045
        machine.redline /= 1.045
      }
      if (job === 'bridge') this.mass(1000, 0, 0.67, 1.38, 1.8, 1.05, 1.1)
      if (job === 'climb') this.mass(120, 0, 0.79, 1.01, 1.26, 0.89, 0.61)
    }
    b.recomputeMassPropertiesFromColliders()
    measure(this.run, b)
  }
  mass(kg: number, x: number, y: number, z: number, w: number, h: number, d: number) {
    this.world.createCollider(
      this.api.ColliderDesc.cuboid(w / 2, h / 2, d / 2)
        .setMass(kg)
        .setTranslation(x, y, z),
      this.body,
    )
  }
  move(throttle: number, steer = 0, brake = false) {
    const { body: b, machine: m, run: r, vehicles: v } = this
    b.resetForces(false)
    b.resetTorques(false)
    m.controls.throttle = limit(throttle)
    m.controls.steer = limit(steer)
    m.controls.brake = brake
    if (this.wing && r.speed > 0) {
      const up = new Vector3(0, 1, 0).applyQuaternion(b.rotation())
      const tail = new Vector3(0, 0.84, this.wing).applyQuaternion(b.rotation()).add(b.translation())
      b.addForceAtPoint(up.multiplyScalar(-0.94 * r.speed ** 2), tail, true)
    }
    v.update(STEP, r.t)
    if (m.marine.length) float(m.frameLink.group, r.t, STEP, NO_ROOFS)
    this.world.step()
    measure(r, b)
    r.t += STEP
    r.speed = m.speed
    r.contact = m.wheels.some(w => w.contact)
    r.rpm = Math.min(9900, m.rpm)
    r.load = m.marine.length ? Math.max(Math.abs(throttle), 0.5 * Math.abs(steer)) : m.load
    r.roll += m.speed * STEP
    r.steer = m.steer
    if (m.wheels.length) {
      // The physics engine groups wheels by topology. Use the actual pin
      // locations so a different assembly order cannot swap the two axles.
      const tires: number[] = []
      for (const w of m.wheels) {
        const n = wheelSlot(w.center.z < 0, w.center.x)
        tires[n] = w.lift
        tires[n + 1] = w.steer
        tires[n + 2] = w.angle
        tires[n + 3] = w.slip
      }
      r.tires = tires
      r.front = (tires[0] + tires[4]) * 0.5
      r.back = (tires[8] + tires[12]) * 0.5
    }
  }
  dispose() {
    this.world.free()
  }
}
