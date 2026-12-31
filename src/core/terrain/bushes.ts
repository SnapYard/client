import { bushPieces, type Piece } from '../blueprints.ts'
import { plantVariant } from '../scenery.ts'
import type { Terrain } from '../terrain.ts'
import { PLATE, STUD } from '../units.ts'
import { cx, GRID, Ground, tileIndex, type Scenery } from './grid.ts'

// A tile is always two studs wide. Keep these ids separate from the island's
// numbered buildings, and stable even if the scenery list is reordered.
const FIRST = 100_000
export const bushId = (x: number, z: number) => FIRST + tileIndex(x, z)
const tiles = [-GRID - 1, -GRID, -GRID + 1, -1, 0, 1, GRID - 1, GRID, GRID + 1]

const nearby = Array.from({ length: 49 }, (_, i) => ({ x: (i % 7) - 3, z: Math.floor(i / 7) - 3 }))
  .sort((a, b) => a.x * a.x + a.z * a.z - b.x * b.x - b.z * b.z)
  .slice(1)
  .map(({ x, z }) => x + z * GRID)

/** The same three stepped footprints for contact, aiming and snapping. */
export const crowns = [0, 1, 2].map(i => {
  const heights = new Uint8Array(36)
  for (const { box } of bushPieces(i)) {
    const x0 = Math.round(box.min.x / STUD),
      z0 = Math.round(box.min.z / STUD)
    for (let z = z0; z < Math.round(box.max.z / STUD); z++)
      for (let x = x0; x < Math.round(box.max.x / STUD); x++)
        heights[(z + 3) * 6 + x + 3] = Math.round(box.max.y / PLATE)
  }
  return heights
})

/** A missing corner must not lower the whole bush or reserve an empty tile. */
const footprints = crowns.map(heights =>
  [0, 1, 2, 3].map(turn => {
    const occupied = new Set<number>(),
      c = Math.round(Math.cos((turn * Math.PI) / 2)),
      r = Math.round(Math.sin((turn * Math.PI) / 2))
    heights.forEach((h, i) => {
      if (!h) return
      const x = (Math.floor(i / 2) % 3) - 1,
        z = Math.floor(i / 12) - 1
      occupied.add(x * c + z * r + (z * c - x * r) * GRID)
    })
    return [...occupied]
  }),
)

/** Keep the bushes on the studs, clear of each other and of roads. The Blender
 * model can sit up to a brick into a slope. Its whole upper tier must be clear. */
export function plantBushes(t: Terrain, taken: Uint8Array, barred: Uint8Array) {
  const seeds = t.scenery.filter(s => s.kind === 'bush')
  if (!seeds.length) return
  for (const s of t.scenery) if (s.kind === 'bush' || s.kind === 'flower') taken[tileIndex(s.x, s.z)] = 0
  function plant(s: Scenery, k: number) {
    const occupied = footprints[plantVariant(s.tint)][Math.round((s.yaw * 2) / Math.PI)]
    let lo = Infinity,
      hi = -Infinity
    for (const offset of occupied) {
      const j = k + offset
      if (taken[j] || barred[j] || t.ground[j] === Ground.Road || t.ground[j] === Ground.Yard) return false
      lo = Math.min(lo, t.level[j])
      hi = Math.max(hi, t.level[j])
    }
    if (lo < 1 || hi - lo > 3) return false
    for (const offset of occupied) taken[k + offset] = 2
    s.x = cx(k % GRID)
    s.z = cx(Math.floor(k / GRID))
    s.y = lo * PLATE
    s.building = bushId(s.x, s.z)
    t.bushes.set(s.building, s)
    return true
  }
  // An existing site gets first choice. Move a blocked pile only a few tiles
  // and never onto a different surface, through a building or onto the road.
  const crowded = seeds.filter(s => !plant(s, tileIndex(s.x, s.z)))
  for (const s of crowded) {
    const k = tileIndex(s.x, s.z)
    for (const offset of nearby) {
      const j = k + offset
      if (t.ground[j] === t.ground[k] && Math.abs(t.level[j] - t.level[k]) <= 3 && plant(s, j)) break
    }
  }
  let keep = 0
  for (const s of t.scenery) {
    if (s.kind === 'bush' && s.building === undefined) continue
    if (s.kind === 'flower' && taken[tileIndex(s.x, s.z)] === 2) continue
    t.scenery[keep++] = s
  }
  t.scenery.length = keep
}

const plans = new WeakMap<Scenery, Piece[]>()
export function bushPlan(t: Terrain, s: Scenery) {
  const saved = plans.get(s)
  if (saved) return saved
  const c = Math.round(Math.cos(s.yaw)),
    r = Math.round(Math.sin(s.yaw))
  const plan = bushPieces(plantVariant(s.tint), (x, z) => {
    const k = tileIndex(s.x + (x * c + z * r) * STUD, s.z + (z * c - x * r) * STUD)
    return t.level[k] - Math.round(s.y / PLATE)
  })
  plans.set(s, plan)
  return plan
}

/** An intact bush has studs too. Only a committed edit needs individual pieces. */
export function bushStud(t: Terrain, x: number, y: number, z: number) {
  const k = tileIndex(x, z)
  if (!t.bushes.size || k < 0 || y <= t.level[k] * PLATE + 0.02 || y > (t.level[k] + 6) * PLATE + 0.02) return undefined
  const fx = x / STUD - 0.5,
    fz = z / STUD - 0.5
  if (Math.abs(fx - Math.round(fx)) > 0.06 || Math.abs(fz - Math.round(fz)) > 0.06) return undefined
  for (const offset of tiles) {
    const n = FIRST + k + offset,
      s = t.bushes.get(n)
    if (!s || t.opened.has(n)) continue
    const c = Math.round(Math.cos(s.yaw)),
      r = Math.round(Math.sin(s.yaw)),
      dx = (x - s.x) / STUD,
      dz = (z - s.z) / STUD,
      i = Math.floor(dx * c - dz * r) + 3,
      j = Math.floor(dz * c + dx * r) + 3
    const h = crowns[plantVariant(s.tint)][j * 6 + i]
    if (h && Math.abs(y - s.y - h * PLATE) < 0.02) return n
  }
  return undefined
}
