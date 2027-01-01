import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import { anchor, guardian } from '../src/core/shallows.ts'
import { Sim } from '../src/core/sim.ts'
import { dock, landingSpot, quay } from '../src/core/sanctuary.ts'
import { checkIsland, HOME } from '../src/core/island.ts'
import { Terrain } from '../src/core/terrain.ts'
await RAPIER.init()

test('a mountain at sea needs an island with a pier and room for the voyage', () => {
  assert.deepEqual(checkIsland(HOME), [])
  assert.ok(checkIsland({ ...HOME, sanctuary: { name: 'Here', at: [0, 0] } }).length)
})
test('a mainland-only world omits the mountain without changing the next voyage', () => {
  assert.equal(new Terrain('island', []).island.sanctuary, undefined)
  assert.ok(new Terrain('island').island.sanctuary)
})
test('every approach from a flying machine hits stone, including the summit and vents', () => {
  const sim = new Sim(RAPIER, new Terrain('island'))
  const site = sim.terrain.island.sanctuary!
  const [x, z] = site.at
  const gaps = []
  for (let u = -55; u <= 55; u += 2.5)
    for (let v = -34; v <= 34; v += 2) {
      const ray = new RAPIER.Ray({ x: x + u, z: z + v, y: 124 }, { x: 0, y: -1, z: 0 })
      const hit = sim.physics.castRay(ray, 140, true)
      if (!hit || 124 - hit.timeOfImpact < 26.8) gaps.push([u, v])
    }
  assert.deepEqual(gaps, [])
  for (const s of [-1, 1])
    for (const y of [1, 10, 14, 16, 18, 22, 25])
      for (let k = -50; k <= 50; k += 5) {
        const hit = sim.physics.castRay(new RAPIER.Ray({ x: x + k, y, z: z + 86 * s }, { x: 0, y: 0, z: -s }), 54, true)
        assert.ok(hit && hit.timeOfImpact < 50)
      }
  sim.physics.free()
})
test('the pier holds a player. Swimming and flying by the gate never open it', () => {
  const sim = new Sim(RAPIER, new Terrain('island')),
    c = sim.character,
    site = sim.terrain.island.sanctuary!,
    q = quay(site)
  const water = { x: q.x - 4, y: 0.3, z: q.z + 0.9 }
  assert.equal(dock(site, water).inWater, true)
  const here = landingSpot(site, water)
  c.teleport(new Vector3(here.x, here.y, here.z))
  for (let i = 0; i < 240; i++) sim.step()
  assert.ok(Math.abs(c.pos.y - q.y) < 0.12, String(c.pos.y))
  assert.equal(dock(site, c.pos).onDeck, true)
  assert.equal(dock(site, c.pos).threshold, false)
  const door = { x: q.x + q.length - 2, y: q.y, z: q.z }
  assert.ok(dock(site, door).threshold)
  for (const y of [0.4, 7, 33, 110]) assert.equal(dock(site, { ...door, y }).threshold, false)
  const ray = new RAPIER.Ray({ x: q.x + 1, y: q.y + 1, z: q.z }, { x: 1, y: 0, z: 0 })
  const hit = sim.physics.castRay(ray, 19, true)
  assert.ok(hit && Math.abs(hit.timeOfImpact + 1 - (q.length - 0.475)) < 0.1, String(hit?.timeOfImpact))
  sim.physics.free()
})

test('the resting island appears only after the voyage and boats cannot sail through its chin', () => {
  const sim = new Sim(RAPIER, new Terrain('island'))
  const s = sim.terrain.island.sanctuary!
  const [x, z] = s.at
  const pool = x + guardian.out
  const ray = (h: number, side = 0) =>
    sim.physics.castRay(new RAPIER.Ray({ x: pool + 46, y: h, z: z + side }, { x: -1, y: 0, z: 0 }), 48, true)
  const count = sim.terrain.solid.size
  assert.equal(ray(0.36), null)
  const leave = anchor(sim, s)
  sim.step()
  for (const y of [0.16, 1.12, 5, 14]) {
    for (const side of [-6, 0, 6]) {
      const hit = ray(y, side)
      assert.ok(hit && hit.timeOfImpact > 26 && hit.timeOfImpact < 40 && sim.terrain.solid.has(hit.collider.handle))
    }
  }
  const top = sim.physics.castRay(new RAPIER.Ray({ x: pool, y: 150, z }, { x: 0, y: -1, z: 0 }), 200, true)!
  assert.ok(150 - top.timeOfImpact > 22)
  for (const dist of [9, 16, 24, 31, 36]) {
    const hit = sim.physics.castRay(new RAPIER.Ray({ x: pool - dist, y: 80, z }, { x: 0, y: -1, z: 0 }), 80, true)
    assert.ok(hit && hit.timeOfImpact < 79, String(dist))
  }
  leave()
  sim.step()
  assert.equal(ray(0.36), null)
  assert.equal(sim.terrain.solid.size, count)
  sim.physics.free()
})
