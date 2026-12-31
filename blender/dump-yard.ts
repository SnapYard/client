/** Write the land under a building on the main island, in that building's own frame. */
import { readFileSync, writeFileSync } from 'node:fs'
import { Color } from 'three'
import type { Island } from '../src/core/island.ts'
import type { BakedLight } from '../src/core/models.ts'
import { Terrain } from '../src/core/terrain.ts'
import { GRID, TILE, HALF } from '../src/core/terrain/grid.ts'
import { SKY, SUN, SUN_TINT } from '../src/render/sunlight.ts'

export function dumpYard(island: Island, pack: string, light: BakedLight) {
  const land = new Terrain(island),
    lit = light.of.map(m => m.site),
    here = island.landmarks!.find(s => s.kind === lit[0])!
  const turn = here.turn ?? 0,
    c = Math.cos(turn),
    s = Math.sin(turn)
  function local(x: number, y: number, z: number) {
    const dx = x - here.x,
      dz = z - here.z
    return [dx * c - dz * s, y - here.y, dx * s + dz * c].map(v => Math.round(v * 1e4) / 1e4)
  }
  const side = 128
  const start = (x: number) => Math.max(0, Math.min(GRID - side, Math.round((x + HALF) / TILE) - side / 2))
  const i0 = start(here.x),
    j0 = start(here.z),
    g = land.regionGeometry(i0, j0, side)
  const positions: number[] = [],
    paint: number[] = []
  for (let i = 0; i < g.positions.length; i += 3)
    positions.push(...local(g.positions[i], g.positions[i + 1], g.positions[i + 2]))
  const palette = [0x72bc47, 0xf3ca7d, 0x818292, 0xe7f2f4, 0x94a4ab, 0x404650, 0xb96139]
  for (let j = 0; j < side; j++)
    for (let i = 0; i < side; i++) {
      const hex = palette[land.ground[(j0 + j) * GRID + i0 + i]]
      paint.push((hex >> 16) & 255, (hex >> 8) & 255, hex & 255)
    }
  const { sun } = JSON.parse(readFileSync(new URL(`../public/assets/${island.sky.map}.json`, import.meta.url), 'utf8'))
  const out = {
    pack,
    lit,
    turn,
    sun: { from: sun, color: new Color(island.sky.light).multiply(new Color(SUN_TINT)).multiplyScalar(SUN).toArray() },
    sky: { map: island.sky.map, strength: SKY },
    ground: {
      positions,
      indices: [...g.indices],
      side,
      half: (side * TILE) / 2,
      middle: local((i0 + side / 2) * TILE - HALF, here.y, (j0 + side / 2) * TILE - HALF),
      paint,
    },
    sand: { color: new Color(palette[0]).toArray(), y: -here.y - 3 },
    sites: (island.landmarks ?? [])
      .filter(a => !lit.includes(a.kind) && Math.hypot(a.x - here.x, a.z - here.z) < 90)
      .map(a => ({ model: a.kind, at: local(a.x, a.y, a.z), turn: (a.turn ?? 0) - turn, scale: a.scale ?? 1 })),
    pieces: [],
  }
  writeFileSync(new URL('./place.json', import.meta.url), JSON.stringify(out))
  console.log(`${g.indices.length / 3} triangles of ground below ${lit[0]}`)
}
