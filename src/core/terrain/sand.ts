/** The open sand of a dry world, between an island and its destinations: solid ground, but nowhere to build. */
import { TILE } from './grid.ts'

/** The sand is a height field with a node every four tiles, in chunks of so many cells. */
export const CELL = TILE * 4,
  SAND_CHUNK = 16
/** The edge of a dry world that has somewhere to go, in meters from the middle. */
export const FAR = 24 * SAND_CHUNK * CELL
/** A square of land with tiles of its own, in whole cells: its middle and half its side. */
interface Square {
  x: number
  z: number
  half: number
}
export interface SandMesh {
  positions: Float32Array
  indices: Uint32Array
  /** So many of the indices, from the first, are the sand itself. The rest hang down from its edges and hide cracks. */
  top: number
}

export class Sand {
  /** Chunks from the middle to the edge: they are numbered from `-reach` to `reach - 1` each way. */
  readonly reach = Math.round(FAR / (SAND_CHUNK * CELL))
  private readonly raw: (x: number, z: number) => number
  private readonly squares: Square[]
  private readonly half = this.reach * SAND_CHUNK
  private readonly side = this.half * 2 + 1
  /** Worked out as they are asked for. The dunes cost too much to work out again each time. */
  private readonly nodes = new Float32Array(this.side * this.side).fill(NaN)

  /** `raw` is the height of the dunes, and `squares` are the lands that stand in them, in meters. */
  constructor(raw: (x: number, z: number) => number, squares: Square[]) {
    const cells = (v: number) => Math.round(v / CELL)
    this.raw = raw
    this.squares = squares.map(s => ({ x: cells(s.x), z: cells(s.z), half: cells(s.half) }))
  }
  private node(i: number, j: number) {
    const n = this.half,
      a = Math.max(-n, Math.min(n, i)),
      b = Math.max(-n, Math.min(n, j)),
      k = (b + n) * this.side + a + n
    if (Number.isNaN(this.nodes[k])) this.nodes[k] = this.raw(a * CELL, b * CELL)
    return this.nodes[k]
  }
  /** Whether a cell belongs to the island or a destination. */
  private taken(i: number, j: number) {
    return this.squares.some(s => i >= s.x - s.half && i < s.x + s.half && j >= s.z - s.half && j < s.z + s.half)
  }
  /** Whether this is open sand: inside the edge of the world, and not on anybody's land. */
  open(x: number, z: number) {
    return Math.max(Math.abs(x), Math.abs(z)) < FAR && !this.taken(Math.floor(x / CELL), Math.floor(z / CELL))
  }
  /** Exactly the height of the triangles in `chunk`. Every cell is cut from its north-west corner to its south-east. */
  height(x: number, z: number) {
    const i = Math.floor(x / CELL),
      j = Math.floor(z / CELL),
      u = x / CELL - i,
      v = z / CELL - j,
      a = this.node(i, j),
      d = this.node(i + 1, j + 1)
    if (u >= v) {
      const b = this.node(i + 1, j)
      return a + u * (b - a) + v * (d - b)
    }
    const c = this.node(i, j + 1)
    return a + v * (c - a) + u * (d - c)
  }
  /**
   * The sand in one chunk of the world grid, or null where there is none: past the edge, or all somebody's land.
   * `step` 2, 4, 8 or 16 uses only every so many nodes, for far away; a chunk with land cut out of it stays whole.
   * `hem` hangs an edge all around it, for chunks of different steps side by side.
   */
  chunk(i: number, j: number, step = 1, hem = false): SandMesh | null {
    const n = SAND_CHUNK,
      r = this.reach
    if (i < -r || j < -r || i >= r || j >= r) return null
    const i0 = i * n,
      j0 = j * n
    let left = 0
    for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) if (!this.taken(i0 + a, j0 + b)) left++
    if (!left) return null
    if (left < n * n) step = 1
    const points: number[] = [],
      top: number[] = [],
      sides: number[] = [],
      row = n / step + 1
    for (let b = 0; b <= n; b += step)
      for (let a = 0; a <= n; a += step) points.push((i0 + a) * CELL, this.node(i0 + a, j0 + b), (j0 + b) * CELL)
    const drop = 2 + step
    /** A strip hanging from one edge of a cell, facing away from it. */
    const hang = (a: number, b: number) => {
      const k = points.length / 3
      for (const [p, down] of [
        [a, 0],
        [b, 0],
        [a, drop],
        [b, drop],
      ])
        points.push(points[p * 3], points[p * 3 + 1] - down, points[p * 3 + 2])
      sides.push(k, k + 1, k + 2, k + 1, k + 3, k + 2)
    }
    const bare = (a: number, b: number) => this.taken(i0 + a, j0 + b) || (hem && (a < 0 || b < 0 || a >= n || b >= n))
    for (let b = 0; b < n; b += step)
      for (let a = 0; a < n; a += step) {
        if (this.taken(i0 + a, j0 + b)) continue
        const nw = (b / step) * row + a / step,
          ne = nw + 1,
          sw = nw + row,
          se = sw + 1
        top.push(nw, sw, se, nw, se, ne)
        if (bare(a + step, b)) hang(ne, se)
        if (bare(a - 1, b)) hang(sw, nw)
        if (bare(a, b + step)) hang(se, sw)
        if (bare(a, b - 1)) hang(nw, ne)
      }
    return { positions: new Float32Array(points), indices: new Uint32Array([...top, ...sides]), top: top.length }
  }
}
