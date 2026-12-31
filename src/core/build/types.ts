import type RAPIER_NS from '@dimforge/rapier3d-compat'
import type { Quaternion, Vector3 } from 'three'
import type { ConnectorType, PartDef } from '../catalog.ts'
import type { Plan } from '../kit.ts'
import type { Index } from './grid.ts'

export type R = typeof RAPIER_NS
export type Body = RAPIER_NS.RigidBody
export type Collider = RAPIER_NS.Collider

/** One rigid half of a part. Most parts have a single link; turntables and hinges have two. */
export interface Link {
  part: Part
  index: number
  group: Group
  /** Pose in the group's design frame. All groups of a mechanism share the frame they were built in. */
  pos: Vector3
  quat: Quaternion
  colliders: Collider[]
  refs: Ref[]
}
export interface Part {
  id: number
  def: PartDef
  color: number
  links: Link[]
  edges: Edge[]
  /** Fixed to the island: by ground studs, or resting on a smooth surface. */
  ground: number
  joint: RAPIER_NS.ImpulseJoint | null
  mounted: boolean
  blueprint: Blueprint | null
  /** Balloons: whether it is up. Unset leaves it to the build: up unless there is a seat to work it from. */
  up?: boolean
  /** The number key that works it while driving; unset means the usual one for its kind. */
  channel?: number
  /** Seats: channels the driver has put on W, A, S and D in the air. Without one, a key finds its own thrusters. */
  keys?: FlyKeys
  /** When a crash knocked it off what it belonged to. */
  loose?: number
  /** Which player put it there. */
  by?: number
  /** Which of the island's own buildings it came from, by place in the island's list. */
  of?: number
  /** Part of a puzzle: it stays where it is, whatever anybody does. */
  kept?: true
}
export type FlyKey = 'w' | 'a' | 's' | 'd'
/** The channels each key presses, all together. */
export type FlyKeys = Partial<Record<FlyKey, number[]>>
export interface Edge {
  a: Link
  b: Link
  studs: number
  kind: 'stud' | 'clip' | 'pin'
}
export interface Group {
  id: number
  body: Body
  links: Set<Link>
  fixed: boolean
  index: Index
  bornAt: number
}
export interface Ref {
  link: Link
  type: ConnectorType
  pos: Vector3
  dir: Vector3
}
export interface Pose {
  pos: Vector3
  quat: Quaternion
}
export interface PartRecord {
  id: number
  def: string
  color: number
  pos: Vector3
  quat: Quaternion
  channel?: number
  keys?: FlyKeys
  /** Balloons and cores: whether it was up. */
  up?: boolean
  of?: number
  kept?: true
}
export interface Blueprint {
  parts: Map<number, PartRecord>
}
export interface Connection {
  own: number
  link: Link | null
  studs: number
  kind: Edge['kind']
}
export type BuildEvent =
  | { type: 'place' | 'remove' | 'break' | 'pop'; part: Part; pos: Vector3; force?: number }
  | { type: 'release'; parts: Part[]; jacks: { pos: Vector3; quat: Quaternion; color: number }[]; free: boolean }
  | { type: 'stamp'; parts: Part[] }
  /** One of the island's buildings has gone, all at once. */
  | { type: 'raze'; pos: Vector3 }
  /** Somebody goes back to the start, and comes down here. */
  | { type: 'home'; pos: Vector3 }
  | { type: 'lift' | 'move'; from: Map<number, Pose> }
  | { type: 'impact'; pos: Vector3; impulse: number }
  /** The lever of a hoist has been pulled, and this is what it did. The hoist is named by the key of its puzzle. */
  | { type: 'pull'; rig: string; outcome: 'short' | 'over' | 'tilt' | 'up'; on: Hung[] }
/** A lifting piece on the rail of a hoist: its kind, its color, and the stud that its middle is over, counted from 1. */
export type Hung = [id: string, color: number, at: number]
/** What has changed, and which player did it. */
export type Told = BuildEvent & { by?: number }

export interface QueryShape {
  shape: RAPIER_NS.Shape
  pos: Vector3
  quat: Quaternion
  link: number
}

export interface PartState {
  id: number
  def: string
  color: number
  ground: number
  pos: [number, number, number]
  quat: [number, number, number, number]
  groups: number[]
  up?: boolean
  channel?: number
  keys?: FlyKeys
  /** Whose it is, for a copy of this world. It is not saved. */
  by?: number
  of?: number
  loose?: boolean
  kept?: true
}
export interface GroupState {
  id: number
  t: number[]
  r: number[]
  fixed: boolean
}
/** The difference between two moments of a world: parts that have gone, and all there is to know about those that came or changed. */
export interface Patch {
  gone: number[]
  groups: GroupState[]
  parts: PartState[]
  edges: SaveData['edges']
  /** The island's buildings that are in pieces, if any. */
  opened?: number[]
  /** The puzzles that are solved, if any. */
  solved?: string[]
  /** The doors that are open though their puzzles are not solved, by their keys: somebody is still inside. */
  ajar?: string[]
  /** The found ships that lie in their berths, by the keys of their finds. */
  berthed?: string[]
}

export interface SaveData {
  version: 1
  /** Only crash losses need extra records. Intact pieces already carry their build coordinates. */
  repairs?: { anchor: number; lost: Omit<PartState, 'ground' | 'groups'>[] }[]
  /** 2 once all wreckage is marked. Before that only what crashes knocked off was, or (unset) nothing, and loading has to guess. */
  marked?: boolean | number
  /** The island's buildings that are in pieces, by place in the island's list. */
  opened?: number[]
  /** The puzzles that are solved, by their keys. */
  solved?: string[]
  /** The doors that are open though their puzzles are not solved, by their keys. */
  ajar?: string[]
  groups: { t: number[]; r: number[]; fixed: boolean }[]
  parts: PartState[]
  edges: [number, number, number, number, number, Edge['kind']][]
}

export interface Slide {
  kind: 'move'
  id: number
  by: Vector3
  /** What held each part that moved, before and after. */
  was: Held[]
  now: Held[]
}
export interface Stamp {
  kind: 'stamp'
  plan: Plan
  at: Vector3
  ids: number[]
}
/** Took away all of one of the island's buildings. */
export interface Raze {
  kind: 'raze'
  building: number
  /** What was left of it, or null if it stood whole. */
  was: Patch | null
}
export type Step = Op | Slide | Stamp | Raze
/** A part, and what it holds on to. */
export interface Held {
  record: PartRecord
  /** `at` is where each of them was, in the frame that they all shared. */
  neighbors: { own: number; id: number; link: number; studs: number; kind: Edge['kind']; at: Pose }[]
  ground: number
}
export interface Op extends Held {
  kind: 'place' | 'remove'
  /** It stood in the world's own grid. */
  grid: boolean
  /** What came down when it was taken out. */
  fell?: Held[]
}
export interface Motion {
  v: Vector3
  w: Vector3
  com: Vector3
}
