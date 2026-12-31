import { Quaternion, Vector3 } from 'three'
import { PLATE } from '../units.ts'
import type { Vehicles } from '../vehicle.ts'
import { NO_ROOFS } from '../calm.ts'
import { waterHeight } from '../water.ts'
import type { Controls, Machine } from './types.ts'

const KEEL = [0.82, -1.49] as const
/** What an outboard motor pushes with at full throttle ahead, in newtons. A bigger screw has its own multiple of it. */
export const AHEAD = 7740
/** How much harder a section of a ship holds the water sideways than a pontoon does. */
const BULK = 5
const pose = { pos: new Vector3(), quat: new Quaternion() }
const right = new Vector3(),
  forward = new Vector3(),
  at = new Vector3(),
  force = new Vector3()

/** Fluid forces at the actual fittings. An outboard mounted backwards pushes backwards.
 * A rudder in the bow turns the other way. A dry propeller can only spin. */
export function sail(v: Vehicles, m: Machine, c: Controls, time: number) {
  const assist = harborTurn(m, c)
  const power = !c.brake && (assist || c.throttle) ? propDepth(v, m, time) : 0
  for (const p of m.marine) {
    const l = p.links[0],
      b = l.group.body,
      kind = p.def.marine
    if (l.group.fixed) continue
    v.build.worldPose(l, pose)
    // Where a screw or a blade is on its piece, and how strong it is, are the piece's own.
    const own = p.def.p
    at.set(0, own?.y ?? 0.9 * PLATE, own?.z ?? 0)
      .applyQuaternion(pose.quat)
      .add(pose.pos)
    const wet = immersed(v, time)
    if (!wet && kind !== 'float' && kind !== 'hull') continue
    const vel = b.velocityAtPoint(at)
    forward.set(0, 0, -1).applyQuaternion(pose.quat)
    right.set(1, 0, 0).applyQuaternion(pose.quat)
    // A heel changes the immersed area, not the direction of horizontal resistance.
    right.y = 0
    const speed = forward.dot(vel as Vector3),
      slide = right.dot(vel as Vector3)
    if (kind === 'motor') {
      const reverse = c.brake || !m.occupied
      let throttle = reverse ? Math.max(-1, Math.min(1, -speed * 1.4)) : c.throttle
      // The big screws of a ship take their time to gather way, and to lose it.
      if (own?.spool) throttle = m.occupied ? turning(v, p.id, throttle) : 0
      // Finite propeller pitch. No runaway acceleration when several motors share a transom.
      const thrust = throttle * (reverse ? 7300 : throttle < 0 ? 3950 : AHEAD) * (own?.push ?? 1)
      const load = Math.max(0, 1 - Math.max(0, Math.sign(throttle) * speed) / (throttle < 0 ? 10 : 37))
      force.copy(forward).multiplyScalar(wet * thrust * load)
      // The motor transfers the thrust at the transom mount.
      at.lerp(pose.pos, 0.78)
    } else if (kind === 'rudder') {
      const scull = assist * power
      const wash = Math.max(-15, Math.min(24, speed + power * c.throttle * 6.6 + scull * 6.25))
      const cross = slide + Math.sin(m.steer) * wash
      // In a slow turn, centering the blade arrests the swing as the helm is released.
      const centerDrag = c.steer ? 0 : 2900 / (1 + speed * speed * 0.14)
      const lift = Math.max(-3650, Math.min(3650, -cross * (245 + 18 * Math.abs(wash) + centerDrag))) * (own?.area ?? 1)
      // Lateral load transfers through the hull, close to the roll center. Applying
      // all of it down at the fin tip can flip a twin-engine boat in a tight turn.
      at.y = Math.min(pose.pos.y + (own?.lift ?? 0.4), b.worldCom().y - 0.085)
      if (scull) {
        // Opposing bow pressure arrests drift in a harbor turn.
        const lever = own?.lever ?? 2.95
        at.addScaledVector(forward, lever)
        b.addForceAtPoint(force.copy(right).multiplyScalar(-lift * wet * scull), at, false)
        at.addScaledVector(forward, -lever)
      }
      force
        .copy(right)
        .multiplyScalar(lift * wet)
        .addScaledVector(forward, -wet * (1 - scull) * Math.abs(lift) * Math.abs(m.steer) * 0.24 * Math.sign(wash))
    } else {
      // Sample both ends of the immersed keel. The bow bites the water in a turn,
      // while the stern can slide under rudder force instead of tracking like a rail.
      const length = p.def.d / 14,
        // Two screws that work against each other can turn a ship where she lies.
        bulk = kind === 'hull' ? BULK * (1 - 0.6 * assist) : 1
      const hold = c.steer ? 0 : 3200 / (1 + speed * speed * 0.045)
      const grip = (1140 + Math.abs(speed) * 190 + hold) * length * wet
      const plane = at.y + 0.19,
        // A deep hull is held near its own middle, level with where its rudder pushes. A hard turn heels a ship little.
        axis = Math.min(at.y + (kind === 'hull' ? 1.5 : 0.85), b.worldCom().y - 0.085)
      if (wet)
        for (const offset of KEEL) {
          at.addScaledVector(forward, offset * length)
          at.y = axis
          const lateral = right.dot(b.velocityAtPoint(at) as Vector3)
          force.copy(right).multiplyScalar(Math.max(-9000, Math.min(9000, -lateral * grip * 0.5)) * bulk)
          b.addForceAtPoint(force, at, false)
          at.addScaledVector(forward, -offset * length)
        }
      force.set(0, 0, 0)
      at.y = plane
      // The flat run of a planing hull meets the oncoming water under the stern.
      // Its lift grows with dynamic pressure and trim angle. It vanishes if the hull leaves the sea.
      if (kind === 'float' && speed > 0 && forward.y > 0) {
        at.addScaledVector(forward, -1.63 * length)
        const contact = Math.max(0, Math.min(1, (waterHeight(at.x, at.z, time, roofs(v)) - at.y + 0.24) * 4))
        force.y += contact * Math.min(5200, speed * speed * 86 * forward.y)
      }
    }
    b.addForceAtPoint(force, at, !!c.throttle || !!c.steer)
  }
}

