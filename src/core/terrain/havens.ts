/** Rooms with the sea for a floor, that a boat can sail into: what each is called, and where one gets out of the boat in there. */
import { list, num, row, shape, text, type Check } from '../check.ts'
import type { Offshore } from './offshore.ts'
import { entranceOf, metersIn, type Room } from './rooms.ts'

export interface HavenSpec {
  /** What sailors call it. */
  name: string
  /** The id of the room that its entrance leads into. */
  room: string
  /** The foot of its stairs, at the water: x, z. */
  stairs: [x: number, z: number]
  /** Where somebody stands who has just stepped out of a boat there: x, meters of height, z. */
  ashore: [x: number, y: number, z: number]
  /** The way there on foot, from the island's pier to just inside its door on the land side: x, z of each turn. */
  walk?: [x: number, z: number][]
}
type Spot = { x: number; z: number }
export interface Haven {
  /** `<destination>/<room>`, as of its room. */
  key: string
  name: string
  land: Offshore
  room: Room
  /** The middle of its entrance, and the open water that it is entered from. */
  mouth: Spot
  offing: Spot
  stairs: Spot
  ashore: Spot & { y: number }
  /** The way there on foot, with its door last. Empty where there is none. */
  walk: Spot[]
}
/** Meters off its entrance to where a boat lines up for it. */
const OFF = 42,
  /** Meters outside the coast that a boat goes around at, and how far around it looks ahead, in radians. */
  WIDE = 34,
  ROUND = 0.75,
  /** Half the width of a gate, about, in meters. */
  WIDTH = 7
const spot = num(-104, 104)
export const HAVEN: Check = shape({
  name: text(30),
  room: text(20),
  stairs: row(spot, spot),
  ashore: row(spot, num(0, 20), spot),
  'walk?': list(row(spot, spot), 2, 24),
})
/** What is wrong with the havens of one destination. */
export function checkHavens(havens: readonly HavenSpec[], rooms: readonly { id: string }[], out: string[]) {
  for (const h of havens)
    if (!rooms.some(r => r.id === h.room))
      out.push(`${h.name} is entered by the room ${h.room}, and there is no room called that`)
}

/** The middle of the water in a room's entrance, for there may be a quay along one side of it. */
function gateOf(room: Room, depthAt: (x: number, z: number) => number): Spot {
  const { x, z } = entranceOf(room),
    [ox, oz] = room.out,
    wide = Math.abs(ox) > 0 ? room.half[1] : room.half[0]
  let sum = 0,
    count = 0
  for (let s = -wide; s <= wide; s += 0.5)
    if (depthAt(x - oz * s, z + ox * s) < -1.5) {
      sum += s
      count++
    }
  const mid = count ? sum / count : 0
  return { x: x - oz * mid, z: z + ox * mid }
}
export const havensOf = (
  lands: readonly Offshore[],
  rooms: readonly Room[],
  heightAt: (x: number, z: number) => number,
): Haven[] =>
  lands.flatMap(land =>
    (land.spec.havens ?? []).flatMap(h => {
      const key = `${land.spec.id}/${h.room}`,
        room = rooms.find(r => r.key === key)
      if (!room) return []
      const mouth = gateOf(room, heightAt),
        [x, y, z] = h.ashore
      return {
        key,
        name: h.name,
        land,
        room,
        mouth,
        offing: { x: mouth.x + room.out[0] * OFF, z: mouth.z + room.out[1] * OFF },
        stairs: { x: land.x + h.stairs[0], z: land.z + h.stairs[1] },
        ashore: { x: land.x + x, y, z: land.z + z },
        walk: (h.walk ?? []).map(([x, z]) => ({ x: land.x + x, z: land.z + z })),
      }
    }),
  )
const range = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.z - b.z)

/** Whether a haven's entrance can be seen from here: out in front of it, and not from along the wall. */
export function faces(h: Haven, p: Spot) {
  const x = p.x - h.mouth.x,
    z = p.z - h.mouth.z,
    [ox, oz] = h.room.out,
    off = x * ox + z * oz
  return off > -1 && off > Math.abs(x * oz - z * ox) * 0.7 - WIDTH
}
/** The next place to steer for on the way into a haven, around its island if that is in between, and how far it is by water all in all. */
export function courseTo(h: Haven, p: Spot): Spot & { meters: number } {
  if (faces(h, p)) {
    // Whoever comes at it from one side swings out in front of it first, clear of its corners.
    const [ox, oz] = h.room.out,
      side = Math.abs((p.x - h.mouth.x) * oz - (p.z - h.mouth.z) * ox),
      lead = Math.max(0, Math.min(OFF, (side - 5) * 1.5)),
      to = { x: h.mouth.x + ox * lead, z: h.mouth.z + oz * lead }
    return { ...to, meters: range(p, to) + lead }
  }
  const { land, offing } = h,
    wide = land.spec.land.coast.radius + WIDE,
    from = Math.atan2(p.z - land.z, p.x - land.x),
    to = Math.atan2(offing.z - land.z, offing.x - land.x),
    left = Math.atan2(Math.sin(to - from), Math.cos(to - from)),
    last = OFF
  if (Math.abs(left) < ROUND) return { ...offing, meters: range(p, offing) + last }
  const at = from + Math.sign(left) * ROUND,
    next = { x: land.x + Math.cos(at) * wide, z: land.z + Math.sin(at) * wide }
  return { ...next, meters: range(p, next) + (Math.abs(left) - ROUND) * wide + last }
}
/**
 * The next turn of the way on foot to a haven, and how far it is to its door all in all. The way is joined wherever it is nearest,
 * and left for the door itself as soon as that is the next turn.
 */
export function pathTo(h: Haven, p: Spot): (Spot & { meters: number }) | null {
  const { walk } = h
  let best: (Spot & { meters: number }) | null = null,
    least = Infinity
  for (let n = 1; n < walk.length; n++) {
    const a = walk[n - 1],
      b = walk[n],
      long = range(a, b) || 1,
      t = Math.max(0, Math.min(1, ((p.x - a.x) * (b.x - a.x) + (p.z - a.z) * (b.z - a.z)) / long ** 2)),
      off = range(p, { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t })
    if (off > least) continue
    least = off
    // Close to a turn it is the next one that counts, or one would be led to where one stands.
    const next = long * (1 - t) < 5 && n + 1 < walk.length ? n + 1 : n
    let meters = range(p, walk[next])
    for (let k = next + 1; k < walk.length; k++) meters += range(walk[k - 1], walk[k])
    best = { ...walk[next], meters }
  }
  return best
}
/** The haven that somebody at a wheel can step out of the boat in, or that a swimmer can climb out in. */
export const landingAt = (havens: readonly Haven[], p: Spot & { y: number }, reach: number) =>
  havens.find(h => range(p, h.stairs) < reach && metersIn(h.room, p) !== null && p.y < h.ashore.y + 1)
