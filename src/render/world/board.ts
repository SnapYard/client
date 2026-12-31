import * as THREE from 'three'
import { def } from '../../core/catalog.ts'
import { wallOf, type MoldsSpec, type PairsSpec } from '../../core/puzzles.ts'
import { middleOf } from '../../core/puzzles/board.ts'
import type { Sim } from '../../core/sim.ts'
import { PLATE, STUD } from '../../core/units.ts'

/**
 * Where a board with stones on it is, for whatever light is drawn over it. In the group x runs across the board, y up it
 * and z out of it, from its lower left corner: so the same drawing does for a wall and for a floor.
 */
export function boardFrame(sim: Sim, spec: PairsSpec | MoldsSpec) {
  const land = sim.terrain.offshore.find(o => o.spec.puzzles?.includes(spec))!,
    { quat, spot, out } = wallOf(spec, land.x, land.z),
    group = new THREE.Group(),
    // Pieces lie on the board with their tops to the room. Here that way is z.
    facing = quat.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2))
  group.position.copy(spot(0, 0))
  group.quaternion.copy(facing)
  return {
    group,
    out,
    facing,
    /** The side of a cell, in meters. */
    side: spec.field.cell * STUD,
    /** The middle of a cell, in meters across and up. */
    middle: (n: number) => middleOf(spec, n).map(v => v * STUD) as [number, number],
    /** What the stones stand out to. */
    foot: Math.max(...spec.stone.map(([id, , , , out]) => out + def(id).h)) * PLATE,
  }
}
