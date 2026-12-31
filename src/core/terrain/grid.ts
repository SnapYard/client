import { Quaternion, Vector3 } from 'three'
import { GROUNDS, type GroundName } from '../island.ts'
import type { BuildingKind, SceneryKind } from '../scenery.ts'
import { STUD } from '../units.ts'

/** The island is a grid of 2x2-stud tiles, each sitting on a whole plate level. */
export const TILE = STUD * 2
export const GRID = 768
export const CHUNK = 32
export const CHUNKS = GRID / CHUNK
export const CHUNK_SIZE = CHUNK * TILE
export const HALF = (GRID * TILE) / 2
/** The starting platform is a square this far from the middle to each side. */
export const YARD_HALF = 17.5
export interface Yard {
  x: number
  z: number
  half: number
}
export const ROAD_HALF = 4.2
export const FLOOR = -46

export const Ground = { Grass: 0, Sand: 1, Rock: 2, Snow: 3, Yard: 4, Road: 5, Dirt: 6 } as const
export type Ground = (typeof Ground)[keyof typeof Ground]
export const GROUND = Object.fromEntries(
  GROUNDS.map(g => [g, Ground[(g[0].toUpperCase() + g.slice(1)) as keyof typeof Ground]]),
) as Record<GroundName, Ground>
export interface Building {
  kind: BuildingKind
  x: number
  y: number
  z: number
  /** Quarter turns. */ turn: number
}
/** Where a building's middle meets the ground, and which way it faces. */
export const footOf = (b: Building | Scenery) => ({
  pos: new Vector3(b.x, b.y, b.z),
  quat: new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), 'turn' in b ? (b.turn * Math.PI) / 2 : b.yaw),
})
export interface Scenery {
  kind: SceneryKind
  x: number
  y: number
  z: number
  yaw: number
  tint: number
  /** Like a building, this plant can be taken apart. */
  building?: number
}
export interface RoadPoint {
  x: number
  y: number
  z: number
  tx: number
  tz: number
  s: number
}

/** The middle of a tile, across or down. */
export function cx(i: number) {
  return (i + 0.5) * TILE - HALF
}
export function tileIndex(x: number, z: number) {
  const i = Math.floor((x + HALF) / TILE),
    j = Math.floor((z + HALF) / TILE)
  return i < 0 || j < 0 || i >= GRID || j >= GRID ? -1 : j * GRID + i
}
