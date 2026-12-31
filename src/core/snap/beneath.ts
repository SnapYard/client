import { Quaternion, Vector3 } from 'three'
import type { BuildWorld, Link } from '../build.ts'
import { tightBounds } from '../build/shapes.ts'
import type { Ref } from '../build/types.ts'
import type { PartDef } from '../catalog.ts'
import type { Aim } from '../snap.ts'
import { STUD } from '../units.ts'

/** How far from where you point the nearest tubes of an underside may be: past the overhang of a motor or a bow. */
const NEAR = 1.5 * STUD
/** How far in from a side that is pointed at the underside is looked for. */
const IN = 0.3 * STUD

/** What hangs under a boat: a float, which holds on by the studs on its top. A section of a ship's hull is built on instead. */
export const hangs = (d: PartDef) => d.marine === 'float'

/**
 * For a float that points at the top or a side of what a jack holds up: the underside beneath that spot, as if it had been
 * pointed at from the water. That is the lowest tubes there, whatever stands above them, and not those of a float that
 * hangs there already. Null where a jack holds nothing up, under a ship's own hull, and for whoever points from below.
 */
export function beneath(build: BuildWorld, aim: Aim): Aim | null {
  const on = aim.link
  if (!on || on.part.def.jack || aim.normal.y < -0.5 || !build.onGrid(on.group)) return null
  const all = [...build.mechanism(on)]
  if (!all.some(l => l.part.def.jack)) return null
  const p = aim.point.clone()
  if (aim.normal.y < 0.5) p.addScaledVector(aim.normal.clone().setY(0).normalize(), -IN)
  const off = (r: { pos: Vector3 }) => Math.hypot(r.pos.x - p.x, r.pos.z - p.z)
  const tubes: Ref[] = []
  for (const l of all) {
    const d = l.part.def
    if (d.jack || d.wheel || hangs(d) || !build.onGrid(l.group) || off(l) > NEAR + (Math.hypot(d.w, d.d) * STUD) / 2)
      continue
    for (const r of l.refs) if (r.type === 'tube' && r.dir.y < -0.95 && off(r) < NEAR) tubes.push(r)
  }
  // The column of tubes nearest to the spot, and the lowest of that column.
  const nearest = Math.min(...tubes.map(off)) + 0.02
  let under: Ref | null = null
  for (const r of tubes) if (off(r) < nearest && !(under && under.pos.y <= r.pos.y)) under = r
  if (!under || under.link.part.def.marine === 'hull') return null
  const normal = new Vector3(0, -1, 0)
  return { point: p.setY(under.pos.y), normal, distance: aim.distance, link: under.link, ground: false, beneath: true }
}

/**
 * Moves a spot under a piece far enough in for all of `d`, turned so, to lie beneath it. In that piece's own frame, as
 * it may stand an eighth of a turn around.
 */
export function tuck(d: PartDef, quat: Quaternion, on: Link, p: Vector3) {
  const back = on.quat.clone().invert(),
    box = tightBounds(on.part.def, new Quaternion()),
    own = tightBounds(d, back.clone().multiply(quat)),
    q = p.clone().sub(on.pos).applyQuaternion(back)
  for (const a of ['x', 'z'] as const) {
    const r = Math.min(own.max[a] - own.min[a], box.max[a] - box.min[a]) / 2
    q[a] = Math.max(box.min[a] + r, Math.min(box.max[a] - r, q[a]))
  }
  p.copy(q.applyQuaternion(on.quat).add(on.pos))
}
