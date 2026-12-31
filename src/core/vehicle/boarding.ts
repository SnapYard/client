import type RAPIER_NS from '@dimforge/rapier3d-compat'
import { Quaternion, Vector3 } from 'three'
import type { Link, Part } from '../build.ts'
import { boundsOf, type PartDef } from '../catalog.ts'
import type { Sim } from '../sim.ts'
import type { Machine } from './types.ts'

/** Meters to a seat from where you stand, to one you point at, and to the side of the machine it is on. */
const NEAR = 3.2,
  POINTED = 5,
  BESIDE = 1.5
/** No machine reaches further from its seat than this. */
const FAR = 25
/** From the feet, where the side of a machine is felt for and where it is looked for from. */
const HEIGHTS = [0.2, 0.9, 1.6],
  EYES = 1.4
const _pose = { pos: new Vector3(), quat: new Quaternion() },
  _back = new Quaternion(),
  _me = new Vector3(),
  _on = new Vector3(),
  _side = new Vector3(),
  _way = new Vector3()

const boxes = new Map<string, ReturnType<typeof boundsOf>>()
function boxOf(d: PartDef) {
  let box = boxes.get(d.id)
  if (!box) boxes.set(d.id, (box = boundsOf(d, new Quaternion())))
  return box
}
/** How far it is to the closest piece of a machine, which it leaves in `_side`. */
function aside(sim: Sim, m: Machine, at: Vector3) {
  let least = Infinity
  for (const p of m.parts) {
    const { min, max } = boxOf(p.def)
    sim.build.worldPose(p.links[0], _pose)
    _back.copy(_pose.quat).invert()
    for (const h of HEIGHTS) {
      _me.copy(at)
      _me.y += h
      _me.sub(_pose.pos).applyQuaternion(_back)
      const d = _on.copy(_me).clamp(min, max).distanceTo(_me)
      if (d >= least) continue
      least = d
      _side.copy(_on).applyQuaternion(_pose.quat).add(_pose.pos)
    }
  }
  return least
}
/** Whether anything but the machine itself stands between somebody and `_side`. */
function walled(sim: Sim, m: Machine, at: Vector3) {
  const { build } = sim
  _me.copy(at)
  _me.y += EYES
  const far = _way.copy(_side).sub(_me).length()
  if (far < 0.05) return false
  const own = (o: RAPIER_NS.Collider) => {
    const link = build.byCollider.get(o.handle)
    return !o.isSensor() && !(link && m.groups.has(link.group))
  }
  return !!build.physics.castRay(
    new build.rapier.Ray(_me, _way.divideScalar(far)),
    far - 0.03,
    true,
    undefined,
    undefined,
    sim.character.collider,
    undefined,
    own,
  )
}
const beside = (sim: Sim, m: Machine, at: Vector3) => {
  const d = m.seat!.links[0].group.fixed ? Infinity : aside(sim, m, at)
  return d < BESIDE && !walled(sim, m, at) ? d : Infinity
}

/**
 * The seat somebody standing at a place would take: that of the machine they point at, or the closest free one. A seat is
 * in reach from close by, and from anywhere beside its machine or aboard it with nothing in between.
 */
export function seatFor(sim: Sim, at: Vector3, pointed?: Link | null): Part | null {
  const aimed = pointed && sim.vehicles.machineOf(pointed.part)
  if (aimed?.seat) {
    const far = sim.build.worldPose(aimed.seat.links[0], _pose).pos.distanceTo(at)
    if (far < POINTED || (far < FAR && beside(sim, aimed, at) < BESIDE)) return aimed.seat
  }
  let best: Part | null = null,
    least = Infinity
  for (const m of sim.vehicles.machines) {
    const { seat } = m
    if (!seat || sim.taken(seat)) continue
    const far = sim.build.worldPose(seat.links[0], _pose).pos.distanceTo(at)
    if (far > FAR) continue
    // One within arm's reach comes before one whose machine you only stand beside.
    const d = far < NEAR ? far : NEAR + beside(sim, m, at)
    if (d < least) {
      least = d
      best = seat
    }
  }
  return best
}
