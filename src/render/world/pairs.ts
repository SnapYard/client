import type * as THREE from 'three'
import type { PairsSpec } from '../../core/puzzles.ts'
import type { Progress } from '../../core/solving.ts'
import type { Sim } from '../../core/sim.ts'
import { STUD } from '../../core/units.ts'
import { boardFrame } from './board.ts'
import { Finale } from './pairs/finale.ts'
import { Pool } from './pairs/pool.ts'
import { Ribbons } from './pairs/ribbon.ts'
import { Stones } from './pairs/stones.ts'
import { surge } from './pairs/timing.ts'

/** How near the wall, in meters, its light is drawn at all. */
const NEAR = 75
interface Lit {
  wall: Progress
  /** Across the wall, up it, and out of it, from its lower left corner. */
  group: THREE.Group
  out: THREE.Vector3
  ribbons: Ribbons
  stones: Stones
  finale: Finale
  pool: Pool
}

/** The light on every wall whose stones are joined in pairs. It is drawn over whatever the players built there, from what the simulation says is linked. */
export class PairWalls {
  readonly materials: THREE.Material[] = []
  private readonly walls: Lit[]

  constructor(scene: THREE.Scene, sim: Sim, detail: THREE.Texture) {
    this.walls = sim.puzzles.list.flatMap(wall => {
      const { spec } = wall
      return spec.kind === 'pairs' ? [this.light(scene, sim, wall, spec, detail)] : []
    })
  }
  private light(scene: THREE.Scene, sim: Sim, wall: Progress, spec: PairsSpec, detail: THREE.Texture): Lit {
    // The stones stand out to `foot`: their light falls on them and on what is round them.
    const { group, out, facing, side, middle, foot } = boardFrame(sim, spec),
      { at, cells, cell } = spec.field,
      heart = [(at[0] + (cells[0] * cell) / 2) * STUD, (at[1] + (cells[1] * cell) / 2) * STUD] as [number, number],
      lit: Lit = {
        wall,
        group,
        out,
        ribbons: new Ribbons(wall, cells[0], side, middle, facing),
        stones: new Stones(wall, side, middle, foot, spec.heart, detail),
        finale: new Finale(wall, heart, foot + 0.024, middle),
        pool: new Pool(wall, middle, foot),
      }
    group.add(lit.pool.mesh, ...lit.stones.meshes, ...lit.ribbons.meshes, ...lit.finale.meshes)
    for (const m of group.children) m.layers.set(4)
    this.materials.push(...lit.stones.materials)
    scene.add(group)
    return lit
  }
  update(time: number, pos: THREE.Vector3) {
    for (const { wall, group, out, ribbons, stones, finale, pool } of this.walls) {
      const { x, y, z } = group.position,
        front = (pos.x - x) * out.x + (pos.y - y) * out.y + (pos.z - z) * out.z
      group.visible = front > 0 && wall.at.distanceTo(pos) < NEAR
      if (!group.visible) continue
      ribbons.update(time, wall.solved ? surge(time - wall.solvedAt) : 0)
      stones.update(time)
      finale.update(time)
      pool.update(time)
    }
  }
}
