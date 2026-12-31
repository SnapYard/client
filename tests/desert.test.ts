import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import { Sim } from '../src/core/sim.ts'
import { buildRoadster } from '../src/core/starter.ts'
import { Ground, GRID, Terrain } from '../src/core/terrain.ts'
import { GIRTH, PITCH, SEGMENTS } from '../src/core/worm-body.ts'
import { Worm } from '../src/core/worms.ts'
import { run } from './help.ts'

await RAPIER.init()
const terrain = new Terrain('desert')
test('the desert is mostly deep sand, with an outpost, an oasis and no sea', () => {
  const count = (g: number) => terrain.ground.reduce((n, v) => n + Number(v === g), 0) / (GRID * GRID),
    soft = terrain.soft.reduce((a, b) => a + b, 0) / (GRID * GRID),
    kinds = new Set(terrain.scenery.map(s => s.kind))
  let low = 0
  for (let k = 0; k < terrain.level.length; k++) if (terrain.level[k] < 4 && terrain.ground[k] !== Ground.Road) low++
  console.log(
    `  sand ${count(Ground.Sand).toFixed(2)}, rock ${count(Ground.Rock).toFixed(2)}, worm country ${soft.toFixed(2)}, wet ${low} tiles, ${terrain.scenery.length} plants and rocks, highest ${terrain.level.reduce((a, b) => Math.max(a, b)) * 0.14} m`,
  )
  assert.ok(count(Ground.Sand) > 0.6 && soft > 0.35 && low > 100 && low < 3000 && terrain.buildings.length >= 14)
  for (const k of ['palm', 'cactus', 'crag', 'bones', 'scrub']) assert.ok(kinds.has(k as never), k)
})
test('worms are enormous, travel on top of the sand, go back under and keep off the hard ground', () => {
  assert.ok(GIRTH * 2 > 1.75 * 7 && PITCH * SEGMENTS > 1.75 * 80)
  const sim = new Sim(RAPIER, terrain),
    seen = { breach: 0, dive: 0 },
    p = new Vector3()
  let top = 0,
    hard = 0,
    out = 0,
    riding = 0,
    jump = 0
  const last = sim.worms.list.map(w => w.head.clone())
  sim.worms.listeners.push(e => {
    seen[e]++
  })
  run(sim, 110, () => {
    for (const [n, w] of sim.worms.list.entries()) {
      jump = Math.max(jump, w.head.distanceTo(last[n]))
      last[n].copy(w.head)
      if (sim.steps % 12) continue
      for (let i = 0; i < SEGMENTS; i += 3) {
        w.at(w.s - i * PITCH, p)
        const h = p.y - terrain.heightAt(p.x, p.z)
        top = Math.max(top, h)
        if (h > 0) riding++
        if (h > -GIRTH + 1) {
          out++
          if (!terrain.isSoft(p.x, p.z)) hard++
        }
      }
    }
  })
  console.log(
    `  ${riding} riding, ${seen.breach} rises, ${seen.dive} dives, ${top.toFixed(0)} m up, ${hard}/${out} seen off the sand, fastest ${(jump * 120).toFixed(0)} m/s`,
  )
  assert.ok(seen.breach >= 4 && seen.dive >= 3 && riding > 1000 && top < GIRTH + 1 && hard === 0 && jump < 0.4)
})
test('a worm throws you clear instead of passing through you', () => {
  const sim = new Sim(RAPIER, new Terrain('desert')),
    w = sim.worms.list[0],
    c = sim.character
  let far = 0,
    inside = 0
  w.wait = 0
  run(sim, 0.5)
  while (w.out < 0) sim.step()
  const at = new Vector3(w.head.x - Math.sin(w.yaw) * 9, 0, w.head.z - Math.cos(w.yaw) * 9)
  at.y = sim.terrain.heightAt(at.x, at.z) + 0.1
  sim.terrain.ensure(at.x, at.z, 26)
  c.teleport(at)
  run(sim, 5, () => {
    far = Math.max(far, c.pos.distanceTo(at))
    if (w.at(w.s, new Vector3()).distanceTo(c.pos) < GIRTH * 0.5) inside++
  })
  assert.ok(far > 6, `thrown ${far.toFixed(1)} m`)
  assert.equal(inside, 0)
  assert.ok(c.pos.y > sim.terrain.heightAt(c.pos.x, c.pos.z) - 0.3)
})
test('a worm bowls a car over without breaking the physics', () => {
  const sim = new Sim(RAPIER, new Terrain('desert')),
    car = buildRoadster(sim, 0, 2, { wheel: 'wheel-offroad' }),
    w = sim.worms.list[0]
  sim.build.release(car.seat.links[0])
  w.wait = 0
  run(sim, 0.5)
  while (w.out < 0) sim.step()
  const x = w.head.x - Math.sin(w.yaw) * 12,
    z = w.head.z - Math.cos(w.yaw) * 12,
    y = sim.terrain.heightAt(x, z),
    body = car.seat.links[0].group.body
  sim.terrain.ensure(x, z, 30)
  body.setTranslation({ x, y: y + 0.6, z }, true)
  body.setLinvel({ x: 0, y: 0, z: 0 }, true)
  // The build origin can be several meters below an upright car after its jack is gone.
  const from = body.worldCom()
  let far = 0,
    fast = 0
  run(sim, 9, () => {
    const p = body.worldCom(),
      v = body.linvel()
    far = Math.max(far, Math.hypot(p.x - from.x, p.z - from.z))
    fast = Math.max(fast, Math.hypot(v.x, v.y, v.z))
  })
  const p = body.worldCom()
  console.log(
    `  car thrown ${far.toFixed(0)} m, top speed ${fast.toFixed(0)} m/s, ends ${(p.y - sim.terrain.heightAt(p.x, p.z)).toFixed(1)} m above the sand`,
  )
  assert.ok(far > 3 && fast < 90 && p.y > sim.terrain.heightAt(p.x, p.z))
})

test('worms stay on the map and keep coming up, however long you play', () => {
  const t = new Terrain('desert')
  let seed = 5
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  const list = [
      [-60, 118, -Math.PI / 2, 4],
      [180, 60, Math.PI, 12],
      [170, -120, 0.2, 21],
    ].map(([x, z, yaw, wait]) => new Worm(t, x, z, yaw, wait, random)),
    last = [0, 0, 0]
  let under = 0,
    far = 0
  for (let i = 0; i < 1200 * 120; i++)
    for (const [k, w] of list.entries()) {
      w.step(
        1 / 120,
        i % 72000 < 36000 ? null : { x: 90 * Math.cos(i / 2400), z: 90 * Math.sin(i / 2400), up: true },
        list,
      )
      if (w.out >= 0) last[k] = i
      under = Math.max(under, (i - last[k]) / 120)
      far = Math.max(far, Math.abs(w.head.x), Math.abs(w.head.z))
    }
  assert.ok(far < 320, `strayed ${far.toFixed(0)} m`)
  assert.ok(under < 120, `one stayed under for ${under.toFixed(0)} s`)
})
