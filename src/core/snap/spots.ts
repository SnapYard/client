import { Quaternion, Vector3 } from 'three'
import type { BuildWorld, Link } from '../build.ts'
import { tightBounds } from '../build/shapes.ts'
import type { PartDef } from '../catalog.ts'
import type { Orientation } from '../orientation.ts'
import type { Aim } from '../snap.ts'
import { bushStud } from '../terrain/bushes.ts'
import { PLATE, STUD } from '../units.ts'
import { tuck } from './beneath.ts'

const Y = new Vector3(0, 1, 0)

/** The studs or tubes around a spot, and which way up the piece meets them. Moves the spot of an axle under the edge. */
export function spots(
  b: BuildWorld,
  d: PartDef,
  orientation: Orientation,
  aim: Aim,
  p: Vector3,
  flat: Vector3,
  bush: boolean,
  beneath: boolean,
) {
  let quat = orientation.quaternion()
  // An axle pointed at the edge of something belongs under that edge, where nobody can point without crawling.
  if (d.axle && aim.link && (beneath || Math.abs(flat.y) < 0.5)) under(d, quat, aim.link, p, flat)
  else if (aim.beneath && aim.link) tuck(d, quat, aim.link, p)
  // Side studs: turn the part to face them unless the player has chosen a plane.
  const targets: { type: string; pos: Vector3; d: number }[] = []
  if (aim.link) {
    const index = aim.link.group.index
    index.near(p, STUD * 1.6, r => {
      if (
        (r.type !== 'stud' && r.type !== 'tube') ||
        r.dir.dot(flat) < 0.95 ||
        Math.abs(r.pos.clone().sub(p).dot(flat)) > 0.05
      )
        return
      targets.push({ type: r.type, pos: r.pos, d: r.pos.distanceTo(p) })
    })
    if (targets.length && orientation.flat && Math.abs(flat.y) < 0.5 && targets.some(t => t.type === 'stud'))
      quat = new Quaternion().setFromUnitVectors(Y, flat).multiply(quat)
  } else if (b.terrain && flat.y > 0.9) {
    for (let i = -1; i <= 1; i++)
      for (let k = -1; k <= 1; k++) {
        const pos = new Vector3(
          (Math.floor(p.x / STUD) + 0.5 + i) * STUD,
          p.y,
          (Math.floor(p.z / STUD) + 0.5 + k) * STUD,
        )
        const y = bush ? Math.round(p.y / PLATE) * PLATE : b.terrain.heightAt(pos.x, pos.z)
        if (
          bush
            ? bushStud(b.terrain, pos.x, y, pos.z) !== undefined
            : Math.abs(y - p.y) < 0.02 && b.terrain.hasStud(pos.x, y, pos.z)
        )
          targets.push({ type: 'stud', pos: pos.setY(y), d: pos.distanceTo(p) })
      }
  }
  return { targets, quat }
}

/** Moves a spot on the side or the top of a piece to its underside, far enough in for all of `d` to fit beneath it. */
function under(d: PartDef, quat: Quaternion, on: Link, p: Vector3, flat: Vector3) {
  const box = tightBounds(on.part.def, on.quat),
    half = tightBounds(d, quat)
  for (const a of ['x', 'z'] as const) {
    const lo = box.min[a] + on.pos[a],
      hi = box.max[a] + on.pos[a],
      r = Math.min((half.max[a] - half.min[a]) / 2, (hi - lo) / 2)
    p[a] = Math.max(lo + r, Math.min(hi - r, p[a]))
  }
  p.y = box.min.y + on.pos.y
  flat.set(0, -1, 0)
}
