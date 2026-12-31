/**
 * A place you travel to from an island: over the sea from a pier, or over open sand on the back of a worm. Its land,
 * where you arrive, what stands on it, who lives there and what there is to find. Each is a JSON file in islands/destinations/: plain data, never code, so that a new
 * one needs no change to the game. docs/adding-a-destination.md explains every field. What makes a file right is in destination.ts.
 */
import type { NoiseSpec, Range } from './island.ts'
import type { SlotId } from './look.ts'
import type { PuzzleSpec } from './puzzles.ts'
import type { DoorSpec } from './terrain/doors.ts'
import type { HavenSpec } from './terrain/havens.ts'
import type { RoomSpec } from './terrain/rooms.ts'
import type { Place } from './terrain/sites.ts'

/** Half the side of the square a destination has to itself, and how far out its land can reach. */
export const REACH = 112,
  SHORE = 104
/** Where boats are kept. It runs east and west. */
export interface PierSpec {
  at: [number, number]
  /** 1 when its far end points east, -1 when west. */
  out: 1 | -1
  name: string
  /** The height of its deck, in plates. A destination's shore is level two plates below, where the pier meets it. */
  deck: number
}
/** Where a worm lies up, on a dry world: the straight edge of a rock shelf, which runs north and south. */
export interface LandingSpec {
  /** The edge, beside where the worm's head comes to rest. */
  at: [number, number]
  /** 1 when the sand is to the east of it, -1 when west. */
  out: 1 | -1
  name: string
  /** The height of the shelf there, in plates: level with a worm's back. */
  deck: number
}
interface Rect {
  name: string
  x: number
  z: number
  /** Half its size each way, in meters. */
  rx: number
  rz: number
}
/** Heights of level ground are in plates, the unit builders count in. */
export type Form =
  | {
      shape: 'volcano'
      name: string
      x: number
      z: number
      /** Meters to the top, and to the lip of the crater that the smoke rises from. */
      height: number
      rim: number
      /** Meters across the crater, from its middle, and out to the foot of the mountain. */
      crater: number
      foot: number
      /** Rivers of lava: which way each runs, in radians from east, how far, and how wide. */
      lava?: [angle: number, reach: number, width: number][]
    }
  | { shape: 'falls'; name: string; x: number; z: number }
  | (Rect & { shape: 'flat'; blend: number; plates: number })
  | (Rect & {
      shape: 'ramp'
      blend: number
      /** Where it starts and ends along x, and the height there in plates. */
      from: [number, number]
      to: [number, number]
      /** Climbs along z instead. */
      along?: 'x' | 'z'
    })
  | (Rect & { shape: 'oval'; plates: number; edge?: [number, number]; ragged?: number })
  | (Rect & { shape: 'airstrip'; blend: number; plates: number; /** Lamps along both edges. */ lights?: boolean })
  | (Rect & { shape: 'hill'; /** Meters. Below nothing makes a hollow. */ height: number })
export interface LandSpec {
  /** Meters of ordinary ground, above the sea, or on a dry world on the same scale as the island's. */
  base: number
  /** The land's large and small roughness, and how many meters each adds. */
  rough: NoiseSpec & { height: number }
  fine: NoiseSpec & { height: number }
  coast: {
    /** Meters from the middle to the waterline, and how wide the shore is. */
    radius: number
    beach: number
    /** Below 1 makes it longer that way: east and west, then north and south. */
    stretch?: [number, number]
    /** Meters that the roughness, and a slower wander, move the waterline. */
    rough?: number
    wander?: NoiseSpec & { height: number }
  }
  /** Above this many meters the ground steps in whole bricks instead of plates. */
  stepped?: number
  /** Laid one over another, in this order. */
  forms: Form[]
}
/** Where a kind of ground is: everything the rule lists must be true. */
export interface SurfaceRule {
  ground: string
  /** On a shape, by its name, or on one part of it: `strip.lines`. */
  in?: string
  /** How far the shape must have taken hold, 0 to 1. 0.97 unless given. */
  over?: number
  height?: Range
  x?: Range
  z?: Range
  noise?: (NoiseSpec & Range)[]
  wobble?: NoiseSpec
}
export interface SiteSpec {
  kind: Place
  x: number
  z: number
  /** Stands at this height instead of on the ground. */
  y?: number
  scale?: number
  /** Radians. */
  turn?: number
}
/**
 * A piece: its id, its color, studs east, plates up, studs south, and eighths of a turn. A piece that answers to a
 * key (a thruster, a motor, a balloon, an antigravity core, a hover pad) can name its channel after that, and then
 * `true` when it starts switched on. A hover pad is on unless this is `false`.
 */
