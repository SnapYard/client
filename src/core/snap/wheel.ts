import { Quaternion, Vector3 } from 'three'
import type RAPIER_NS from '@dimforge/rapier3d-compat'
import type { BuildWorld, Link } from '../build.ts'
import type { PartDef } from '../catalog.ts'
import type { Snap } from '../snap.ts'
import { toWorld } from './frame.ts'

const HALF_TURN = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI)

/** Wheels jump to the free axle end closest to where you are looking. */
export function solveWheel(
  b: BuildWorld,
  d: PartDef,
  origin: Vector3,
  dir: Vector3,
  reach: number,
  ignore?: (c: RAPIER_NS.Collider) => boolean,
): Snap | null {
  let best: Snap | null = null,
    score = 0.75
  const pin = new Vector3(),
    out = new Vector3()
  for (const part of b.parts.values()) {
    if (!part.def.axle) continue
    const link = part.links[0],
      w = b.worldPose(link)
    for (const c of part.def.connectors) {
      if (c.type !== 'pin') continue
      pin.copy(c.pos).applyQuaternion(w.quat).add(w.pos)
      const along = pin.clone().sub(origin).dot(dir)
      if (along < 0 || along > reach) continue
      const off = pin.distanceTo(out.copy(origin).addScaledVector(dir, along))
      if (off >= score || pinTaken(link, c.dir.x)) continue
      score = off
      const quat = link.quat.clone()
      if (c.dir.x < 0) quat.multiply(HALF_TURN)
      const pose = { pos: c.pos.clone().applyQuaternion(link.quat).add(link.pos), quat }
      const group = b.onGrid(link.group) ? null : link.group
      const world = toWorld(pose, group)
      const blocked = b.overlaps(d, world, ignore)
      best = {
        pose,
        world,
        group,
        clip: null,
        valid: !blocked,
        reason: blocked ? 'This wheel does not fit here' : '',
        studs: 1,
        action: 'place',
      }
    }
  }
  return best
}
/** Whether a wheel is on this end of an axle already. */
function pinTaken(axle: Link, sign: number) {
  return axle.part.edges.some(e => {
    if (e.kind !== 'pin') return false
    const wheel = e.a === axle ? e.b : e.a
    return (
      wheel.pos
        .clone()
        .sub(axle.pos)
        .dot(new Vector3(sign, 0, 0).applyQuaternion(axle.quat)) > 0
    )
  })
}
