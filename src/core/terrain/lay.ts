import { grade } from '../engineering/land.ts'
import { GROUNDS, type GroundName } from '../island.ts'
import type { Rule, Rules, Tile } from '../land.ts'
import { hash, mix, smooth } from '../noise.ts'
import { BUILDINGS, SCENERY, type BuildingSpec, type SceneryKind } from '../scenery.ts'
import type { Terrain } from '../terrain.ts'
import { PLATE } from '../units.ts'
import { plantBushes } from './bushes.ts'
import { cx, GRID, Ground, GROUND, HALF, ROAD_HALF, TILE, tileIndex } from './grid.ts'

const blank = (): Tile => ({ i: 0, j: 0, x: 0, z: 0, height: 0, road: 0, edge: 0, ground: 'grass' })

/** Puts up the buildings, leveling the ground under each on the plate grid. */
export function raise(terrain: Terrain, height: Float32Array, dist: Float32Array) {
  for (const { kind, x, z, turn = 0, y: fixed } of terrain.island.buildings ?? []) {
    if (fixed !== undefined) {
      terrain.buildings.push({ kind, x, y: fixed, z, turn })
      continue
    }
    const bx = Math.round(x / TILE) * TILE,
      bz = Math.round(z / TILE) * TILE,
      y = Math.round(terrain.raw(bx, bz) / PLATE) * PLATE,
      half = BUILDINGS[kind].foot
    for (let a = -half - 3; a <= half + 3; a += TILE)
      for (let b = -half - 3; b <= half + 3; b += TILE) {
        const k = tileIndex(bx + a, bz + b),
          out = Math.max(Math.abs(a), Math.abs(b)) - half
        if (dist[k] > ROAD_HALF + 2) height[k] = mix(y, height[k], smooth(0, 3, out))
      }
    terrain.buildings.push({ kind, x: bx, y, z: bz, turn })
  }
  for (const at of terrain.island.gates ?? []) {
    // Gates stand over the road, square to the grid where it runs nearly straight.
    const n = terrain.road.length
    let best = Math.round(at * n),
      straight = 0
    for (let i = best - 45; i < best + 45; i++) {
      const p = terrain.road[(i + n) % n],
        s = Math.max(Math.abs(p.tx), Math.abs(p.tz))
      if (s > straight) {
        straight = s
        best = (i + n) % n
      }
    }
    const p = terrain.road[best]
    terrain.buildings.push({
      kind: 'gate',
      x: p.x,
      y: p.y - 0.3,
      z: p.z,
      turn: Math.abs(p.tx) > Math.abs(p.tz) ? 1 : 0,
    })
  }
}

/** Fills in one tile, reusing `t`: there are over half a million of them. */
function tile(k: number, height: number, road: number, t: Tile): Tile {
  t.i = k % GRID
  t.j = (k / GRID) | 0
  t.x = cx(t.i)
  t.z = cx(t.j)
  t.height = height
  t.road = road
  t.edge = HALF - Math.max(Math.abs(t.x), Math.abs(t.z))
  return t
}

/** Decides what each tile is made of and which plate or brick it stands on. */
export function lay(terrain: Terrain, height: Float32Array, dist: Float32Array, rules: Rules) {
  const { ground, stepped, soft } = terrain.island
  const kinds = ground.map(g => ({ ground: g.ground, fits: rules.compile(g) })),
    blocky = stepped && rules.compile(stepped),
    loose = soft && rules.compile(soft),
    // The sand that is left out only for being near the edge of the map.
    verge = terrain.verge && soft && rules.compile({ ...soft, edge: undefined })
  const t = blank()
  for (let k = 0; k < height.length; k++) {
    const h = height[k]
    tile(k, h, dist[k], t)
    rules.next()
    t.ground = dist[k] < ROAD_HALF + 0.5 ? 'road' : terrain.yardAt(t.x, t.z) ? 'yard' : first(kinds, t)
    terrain.ground[k] = GROUND[t.ground as GroundName]
    // Rock steps in whole bricks so its silhouette reads as built.
    terrain.level[k] = blocky?.(t) ? Math.round(h / PLATE / 3) * 3 : Math.round(h / PLATE)
    if (loose?.(t)) terrain.soft[k] = 1
    else if (verge?.(t)) terrain.verge![k] = 1
  }
}

function first(kinds: { ground: GroundName; fits: Rule }[], t: Tile): GroundName {
  for (let i = 0; i < kinds.length; i++) if (kinds[i].fits(t)) return kinds[i].ground
  return 'grass'
}