export type PieceSpec = [
  id: string,
  color: string,
  x: number,
  y: number,
  z: number,
  turn?: number,
  channel?: number,
  up?: boolean,
]
/** Ordinary pieces that stand here when an island is new. Taking them away is kept, like any build. */
export interface BuildSpec {
  x: number
  z: number
  /** The height of the ground under it. */
  plates: number
  prefab?: 'hangar'
  pieces?: PieceSpec[]
}
/** Clothes, as `item color trim` for each part of the figure. Anything left out is bare. */
export interface OutfitSpec {
  name: string
  look: Partial<Record<SlotId, string>>
}
/** Something to pick up, once for each player: an outfit to wear, or a build to keep. */
export interface FindSpec {
  /** Permanent: what a player has found is remembered by it. */
  id: string
  /** x, meters above the sea, z. */
  at: [number, number, number]
  /** What turns over it. A ship in a berth is there to be seen itself. */
  model?: string
  glow: string
  /** What F does here, and what the compass calls the way to it. */
  take: string
  guide: string
  /** Turns to face you instead of spinning. */
  faces?: boolean
  outfit?: OutfitSpec
  /** Stands on a jack. With floats and a motor, G at a pier puts it in the water. */
  build?: { name: string; pieces: PieceSpec[] }
  berth?: BerthSpec
}
/** Where a build lies until somebody takes it: a ship afloat, or with a `floor`, anything with a seat standing on it. */
export interface BerthSpec {
  /** The middle of the ship: x, z. */
  at: [x: number, z: number]
  bow: 'north' | 'east' | 'south' | 'west'
  /** The height of the floor that it stands on, in meters, instead of lying in the water: an aircraft in its hangar. */
  floor?: number
  /** The id of the puzzle that has to be solved before it can be taken. */
  after?: string
}
export interface QuestSpec {
  title: string
  /** What they say when they ask, while you are at it, and when it is done. In `helping`, `{left}` is how many rings or
   * squares of the puzzle are still bare: a square is the place of one of its tiles. */
  offer: string
  helping: string
  /** What they say instead of `helping` when no stud is bare and the puzzle is not solved. It should not give away where. */
  stuck?: string
  finished: string
  ready: string
  /** Gold rings to sail or swim through: x, z, and the way through each. None when it is about a puzzle. */
  rings: [x: number, z: number, dx: number, dz: number][]
  /** The puzzle to solve, by its id, instead of rings. */
  solve?: string
  reward: OutfitSpec
}
export interface PersonSpec {
  /** Permanent: what a player has done for them is remembered by it. */
  id: string
  name: string
  /** What a hint calls them, where the whole name is long: Finn, for Captain Finn. */
  short?: string
  look: Partial<Record<SlotId, string>>
  size?: number
  /** The round they walk. They meet arrivals at the first place. */
  walk: [number, number][]
  /** Meters above the ground that they stand and walk, on a floor for example. */
  lift?: number
  /** Recorded lines, for those who have them. */
  voice?: string
  /** What they say with nothing to ask. */
  greeting: string
  quest?: QuestSpec
}
/** The same as a file has it, where a quest names either rings or a puzzle. */
export type PersonFile = Omit<PersonSpec, 'quest'> & {
  quest?: Omit<QuestSpec, 'rings'> & Partial<Pick<QuestSpec, 'rings'>>
}
export interface Destination {
  /** Permanent: what players find here is remembered by it. */
  id: string
  name: string
  /** The island whose sea or sand it stands in. One with a coast needs a pier. */
  world: string
  /** Its place among the destinations, the least first. Those without one come after, by the names of their files. */
  order?: number
  /** Its middle on that island's map. Everything else in the file is measured from here, in meters. */
  at: [number, number]
  land: LandSpec
  /** Each kind of ground and its color. The first is the sea bed, or the open sand of a dry world. `glow` makes one
   * flow and shine like lava. `soft` is deep sand that worms can go through. */
  surfaces: Record<string, string | { color: string; glow?: number; soft?: boolean }>
  /** The first rule that fits decides. The last must fit everywhere. */
  ground: SurfaceRule[]
  /** Only at sea. */
  pier?: PierSpec
  /** Only on a dry world. */
  landing?: LandingSpec
  sites?: SiteSpec[]
  /** Plants, by the ground they grow on. `clear` keeps places free of them: x, z, and half the size each way. */
  scatter?: {
    tries: number
    height: Range
    clear?: [number, number, number, number][]
    plants: { on: string[]; plant: Record<string, number> }[]
  }
  builds?: BuildSpec[]
  finds?: FindSpec[]
  people?: PersonFile[]
  /** Pictures on a wall with pieces missing, stones on one to join in pairs, or crucibles on a floor that each pour a mold, and the doors they open. */
  puzzles?: PuzzleSpec[]
  doors?: DoorSpec[]
  /** Where indoors is, and what it sounds like there. */
  rooms?: RoomSpec[]
  /** Rooms that a boat can sail into, and where one gets out of it. */
  havens?: HavenSpec[]
  /** Names on a large map. */
  labels?: { text: string; x: number; z: number }[]
}

/** What a browser remembers a find by, and a quest: that it was taken, each ring, and that its reward was. */
export const findKey = (d: Destination, f: FindSpec) => `${d.id}/${f.id}`
export const questKeys = (d: Destination, p: { id: string }) => {
  const key = `${d.id}/${p.id}`
  return { taken: `${key}/taken`, ring: (n: number) => `${key}/ring${n}`, reward: `${key}/reward` }
}
