import { Quaternion, Vector3 } from 'three'
import type { BuildWorld, Link } from './build.ts'
import type { PartDef } from './catalog.ts'
import { nearestAxis } from './orientation.ts'

const Y = new Vector3(0, 1, 0)
const AHEAD = new Vector3(0, 0, -1)

/**
 * Which way around a piece most likely goes on this one, before you turn it yourself: an axle across the chassis, a
 * mount for a single wheel with that wheel outwards (`at` is where you point), a
 * seat toward the wheels that steer, and boat fittings, thrusters, wings and fins the way the seat faces, as nearly as the
 * studs of the piece they go on allow. In the frame of the build. Null where nothing speaks for one way over another.
 */
export function facing(d: PartDef, on: Link, build: BuildWorld, at?: Vector3): Quaternion | null {
  if (nearestAxis(Y.clone().applyQuaternion(on.quat)).y < 0.5) return null
  if (d.axle) {
    const { w, d: depth, jack, wheel } = on.part.def
    if (jack || wheel || w === depth) return null
    // Its wheels sit at either end of its own x.
    const along = new Vector3(w > depth ? 0 : 1, 0, w > depth ? 1 : 0)
    if (at && sideOf(d, on, build, at) < 0) along.negate()
    along.applyQuaternion(on.quat)
    return new Quaternion().setFromAxisAngle(Y, Math.atan2(-along.z, along.x))
  }
  if (!hasFront(d)) return null
  const links = [...build.mechanism(on)],
    seat = d.seat ? undefined : links.find(l => l.part.def.seat)
  const way = seat ? AHEAD.clone().applyQuaternion(seat.quat) : (front(links) ?? length(on))
  if (!way || Math.abs(nearestAxis(way).y) > 0.5) return null
  // Square to the piece it goes on, which may itself stand an eighth of a turn around: so it lies on that piece's studs.
  const own = 2 * Math.atan2(on.quat.y, on.quat.w),
    quarters = Math.round((Math.atan2(-way.x, -way.z) - own) / (Math.PI / 2) - 1e-6)
  return new Quaternion().setFromAxisAngle(Y, own + (quarters * Math.PI) / 2)
}
/** Which long side of a chassis a mount for a single wheel goes to: the one you point nearest. 0 for anything else. */
export function sideOf(d: PartDef, on: Link, build: BuildWorld, at: Vector3): -1 | 0 | 1 {
  if (!d.axle || d.connectors.filter(c => c.type === 'pin').length !== 1) return 0
  const here = build.worldPose(on),
    p = at.clone().sub(here.pos).applyQuaternion(here.quat.invert())
  return (on.part.def.w > on.part.def.d ? p.z : p.x) < 0 ? -1 : 1
}
/** Pieces made with a front, which lies toward -z. */
const hasFront = (d: PartDef) => d.seat || d.thrust || d.category === 'Boats' || d.mesh === 'wing' || d.mesh === 'fin'
/** The way a vehicle without a seat will go: toward the wheels that steer, or where its thrusters push. */
function front(links: Link[]) {
  const steer = new Vector3(),
    rest = new Vector3()
  let steering = 0,
    fixed = 0
  for (const l of links) {
    if (!l.part.def.axle) continue
    if (l.part.def.axle.steer) {
      steer.add(l.pos)
      steering++
    } else {
      rest.add(l.pos)
      fixed++
    }
  }
  if (steering && fixed) {
    const way = steer.divideScalar(steering).sub(rest.divideScalar(fixed)).setY(0)
    if (way.lengthSq() > 0.1) return way
  }
  const motor = links.find(l => l.part.def.thrust || l.part.def.marine === 'motor')
  const hull = motor ?? links.find(l => l.part.def.category === 'Boats')
  return hull ? AHEAD.clone().applyQuaternion(hull.quat) : null
}
/** Failing that, along the length of the piece it stands on. */
function length(on: Link) {
  const { w, d } = on.part.def
  return w === d ? null : new Vector3(w > d ? 1 : 0, 0, w > d ? 0 : -1).applyQuaternion(on.quat)
}
