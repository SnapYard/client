/** How loud everything is in and around a room, from where somebody stands. Only numbers: src/audio/rooms.ts plays it. */
import { smooth } from '../core/noise.ts'
import { DEEP, entranceOf, metersIn, roomAt, type Room } from '../core/terrain/rooms.ts'

type Point = { x: number; y: number; z: number }
/** What the door is like that shuts a room off: 0 is shut and 1 is open. */
type Open = (door: string) => number
/** How loud a room is at its own doorway from outside, and how many meters off it can still be made out. */
export const DOORWAY = 0.3
const CARRIES = 26
/** The share of a short sound that rings, deep inside. */
export const RINGS = 0.36

/** What the weather and the island's music are turned to. */
export interface Shelter {
  /** What is left of the wind, and the pitch in hertz above which it is shut out. */
  wind: number
  muffle: number
  music: number
}
export const OUTDOORS: Shelter = { wind: 1, muffle: 24000, music: 1 }

const apart = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)
/** How loud something is from here: quieter with distance, and nothing 60 meters away. */
export const nearness = (a: Point, b: Point) => Math.max(0, 1 - apart(a, b) / 60) ** 1.4
/** Meters from the entrance as sound goes: from behind it or on the roof, it has to come around. */
export function off(r: Room, p: Point) {
  const e = entranceOf(r),
    past = (e.x - p.x) * r.out[0] + (e.z - p.z) * r.out[1]
  return apart(e, p) + 2 * Math.max(0, past)
}
/** How loud the sound of a room is, 0 to 1: all of it inside, and in a room further in. */
export function ambience(rooms: readonly Room[], r: Room, p: Point, open: Open) {
  const at = roomAt(rooms, p)
  if (at?.room === r) return DOORWAY + (1 - DOORWAY) * smooth(0, DEEP, at.meters)
  if (at?.room.inner && !r.inner && at.room.place === r.place) return 1
  return DOORWAY * Math.max(0, 1 - off(r, p) / CARRIES) ** 2 * (r.door ? open(r.door) : 1)
}
/** How loud the moment of coming in is kept for that: grown to the full within a few steps, and lost again outside. */
export const follows = (k: number) =>
  k < DOORWAY ? (0.65 * k) / DOORWAY : 0.65 + (0.35 * (k - DOORWAY)) / (1 - DOORWAY)
const slide = (from: number, to: number, k: number) => from * (to / from) ** k
/** From outside a room is heard through its doorway, without its top. */
export const clear = (depth: number) => slide(420, 20000, depth)

/** Nothing outside changes. In the doorway the wind sinks to a breath, and further in it is gone. */
export function shelter(rooms: readonly Room[], p: Point): Shelter {
  const at = roomAt(rooms, p)
  if (!at) return OUTDOORS
  if (at.room.inner) return { wind: 0, muffle: 300, music: 0 }
  const { meters, depth } = at
  return {
    wind: (1 - 0.86 * depth) * (1 - smooth(DEEP, DEEP * 2.4, meters)),
    muffle: slide(OUTDOORS.muffle, 300, Math.sqrt(depth)),
    music: 1 - depth,
  }
}

/** How loud one fire is, 0 to 1. One behind a door is heard as far as the door is open. `size` is how many meters off it is half as loud. */
export function crackle(rooms: readonly Room[], fire: Point, p: Point, open: Open, size = 2.4) {
  const d = apart(fire, p)
  if (d > 24) return 0
  const room = rooms.find(r => metersIn(r, fire) !== null),
    shut = room?.door && metersIn(room, p) === null ? open(room.door) : 1
  return (shut * (1 - d / 24)) / (1 + (d / size) ** 2)
}
/** Which side something is on, from -1 on the left to 1, for somebody who looks along `yaw`. Beside your feet it is in the middle. */
export const aside = (from: Point, p: Point, yaw: number) => {
  const x = from.x - p.x,
    z = from.z - p.z
  return (0.7 * (x * Math.cos(yaw) - z * Math.sin(yaw))) / Math.max(2, Math.hypot(x, z))
}

