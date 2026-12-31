import type RAPIER_NS from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import type { PartDef } from '../catalog.ts'
import type { Aim, Snapper } from '../snap.ts'
import { STUD } from '../units.ts'
import { beneath, hangs } from './beneath.ts'

type Ignore = (c: RAPIER_NS.Collider) => boolean
const Y = new Vector3(0, 1, 0)

/**
 * What somebody means who points here with this piece. A car on its jack is as high as your eyes, so its top is hard to
 * point at: its jack, its wheels and, for a seat or an engine, its edge all stand for the top above them. A float goes
 * under a boat, where nobody on the pier can point: lying `flat`, the top and the sides of what a jack holds up stand
 * for the underside there.
 */
export function meant(
  s: Snapper,
  d: PartDef,
  origin: Vector3,
  dir: Vector3,
  reach: number,
  aim: Aim | null,
  ignore?: Ignore,
  flat = true,
): Aim | null {
  const top = above(s, d, origin, dir, reach, aim, ignore)
  return (top && flat && hangs(d) && beneath(s.build, top)) || top
}

/** The top that pointing at a jack, a wheel or an edge stands for. */
function above(
  s: Snapper,
  d: PartDef,
  origin: Vector3,
  dir: Vector3,
  reach: number,
  aim: Aim | null,
  ignore?: Ignore,
): Aim | null {
  if (d.axle) return overhead(s, origin, dir, reach, aim, ignore)
  if (d.wheel || d.jack) return aim
  // Just under something, with nothing else in reach.
  aim ??= higher(s, origin, dir, reach, 5, ignore)
  const on = aim?.link
  if (!aim || !on) return aim
  const down = (p: Vector3) => {
    const top = s.aim(p.clone().setY(p.y + 4), Y.clone().negate(), 4.5, ignore)
    return top?.link && top.normal.y > 0.9 && !top.link.part.def.wheel ? top : null
  }
  let from = aim
  if (on.part.def.wheel || on.part.def.jack) {
    if (on.part.def.jack && down(aim.point)?.link === on) return aim // nothing on it yet
    const up = higher(s, origin, dir, reach, 20, ignore)
    if (!up) {
      // A big wheel hides what it is on, so go by its axle.
      const pin = on.part.edges.find(e => e.kind === 'pin')
      return (pin && down(s.build.worldPose(pin.a === on ? pin.b : pin.a).pos)) ?? aim
    }
    if (up.normal.y > 0.9) return up
    from = up
  } else if (!(d.seat || d.engine || (d.lift && !d.gravity)) || Math.abs(aim.normal.y) > 0.5) return aim
  return down(from.point.clone().addScaledVector(from.normal, (-Math.min(d.w, d.d) * STUD) / 2)) ?? aim
}

/** What is just above where you point, within so many degrees, jacks and wheels aside. */
function higher(s: Snapper, origin: Vector3, dir: Vector3, reach: number, most: number, ignore?: Ignore) {
  const right = dir.clone().cross(Y).normalize()
  for (let i = 1; i <= most; i++) {
    const up = s.aim(origin, dir.clone().applyAxisAngle(right, (i * Math.PI) / 180), reach, ignore)
    if (up?.link && !up.link.part.def.jack && !up.link.part.def.wheel) return up
  }
  return null
}

/** For an axle: the edge or underside just above where you point, as the edge of a plate is a thin thing to hit. */
function overhead(s: Snapper, origin: Vector3, dir: Vector3, reach: number, aim: Aim | null, ignore?: Ignore) {
  if (aim?.link && !aim.link.part.def.jack) return aim
  // Pointing at the jack means what it holds up, however far down the jack that is.
  const up = higher(s, origin, dir, reach, aim?.link ? 16 : 8, ignore)
  return up && up.normal.y < 0.5 ? up : aim
}
