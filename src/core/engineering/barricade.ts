import type Rapier from '@dimforge/rapier3d-compat'
import { targets } from './sites.ts'
import type { Rig } from './test-rig.ts'

// Each masonry section remains joined until the anchors shear. No impulse or
// velocity is prescribed for the car, including after a failed strike.
export const rowPitch = 0.496,
  halfWidth = 1.56,
  clearAfter = 1.38
export const sectionHeight = (n: number, top: boolean) =>
  (top ? Math.ceil((n + 4) / 2) : Math.floor((n + 4) / 2)) * rowPitch
export const sectionY = (n: number, top: boolean) => sectionHeight(n, top) / 2 + (top ? sectionHeight(n, false) : 0)
const round = (x: number) => Math.round(x * 1000) / 1000
export class Barricade {
  private rig: Rig
  private n: number
  private distance: number
  private panel: Rapier.RigidBody
  private rubble: Rapier.RigidBody[] = []
  private stiffness: number
  private strength: number
  private first = -1
  private broken = -1
  constructor(rig: Rig, n: number) {
    this.rig = rig
    this.n = n
    this.distance = targets[n]
    const { world, api } = rig
    const rows = n + 4,
      h = rows * rowPitch
    this.stiffness = rows * 165000
    this.strength = 0.26 + n * 0.006
    this.panel = world.createRigidBody(
      api.RigidBodyDesc.dynamic()
        .setTranslation(0, h / 2, -this.distance)
        .lockRotations()
        .enabledTranslations(false, false, true)
        .setCcdEnabled(true),
    )
    world.createCollider(
      api.ColliderDesc.cuboid(2 * halfWidth, h / 2 - 0.015, 0.29)
        .setMass(rows * 57)
        .setFriction(0.45),
      this.panel,
    )
  }
  get stopped() {
    return this.first >= 0 && this.broken < 0 && this.rig.run.t - this.first > 0.32
  }
  before() {
    if (this.broken >= 0) {
      for (const block of this.rubble) {
        block.resetForces(false)
        block.resetTorques(false)
      }
      return
    }
    const b = this.panel
    const offset = b.translation().z + this.distance
    b.resetForces(false)
    if (Math.abs(offset) > 1e-6 || Math.abs(b.linvel().z) > 1e-5)
      b.addForce({ x: 0, y: 0, z: -offset * this.stiffness - (this.n + 4) * 1080 * b.linvel().z }, true)
  }
  /** The bending mounts let go at a measured displacement. Compressed
   * springs and the moving wall supply the fragments' sideways and forward motion. */
  private fracture(offset: number) {
    const { api, world, run } = this.rig
    const n = this.n,
      b = this.panel
    this.broken = run.detail = run.t
    run.stage++
    const v = b.linvel().z
    const release = Math.sqrt(this.stiffness / b.mass()) * offset
    world.removeRigidBody(b)
    for (const top of [false, true])
      for (const side of [-1, 1]) {
        const h = sectionHeight(n, top)
        const chunk = world.createRigidBody(
          api.RigidBodyDesc.dynamic()
            .setTranslation(side * halfWidth, sectionY(n, top), -this.distance - offset)
            .setLinvel(side * release * (top ? 0.53 : 0.66), release * (top ? 0.4 : 0.18), v)
            .setAngvel({ x: top ? -1.3 : -0.45, y: side * 1.6, z: side * (top ? 1.8 : -0.85) })
            .setCcdEnabled(true),
        )
        world.createCollider(
          api.ColliderDesc.cuboid(halfWidth - 0.01, h / 2 - 0.014, 0.285)
            .setMass((57 * h) / rowPitch / 2)
            .setFriction(0.54)
            .setRestitution(0.19),
          chunk,
        )
        this.rubble.push(chunk)
      }
  }
  /** Just one offset for an intact panel, otherwise break time and four
   * measured transforms. Positions are relative to the wall, in meters. */
  after(): number[] {
    const { run, world } = this.rig
    if (this.broken < 0) {
      const offset = -(this.panel.translation().z + this.distance)
      if (offset > 0.002) {
        if (this.first < 0) this.first = run.t
        run.measure = offset
        run.peak = Math.max(offset, run.peak)
      }
      if (offset < this.strength || run.time > 0) return [round(offset)]
      this.fracture(offset)
    }
    if (run.t - this.broken >= clearAfter) {
      for (const b of this.rubble) world.removeRigidBody(b)
      this.rubble.length = 0
      return []
    }
    const row = [round(this.broken)]
    for (const b of this.rubble) {
      const p = b.translation(),
        q = b.rotation()
      row.push(round(p.x), round(p.y), round(p.z + this.distance), round(q.x), round(q.y), round(q.z), round(q.w))
    }
    return row
  }
}
