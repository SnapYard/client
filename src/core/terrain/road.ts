import type { Island } from '../island.ts'
import { mix, smooth } from '../noise.ts'
import { PLATE } from '../units.ts'
import { GRID, HALF, ROAD_HALF, TILE, type RoadPoint } from './grid.ts'

/** The road: where it runs, how it cuts into the land, and its surface. */
export class Road {
  readonly points: RoadPoint[] = []
  readonly length: number
  private readonly cells = new Map<number, number[]>()

  /** `raw` is the height of the land before the road. */
  constructor(route: Island['road'], raw: (x: number, z: number) => number) {
    this.length = this.build(route, raw)
  }

  private build(ROUTE: Island['road'], raw: (x: number, z: number) => number) {
    const n = ROUTE.length
    if (!n) return 0
    const dense: [number, number][] = []
    for (let i = 0; i < n; i++) {
      const p = [-1, 0, 1, 2].map(o => ROUTE[(i + o + n) % n])
      for (let k = 0; k < 40; k++) {
        const t = k / 40,
          t2 = t * t,
          t3 = t2 * t
        const f = (a: number) =>
          0.5 *
          (2 * p[1][a] +
            (p[2][a] - p[0][a]) * t +
            (2 * p[0][a] - 5 * p[1][a] + 4 * p[2][a] - p[3][a]) * t2 +
            (3 * p[1][a] - p[0][a] - 3 * p[2][a] + p[3][a]) * t3)
        dense.push([f(0), f(1)])
      }
    }
    // Resample evenly.
    const cumulative = [0]
    for (let i = 1; i <= dense.length; i++) {
      const a = dense[i - 1],
        b = dense[i % dense.length]
      cumulative.push(cumulative[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]))
    }
    const length = cumulative[dense.length]
    const count = Math.round(length / 1.4)
    let seg = 0
    for (let i = 0; i < count; i++) {
      const s = (i / count) * length
      while (cumulative[seg + 1] < s) seg++
      const t = (s - cumulative[seg]) / (cumulative[seg + 1] - cumulative[seg])
      const a = dense[seg],
        b = dense[(seg + 1) % dense.length]
      const x = mix(a[0], b[0], t),
        z = mix(a[1], b[1], t)
      this.points.push({ x, z, y: Math.max(1.6, raw(x, z)), tx: 0, tz: 0, s })
    }
    // Long, gentle grades.
    let y = this.points.map(p => p.y)
    for (let pass = 0; pass < 260; pass++)
      y = y.map((v, i) => (y[(i + count - 1) % count] + v * 2 + y[(i + 1) % count]) / 4)
    this.points.forEach((p, i) => {
      const a = this.points[(i + count - 1) % count],
        b = this.points[(i + 1) % count]
      const l = Math.hypot(b.x - a.x, b.z - a.z)
      p.tx = (b.x - a.x) / l
      p.tz = (b.z - a.z) / l
      p.y = Math.max(1.4, y[i])
    })
    return length
  }

  /** Cuts the road into the land, and gives how far each tile is from it. */
  carve(height: Float32Array) {
    const dist2 = new Float32Array(height.length).fill(1e18)
    const target = new Float32Array(height.length)
    const reach = 22,
      reach2 = reach * reach,
      reachPad2 = (reach + 1) * (reach + 1),
      tiles = Math.ceil(reach / TILE)
    const road = this.points,
      n = road.length
    for (let index = 0; index < n; index++) {
      const p = road[index]
      const slope = (road[(index + 1) % n].y - road[(index + n - 1) % n].y) / 2.8
      const ci = Math.floor((p.x + HALF) / TILE),
        cj = Math.floor((p.z + HALF) / TILE)
      const jMin = Math.max(0, cj - tiles),
        jMax = Math.min(GRID - 1, cj + tiles)
      const iMin = Math.max(0, ci - tiles),
        iMax = Math.min(GRID - 1, ci + tiles)
      for (let j = jMin; j <= jMax; j++) {
        const dz = (j + 0.5) * TILE - HALF - p.z,
          dz2 = dz * dz,
          row = j * GRID
        if (dz2 > reachPad2) continue
        for (let i = iMin; i <= iMax; i++) {
          const dx = (i + 0.5) * TILE - HALF - p.x
          if (dx * dx + dz2 > reachPad2) continue
          const along = Math.max(-0.7, Math.min(0.7, dx * p.tx + dz * p.tz))
          const ox = dx - along * p.tx,
            oz = dz - along * p.tz
          const d2 = ox * ox + oz * oz
          const k = row + i
          if (d2 < dist2[k]) {
            dist2[k] = d2
            target[k] = p.y + slope * along
          }
        }
      }
      const cell = this.key(p.x, p.z)
      const list = this.cells.get(cell)
      if (list) list.push(index)
      else this.cells.set(cell, [index])
    }
    const dist = new Float32Array(height.length)
    for (let k = 0; k < height.length; k++) {
      const d2 = dist2[k]
      if (d2 < reach2) {
        const d = Math.sqrt(d2)
        dist[k] = d
        if (d < ROAD_HALF + 0.5) height[k] = target[k] - PLATE * 1.6
        else height[k] = mix(target[k] - PLATE * 0.6, height[k], smooth(ROAD_HALF + 2, reach, d))
      } else {
        dist[k] = 1e9
      }
    }
    return dist
  }

  private key(x: number, z: number) {
    return Math.floor((x + 1000) / 8) * 1000 + Math.floor((z + 1000) / 8)
  }

  /** Height of the road surface here, or null when off the road. */
  heightAt(x: number, z: number): number | null {
    let best = Infinity,
      y = 0
    const cx = Math.floor((x + 1000) / 8),
      cz = Math.floor((z + 1000) / 8)
    const road = this.points,
      n = road.length
    for (let ox = -1; ox <= 1; ox++) {
      const base = (cx + ox) * 1000
      for (let oz = -1; oz <= 1; oz++) {
        const list = this.cells.get(base + cz + oz)
        if (!list) continue
        for (let m = 0; m < list.length; m++) {
          const index = list[m],
            p = road[index]
          const dx = x - p.x,
            dz = z - p.z
          const d = dx * dx + dz * dz
          if (d < best) {
            best = d
            const next = road[(index + 1) % n],
              prev = road[(index + n - 1) % n]
            y = p.y + ((next.y - prev.y) / 2.8) * (dx * p.tx + dz * p.tz)
          }
        }
      }
    }
    return best < ROAD_HALF * ROAD_HALF ? y : null
  }

  /** The road ribbon: across runs 0..1, along is in meters. */
  geometry() {
    const positions: number[] = [],
      uvs: number[] = [],
      indices: number[] = []
    const section: [number, number][] = [
      [-ROAD_HALF, -1.2],
      [-ROAD_HALF, 0],
      [-ROAD_HALF, 0],
      [ROAD_HALF, 0],
      [ROAD_HALF, 0],
      [ROAD_HALF, -1.2],
    ]
    const n = this.points.length
    if (!n) return { positions: new Float32Array(), uvs: new Float32Array(), indices: new Uint32Array() }
    for (let i = 0; i <= n; i++) {
      const p = this.points[i % n]
      for (const [o, y] of section) {
        positions.push(p.x - p.tz * o, p.y + y, p.z + p.tx * o)
        uvs.push(o / ROAD_HALF / 2 + 0.5, i === n ? this.length : p.s)
      }
      if (i < n)
        for (const k of [0, 2, 4]) {
          const a = i * 6 + k,
            b = a + 1,
            c = a + 6,
            d = a + 7
          indices.push(a, b, c, b, d, c)
        }
    }
    return { positions: new Float32Array(positions), uvs: new Float32Array(uvs), indices: new Uint32Array(indices) }
  }
}
