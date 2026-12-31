import { Quaternion, Vector3 } from 'three'
import { GRAVITY, PLATE, STEP } from '../units.ts'
import { type Physics, finish, fresh, measure, tilt } from './test-rig.ts'

export const legs = [
  [-1, -1],
  [1, -1],
  [-1, 1],
  [1, 1],
]
export const generatorX = (trim: number) => [0.33, -0.02, 0.68][trim]
export const forceOf = (kind: number) => [0, 2500, 9000, 5000][kind]

/** Independent test worlds put the centers of mass, forces and moments in meters at the workbench origin. */
function apparatus(api: Physics, height: number, width: number, h: number, kg: number, x = 0, pad = false) {
  const world = new api.World({ x: 0, y: -GRAVITY, z: 0 })
  world.timestep = STEP
  const body = world.createRigidBody(
    api.RigidBodyDesc.dynamic().setTranslation(0, height, 0).setAngularDamping(1.77).setCcdEnabled(true),
  )
  world.createCollider(
    api.ColliderDesc.cuboid(width / 2, h / 2, width / 2)
      .setTranslation(x, h / 2, 0)
      .setMass(kg),
    body,
  )
  const drop = pad ? 0.225 : 0
  world.createCollider(api.ColliderDesc.cuboid(12, 0.25, 12).setTranslation(0, -0.25 - drop, 0))
  if (pad) {
    // Bevel from the edge of the raised helipad down to the dock paving.
    const points = [0, 0, 0],
      triangles: number[] = []
    for (let i = 0; i < 32; i++) {
      const x = Math.cos((i * Math.PI) / 16),
        z = Math.sin((i * Math.PI) / 16)
      points.push(5.5 * x, 0, 5.5 * z, 6.36 * x, -drop, 6.36 * z)
      const a = i * 2 + 1,
        b = ((i + 1) % 32) * 2 + 1
      triangles.push(0, b, a, a, b, b + 1, a, b + 1, a + 1)
    }
    world.createCollider(
      api.ColliderDesc.trimesh(
        new Float32Array(points),
        new Uint32Array(triangles),
        api.TriMeshFlags.FIX_INTERNAL_EDGES_TWO_SIDED,
      ),
    )
  }
  return { body, world }
}
export class Lift {
  readonly run = fresh()
  private rig: ReturnType<typeof apparatus>
  private forces: number[]
  private total: number
  private holding = 0
  constructor(api: Physics, d: number[]) {
    this.rig = apparatus(api, 0, 1.95, 1.54, 1800, generatorX(d[4]), true)
    const { world, body } = this.rig
    this.forces = d.slice(0, 4).map(forceOf)
    this.total = this.forces.reduce((a, b) => a + b)
    world.createCollider(api.ColliderDesc.cuboid(2, 0.1, 2).setTranslation(0, 0.1, 0).setMass(110), body)
    for (const [i, [x, z]] of legs.entries())
      if (d[i])
        world.createCollider(
          api.ColliderDesc.cuboid(0.33, 0.2, 0.33)
            .setTranslation(x * 1.63, 0.37, z * 1.63)
            .setMass([0, 7, 34, 14][d[i]]),
          body,
        )
    body.recomputeMassPropertiesFromColliders()
    body.setAngularDamping(2.74)
    measure(this.run, body)
  }
  step() {
    const r = this.run,
      { world, body } = this.rig
    body.resetForces(true)
    body.resetTorques(true)
    if (r.time) return this.powerDown()
    const q = new Quaternion(r.qx, r.qy, r.qz, r.qw)
    const vy = body.linvel().y,
      weight = body.mass() * GRAVITY
    const throttle = Math.min(
      1,
      r.t * 1.14,
      Math.max(0, (weight + body.mass() * (Math.min(4.7, (14.52 - r.y) * 2) - vy) * 2.7) / this.total),
    )
    this.forces.forEach((n, i) => {
      if (n <= 0) return
      const [x, z] = legs[i]
      const at = new Vector3(x * 1.63, 3.46, z * 1.63).applyQuaternion(q)
      // The virtual lift point sits above the coils, as on the yard's gravity cores.
      body.addForceAtPoint({ x: 0, y: n * throttle, z: 0 }, { x: at.x + r.x, y: at.y + r.y, z: at.z + r.z }, true)
    })
    world.step()
    measure(r, body)
    r.t += STEP
    r.progress = Math.max(r.progress, Math.min(1, r.y / 14))
    r.peak = Math.max(r.peak, tilt(r))
    r.speed = vy
    r.measure = r.y
    r.detail = throttle
    if (r.y >= 14 && Math.abs(vy) < 1 && tilt(r) < 14) this.holding += STEP
    else this.holding = 0
    if (this.holding > 0.6) return finish(r, true, r.peak < 6)
    if (r.peak > 29) r.note = 'The pallet tipped. Match the lift on opposite corners and trim the load.'
    else if ((r.t > 2.85 && r.y < 0.18) || r.t > 12)
      r.note =
        this.total < weight
          ? 'Too heavy. Add more lift and keep it balanced.'
          : 'Shift the generator until it hangs level between the cores.'
    if (r.note) {
      r.time = r.t
      this.holding = 0
      body.setLinearDamping(0.42)
      body.setAngularDamping(3.7)
    }
  }
  /** Keep the cut-off height, and track peak tilt until the load is back down. */
  private powerDown() {
    const { world, body } = this.rig
    const r = this.run
    world.step()
    measure(r, body)
    r.t += STEP
    const v = body.linvel(),
      turn = body.angvel()
    if (r.speed < -1 && v.y - r.speed > 0.6) r.stage = 1
    r.speed = v.y
    r.peak = Math.max(r.peak, tilt(r))
    r.detail = 0
    const still = Math.hypot(v.x, v.y, v.z) < 0.12 && Math.hypot(turn.x, turn.y, turn.z) < 0.11
    // A tipping pallet also slows briefly at the top of its swing.
    this.holding = still ? this.holding + STEP : 0
    if ((r.t - r.time > 0.38 && this.holding > 0.15) || r.t - r.time > 4.5) finish(r, false, false, r.note)
  }
  dispose() {
    this.rig.world.free()
  }
}

