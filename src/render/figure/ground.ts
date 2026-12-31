// What the boots of figure/stride.ts stand on: rays down through the physics, past every figure and whatever is not solid.
import type RAPIER_NS from '@dimforge/rapier3d-compat'
import { LEDGE } from '../../core/character/shape.ts'
import type { Sim } from '../../core/sim.ts'
import type { Spot } from './stride.ts'

/** Look the same distance down as up. Across a slope the other boot can still be on the lower tile. */
const UP = LEDGE + 0.08,
  /** Only the land and its low mounds can have such tall steps. */
  OTHER = 0.5,
  /** Rapier's flag for leaving sensors out. */
  NO_SENSORS = 8

/** What is under somebody's boots, as the physics has it. */
export class Under {
  /** Set by the ground under the hips, cleared if a boot also finds a stair, a vehicle or a prop. */
  land?: Sim['terrain']
  /** Above 0 on something built, and for a moment after it. */
  built = 0
  /** For a moment after the last mound, the boot must sample the actual rock or bush above the tile. */
  mound = 0
  private readonly sim: Sim
  private readonly ray: RAPIER_NS.Ray
  private readonly solid = (c: RAPIER_NS.Collider) => !this.sim.build.figures.has(c.handle)
  constructor(sim: Sim) {
    this.sim = sim
    this.ray = new sim.build.rapier.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 })
  }
  private hit(x: number, y: number, z: number, down: number) {
    Object.assign(this.ray.origin, { x, y, z })
    return this.sim.physics.castRay(this.ray, down, true, NO_SENSORS, undefined, undefined, undefined, this.solid)
  }
  /** Whether this is the land itself: a tile of it or open sand. */
  private ours(handle: number) {
    const land = this.sim.terrain
    return !!land && (land.tiles.has(handle) || land.dunes.has(handle))
  }
  /** How high the ground is here, near the height `y` of the figure's feet. A wall that starts at the ray's own height is no ground. */
  readonly at = (x: number, z: number, y: number) => {
    const hit = this.hit(x, y + UP, z, 2 * UP)
    if (hit && this.sim.terrain && !this.ours(hit.collider.handle)) {
      // A stair sighted while planning the next step may not be under the hips for several frames.
      if (this.sim.terrain.mounds.has(hit.collider.handle)) this.mound = 0.25
      else {
        this.built = 0.35
        this.land = undefined
      }
    }
    if (!hit || hit.timeOfImpact <= 0) return null
    if (
      Math.abs(hit.timeOfImpact - UP) > OTHER &&
      !this.ours(hit.collider.handle) &&
      !this.sim.terrain?.mounds.has(hit.collider.handle)
    )
      return null
    return y + UP - hit.timeOfImpact
  }
  /** How far down the ground is, up to three meters. */
  room({ x, y, z }: Spot) {
    return this.hit(x, y + 0.2, z, 3.2)?.timeOfImpact ?? 3
  }
  /** What the ground itself does here in this moment, if it moves: how far it goes, and how far it turns. */
  drift({ x, y, z }: Spot, dt: number): [x: number, y: number, z: number, spin: number] | null {
    const floor = this.hit(x, y + 0.3, z, 0.8)?.collider,
      body = floor?.parent()
    this.built = Math.max(0, this.built - dt)
    const land = this.sim.terrain,
      onMound = floor && land?.mounds.has(floor.handle)
    this.mound = onMound ? 0.25 : Math.max(0, this.mound - dt)
    this.land = !this.built && floor && (onMound || this.ours(floor.handle)) ? land : undefined
    if (!body || body.isFixed()) return null
    const v = body.velocityAtPoint({ x, y, z })
    return [v.x * dt, v.y * dt, v.z * dt, body.angvel().y * dt]
  }
}
