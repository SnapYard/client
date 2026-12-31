import { Quaternion, Vector3 } from 'three'
import type RAPIER_NS from '@dimforge/rapier3d-compat'
import { tightBounds } from '../build/shapes.ts'
import type { PartDef } from '../catalog.ts'
import { nearestAxis, type Orientation } from '../orientation.ts'
import type { Aim, Snap, Snapper } from '../snap.ts'
import { STUD } from '../units.ts'

const Y = new Vector3(0, 1, 0)

/**
 * Centers a part on the face of the one aimed at, turned just as it is held. Where the exact center
 * falls between studs it takes the closest spot that connects. Beside a part, the bottoms are level.
 */
export function center(
  snapper: Snapper,
  d: PartDef,
  orientation: Orientation,
  aim: Aim,
  now: Snap | null,
  ignore?: (c: RAPIER_NS.Collider) => boolean,
): Snap | null {
  const link = aim.link
  if (!link) return null
  const b = snapper.build,
    group = b.onGrid(link.group) ? null : link.group,
    inv = link.quat.clone().invert()
  const p = aim.point.clone(),
    n = aim.normal.clone()
  if (group) {
    const r = group.body.rotation(),
      q = new Quaternion(r.x, r.y, r.z, r.w).invert()
    p.sub(group.body.translation() as Vector3).applyQuaternion(q)
    n.applyQuaternion(q)
  }
  p.sub(link.pos).applyQuaternion(inv)
  const face = nearestAxis(n.applyQuaternion(inv)),
    up = nearestAxis(Y.clone().applyQuaternion(inv))
  const quat = now?.action === 'place' && now.group === group ? now.pose.quat.clone() : orientation.quaternion()

  const t = tightBounds(link.part.def, new Quaternion()),
    h = tightBounds(d, inv.clone().multiply(quat)),
    base = new Vector3(),
    free: ('x' | 'y' | 'z')[] = []
  for (const a of ['x', 'y', 'z'] as const) {
    if (Math.abs(face[a]) > 0.5) base[a] = face[a] > 0 ? t.max[a] - h.min[a] : t.min[a] - h.max[a]
    else if (Math.abs(up[a]) > 0.5) base[a] = up[a] > 0 ? t.min[a] - h.min[a] : t.max[a] - h.max[a]
    else {
      base[a] = (t.min[a] + t.max[a] - h.min[a] - h.max[a]) / 2
      free.push(a)
    }
  }
  const middle = h.min.clone().add(h.max).multiplyScalar(0.5)
  let best: Snap | null = null,
    score = Infinity
  const half = [0, -STUD / 2, STUD / 2]
  for (const i of half)
    for (const k of free.length > 1 ? half : [0]) {
      const v = base.clone()
      v[free[0]] += i
      if (free[1]) v[free[1]] += k
      // Being off center costs most; which way to go is settled by where you clicked.
      const cost = Math.abs(i) + Math.abs(k) + free.reduce((s, a) => s + Math.abs(v[a] + middle[a] - p[a]), 0) * 0.01
      const pose = { pos: v.applyQuaternion(link.quat).add(link.pos), quat }
      const snap = snapper.shifted(
        d,
        { pose, world: pose, group, clip: null, valid: true, reason: '', studs: 0, action: 'place' },
        new Vector3(),
        ignore,
      )
      const total = cost + (snap.valid ? 0 : 100) + (snap.studs ? 0 : 10)
      if (total < score) {
        score = total
        best = snap
      }
    }
  return best
}
