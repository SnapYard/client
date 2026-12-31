import type { Destination, FindSpec, LandingSpec, PierSpec } from '../destination.ts'
import { hash, smooth } from '../noise.ts'
import { PLATE } from '../units.ts'
import { CHUNK, FLOOR, TILE } from './grid.ts'
import { regionGeometry } from './geometry.ts'
import { landOf, type Spot } from './landforms.ts'

/** Only the occupied square needs tiles. Hundreds of meters of sea cost no terrain memory. */
export const SIDE = CHUNK * 10,
  RADIUS = (SIDE * TILE) / 2
export interface Pier {
  x: number
  z: number
  /** 1 when its far end points east, -1 when west. */
  out: 1 | -1
  name: string
  /** Meters from the sea to its deck. */
  y: number
  /** The land it stands on. The island itself is null. */
  land: Offshore | null
}
/** Where a worm lies up beside a destination in the sand. */
export interface Landing {
  /** The edge of its rock shelf, which runs north and south. */
  x: number
  z: number
  /** 1 when the sand is to the east of the edge, -1 when west. */
  out: 1 | -1
  name: string
  /** Meters to the top of the shelf. */
  y: number
  land: Offshore
  /** Where the worm's head comes to rest, in a lane beside the edge. */
  mark: { x: number; z: number }
}
/** How far out from the edge of the shelf the middle of the worm lies. */
export const LANE = 8.5
const landingOf = (l: LandingSpec, land: Offshore): Landing => {
  const x = land.x + l.at[0],
    z = land.z + l.at[1]
  return { x, z, out: l.out, name: l.name, y: l.deck * PLATE, land, mark: { x: x + LANE * l.out, z } }
}
// Leave the stern and prop room to swing through a half turn beside the pier.
export const BERTH = 5.36
export const slip = (p: Pier, port = false) => ({ x: p.x, z: p.z + (port ? -BERTH : BERTH) * p.out })
/** How far inland from a pier its foot is leveled, and how wide. */
const FOOT = [15.9, 27.9, 2.3]
export const pierOf = (p: PierSpec, land: Offshore | null, x = 0, z = 0): Pier => ({
  x: x + p.at[0],
  z: z + p.at[1],
  out: p.out,
  name: p.name,
  y: p.deck * PLATE,
  land,
})
const rgb = (c: string) => parseInt(c.slice(1), 16)

/** A destination, made from its file: land in the same sea or sand and on the same build grid as the island. */
export class Offshore {
  readonly spec: Destination
  readonly x: number
  readonly z: number
  readonly pier?: Pier
  readonly landing?: Landing
  readonly level = new Int16Array(SIDE * SIDE).fill(FLOOR)
  /** Which of `surfaces` each tile shows. */
  readonly color = new Uint8Array(SIDE * SIDE)
  /** 1 for each tile of deep sand that a worm can go through. */
  readonly soft = new Uint8Array(SIDE * SIDE)
  readonly surfaces: string[]
  /** The color of each surface, and how hot it glows, 0 to 1. */
  readonly palette: number[]
  readonly glow: number[]
  /** Craters that smoke, and waterfalls, where they are in the world. */
  readonly peaks: { x: number; y: number; z: number }[] = []
  readonly falls: { x: number; z: number }[] = []
  /** `dunes` are the heights of the world it stands in, if that is dry. */
  constructor(d: Destination, dunes?: (x: number, z: number) => number) {
    this.spec = d
    this.x = Math.round(d.at[0] / TILE) * TILE
    this.z = Math.round(d.at[1] / TILE) * TILE
    this.surfaces = Object.keys(d.surfaces)
    const paints = Object.values(d.surfaces)
    this.palette = paints.map(p => rgb(typeof p === 'string' ? p : p.color))
    this.glow = paints.map(p => (typeof p === 'string' ? 0 : (p.glow ?? 0)))
    const loose = paints.map(p => Number(typeof p !== 'string' && !!p.soft))
    if (d.pier) this.pier = pierOf(d.pier, this, this.x, this.z)
    if (d.landing) this.landing = landingOf(d.landing, this)
    for (const f of d.land.forms) {
      if (f.shape === 'volcano') this.peaks.push({ x: this.x + f.x, y: f.rim, z: this.z + f.z })
      if (f.shape === 'falls') this.falls.push({ x: this.x + f.x, z: this.z + f.z })
    }
    const p = d.pier,
      foot = p ? (p.deck - 2) * PLATE : 0
    // The shore is level where the pier meets it.
    const seat = (s: Spot) => {
      if (!p) return
      const inland = (s.x - p.at[0]) * -p.out
      if (Math.abs(s.z - p.at[1]) < FOOT[2] && inland >= FOOT[0] && inland <= FOOT[1]) s.h = foot
    }
    const land = landOf(d.land, d.ground, this.surfaces, seat, dunes && ((x, z) => dunes(this.x + x, this.z + z)))
    for (let j = 0; j < SIDE; j++)
      for (let i = 0; i < SIDE; i++) {
        const x = (i + 0.5) * TILE - RADIUS,
          z = (j + 0.5) * TILE - RADIUS,
          edge = Math.max(Math.abs(x), Math.abs(z))
        if (!dunes && edge > RADIUS - 2) continue
        const t = land(x, z, smooth(RADIUS - 12, RADIUS - 2, edge)),
          step = t.stepped ? 3 : 1
        this.color[j * SIDE + i] = t.surface
        this.soft[j * SIDE + i] = loose[t.surface]
        this.level[j * SIDE + i] = Math.round(t.h / (PLATE * step)) * step
      }
  }
  index(x: number, z: number) {
    const i = Math.floor((x - this.x + RADIUS) / TILE),
      j = Math.floor((z - this.z + RADIUS) / TILE)
    return i >= 0 && i < SIDE && j >= 0 && j < SIDE ? j * SIDE + i : -1
  }
  height(x: number, z: number) {
    const k = this.index(x, z)
    return (k < 0 ? FLOOR : this.level[k]) * PLATE
  }
  /** Triangles use exactly the same risers as the main island, including at chunk borders. */
  region(i: number, j: number, size: number, minimum = -32768) {
    const g = regionGeometry(this.level, i, j, size, minimum, true, SIDE)
    for (let n = 0; n < g.positions.length; n += 3) {
      g.positions[n] += this.x
      g.positions[n + 2] += this.z
    }
    return g
  }
  /** Where something to find is, in the world. */
  spot(f: FindSpec) {
    return { x: this.x + f.at[0], y: f.at[1], z: this.z + f.at[2] }
  }
}

/** A repeatable shade for each patch of two-by-two tiles. */
export const shade = (i: number, j: number) => 0.88 + 0.18 * hash(i >> 1, j >> 1, 93)