export class Egg {
  readonly run = fresh()
  private rig: ReturnType<typeof apparatus>
  private design: number[]
  private first = -1
  private contact = 0
  private api: Physics
  constructor(api: Physics, d: number[]) {
    const kg = 21 + d.reduce((a, b) => a + b, 0) * 0.82
    this.rig = apparatus(api, 21, 0.98, 0.8, kg)
    this.api = api
    this.design = d
    measure(this.run, this.rig.body)
  }
  step() {
    const { world, body } = this.rig,
      r = this.run
    body.resetForces(true)
    body.resetTorques(true)
    const speed = body.linvel().y,
      q = new Quaternion(r.qx, r.qy, r.qz, r.qw)
    const sail = this.design[4]
    const drag = -(0.07 + [0, 1.75, 2.76][sail] * Math.min(1, r.t * 1.6)) * speed * Math.abs(speed)
    body.addForceAtPoint({ x: 0, y: drag, z: 0 }, { x: r.x, y: r.y + 1.45, z: r.z }, true)
    for (const [i, [x, z]] of legs.entries()) {
      const kind = this.design[i]
      if (!kind) continue
      const at = new Vector3(x * 0.63, -1, z * 0.63).applyQuaternion(q).add(new Vector3(r.x, r.y, r.z))
      if (at.y > 0) continue
      if (this.first < 0) this.first = r.t
      const closing = -body.velocityAtPoint(at).y
      // Independent spring, damper and end stop at each foot, in N/m, N·s/m and meters.
      // A skid can flex one plate before it bottoms out. The longer feet can absorb much more.
      const travel = [0, PLATE, 0.5, 0.84][kind]
      const spring = [0, 4500, 1810, 965][kind] * Math.min(-at.y, travel)
      const damper = [0, 190, 125, 101][kind] * closing
      // A crushed foot can no longer return the energy stored in the end stop.
      const stop = Math.max(0, -at.y - travel) * (r.note ? 800 : 55000)
      const force = Math.max(0, spring + damper + stop)
      body.addForceAtPoint({ x: 0, y: force, z: 0 }, at, true)
    }
    body.setAngularDamping(this.first < 0 ? 1.7 : r.note ? 13 : 4.8)
    world.step()
    measure(r, body)
    r.t += STEP
    r.speed = -body.linvel().y
    r.measure = Math.max(0, r.y - 1)
    r.progress = Math.max(r.progress, Math.min(1, 1 - r.measure / 20))
    // A short or missing leg can put a corner of the cradle straight onto the ground.
    // Count that collision too, not just the work done by the springs.
    const impact = Math.max(0, (body.linvel().y - speed) / (STEP * GRAVITY) + 1)
    if (!r.time) r.peak = Math.max(r.peak, impact)
    r.detail = this.first < 0 ? 0 : r.t - this.first
    if (this.first >= 0) r.stage = 1
    if (r.time && !r.note) {
      // The cradle is safe. Let the sail empty and lie down on the mat.
      if (r.detail >= 1.06) finish(r, true, r.peak < 23)
      return
    }
    if (r.note) {
      // The crack decides the score. Let the springs finish their stroke
      // instead of stopping the cradle at its full falling speed.
      const w = body.angvel()
      const still = r.y < 1.05 && Math.abs(r.speed) < 0.16 && Math.hypot(w.x, w.y, w.z) < 0.65
      if ((r.t - r.time > 0.42 && still && (!sail || r.detail >= 1.06)) || r.t - r.time > 1.86)
        finish(r, false, false, r.note)
      return
    }
    if ((r.y < 0.075 && speed < -1) || r.peak >= 32 || tilt(r) > 28) {
      // The feet buckle on failure. The rim and the spilled shell can then
      // touch the mat as the crate tips onto its side.
      const { ColliderDesc } = this.api
      world.createCollider(ColliderDesc.cuboid(0.722, 0.1, 0.722).setTranslation(0, 0.082, 0).setMass(0), body)
      world.createCollider(ColliderDesc.cuboid(0.724, 0.334, 0.53).setTranslation(0, 0.736, 0).setMass(0), body)
      body.setLinearDamping(2.45)
      r.time = r.t
      r.note =
        tilt(r) > 28
          ? 'The cradle tipped. Balance all four legs.'
          : 'The shell cracked. Slow the fall or give the feet more travel.'
      return
    }
    if (this.first >= 0 && Math.abs(speed) < 0.75 && tilt(r) < 16) this.contact += STEP
    else this.contact = 0
    if (this.contact > 0.25) {
      r.time = r.t
      if (!sail || r.detail >= 1.06) finish(r, true, r.peak < 23)
    } else if (r.t > 8) finish(r, false, false, 'Unstable landing. Try matching the corners.')
  }
  dispose() {
    this.rig.world.free()
  }
}
