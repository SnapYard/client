import type { Terrain } from './terrain.ts'
import { BUILDINGS, type BuildingSpec } from './scenery.ts'

/** Meters to a cell. */
const CELL = 1.05
/** The most the ground may rise from one cell to the next, and in any one step on the way: stairs do, walls and the sides of stairs do not. */
const RISE = 0.75,
  STEP = 0.31
/** What it costs to squeeze past a wall. */
const BRUSH = 24

/** Something solid that stands square to the map: its middle, half its width each way, and its foot and top. */
export interface Block {
  x: number
  z: number
  hx: number
  hz: number
  low: number
  high: number
  round?: boolean
}

/** Where you can walk, as one height for each cell. Under an arch it is the ground, not the top. */
export class Nav {
  readonly w: number
  readonly h: number
  readonly x0: number
  readonly z0: number
  readonly height: Float32Array
  /** Extra cost of walking close to an edge or a wall, so that paths keep to the middle. */
  private readonly tight: Uint8Array
  private readonly queue: Int32Array
  /** For each cell, which of its eight neighbors you can step up to it from. */
  private readonly open: Uint8Array
  /** Cells that something shuts for now. */
  private readonly shut: Uint8Array
  constructor(terrain: Terrain, [ax, az, bx, bz]: [number, number, number, number], more: readonly Block[] = []) {
    this.x0 = ax
    this.z0 = az
    this.w = Math.ceil((bx - ax) / CELL)
    this.h = Math.ceil((bz - az) / CELL)
    const n = this.w * this.h
    this.height = new Float32Array(n)
    this.tight = new Uint8Array(n)
    this.open = new Uint8Array(n)
    this.shut = new Uint8Array(n)
    this.queue = new Int32Array(n * 9)
    const solids: Block[] = [...more]
    for (const b of terrain.buildings) {
      const spec = BUILDINGS[b.kind] as BuildingSpec,
        c = Math.round(Math.cos((b.turn * Math.PI) / 2)),
        s = Math.round(Math.sin((b.turn * Math.PI) / 2)),
        side = b.turn % 2 === 1
      const add = (x: number, z: number, hx: number, hz: number, low: number, high: number, round = false) => {
        solids.push({ x, z, hx, hz, low, high, round })
      }
      for (const [x, y, z, hx, hy, hz] of spec.blocks ?? [])
        add(b.x + x * c + z * s, b.z - x * s + z * c, side ? hz : hx, side ? hx : hz, b.y + y - hy, b.y + y + hy)
      for (const [y, half, r] of spec.drums ?? []) add(b.x, b.z, r, r, b.y + y - half, b.y + y + half, true)
    }
    solids.sort((p, q) => p.low - q.low)
    // What is solid near each cell, so that a point need only ask a few.
    const by: (typeof solids)[] = Array.from({ length: n }, () => [])
    for (const o of solids)
      for (
        let j = Math.max(0, Math.floor((o.z - o.hz - az) / CELL) - 1);
        j <= Math.min(this.h - 1, Math.floor((o.z + o.hz - az) / CELL) + 1);
        j++
      )
        for (
          let i = Math.max(0, Math.floor((o.x - o.hx - ax) / CELL) - 1);
          i <= Math.min(this.w - 1, Math.floor((o.x + o.hx - ax) / CELL) + 1);
          i++
        )
          by[j * this.w + i].push(o)
    const top = (k: number, x: number, z: number) => {
      let y = terrain.heightAt(x, z)
      for (const o of by[k])
        if (
          (o.round ? Math.hypot(x - o.x, z - o.z) < o.hx : Math.abs(x - o.x) <= o.hx && Math.abs(z - o.z) <= o.hz) &&
          o.low < y + 2.2
        )
          y = Math.max(y, o.high)
      return y
    }
    /** Too deep to wade: nobody finds their way through a river. */
    const wet = (k: number) => this.height[k] < 0.35
    const px = (k: number) => ax + ((k % this.w) + 0.5) * CELL,
      pz = (k: number) => az + (((k / this.w) | 0) + 0.5) * CELL
    for (let k = 0; k < n; k++) this.height[k] = top(k, px(k), pz(k))
    for (let k = 0; k < n; k++)
      for (let d = 0; d < 8; d++) {
        const q = this.next(k, DX[d], DZ[d])
        if (q < 0 || wet(k) || wet(q) || this.height[k] - this.height[q] > RISE * (d < 4 ? 1 : 1.414)) continue
        let ok = true
        if (by[k].length)
          for (let s = 1, was = this.height[q]; s <= 10 && ok; s++) {
            const y = top(k, px(q) + ((px(k) - px(q)) * s) / 10, pz(q) + ((pz(k) - pz(q)) * s) / 10)
            if (y - was > STEP) ok = false
            was = y
          }
        if (ok) this.open[k] |= 1 << d
      }
    // A path that brushes a wall is too narrow for a body: anyone may use it, but nobody chooses it.
    const brushes = (k: number) => {
      if (!by[k].length) return false
      const x = px(k),
        z = pz(k),
        y = this.height[k]
      for (let d = 0; d < 8; d++) {
        const l = d < 4 ? 0.42 : 0.3
        if (top(k, x + DX[d] * l, z + DZ[d] * l) > y + RISE) return true
      }
      return false
    }
    for (let k = 0; k < n; k++) {
      let t = 0
      for (let j = -2; j <= 2; j++)
        for (let i = -2; i <= 2; i++) {
          const q = this.next(k, i, j)
          if (q < 0 || Math.abs(this.height[q] - this.height[k]) > RISE * Math.max(1, Math.abs(i), Math.abs(j)) * 1.05)
            t = Math.max(t, Math.max(Math.abs(i), Math.abs(j)) === 1 ? 6 : 2)
        }
      this.tight[k] = brushes(k) ? BRUSH : t
    }
  }
  private next(k: number, i: number, j: number) {
    const x = (k % this.w) + i,
      z = Math.floor(k / this.w) + j
    return x < 0 || z < 0 || x >= this.w || z >= this.h ? -1 : z * this.w + x
  }
  /** Shuts a way through, or opens it again. */
  bar(o: Block, shut: boolean) {
    const half = CELL / 2
    for (let z = o.z - o.hz - half; z <= o.z + o.hz + half; z += half)
      for (let x = o.x - o.hx - half; x <= o.x + o.hx + half; x += half) {
        const k = this.cell(x, z)
        if (k >= 0) this.shut[k] = shut ? 1 : 0
      }
  }
  cell(x: number, z: number) {
    const i = Math.floor((x - this.x0) / CELL),
      j = Math.floor((z - this.z0) / CELL)
    return i < 0 || j < 0 || i >= this.w || j >= this.h ? -1 : j * this.w + i
  }
  at(x: number, z: number) {
    const k = this.cell(x, z)
    return k < 0 ? null : this.height[k]
  }
  /** Whether you can walk straight there on open ground, with room for your shoulders. */
  clear(x: number, z: number, tx: number, tz: number) {
    const steps = Math.ceil(Math.hypot(tx - x, tz - z) / (CELL * 0.4))
    let was = this.cell(x, z)
    if (was < 0) return false
    for (let s = 1; s <= steps; s++) {
      const k = this.cell(x + ((tx - x) * s) / steps, z + ((tz - z) * s) / steps)
      if (k === was) continue
      if (k < 0 || this.shut[k] || this.tight[k] === BRUSH) return false
      const i = (k % this.w) - (was % this.w),
        j = Math.floor(k / this.w) - Math.floor(was / this.w)
      let n = 0
      while (n < 8 && (DX[n] !== -i || DZ[n] !== -j)) n++
      if (!(this.open[k] & (1 << n))) return false
      was = k
    }
    return true
  }
  /** How far every cell is from a place, on foot. `drop` lets you jump down on the way there, but nobody can jump up. */
  field(x: number, z: number, drop = 0, out: Float32Array = new Float32Array(this.w * this.h)) {
    // Cheap buckets instead of a sorted queue: costs are small whole numbers.
    const { w, h, height, tight, queue, open, shut } = this,
      start = this.cell(x, z)
    out.fill(Infinity)
    if (start < 0) return out
    out[start] = 0
    let head = 0,
      tail = 0
    queue[tail++] = start
    while (head < tail) {
      const k = queue[head++],
        i = k % w,
        j = (k / w) | 0,
        d = out[k]
      for (let n = 0; n < 8; n++) {
        const a = i + DX[n],
          b = j + DZ[n]
        if (a < 0 || b < 0 || a >= w || b >= h) continue
        const q = b * w + a,
          up = height[k] - height[q] // on the way from q to k
        const far = n < 4 ? 1 : 1.414
        if (shut[q] || !(open[k] & (1 << n)) || -up > Math.max(RISE * far, drop)) continue
        if (
          n > 3 &&
          (Math.abs(height[j * w + a] - height[k]) > RISE * 1.5 || Math.abs(height[b * w + i] - height[k]) > RISE * 1.5)
        )
          continue // not through corners
        const c = d + far * (1 + tight[q] * 0.5) + (-up > RISE * far ? 5 : 0)
        if (c < out[q] - 1e-3 && tail < queue.length) {
          out[q] = c
          queue[tail++] = q
        }
      }
    }
    return out
  }
  /** Which way to walk down a field from here: a flat direction, or null where there is no way or you have arrived. */
  way(f: Float32Array, x: number, z: number, y: number, drop = 0): [number, number] | null {
    const k = this.cell(x, z)
    if (k < 0) return null
    // Somebody pushed onto a cell with no way on takes the nearest one that has.
    for (const strict of [true, false]) {
      let best = f[k],
        bx = 0,
        bz = 0
      for (let n = 0; n < 8; n++) {
        const q = this.next(k, DX[n], DZ[n])
        if (q < 0 || f[q] >= best) continue
        const up = this.height[q] - y
        if (strict ? !(this.open[q] & (1 << BACK[n])) || -up > Math.max(RISE * 1.5, drop) : up > STEP) continue
        best = f[q]
        bx = this.x0 + ((q % this.w) + 0.5) * CELL - x
        bz = this.z0 + (((q / this.w) | 0) + 0.5) * CELL - z
      }
      const l = Math.hypot(bx, bz)
      if (l > 0.01) return [bx / l, bz / l]
    }
    // Somewhere no path goes, such as a ledge: to the nearest place that one does, at much the same height.
    if (f[k] < Infinity) return null
    let near = Infinity,
      nx = 0,
      nz = 0
    for (let j = -7; j <= 7; j++)
      for (let i = -7; i <= 7; i++) {
        const q = this.next(k, i, j),
          l = Math.hypot(i, j) + (q < 0 ? 0 : Math.max(0, this.height[q] - y) * 4)
        if (q >= 0 && f[q] < Infinity && l < near) {
          near = l
          nx = i
          nz = j
        }
      }
    const l = Math.hypot(nx, nz)
    return l ? [nx / l, nz / l] : null
  }
}
/** The eight ways out of a cell, and for each the way back. */
const DX = [1, -1, 0, 0, 1, 1, -1, -1],
  DZ = [0, 0, 1, -1, 1, -1, 1, -1]
const BACK = [1, 0, 3, 2, 7, 6, 5, 4]