/** How often single things are heard in a room, in seconds. Of `first` and `gaps` it is the least, and how many more at most. */
export interface Pace {
  /** From coming in to the first, and from one to the next. */
  first: readonly [number, number]
  gaps: readonly [number, number]
  /** What is left quiet after something else, and after having been away. */
  rest: number
  back: number
}
/** A great hall that you spend a long time in, a small room that you stand in for a moment, and a cave with the sea in it. */
export const HALL_PACE: Pace = { first: [35, 40], gaps: [70, 130], rest: 10, back: 20 },
  VAULT_PACE: Pace = { first: [5, 4], gaps: [8, 12], rest: 2.5, back: 4 },
  CAVE_PACE: Pace = { first: [14, 10], gaps: [22, 34], rest: 6, back: 10 }
/** Says when one of the few single things in a room is heard, and which. No two gaps are alike, and all of them come before any comes again. */
export class Seldom {
  private readonly pace: Pace
  private readonly random: () => number
  private due = 0
  private last = -1
  private heard = 0
  private left: number[] = []
  constructor(pace: Pace, random = Math.random) {
    this.pace = pace
    this.random = random
  }
  /** Which of so many is heard now, if any. `now` is in seconds, and nothing begins while something else is `busy`. */
  next(many: number, now: number, busy: boolean): number | null {
    const after = ([least, more]: readonly [number, number]) => now + least + more * this.random()
    if (!this.due) this.due = after(this.pace.first)
    // Never on the heels of anything: neither of what was going on, nor of coming back in or a pause.
    const back = now - this.heard > 1
    this.heard = now
    if (back) this.due = Math.max(this.due, now + this.pace.back)
    if (busy) this.due = Math.max(this.due, now + this.pace.rest)
    if (!many || now < this.due) return null
    if (!this.left.length)
      this.left = Array.from({ length: many }, (_, n) => n).filter(n => many === 1 || n !== this.last)
    const [n] = this.left.splice(Math.floor(this.random() * this.left.length), 1)
    this.last = n
    this.due = after(this.pace.gaps)
    return n
  }
}

/** Meters from the way in that count as being away, seconds of that before a room is new again, and meters that do at once. */
export const AWAY = 40,
  REST = 120,
  GONE = 160
/** Says when somebody comes into a room, once for each visit. Stepping out to the obelisks and back is still the same visit. */
export class Arrivals {
  private readonly met = new Set<string>()
  private readonly since = new Map<string, number>()
  private last?: { p: Point; room: Room | null; now: number }
  /** The room that has just been walked into for the first time on this visit. `now` is in seconds. */
  entered(rooms: readonly Room[], p: Point, now: number): Room | null {
    const room = roomAt(rooms, p)?.room ?? null,
      { last } = this
    this.last = { p: { x: p.x, y: p.y, z: p.z }, room, now }
    for (const place of new Set(rooms.map(r => r.place))) this.rest(rooms, place, p, now)
    // Loading a world in here, waking up here or being put here is not coming in.
    if (!room || !last || last.room === room || now - last.now > 1 || apart(last.p, p) > 6) return null
    // Nor is coming back out of a room further in.
    if ((last.room?.inner && !room.inner) || this.met.has(room.key)) return null
    this.met.add(room.key)
    return room
  }
  private rest(rooms: readonly Room[], place: string, p: Point, now: number) {
    const own = rooms.filter(r => r.place === place),
      far = roomAt(own, p) ? 0 : Math.min(...own.filter(r => !r.inner).map(r => apart(entranceOf(r), p)))
    if (far < AWAY) {
      this.since.delete(place)
      return
    }
    const since = this.since.get(place) ?? now
    this.since.set(place, since)
    if (far > GONE || now - since >= REST) for (const r of own) this.met.delete(r.key)
  }
  /** It could not be played, so the next time counts. */
  missed(r: Room) {
    this.met.delete(r.key)
  }
  /** After a pause, where somebody is says nothing about how they came there. */
  pause() {
    this.last = undefined
    this.since.clear()
  }
}