/** How fast a screw turns, from -1 to 1, which `whirl` works out. Only one that turns against what is asked of it waits at rest. */
function turning(v: Vehicles, id: number, wanted: number) {
  const now = (v.props.get(id)?.speed ?? 0) / 36
  return now * wanted < 0 ? 0 : Math.sign(wanted) * Math.min(Math.abs(wanted), Math.abs(now))
}

/** With just the helm held, feed the rudders a little prop wash for a pivot.
 * Fade out by five meters per second so lifting off at speed still coasts. */
export function harborTurn(m: Machine, c: Controls) {
  return c.steer && !c.throttle && !c.brake && m.occupied && m.marine.some(p => p.def.marine === 'rudder')
    ? Math.max(0, 1 - Math.abs(m.speed) / 5)
    : 0
}

const roofs = (v: Vehicles) => v.build.terrain?.roofs ?? NO_ROOFS
function immersed(v: Vehicles, time: number) {
  return Math.min(1, Math.max(0, (waterHeight(at.x, at.z, time, roofs(v)) - at.y + 0.2) / 0.34))
}

/** Also drives the engine mix. A tall craft may have its seat well above the water. */
export function propDepth(v: Vehicles, m: Machine, time: number) {
  let depth = 0
  for (const p of m.marine) {
    if (p.def.marine !== 'motor' || p.links[0].group.fixed) continue
    v.build.worldPose(p.links[0], pose)
    at.set(0, p.def.p!.y, p.def.p!.z).applyQuaternion(pose.quat).add(pose.pos)
    depth = Math.max(depth, immersed(v, time))
  }
  return depth
}
