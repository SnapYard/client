// Nothing goes on for ever: neither what flies off, nor what falls, nor whoever swims away.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import type { Part } from '../src/core/build.ts'
import { CEILING, EDGE, SHORE } from '../src/core/edge.ts'
import { ISLANDS } from '../src/core/island.ts'
import { Sim } from '../src/core/sim.ts'
import { HALF, TILE } from '../src/core/terrain/grid.ts'
import { SIDE } from '../src/core/terrain/offshore.ts'
import { Terrain } from '../src/core/terrain.ts'
import { WATER_LEVEL } from '../src/core/water.ts'
import { brick } from './ends.ts'
import { start, seatOf } from './worlds.ts'

await RAPIER.init()

/** A world with one loose piece in it, going this way from there. */
function loose(at: number[], speed = [0, 0, 0], id?: string) {
  const sim = new Sim(RAPIER, new Terrain('island'))
  let p: Part
  if (id) p = sim.build.toss(id, 1, new Vector3(...at), new Vector3(...speed))
  else {
    p = brick(sim, 3, true)
    const { body } = p.links[0].group
    body.setTranslation(new Vector3(...at).sub(p.links[0].pos), true)
    body.setLinvel(new Vector3(...speed), true)
  }
  const where = () => new Vector3().copy(p.links[0].group.body.worldCom() as Vector3)
  return { sim, p, where, speed: () => new Vector3().copy(p.links[0].group.body.linvel() as Vector3) }
}
const run = (sim: Sim, seconds: number, each?: () => void) => {
  for (let i = 0; i < seconds * 120; i++) {
    each?.()
    sim.step()
  }
}
const out = (v: Vector3) => Math.hypot(v.x, v.z)

test('what flies away comes to the edge of the world and no further, however hard it is driven', () => {
  const w = loose([EDGE - 300, 200, 40], [400, 0, 0])
  let far = 0,
    high = 0
  run(w.sim, 20, () => {
    // As by a great many thrusters, up and away.
    const { body } = w.p.links[0].group
    body.applyImpulse({ x: body.mass() * 0.5, y: body.mass() * 0.7, z: 0 }, true)
    far = Math.max(far, out(w.where()))
    high = Math.max(high, w.where().y)
  })
  assert.ok(far > EDGE - 10, `it was let go as far as ${far.toFixed(0)} m`)
  assert.ok(far < SHORE, `${far.toFixed(0)} m out`)
  run(w.sim, 60, () => {
    const { body } = w.p.links[0].group
    body.applyImpulse({ x: 0, y: body.mass() * 0.7, z: 0 }, true)
    high = Math.max(high, w.where().y)
  })
  assert.ok(high > CEILING - 10 && high < CEILING + 100, `${high.toFixed(0)} m up`)
})

test('what is past the end of the sea floor is brought back onto it, instead of falling for ever', () => {
  for (const at of [
    [9000, -300, 0],
    [-60_000, -90_000, 60_000],
    [20, -400, 20],
  ]) {
    const w = loose(at, [0, -900, 0], 'weight')
    run(w.sim, 40)
    const now = w.where()
    assert.ok(now.y > -12 && now.y < 12, `${at.join()}: ${now.toArray().map(Math.round).join()}`)
    assert.ok(out(now) < SHORE, at.join())
    assert.ok(w.speed().length() < 1, `${at.join()} lies still`)
  }
})

test('a machine with loose halves is brought back whole', () => {
  const sim = new Sim(RAPIER, new Terrain('island'))
  start({ sim } as never)
  const seat = seatOf(sim)
  sim.build.release(seat.links[0])
  run(sim, 1)
  const m = sim.vehicles.machineOf(seat)!,
    n = m.parts.size
  for (const g of m.groups) {
    const t = g.body.translation()
    g.body.setTranslation({ x: t.x + 7000, y: t.y - 500, z: t.z }, true)
  }
  run(sim, 5)
  const now = sim.vehicles.machineOf(seat)!
  assert.equal(now.parts.size, n)
  assert.ok(out(sim.build.worldPose(seat.links[0]).pos) < SHORE)
  assert.ok(sim.build.worldPose(seat.links[0]).pos.y > -12)
})

test('whoever swims away gets as far as the edge', () => {
  const sim = new Sim(RAPIER, new Terrain('island')),
    { character: c } = sim
  c.teleport(new Vector3(0, WATER_LEVEL - 1, SHORE - 6))
  sim.input.z = 1
  run(sim, 12)
  assert.ok(c.swimming)
  assert.ok(out(c.pos) > SHORE - 0.5 && out(c.pos) < SHORE + 0.5, String(out(c.pos)))
})

test('nothing that lies or moves anywhere on the islands and around them is touched', () => {
  for (const at of [
    [0, 40, 0],
    [469, 60, -357],
    [2500, 5, 2500],
    [100, 900, 100],
  ]) {
    const speed = [7, 0, 3],
      w = loose(at, speed)
    run(w.sim, 0.5)
    const v = w.speed()
    assert.ok(Math.abs(v.x - 7) < 0.1 && Math.abs(v.z - 3) < 0.1, `${at.join()}: ${v.toArray().join()}`)
  }
})

test('no island has a place within a kilometer of the edge', t => {
  for (const island of ISLANDS) {
    const land = new Terrain(island.id),
      half = (SIDE * TILE) / 2
    // The far corner of the island's own square, of each destination's, and on a dry world of the open sand that a worm can be ridden over.
    const far = Math.max(
      (land.dry ? land.far : HALF) * Math.SQRT2,
      ...land.offshore.map(o => Math.hypot(Math.abs(o.x) + half, Math.abs(o.z) + half)),
    )
    t.diagnostic(
      `${island.id}: ${far.toFixed(0)} m; ${land.offshore.map(o => `${o.spec.id} at ${Math.hypot(o.x, o.z).toFixed(0)} m, its corner at ${Math.hypot(Math.abs(o.x) + half, Math.abs(o.z) + half).toFixed(0)} m`).join('; ')}`,
    )
    assert.ok(far < EDGE - 1000, `${island.id} reaches ${far.toFixed(0)} m out: raise EDGE in src/core/edge.ts`)
  }
})
