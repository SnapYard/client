/** The rooms of a destination's buildings: where indoors is, and how far in somebody has come. Their sound is in src/audio/rooms.ts. */
import { list, num, one, row, shape, text, type Check } from '../check.ts'
import { smooth } from '../noise.ts'
import type { Offshore } from './offshore.ts'

/** Which way is out through the entrance, on each side. */
const OUT = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] } as const
/** Something in a room that goes on where it stands: its kind says which recording it has. */
export interface Source {
  kind: string
  /** x, meters of height, z. */
  at: [x: number, y: number, z: number]
}
export interface RoomSpec {
  id: string
  /** The middle of its floor: x, meters of height, z. */
  at: [x: number, y: number, z: number]
  /** Meters from west to east, from the floor up, and from north to south. */
  size: [across: number, up: number, along: number]
  /** The side that you come in by, at its middle. */
  entrance: keyof typeof OUT
  /** The recordings it has. */
  sound: string
  /** The id of the door that shuts it off. */
  behind?: string
  /** What burns, pours or laps in there, besides landmarks that have a sound of their own. */
  sources?: Source[]
}
export interface Room {
  /** `<destination>/<room>`. */
  key: string
  /** The destination it is on. */
  place: string
  sound: string
  /** The middle of its floor in the world, half its size east and south, and its height. */
  x: number
  y: number
  z: number
  half: readonly [number, number]
  high: number
  /** Out through the entrance, which is this far from the middle. */
  out: readonly [number, number]
  reach: number
  /** The key of the door that shuts it off. */
  door?: string
  /** Entered from another room, and not from outside. */
  inner: boolean
  /** What goes on in there, and where, in the world. */
  sources: readonly (Point & { kind: string })[]
}
type Point = { x: number; y: number; z: number }
/** Meters from the entrance to where you are wholly inside. */
export const DEEP = 6

/** The middle of the entrance, on the floor. */
export const entranceOf = (r: Room): Point => ({ x: r.x + r.out[0] * r.reach, y: r.y, z: r.z + r.out[1] * r.reach })
/** Meters in from the entrance. Nothing for anybody who is not in the room. */
export function metersIn(r: Room, p: Point) {
  const x = p.x - r.x,
    z = p.z - r.z,
    up = p.y - r.y
  if (Math.abs(x) >= r.half[0] || Math.abs(z) >= r.half[1] || up < -1 || up >= r.high) return null
  return r.reach - (x * r.out[0] + z * r.out[1])
}
/** The room that somebody is in, and how far inside they are: 0 at the way in from outside, and 1 from a few meters on. */
export function roomAt(rooms: readonly Room[], p: Point) {
  for (const room of rooms) {
    const meters = metersIn(room, p)
    if (meters !== null) return { room, meters, depth: room.inner ? 1 : smooth(0, DEEP, meters) }
  }
  return null
}

/** The room that another one is entered from: what lies just outside its entrance. */
const before = (rooms: readonly Room[], r: Room) => {
  const { x, y, z } = entranceOf(r)
  return roomAt(rooms, { x: x + r.out[0] * 0.5, y: y + 0.5, z: z + r.out[1] * 0.5 })?.room
}
/**
 * Whether somebody at `eye` could see into the room that `p` is in: they are in it, or in a room that opens into it, or they look
 * in through its entrance. Whoever is outdoors is seen from anywhere. `shut` says whether a door is, by its key.
 */
export function seesInto(rooms: readonly Room[], eye: Point, p: Point, shut: (door: string) => boolean): boolean {
  const there = roomAt(rooms, p)?.room,
    here = roomAt(rooms, eye)?.room
  if (!there || here === there) return true
  const joined = (r: Room, to: Room) => !(r.door && shut(r.door)) && before(rooms, r) === to
  if (here && (joined(there, here) || joined(here, there))) return true
  if (there.door && shut(there.door)) return false
  // Where the look goes in through the side that the entrance is on.
  const [ox, oz] = there.out,
    off = (q: Point) => (q.x - there.x) * ox + (q.z - there.z) * oz - there.reach,
    a = off(eye),
    b = off(p)
  if (a <= 0) return false
  const t = a / (a - b),
    at = { x: eye.x + (p.x - eye.x) * t, y: eye.y + (p.y - eye.y) * t, z: eye.z + (p.z - eye.z) * t },
    aside = ox ? Math.abs(at.z - there.z) - there.half[1] : Math.abs(at.x - there.x) - there.half[0]
  if (aside > 0 || at.y > there.y + there.high) return false
  // Into a room within another, the look has to come in by the first one too.
  return there.inner ? seesInto(rooms, eye, { ...at, x: at.x + ox * 0.5, z: at.z + oz * 0.5 }, shut) : true
}