/** Keep the walls and lanes clear of plants, including bushes with roots just outside the footprint. */
function approaches(terrain: Terrain, barred: Uint8Array) {
  const b = terrain.island.battle
  if (!b?.gatehouses) return
  for (const [x, z] of b.gates ?? []) {
    const dx = b.start[0] - x,
      dz = b.start[1] - z,
      sideways = Math.abs(dx) > Math.abs(dz),
      sign = Math.sign(sideways ? dx : dz),
      reach = Math.max(Math.abs(dx), Math.abs(dz))
    const base = tileIndex(x, z)
    if (base < 0) continue
    const i = base % GRID,
      j = Math.floor(base / GRID),
      plate = terrain.level[base]
    // Walk whole tiles. Starting on a boundary and adding world units skips studs by rounding.
    for (let a = -45; a <= 45; a++)
      for (let n = -27; n * TILE <= reach; n++) {
        const u = i + (sideways ? n * sign : a),
          v = j + (sideways ? a : n * sign)
        if (u < 0 || u >= GRID || v < 0 || v >= GRID) continue
        const k = v * GRID + u
        const across = sideways ? cx(v) - z : cx(u) - x
        const along = (sideways ? cx(u) - x : cx(v) - z) * sign
        // Level the threshold and blend out into the natural steps beyond the towers.
        const edge = Math.min(
          Math.max(Math.abs(across) - 6, Math.abs(along) - 10),
          Math.max(Math.abs(across) - 28, Math.abs(along) - 3.2),
        )
        if (edge < 3.5 && terrain.ground[k] !== Ground.Road) {
          terrain.level[k] = Math.round(mix(plate, terrain.level[k], smooth(0, 3.5, edge)))
        }
        if (Math.abs(across) > 9 && Math.abs(along) > 6.5) continue
        barred[k] = 1
        if (
          Math.abs(across) > 5.17 ||
          along < -7.7 ||
          terrain.ground[k] === Ground.Yard ||
          terrain.ground[k] === Ground.Road
        )
          continue
        terrain.ground[k] = Math.abs(across) > 4.35 || Math.abs(along) < 4.2 ? Ground.Yard : Ground.Dirt
      }
  }
}

/** Plants and rocks, one roll of the dice for each tile. */
export function scatter(terrain: Terrain, dist: Float32Array, rules: Rules) {
  const taken = new Uint8Array(GRID * GRID),
    barred = new Uint8Array(GRID * GRID),
    { plants, waterside = {}, heights } = terrain.island
  approaches(terrain, barred)
  if (terrain.island.engineering) grade(terrain, barred, dist)
  for (const b of terrain.buildings) {
    const { clear } = BUILDINGS[b.kind] as BuildingSpec,
      reach = clear ?? 6
    for (let a = -reach - TILE; a <= reach + TILE; a += TILE)
      for (let c = -reach - TILE; c <= reach + TILE; c += TILE) {
        const k = tileIndex(b.x + a, b.z + c)
        if (k < 0) continue
        if (clear) {
          const dx = cx(k % GRID) - b.x,
            dz = cx((k / GRID) | 0) - b.z
          if (dx * dx + dz * dz < clear * clear) barred[k] = 1
        }
      }
    if (!clear)
      for (let a = -6; a <= 6; a += TILE) for (let c = -6; c <= 6; c += TILE) taken[tileIndex(b.x + a, b.z + c)] = 1
  }
  // A bush beside a plot would lean over its edge, where people build.
  if (terrain.island.match)
    for (const y of terrain.yards) {
      const reach = y.half + 1.2
      for (let a = -reach; a <= reach; a += TILE)
        for (let c = -reach; c <= reach; c += TILE) barred[tileIndex(y.x + a, y.z + c)] = 1
    }
  const sow = plants.map(p => {
    let end = p.from ?? 0
    const { patches } = p,
      thick = patches && rules.noise(patches)
    const start = end,
      bands = Object.entries(p.plant).map(([kind, share]) => ({ kind: kind as SceneryKind, end: (end += share) }))
    return {
      fits: rules.compile(p),
      start,
      last: end,
      bands,
      scale: thick && ((t: Tile) => Math.max(0, thick(t) - patches.over)),
    }
  })
  const wet = Object.entries(waterside) as [SceneryKind, number][],
    margin = heights.coast ? 4 : 6,
    spot = blank()
  const add = (kind: SceneryKind, t: Tile, y: number, tint: number) =>
    terrain.scenery.push({ kind, x: t.x, y, z: t.z, yaw: (Math.floor(hash(t.i, t.j, 77) * 4) * Math.PI) / 2, tint })
  for (let j = margin; j < GRID - margin; j++)
    for (let i = margin; i < GRID - margin; i++) {
      const k = j * GRID + i,
        g = terrain.ground[k],
        level = terrain.level[k]
      if (g === Ground.Road || g === Ground.Yard) continue
      if (level < 3) {
        if (g === Ground.Sand && level >= -2 && wet.length) {
          const r = hash(i, j, 91)
          let from = 0
          for (const [kind, share] of wet) {
            if (r >= from && r < from + share)
              add(kind, tile(k, 0, 0, spot), level * PLATE, (r - from) * (0.96 / share))
            from += share
          }
        }
        continue
      }
      if (taken[k] || barred[k]) continue
      const x = cx(i),
        z = cx(j)
      if (!terrain.island.match && x * x + z * z < 900) continue
      const r = hash(i, j, 91)
      let kind: SceneryKind | null = null,
        t: Tile | null = null
      for (const s of sow) {
        if (r < s.start || r >= s.last) continue
        if (!t) {
          t = tile(k, level * PLATE, dist[k], spot)
          t.ground = GROUNDS.find(n => GROUND[n] === g)!
          rules.next()
        }
        if (!s.fits(t)) continue
        const roll = s.scale ? s.start + (r - s.start) / (s.scale(t) || 1e-9) : r
        kind = s.bands.find(b => roll < b.end)?.kind ?? null
        if (kind) break
      }
      if (!kind) continue
      const space = SCENERY[kind].space
      let free = true
      for (let b = -space; b <= space && free; b++)
        for (let a = -space; a <= space; a++)
          if (taken[k + b * GRID + a]) {
            free = false
            break
          }
      if (!free) continue
      for (let b = -space; b <= space; b++) for (let a = -space; a <= space; a++) taken[k + b * GRID + a] = 1
      add(kind, t!, level * PLATE, hash(i, j, 95))
    }
  plantBushes(terrain, taken, barred)
}
