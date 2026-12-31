import { Quaternion, type Vector3 } from 'three'
import type { Group, Pose } from '../build.ts'

/** Where a pose in the frame of a loose build is in the world. Without one it is in the world's own already. */
export function toWorld(pose: Pose, group: Group | null): Pose {
  if (!group) return { pos: pose.pos.clone(), quat: pose.quat.clone() }
  const t = group.body.translation(),
    r = group.body.rotation(),
    q = new Quaternion(r.x, r.y, r.z, r.w)
  return {
    pos: pose.pos
      .clone()
      .applyQuaternion(q)
      .add(t as Vector3),
    quat: q.multiply(pose.quat),
  }
}
