import { Quaternion, Vector3 } from 'three'
import { inBerth } from './boatyard.ts'
import { boundsOf } from './catalog.ts'
import type { Sim } from './sim.ts'
import { slip, type Offshore } from './terrain/offshore.ts'
import { roomAt } from './terrain/rooms.ts'
import { STUD } from './units.ts'
import type { Machine } from './vehicle.ts'

/** How near a boat somebody has to be for it to be left alone, as they may be standing on it, and how near with a piece in hand. */
const BESIDE = 1.5,
  BUILDING = 9,
  /** Meters to either side of the way in, off its entrance, where a boat is left when the pier is full. */
  ASIDE = 24,
  /** How many places there are looked at for one with nothing in it, and the meters kept to whatever lies beside it. */
  PLACES = 16,
  APART = 1.5,
  /** Meters of water under the lowest of a hull. */
  UNDER = 0.25
const UP = new Vector3(0, 1, 0)
const linksOf = (m: Machine) => [...m.parts].flatMap(p => p.links)

/** The boats that lie indoors on a destination with nobody in them, on them or building on them: in the way of a ship that is to go out. `taker` is whoever takes her, and builds no more. */
export function inTheWay(s: Sim, land: Offshore, taker?: object) {
  const people = [s.character, ...s.others.values()]
  return s.vehicles.machines.filter(m => {
    if (!m.seat || !m.marine.length) return false
    const links = linksOf(m)
    if (links.some(l => l.group.fixed)) return false
    if ([...m.parts].some(p => p.def.seat && (s.character.seat?.id === p.id || s.taken(p)))) return false
    if (roomAt(s.terrain.rooms, s.build.worldPose(m.seat.links[0]).pos)?.room.place !== land.spec.id) return false
    const at = links.map(l => s.build.worldPose(l).pos)
    return !people.some(p => {
      const near = p.holding && p !== taker ? BUILDING : BESIDE
      return at.some(q => Math.abs(p.pos.y - q.y) < near + 1 && Math.hypot(p.pos.x - q.x, p.pos.z - q.z) < near)
    })
  })
}

/** Whether a piece of anything but this boat is over the water between these corners, or close beside it. */
const crowded = (s: Sim, m: Machine, x0: number, z0: number, x1: number, z1: number) =>
  [...s.build.parts.values()].some(
    p =>
      !m.parts.has(p) &&
      p.links.some(l => {
        const { pos, quat } = s.build.worldPose(l),
          { min, max } = boundsOf(p.def, quat)
        return (
          pos.x + max.x > x0 - APART &&
          pos.x + min.x < x1 + APART &&
          pos.z + max.z > z0 - APART &&
          pos.z + min.z < z1 + APART
        )
      }),
  )

/**
 * Sets a boat down somewhere else on the water, with its bow the way that `x, z` points and the middle of it over `spot`.
 * With `free` it is left where it was, and the answer is false, if there is no room for it there.
 */
function put(
  s: Sim,
  m: Machine,
  spot: { x: number; z: number },
  [x, z]: readonly [number, number],
  side = 0,
  free = false,
) {
  const { pos, quat } = s.build.worldPose(m.seat!.links[0]),
    fore = new Vector3(0, 0, -1).applyQuaternion(quat),
    links = linksOf(m),
    turn = new Quaternion().setFromAxisAngle(UP, Math.atan2(-x, -z) - Math.atan2(-fore.x, -fore.z)),
    min = new Vector3(Infinity, Infinity, Infinity),
    max = min.clone().negate(),
    from = pos.clone()
  for (const l of links) {
    const p = s.build.worldPose(l),
      at = p.pos.sub(from).applyQuaternion(turn),
      box = boundsOf(l.part.def, turn.clone().multiply(p.quat))
    min.min(box.min.add(at))
    max.max(box.max.add(at))
  }
  const to = new Vector3(spot.x - (min.x + max.x) / 2, from.y, spot.z - (min.z + max.z) / 2)
  // A wide one lies farther off the pier, and a deep one farther out.
  if (side) to.z += side * Math.max(0, (max.z - min.z) / 2 - 1.4)
  const grounds = () => {
    for (let i = min.x; i < max.x + STUD; i += STUD * 2)
      for (let k = min.z; k < max.z + STUD; k += STUD * 2)
        if (s.terrain.heightAt(to.x + i, to.z + k) > to.y + min.y - UNDER) return true
    return false
  }
  for (let n = 0; n < 40 && grounds(); n++) to.addScaledVector(new Vector3(x, 0, z), STUD)
  if (free && (grounds() || crowded(s, m, to.x + min.x, to.z + min.z, to.x + max.x, to.z + max.z))) return false
  for (const body of new Set(links.map(l => l.group.body))) {
    const t = body.translation(),
      r = body.rotation(),
      arm = new Vector3(t.x, t.y, t.z).sub(from).applyQuaternion(turn)
    body.setTranslation({ x: to.x + arm.x, y: to.y + arm.y, z: to.z + arm.z }, true)
    body.setRotation(turn.clone().multiply(new Quaternion(r.x, r.y, r.z, r.w)), true)
    body.setLinvel({ x: 0, y: 0, z: 0 }, true)
    body.setAngvel({ x: 0, y: 0, z: 0 }, true)
  }
  return true
}

/**
 * Takes every empty boat out of the way of a ship that leaves its dock: to a free side of the island's pier, or to the open
 * water beside the entrance. She would run it down there, and lose a piece of her own to it.
 */
export function tow(s: Sim, land: Offshore, taker?: object) {
  const { pier } = land,
    haven = s.terrain.havens.find(h => h.land === land),
    used = new Set<boolean>()
  let aside = 0
  for (const m of inTheWay(s, land, taker)) {
    const port = pier && [false, true].find(p => !used.has(p) && !inBerth(s, pier, p))
    if (pier && port !== undefined) {
      used.add(port)
      const spot = slip(pier, port)
      s.terrain.ensure(spot.x, spot.z, 30)
      put(s, m, spot, [pier.out, 0], Math.sign(spot.z - pier.z))
    } else if (haven) {
      const [x, z] = haven.room.out
      for (let done = false; !done && aside < PLACES; aside++) {
        const off = (aside % 2 ? -1 : 1) * (ASIDE + 9 * (aside >> 1))
        done = put(s, m, { x: haven.offing.x - z * off, z: haven.offing.z + x * off }, [x, z], 0, true)
      }
    }
  }
}
