// Writes down the place that a pack's lights are baked for, so that Blender lights the model where the game has it: the real
// ground with its colors, everything that stands there, the pictures on the walls, and the sun and sky of that world.
// Usage: node blender/dump-place.ts temple. It writes blender/place.json.
import { dumpYard } from './dump-yard.ts'
import { writeFileSync, readFileSync } from 'node:fs'
import { Color, Vector3 } from 'three'
import { COLORS } from '../src/core/catalog.ts'
import { DESTINATIONS } from '../src/core/destination-list.ts'
import { ISLANDS } from '../src/core/island.ts'
import { MODELS } from '../src/core/models.ts'
import { piecesOf } from '../src/core/puzzles.ts'
import { Terrain } from '../src/core/terrain.ts'
import { SIDE, RADIUS, shade } from '../src/core/terrain/offshore.ts'
import { PLATE, STUD } from '../src/core/units.ts'
import { SKY, SUN, SUN_TINT } from '../src/render/sunlight.ts'

const pack = MODELS.find(m => m.pack === process.argv[2]),
  light = pack?.light
if (!light) throw new Error(`No pack called ${process.argv[2]} has a "light" in its file in islands/models/`)
const spec = DESTINATIONS.find(d => d.id === light.at)
const mainland = ISLANDS.find(i => i.id === light.at)
if (mainland) {
  dumpYard(mainland, pack!.pack, light)
  process.exit(0)
}
if (!spec) throw new Error(`There is no destination called ${light.at}`)
const island = ISLANDS.find(i => i.id === spec.world)!,
  land = new Terrain(island),
  o = land.offshore.find(o => o.spec === spec)!,
  lit = light.of.map(m => m.site),
  here = land.coast.find(s => s.key === lit[0] && o.index(s.x, s.z) >= 0)!
const { sun } = JSON.parse(readFileSync(new URL(`../public/assets/${island.sky.map}.json`, import.meta.url), 'utf8'))
const c = Math.cos(here.yaw),
  s = Math.sin(here.yaw)
/** From the world to the model's own meters. */
const local = (x: number, y: number, z: number) => {
  const dx = x - here.x,
    dz = z - here.z
  return [dx * c - dz * s, y - here.y, dx * s + dz * c].map(v => Math.round(v * 1e4) / 1e4)
}
const linear = (hex: string | number) => new Color(hex).toArray()
const g = o.region(0, 0, SIDE),
  ground: number[] = [],
  paint: number[] = []
for (let i = 0; i < g.positions.length; i += 3)
  ground.push(...local(g.positions[i], g.positions[i + 1], g.positions[i + 2]))
for (let k = 0; k < SIDE * SIDE; k++) {
  const hex = o.palette[o.color[k]],
    f = shade(k % SIDE, Math.floor(k / SIDE))
  for (const at of [16, 8, 0]) paint.push(Math.min(255, Math.round(((hex >> at) & 255) * f)))
}
const pieces = (spec.puzzles ?? []).flatMap(p => {
  const { back, picture } = piecesOf(p, o.x, o.z)
  return [...back, ...picture].map(({ def, color, pose }) => {
    const [w, h, d] = [(def.w * STUD) / 2, def.h * PLATE, (def.d * STUD) / 2],
      corner = new Vector3(),
      corners = [-w, w].flatMap(x => [0, h].flatMap(y => [-d, d].map(z => [x, y, z])))
    return {
      corners: corners.map(([x, y, z]) => {
        corner.set(x, y, z).applyQuaternion(pose.quat).add(pose.pos)
        return local(corner.x, corner.y, corner.z)
      }),
      color: linear(COLORS[color].hex),
    }
  })
})
const out = {
  pack: pack.pack,
  lit,
  turn: here.yaw,
  sun: { from: sun, color: new Color(island.sky.light).multiply(new Color(SUN_TINT)).multiplyScalar(SUN).toArray() },
  sky: { map: island.sky.map, strength: SKY },
  ground: {
    positions: ground,
    indices: [...g.indices],
    side: SIDE,
    half: RADIUS,
    middle: local(o.x, here.y, o.z),
    paint,
  },
  // The open sand beyond, and how far below the model's foot it lies. Where there is sea instead, it is the bed, under all that stands in it.
  sand: { color: linear(o.palette[0]), y: -here.y + (land.sand ? 4 : -9) },
  sites: land.coast
    .filter(a => !lit.includes(a.key) && Math.hypot(a.x - here.x, a.z - here.z) < 90)
    .map(a => ({ model: a.key, at: local(a.x, a.y, a.z), turn: a.yaw - here.yaw, scale: a.scale })),
  pieces,
}
writeFileSync(new URL('./place.json', import.meta.url), JSON.stringify(out))
console.log(
  `${out.sites.length} things stand by ${lit[0]}, ${pieces.length} pieces, ${g.indices.length / 3} triangles of ground`,
)
