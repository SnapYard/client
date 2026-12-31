import type RAPIER_NS from '@dimforge/rapier3d-compat'
import { Quaternion, Vector3 } from 'three'
import type { BuildWorld } from '../build.ts'
import { HALF_BODY, RADIUS, REACH } from './shape.ts'

/** Where to stand up from a seat, with this much room to its side: the first clear spot left, right, behind, then on top. */
export function aside(
  build: BuildWorld,
  w: { pos: Vector3; quat: Quaternion },
  clearance: number,
  collider: RAPIER_NS.Collider,
) {
  const side = new Vector3()
  const shape = new build.rapier.Capsule(HALF_BODY, RADIUS)
  for (const [x, y, z] of [
    [-clearance, 0, 0],
    [clearance, 0, 0],
    [-2.4, 0, 0],
    [2.4, 0, 0],
    [0, 0, 3],
    [0, 1.4, 0],
    [0, 3, 0],
  ]) {
    side.set(x, 0, z).applyQuaternion(w.quat).add(w.pos)
    side.y = Math.max(w.pos.y + y, (build.terrain?.heightAt(side.x, side.z) ?? 0) + 0.05)
    if (
      !build.physics.intersectionWithShape(
        { x: side.x, y: side.y + REACH, z: side.z },
        new Quaternion(),
        shape,
        undefined,
        undefined,
        collider,
      )
    )
      break
  }
  return side
}
