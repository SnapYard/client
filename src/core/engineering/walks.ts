import { mix, smooth } from '../noise.ts'
import type { Terrain } from '../terrain.ts'
import { cx, GRID, Ground, tileIndex } from '../terrain/grid.ts'
import { PLATE } from '../units.ts'
import type { KitJob } from './sites.ts'

/** Each branch starts in Rivet's square. At the canyon the switchback follows the
 * contour outside the jump, at Rescue Bay the path goes around the flood tank. */
type Marker = [x: number, z: number, y?: number]
export const trails: Record<KitJob, Marker[]> = {
  jump: [
    [-7, 8],
    [-22, 8],
    [-36, 22],
    [-36, 43],
    [-49, 52, 3.64],
    [-56, 52, 4.2],
    [-56, 72, 8.4],
    [-56, 82, 10.5],
    [-65, 82, 11.2],
    [-65, 76, 11.2],
  ],
  bridge: [
    [-56, 72, 8.4],
    [-60, 72, 8.4],
    [-60, 61, 10.5],
    [-68, 56, 11.2],
    [-76, 41, 11.2],
    [-87, 34, 11.2],
    [-98, 34, 11.2],
  ],
  climb: [
    [-22, 8],
    [-22, -17],
    [-32, -27],
    [-57, -27],
    [-72, -36],
    [-73, -45, 3.36],
  ],
  egg: [
    [-72, -36],
    [-100, -36],
    [-112, -52],
    [-132, -60, 7],
  ],
  derby: [
    [7, 8],
    [22, 8],
    [45, -15],
    [61, -15],
    [74, -28],
    [77, -43, 3.36],
  ],
  lift: [
    [61, -15],
    [79, 3],
    [111, 3],
    [127, 0],
    [137, 0, 3.36],
    [138, -2, 3.36],
  ],
  flood: [
    [0, 11],
    [0, 42],
    [-18, 60],
    [-18, 111, 3.36],
    [-11, 123, 3.36],
    [-11, 130, 3.36],
    [-7, 130, 3.36],
  ],
  rescue: [
    [0, 42],
    [18, 60],
    [53, 60],
    [82, 89],
    [82, 123, 1.54],
  ],
}
export const walks = Object.values(trails)

/** Cut steps into the plate grid without raising the road or blocking a race. */
export function pave(t: Terrain, barred: Uint8Array) {
  const points = walks.map(route => route.map(([x, z, y]) => ({ x, z, y: y ?? t.heightAt(x, z) })))
  const nearest = new Map<number, { d2: number; h: number }>()
  for (const route of points)
    for (let n = 1; n < route.length; n++) {
      const a = route[n - 1],
        b = route[n]
      const dx = b.x - a.x,
        dz = b.z - a.z,
        div = dx * dx + dz * dz
      const from = tileIndex(Math.min(a.x, b.x) - 5, Math.min(a.z, b.z) - 5)
      const to = tileIndex(Math.max(a.x, b.x) + 5, Math.max(a.z, b.z) + 5)
      for (let j = Math.floor(from / GRID); j <= Math.floor(to / GRID); j++)
        for (let i = from % GRID; i <= to % GRID; i++) {
          const key = i + j * GRID
          if (t.ground[key] === Ground.Road) continue
          const x = cx(i) - a.x,
            z = cx(j) - a.z
          const p = Math.min(1, Math.max(0, (dx * x + dz * z) / div))
          const d2 = (x - p * dx) ** 2 + (z - p * dz) ** 2
          if (d2 > 25 || d2 >= (nearest.get(key)?.d2 ?? 26)) continue
          nearest.set(key, { d2, h: mix(a.y, b.y, p) })
        }
    }
  // One write per tile including the bends and junctions.
  for (const [key, { d2, h }] of nearest) {
    const d = Math.sqrt(d2)
    barred[key] = 1
    if (d < 1.82) t.ground[key] = Ground.Yard
    t.level[key] = Math.round(mix(h / PLATE, t.level[key], smooth(1.82, 5, d)))
  }
}
