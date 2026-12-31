import { Vector3 } from 'three'
import type RAPIER_NS from '@dimforge/rapier3d-compat'
import type { BuildWorld } from '../build.ts'
import type { Aim } from '../snap.ts'
import { PLATE } from '../units.ts'

const Y = new Vector3(0, 1, 0)
/** How much of the way from the middle of a jack's top to where you point still counts: enough to choose a side, never a stud. */
const HAIR = 0.15

/** What a line of sight meets first, and where. */
export function pointed(
  b: BuildWorld,
  ray: RAPIER_NS.Ray,
  origin: Vector3,
  dir: Vector3,
  reach: number,
  ignore?: (c: RAPIER_NS.Collider) => boolean,
): Aim | null {
  ray.origin.x = origin.x
  ray.origin.y = origin.y
  ray.origin.z = origin.z
  ray.dir.x = dir.x
  ray.dir.y = dir.y
  ray.dir.z = dir.z
  const hit = b.physics.castRayAndGetNormal(
    ray,
    reach,
    true,
    undefined,
    undefined,
    undefined,
    undefined,
    c => !c.isSensor() && !ignore?.(c),
  )
  if (!hit) return null
  const link = b.byCollider.get(hit.collider.handle) ?? null
  const point = origin.clone().addScaledVector(dir, hit.timeOfImpact),
    normal = new Vector3(hit.normal.x, hit.normal.y, hit.normal.z)
  // A jack is there to put things on, so all of it stands for the middle of its top: its sides always, and its top
  // until something is on it. On a bare one, a piece that cannot lie in the middle goes half a stud toward where you point.
  if (link?.part.def.jack) {
    const { pos, quat } = b.worldPose(link),
      up = Y.clone().applyQuaternion(quat),
      bare = !link.part.edges.length
    if (bare || normal.dot(up) < 0.9) {
      pos.addScaledVector(up, link.part.def.h * PLATE)
      point.sub(pos)
      point.addScaledVector(up, -point.dot(up))
      point.multiplyScalar(bare ? HAIR : 0).add(pos)
    }
    normal.copy(up)
  }
  return {
    point,
    normal,
    distance: hit.timeOfImpact,
    link,
    ground: !link && !b.terrain?.solid.has(hit.collider.handle),
    building: link ? undefined : b.terrain?.walls.get(hit.collider.handle),
  }
}
