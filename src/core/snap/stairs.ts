import { Quaternion, Vector3 } from 'three'
import type RAPIER_NS from '@dimforge/rapier3d-compat'
import type { Link } from '../build.ts'
import type { PartDef } from '../catalog.ts'
import { nearestAxis } from '../orientation.ts'
import type { Aim, Snap, Snapper } from '../snap.ts'
import { PLATE, STUD } from '../units.ts'

// How stair pieces follow one another: what would block a flight, and where the next piece of a staircase goes.
const Y = new Vector3(0, 1, 0)

/** Whether a stair piece placed here on top of a flight would sit over its treads, not just its ledge, and block the way up. */
export function coversTreads(d: PartDef, bounds: { min: Vector3; max: Vector3 }, pos: Vector3, on: Link) {
  const under = on.part.def
  if (d.category !== 'Stairs' || under.mesh !== 'stairs') return false
  const up = nearestAxis(new Vector3(0, 0, 1).applyQuaternion(on.quat)),
    from = pos.clone().sub(on.pos)
  const near = Math.min(from.clone().add(bounds.min).dot(up), from.add(bounds.max).dot(up))
  return near < (under.d / 2 - 1) * STUD - 0.02
}

/**
 * Carries a staircase on from the stair piece aimed at, turned to match it. Where something already follows, it goes
 * up to the free end. On a landing, a flight leaves by the edge nearest to where you point. Null if the two do not chain.
 */
export function extend(s: Snapper, d: PartDef, aim: Aim, ignore?: (c: RAPIER_NS.Collider) => boolean): Snap | null {
  let on = aim.link
  if (!on || d.category !== 'Stairs' || on.part.def.category !== 'Stairs') return null
  const b = s.build,
    group = b.onGrid(on.group) ? null : on.group
  let point: Vector3 | null = aim.point.clone()
  if (group) {
    const r = group.body.rotation()
    point.sub(group.body.translation() as Vector3).applyQuaternion(new Quaternion(r.x, r.y, r.z, r.w).invert())
  }
  const been = new Set<Link>(),
    Z = new Vector3(0, 0, 1)
  while (!been.has(on)) {
    been.add(on)
    const here: Link = on,
      under = here.part.def,
      inv = here.quat.clone().invert()
    // Stair pieces fixed to this one, seen from it.
    const near = here.part.edges
      .map(e => (e.a === here ? e.b : e.a))
      .filter(l => l.part.def.category === 'Stairs')
      .map(link => ({
        link,
        mesh: link.part.def.mesh,
        pos: link.pos.clone().sub(here.pos).applyQuaternion(inv),
        up: Z.clone().applyQuaternion(link.quat).applyQuaternion(inv),
      }))
    const above = near.filter(n => Math.abs(n.pos.y - under.h * PLATE) < 0.02)
    const pos = new Vector3(0, under.h * PLATE, 0),
      quat = new Quaternion()
    let next: Link | undefined
    if (under.mesh === 'spiral') {
      next = above.find(n => n.mesh === 'spiral')?.link
      if (!next && d.mesh !== 'spiral') return null
      quat.setFromAxisAngle(Y, ((d.p?.hand ?? 1) * Math.PI) / 4)
    } else if (under.mesh === 'stairs') {
      next = above[0]?.link
      if (!next && d.mesh === 'spiral') return null
      pos.z = (under.d / 2 - 1 + d.d / 2) * STUD
    } else {
      const flights = above.filter(n => n.mesh === 'stairs'),
        from = near.find(n => n.mesh === 'stairs' && n.pos.y < 0)?.up
      const p: Vector3 | undefined = point?.clone().sub(here.pos).applyQuaternion(inv)
      let out = Z.clone(),
        best = -Infinity
      for (let i = 0; i < 4; i++) {
        const way = Z.clone().applyAxisAngle(Y, (i * Math.PI) / 2),
          along = from ? way.dot(from) : 0
        if (along < -0.9) continue // the way you came up
        const score = (p ? p.dot(way) / STUD : flights.some(f => f.up.dot(way) > 0.9) ? 9 : 0) + (along > 0.9 ? 0.5 : 0)
        if (score > best) {
          best = score
          out = way
        }
      }
      next = flights.find(f => f.up.dot(out) > 0.9)?.link
      if (!next && d.mesh !== 'stairs') return null
      quat.setFromAxisAngle(Y, Math.atan2(out.x, out.z))
      pos.addScaledVector(out, ((Math.abs(out.x) > 0.5 ? under.w : under.d) / 2 - 1 + d.d / 2) * STUD)
    }
    if (next) {
      on = next
      point = null
      continue
    }
    const pose = { pos: pos.applyQuaternion(here.quat).add(here.pos), quat: here.quat.clone().multiply(quat) }
    return s.shifted(
      d,
      { pose, world: pose, group, clip: null, valid: true, reason: '', studs: 0, action: 'place' },
      new Vector3(),
      ignore,
    )
  }
  return null
}
