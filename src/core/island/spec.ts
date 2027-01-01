// What can be said about an island in its file: docs/adding-an-island.md explains every field.
import type { BattleSpec } from '../battle.ts'
import type { CourseSpec } from '../course.ts'
import type { PierSpec } from '../destination.ts'
import type { FootballSpec } from '../football/field.ts'
import type { MatchSpec } from '../match.ts'
import type { BuildingKind, SceneryKind } from '../scenery.ts'

export const GROUNDS = ['grass', 'sand', 'rock', 'snow', 'yard', 'road', 'dirt'] as const
export type GroundName = (typeof GROUNDS)[number]
export interface NoiseSpec {
  scale: number
  seed: number
  octaves?: number
}
/** Above, below or between, give or take the rule's `wobble`. */
export interface Range {
  above?: number
  below?: number
  /** How much of the rule's wobble moves the limits. */ wobble?: number
}
/** Where a rule applies: everything it lists must be true. */
export interface Where {
  /** Meters above the sea. */
  height?: Range
  /** Meters up per meter along. */
  slope?: Range
  /** Meters from the middle of the road. Beyond 22 it only counts as far. */
  road?: Range
  /** Height added by table mountains. */
  mesa?: Range
  /** 0 on firm ground, 1 out in the dunes. */
  loose?: Range
  /** Meters in from the edge of the map. */
  edge?: Range
  /** A second roll of the dice, 0 to 1. */
  luck?: Range
  /** Meters from a point; `stretch` makes it longer along x. */
  near?: Range & { x: number; z: number; stretch?: number }
  noise?: (NoiseSpec & Range)[]
  wobble?: NoiseSpec
  on?: GroundName[]
}
export interface GroundRule extends Where {
  ground: GroundName
}
export interface PlantRule extends Where {
  /** The share of tiles that get each kind. */
  plant: Partial<Record<SceneryKind, number>>
  /** Where on the dice, 0 to 1, these start, so that they do not compete with the rules before. */
  from?: number
  /** Thickens and thins them: the noise above `over` multiplies the shares. */
  patches?: NoiseSpec & { over: number }
}
interface Hill {
  x: number
  z: number
  rx: number
  rz: number
  height: number
}
export interface Heights {
  base: number
  noise?: (NoiseSpec & { height: number })[]
  mountains?: { seed: number; list: (Hill & { /** Extra height of the sharp ridges. */ ridge: number })[] }
  dunes?: {
    seed: number
    height: number
    vary: number
    length: number
    bend: number
    wind: [number, number]
    /** How much of them is left on firm ground. */ calm: number
  }
  /** An oval of firm ground: loose sand begins `from` its edge and is deep by `to`. */
  loose?: { x: number; z: number; rx: number; rz: number; from: number; to: number; lift: number }
  /** Table mountains. */
  mesas?: { seed: number; list: Hill[] }
  basins?: { x: number; z: number; rx: number; rz: number; depth: number }[]
  /** A ring of water around the middle: `r` meters out, `width` across, with banks `bank` wide. */
  moat?: { r: number; width: number; bank: number; depth: number }
  /** Sea all around. Without it the land runs on to the horizon. */
  coast?: { radius: number; vary: number; seed: number }
  /** Only these flat-topped islets, `r` meters across the top from the middle, and sea between them. Needs coast; the rest is left out. */
  isles?: { x: number; z: number; r: number; height: number }[]
}
export interface BuildingPlace {
  kind: BuildingKind
  x: number
  z: number
  /** Quarter turns. */ turn?: number
  /** Stands at this height instead of on ground leveled for it. */ y?: number
}
export interface Island {
  /** Permanent: saves use it. */
  id: string
  name: string
  about: string
  /** More words that find it in the menu, besides its name and what it says about itself. */
  search?: string
  /** Its place in the menu, the least first. Those without one come after, by the names of their files. */
  order?: number
  /** Where boats are kept. With one, the places in islands/destinations/ that name this island can be sailed to. */
  pier?: PierSpec
  /** A mountain with a single west-facing quay, beyond the building island. */
  sanctuary?: { at: [number, number]; name: string }
  heights: Heights
  /** A closed loop. */
  road: [number, number][]
  /** The first rule that fits decides. The last must fit everywhere. */
  ground: GroundRule[]
  /** Where the ground steps in whole bricks instead of plates. */
  stepped?: Where
  /** Deep, loose sand that worms can travel in. */
  soft?: Where
  plants: PlantRule[]
  /** Reeds and the like along the waterline: the share of tiles. */
  waterside?: Partial<Record<SceneryKind, number>>
  buildings?: BuildingPlace[]
  /** Gates over the road, as shares of the way around it. */
  gates?: number[]
  colors: Record<GroundName, string[]> & {
    /** Under the sea, or past the edge. */ floor: string
    /** The land beyond the map. */ beyond?: string
    /** Tints the tarmac. */ tarmac?: string
  }
  sky: { map: 'sky' | 'sky-desert' | 'sky-dusk'; light: string; haze: number; horizon?: [number, number, number] }
  sound: {
    songs?: string[]
    wind?: boolean
    /** A coastal breeze inland and gentle wavelets near the water. */
    shore?: boolean
    /** A pool you can hear. */
    water?: { x: number; z: number }
  }
  labels: { text: string; x: number; z: number }[]
  vehicles: { car: 'roadster' | 'buggy'; flyer: 'plane' | 'skiff'; pit?: 'rally' | 'outpost' }
  outfits?: 'desert'
  /** Where each hoopworm starts: x, z, heading, and seconds before it first comes up. */
  worms?: [number, number, number, number][]
  /** The game this island is made for. */
  match?: MatchSpec
  /** Heroes against a horde, instead of building. */
  battle?: BattleSpec
  /** Two teams with two positions apiece. */
  football?: FootballSpec
  /** Landmarks on the island itself, including interiors with baked lighting. */
  landmarks?: { kind: string; x: number; y: number; z: number; turn?: number; scale?: number }[]
  /** A shared island with independent limited-parts workshops. */
  engineering?: { yard: 'proving-ground' }
  /** Timed runs on the back of an eagle or a worm. */
  courses?: CourseSpec[]
  /** Giant eagles, and the closed path each flies until somebody rides it: x, height above the sea, z. */
  eagles?: { path: [number, number, number][] }[]
}

/** With no sea around it, the land runs on to the horizon. */
export const isDry = (i: Island) => !i.heights.coast
/** Whether an island has destinations to go to. With a sea it needs a pier; a dry one needs only to be for building. */
export const leadsOut = (i: Island) => (isDry(i) ? !i.battle && !i.match : !!i.pier)
