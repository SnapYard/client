import type RAPIER_NS from '@dimforge/rapier3d-compat'
import { Quaternion, Vector3 } from 'three'
import { BOULDER } from '../core/siege.ts'
import type { Sim } from '../core/sim.ts'

/**
 * Seconds without a knock after which the next one is a fall: whatever left the ground for that long comes down at 2 meters a
 * second or more. A rock that rolls hops for less.
 */
export const QUIET = 0.4
/** The least that a fall and a strike are heard from, in newton seconds. A boulder weighs 480 kilograms. */
export const FALL = 900,
  STRIKE = 600
/** How much of a bounce is heard: less than of the landing before it. */
export const BOUNCE = 0.5
/** Friends are told of no knock below this (`happening` in src/net/telling.ts), so a rock's own count for nobody. */
const TOLD = 300
/**
 * Something at rest presses on one spot, give or take this many meters, never this many times harder than at first, and is
 * told of again within so many seconds.
 */
const SPOT = 0.05,
  HARDER = 1.25,
  AGAIN = 0.2

/** What a rock has done so far: when it last knocked on anything, and when it was last heard to strike a piece. */
export interface Rock {
  last: number
  struck: number
}
/** Where a rock's knock was: on bare ground, on a piece under it, or against a piece in its way. */
export type Against = 'ground' | 'floor' | 'wall'

/**
 * How much of a rock's knock is heard, from nothing to all of it. The physics reports every facet that it rolls over as a knock.
 * What is heard is the landing, what it strikes, and at half a real bounce.
 */
export function rockKnock(rock: Rock | undefined, time: number, impulse: number, against: Against) {
  const fell = impulse >= FALL && (!rock || time - rock.last >= QUIET)
  if (fell) return rock && against === 'ground' ? impulse * BOUNCE : impulse
  return against === 'wall' && impulse >= STRIKE && time - (rock?.struck ?? -Infinity) >= QUIET ? impulse : 0
}

/** Which knocks are heard. The physics tells of a weight that rolls or lies still as it does of a blow, many times a second. */
export class Knocks {
  private readonly rocks = new Map<number, Rock>()
  private spots: { pos: Vector3; time: number; impulse: number }[] = []

  /** How much of a knock is heard: all of it, less, or nothing. */
  heard(sim: Sim, pos: Vector3, impulse: number) {
    const { time } = sim,
      found = rockAt(sim, pos)
    if (!found) return this.rests(pos, impulse, time) ? 0 : impulse
    if (impulse <= TOLD) return 0
    const rock = this.rocks.get(found.id),
      loud = rockKnock(rock, time, impulse, found.against)
    if (!rock && this.rocks.size > 40) this.rocks.delete(this.rocks.keys().next().value!)
    this.rocks.set(found.id, {
      last: time,
      struck: loud && found.against !== 'ground' ? time : (rock?.struck ?? -Infinity),
    })
    return loud
  }
  /** Whether this is only something lying where it lay, still pressing as hard as it did. */
  private rests(pos: Vector3, impulse: number, time: number) {
    this.spots = this.spots.filter(s => time - s.time < AGAIN)
    const spot = this.spots.find(s => s.pos.distanceTo(pos) < SPOT)
    if (!spot) {
      this.spots.push({ pos: pos.clone(), time, impulse })
      return false
    }
    const same = impulse < spot.impulse * HARDER
    spot.time = time
    if (!same) spot.impulse = impulse
    return same
  }
}

/** How far a rock reaches, and how far from a knock it is looked for: a friend's computer is told of the knock before it shows the rock there. */
const ROUND = 0.52,
  NEAR = 1.5,
  FAR = 4
let ball: RAPIER_NS.Shape | undefined, belt: RAPIER_NS.Shape | undefined

/** The rock whose knock this was, if it was a rock's, and what it knocked on. The place of a knock is that of the rock or of the piece it met. */
function rockAt(sim: Sim, pos: Vector3): { id: number; against: Against } | null {
  const { build } = sim
  let id = -1,
    far = FAR,
    y = 0
  for (const p of build.parts.values())
    if (p.def.id === BOULDER) {
      const at = build.worldPose(p.links[0], _pose).pos,
        d = at.distanceTo(pos)
      if (d < far) {
        far = d
        id = p.id
        y = at.y
      }
    }
  if (id < 0) return null
  const meets = (shape: RAPIER_NS.Shape, up: number) =>
    !!build.physics.intersectionWithShape(
      { x: pos.x, y: up, z: pos.z },
      { x: 0, y: 0, z: 0, w: 1 },
      shape,
      undefined,
      undefined,
      undefined,
      undefined,
      c => (build.byCollider.get(c.handle)?.part.def.id ?? BOULDER) !== BOULDER,
    )
  if (!meets((ball ??= new build.rapier.Ball(ROUND)), pos.y)) return { id, against: 'ground' }
  if (far > NEAR) return null
  // As high as the middle of the rock there is only what stands in its way, not the floor that it rolls on.
  return { id, against: meets((belt ??= new build.rapier.Cylinder(0.12, ROUND)), y) ? 'wall' : 'floor' }
}
const _pose = { pos: new Vector3(), quat: new Quaternion() }
