import { cranes, crate } from './freight.ts'
import type Rapier from '@dimforge/rapier3d-compat'
import { Quaternion, Vector3 } from 'three'
import type { Engineering } from '../engineering.ts'
import type { Terrain } from '../terrain.ts'
import { hall, sites, point, benches, targets, SPAN, PANEL, type Job } from './sites.ts'
import { floorOf, restHeight, roadTop } from './layout.ts'
import { cabinCount } from './cable.ts'
import { rolling, sailing } from './rig.ts'
import type { Run } from './test-rig.ts'

const vertical = new Vector3(0, 1, 0)
const offset = new Vector3(),
  angle = new Quaternion()

/**
 * The host and each spectator see the same solid course. A test rig lives
 * separately so a spectator can't add weight to a bridge or shove a car.
 * Only real fittings affect these shapes, never a pointer preview.
 */
export class Fixtures {
  private decks: Rapier.Collider[] = []
  private walls: Rapier.Collider[] = []
  private cargo: Rapier.Collider[] = []
  private cabins: Rapier.Collider[] = []
  private trophy: Rapier.Collider
  private tools = new Map<Job, { body: Rapier.Collider; turn: Quaternion }>()
  private revision = -1
  private water: { x: number; z: number; radius: number; level: number }
  constructor(api: typeof Rapier, physics: Rapier.World, terrain: Terrain) {
    const box = (w: number, h: number, d: number, x: number, y: number, z: number, yaw = 0) => {
      const shape = api.ColliderDesc.cuboid(w / 2, h / 2, d / 2)
        .setTranslation(x, y, z)
        .setRotation(angle.setFromAxisAngle(vertical, yaw))
      const c = physics.createCollider(shape)
      terrain.solid.add(c.handle)
      return c
    }
    for (let i = 0; i < cabinCount; i++) this.cabins.push(box(2.565, 3.03, 3.574, 0, 0, 0))
    for (let i = 0; i < cranes.length; i++) this.cargo.push(box(crate.width, crate.height, crate.depth, 0, 0, 0))
    const pedestal = point(hall, 1.52, 0.882, 12)
    this.trophy = box(1.12, 1.39, 1.12, pedestal.x, pedestal.y, pedestal.z)
    for (let i = 0; i < 6; i++) {
      const p = point(sites.bridge, 0, roadTop - 0.16, -SPAN - (i + 0.5) * PANEL)
      this.decks.push(box(PANEL, 0.32, 4.24, p.x, p.y, p.z))
    }
    for (const [i, z] of targets.entries()) {
      const h = (4 + i) * 0.496,
        p = point(sites.derby, 0, roadTop + h / 2, -z)
      this.walls.push(box(6.39, h, 0.53, p.x, p.y, p.z))
    }
    for (const j of benches) {
      const p = sites[j]
      const turn = new Quaternion().setFromAxisAngle(vertical, p.yaw)
      const body = rolling(j)
        ? box(2.61, 1.21, 4.21, p.x, p.y, p.z)
        : sailing(j)
          ? box(2.8, 0.74, 4.22, p.x, p.y, p.z)
          : j === 'egg'
            ? box(1.77, 2.42, 1.77, p.x, p.y, p.z)
            : box(4.02, 0.59, 4.02, p.x, p.y, p.z)
      this.tools.set(j, { body, turn })
    }
    const { x, z, y } = sites.flood
    this.water = terrain.pool = { x, z, level: y, radius: 13.27 }
  }
  private pose(j: Job, r: Run | null) {
    const { body, turn } = this.tools.get(j)!
    const site = sites[j]
    const extra = j === 'flood' ? (r?.detail ?? 0) : 0
    const pos = point(site, r?.x ?? 0, (r?.y ?? restHeight(j)) + floorOf(j) + extra, r?.z ?? 0)
    if (r) angle.set(r.qx, r.qy, r.qz, r.qw).premultiply(turn)
    else angle.copy(turn)
    const middle = rolling(j) ? -0.093 : sailing(j) ? -0.218 : j === 'lift' ? 0.27 : 0.25
    body.setRotation(angle)
    body.setTranslation(offset.set(0, middle, 0).applyQuaternion(angle).add(pos))
    if (j === 'flood') this.water.level = site.y + extra
  }
  update(state: Engineering, time: number) {
    // The cranes and cable run even when nobody is changing a blueprint.
    state.freight.step(time)
    for (let i = 0; i < this.cargo.length; i++) {
      const arm = state.freight.arms[i]
      this.cargo[i].setTranslation(arm.cargo)
      this.cargo[i].setRotation(angle.setFromAxisAngle(vertical, arm.turn))
    }
    state.ropeway.step(time)
    for (let i = 0; i < this.cabins.length; i++) {
      const c = state.ropeway.cars[i]
      this.cabins[i].setTranslation(c.center)
      this.cabins[i].setRotation(c.rotation)
    }
    if (this.revision === state.revision) return
    this.revision = state.revision
    this.trophy.setEnabled(state.trophy)
    for (const j of benches) {
      const p = state.at(j),
        live = state.shown(j),
        r = live?.done ? null : live
      this.pose(j, r)
      if (j === 'bridge')
        this.decks.forEach((c, i) => c.setEnabled(!!p.design[i] && (!r?.stage || Math.abs(i - r.stage + 1) > 1)))
      if (j === 'derby') this.walls.forEach((c, i) => c.setEnabled(i >= (r?.stage ?? 0)))
    }
  }
}
