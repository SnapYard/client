import { Vector3 } from 'three'
import { BuildWorld, type Part, type Pose } from '../build.ts'
import { Snapper } from '../snap.ts'
import { STUD, PLATE } from '../units.ts'
import { checkLoad, placement, stride, cargoNeeded, remaining, capacity } from './delivery.ts'
import { sites } from './sites.ts'
import { roadTop, restHeight } from './layout.ts'
import { assemble, type Physics } from './test-rig.ts'

/** A stationary copy of one bench for the normal builder's ray and stud solver.
 * It never enters the open island's build collection, undo history or garage. */
export class Jig {
  readonly origin = new Vector3().copy(sites.delivery).add(new Vector3(0, roadTop + restHeight('delivery'), 0))
  readonly build: BuildWorld
  readonly snapper: Snapper
  private own: Part[]
  private design: number[]
  private suggested?: { slot: number; turn: number; point: Vector3 | null }
  private builder: number
  constructor(api: Physics, design: number[], builder = 0) {
    this.builder = builder
    this.design = design
    const world = new api.World({ x: 0, y: 0, z: 0 })
    const build = (this.build = new BuildWorld(api, world, null))
    assemble(build, 'delivery', design)
    this.snapper = new Snapper(build)
    this.own = [...build.parts.values()].slice(build.parts.size - design.length / stride)
    // Populate Rapier's query tree before the very first pointer event.
    world.step()
  }
  get hasParts() {
    return this.own.length > 0
  }
  get ready() {
    return !cargoNeeded(this.design)
  }
  /** Divide the initial work without reserving parts. Anyone can still finish alone. */
  start() {
    if (!this.design.length && this.builder >= 3 && this.builder <= 4) return this.builder - 1
    return this.next(this.builder && remaining(this.design, 1) ? 1 : -1)
  }
  next(slot: number) {
    if (this.design.length === stride * capacity) return -1
    if (slot >= 0 && remaining(this.design, slot)) return slot
    if (remaining(this.design, 0)) return 0
    return remaining(this.design, 1) ? 1 : -1
  }
  /** Starting hint only. A turn still belongs to the player. */
  hint(slot: number, turn: number) {
    if (slot !== 0 && slot !== 1) return null
    if (this.suggested?.slot !== slot || this.suggested.turn !== turn)
      this.suggested = { slot, turn, point: this.spot(slot, turn) }
    // Projecting it into the current camera mutates the vector.
    return this.suggested.point?.clone() ?? null
  }
  private spot(slot: number, turn: number) {
    const spots =
      slot === 0
        ? [
            [0, -6],
            [0, -10],
            [0, 8],
          ]
        : turn % 2
          ? [
              [-2, 8],
              [2, 8],
              [-2, -8],
              [2, -8],
            ]
          : [
              [0, 6],
              [0, 10],
              [0, -10],
              [0, -4],
            ]
    if (slot === 1 && this.builder > 0 && this.builder % 2 === 0) [spots[0], spots[1]] = [spots[1], spots[0]]
    for (const [x, z] of spots)
      if (!checkLoad([...this.design, slot, x, 1, z, turn]))
        return new Vector3((x * STUD) / 2, PLATE, (z * STUD) / 2).add(this.origin)
    return null
  }
  index(part: Part) {
    return this.own.indexOf(part)
  }
  proposal(id: string, pose: Pose) {
    const piece = placement(id, pose.pos, pose.quat)
    return piece ? checkLoad([...this.design, ...piece]) : 'Use a flat piece on the studs'
  }
  dispose() {
    this.build.physics.free()
  }
}