/** How much of a room's height is clear of what hangs from its roof, and how fast that opens up outside. */
const CLEAR = 0.65,
  RISE = 0.7
/** How high something can be over any of these places without going into a roof. Past a room's walls it rises with every meter. */
export function headroom(rooms: readonly Room[], ...places: readonly Point[]) {
  let most = Infinity
  for (const r of rooms)
    for (const p of places) {
      if (p.y < r.y - 4 || p.y > r.y + r.high) continue
      const past = Math.hypot(
        Math.max(0, Math.abs(p.x - r.x) - r.half[0]),
        Math.max(0, Math.abs(p.z - r.z) - r.half[1]),
      )
      most = Math.min(most, r.y + r.high * CLEAR + past * RISE)
    }
  return most
}

/** The way out for somebody indoors, from room to room: how far, and which way the last one opens. */
export function wayOut(rooms: readonly Room[], p: Point) {
  let meters = 0,
    out: Room['out'] | null = null
  const at = { ...p }
  for (let n = 0; n < rooms.length; n++) {
    const here = roomAt(rooms, at)
    if (!here) break
    out = here.room.out
    meters += here.meters
    at.x += out[0] * (here.meters + 0.5)
    at.z += out[1] * (here.meters + 0.5)
  }
  return out && { meters, out }
}

export function roomsOf(lands: readonly Offshore[]): Room[] {
  const rooms = lands.flatMap(o =>
    (o.spec.rooms ?? []).map((r): Room => {
      const [x, y, z] = r.at,
        [across, high, along] = r.size,
        out = OUT[r.entrance]
      return {
        key: `${o.spec.id}/${r.id}`,
        place: o.spec.id,
        sound: r.sound,
        x: o.x + x,
        y,
        z: o.z + z,
        half: [across / 2, along / 2],
        high,
        out,
        reach: (out[0] ? across : along) / 2,
        door: r.behind && `${o.spec.id}/${r.behind}`,
        inner: false,
        sources: (r.sources ?? []).map(({ kind, at: [sx, sy, sz] }) => ({ kind, x: o.x + sx, y: sy, z: o.z + sz })),
      }
    }),
  )
  for (const r of rooms) {
    const { x, y, z } = entranceOf(r),
      step = { x: x + r.out[0] * 0.5, y, z: z + r.out[1] * 0.5 }
    r.inner = rooms.some(other => other !== r && metersIn(other, step) !== null)
  }
  return rooms
}

const spot = num(-104, 104)
export const ROOM: Check = shape({
  id: text(20, /^[a-z0-9]+(-[a-z0-9]+)*$/),
  at: row(spot, num(-6, 160), spot),
  size: row(num(2, 100), num(2, 60), num(2, 100)),
  entrance: one(Object.keys(OUT)),
  sound: text(30, /^[a-z0-9]+(-[a-z0-9]+)*$/),
  'behind?': text(20),
  'sources?': list(shape({ kind: text(20, /^[a-z0-9]+(-[a-z0-9]+)*$/), at: row(spot, num(-6, 160), spot) }), 1, 24),
})
/** What is wrong between the rooms of one destination. */
export function checkRooms(rooms: readonly RoomSpec[], doors: readonly { id: string }[], out: string[]) {
  rooms.forEach((r, n) => {
    if (r.behind && !doors.some(d => d.id === r.behind))
      out.push(`the room ${r.id} is behind ${r.behind}, and there is no door called that`)
    for (const { kind, at } of r.sources ?? [])
      if (
        Math.abs(at[0] - r.at[0]) > r.size[0] / 2 ||
        Math.abs(at[2] - r.at[2]) > r.size[2] / 2 ||
        at[1] < r.at[1] - 1 ||
        at[1] > r.at[1] + r.size[1]
      )
        out.push(`the ${kind} at ${at.join(', ')} is not in the room ${r.id}`)
    for (const o of rooms.slice(n + 1))
      if (
        Math.abs(r.at[0] - o.at[0]) < (r.size[0] + o.size[0]) / 2 - 0.01 &&
        Math.abs(r.at[2] - o.at[2]) < (r.size[2] + o.size[2]) / 2 - 0.01 &&
        Math.max(r.at[1], o.at[1]) < Math.min(r.at[1] + r.size[1], o.at[1] + o.size[1]) - 0.01
      )
        out.push(`the rooms ${r.id} and ${o.id} run into each other: they may touch, and no more`)
  })
}
