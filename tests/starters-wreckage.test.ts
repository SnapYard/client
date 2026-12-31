// What counts as wreckage when a car or a flyer comes apart, and what clearing up leaves.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { islandOf } from '../src/core/island.ts'
import { Sim } from '../src/core/sim.ts'
import { CAR_SPOT, FLYER_SPOT, placer, startersOf } from '../src/core/starter.ts'
import { Terrain } from '../src/core/terrain.ts'
import { drive, run } from './help.ts'

await RAPIER.init()

for (const world of ['island', 'desert'] as const)
  test(`${world}: torn-off cores power down and fall, and clearing up takes only wreckage`, () => {
    const sim = new Sim(RAPIER, new Terrain(world)),
      b = sim.build,
      { seat, pods } = startersOf(islandOf(world)).flyer(sim, ...FLYER_SPOT)
    b.release(seat.links[0])
    run(sim, 1)
    // A build of the player's own with no seat keeps its balloon.
    const put = placer(sim, -9, 9)
    put('jack', 'Yellow', 0, 0, 0)
    const raft = put('plate-4x4', 'Red', 0, 9, 0),
      own = put('balloon', 'Red', 0, 10, 0)
    b.release(raft.links[0])
    drive(sim, seat)
    sim.vehicles.press(sim.vehicles.machineOf(seat)!, 2)
    run(sim, 4)
    let pops = 0
    b.listeners.push(e => {
      if (e.type === 'pop') pops++
    })
    b.break(pods[0])
    assert.deepEqual(b.debris(), [pods[0]])
    for (const p of new Set([...b.mechanism(seat.links[0])].map(l => l.part))) b.remove(p, false) // or it would land on the craft
    const y = () => b.worldPose(pods[0].links[0]).pos.y,
      from = y()
    run(sim, 13)
    assert.ok(y() > from + 15 && !pops, 'floats away')
    run(sim, 25)
    assert.equal(pops, 1)
    assert.ok(
      y() < sim.terrain.heightAt(b.worldPose(pods[0].links[0]).pos.x, b.worldPose(pods[0].links[0]).pos.z) + 3,
      `fell to ${y().toFixed(1)}`,
    )
    assert.ok(b.worldPose(own.links[0]).pos.y > 30, 'the raft still flies')
    b.load(JSON.parse(JSON.stringify(b.save())))
    assert.equal(b.debris().length, 1, 'remembered in the save')
    const before = b.parts.size
    assert.equal(b.clearDebris(), 1)
    assert.equal(b.parts.size, before - 1)
    assert.ok(b.parts.has(own.id) && b.parts.has(raft.id))
    assert.equal(b.clearDebris(), 0)
  })
/** Sizes of the separate things that are neither fixed nor marked as wreckage. */
const kept = (sim: Sim) => {
  const seen = new Set<unknown>(),
    out: number[] = []
  for (const p of sim.build.parts.values())
    if (!seen.has(p)) {
      const m = new Set([...sim.build.mechanism(p.links[0])].map(l => l.part))
      m.forEach(q => seen.add(q))
      if (!p.links[0].group.fixed) out.push(m.size)
    }
  return out
}
test('taking the middle out of a flyer by hand leaves only loose pieces', () => {
  for (const world of ['island', 'desert'] as const) {
    const sim = new Sim(RAPIER, new Terrain(world)),
      b = sim.build,
      { seat } = startersOf(islandOf(world)).flyer(sim, ...FLYER_SPOT),
      n = b.parts.size - 1
    b.release(seat.links[0])
    run(sim, 1)
    b.remove([...b.parts.values()].find(p => p.def.id === 'plate-4x12')!)
    assert.ok(b.debris().length > 5, `${b.debris().length} of ${n}`)
    run(sim, 1)
    const back = JSON.parse(JSON.stringify(b.save()))
    b.load(back)
    b.clearDebris()
    assert.ok(
      kept(sim).every(k => k * 2 >= n - 1),
      `left ${kept(sim)}`,
    )
    // The same scene from before pieces taken apart by hand were marked.
    for (const p of back.parts) delete p.loose
    back.marked = true
    b.load(back)
    b.clearDebris()
    assert.ok(
      kept(sim).every(k => k > 3),
      `left ${kept(sim)}`,
    )
  }
})
test('a flyer smashed to bits is cleared to the last piece, one that lost a wing is not', () => {
  const sim = new Sim(RAPIER, new Terrain('desert')),
    b = sim.build,
    { seat, pods } = startersOf(islandOf('desert')).flyer(sim, ...FLYER_SPOT)
  b.release(seat.links[0])
  run(sim, 1)
  b.break(pods[0])
  run(sim, 0.1)
  b.clearDebris()
  assert.ok(b.parts.has(seat.id))
  for (const g of new Set([...b.mechanism(seat.links[0])].map(l => l.group))) {
    const t = g.body.translation()
    g.body.setTranslation({ x: t.x, y: t.y + 15, z: t.z }, true)
    g.body.setLinvel({ x: 0, y: -40, z: -40 }, true)
  }
  run(sim, 5)
  b.clearDebris()
  assert.equal(b.parts.size, 0, `left ${[...b.parts.values()].map(p => p.def.id)}`)
})
test('a car set down from a tower by hand is not wreckage, and neither is one losing its bumper', () => {
  const sim = new Sim(RAPIER),
    b = sim.build,
    car = startersOf(islandOf('island')).car(sim, ...CAR_SPOT)
  b.remove(car.jack)
  run(sim, 0.5)
  assert.equal(b.debris().length, 0)
  b.remove([...b.parts.values()].find(p => p.def.id === 'lamp-head')!)
  assert.equal(b.debris().length, 0)
})
test('losing the seat does not make the rest of a car wreckage, and the jack puts cleared pieces back', () => {
  const sim = new Sim(RAPIER),
    b = sim.build,
    car = startersOf(islandOf('island')).car(sim, ...CAR_SPOT),
    n = b.parts.size - 1
  b.release(car.seat.links[0])
  run(sim, 1)
  b.break(car.seat)
  run(sim, 0.2)
  assert.deepEqual(b.debris(), [car.seat], 'only the seat')
  b.break(car.motor)
  run(sim, 0.2)
  assert.ok(b.debris().includes(car.motor))
  b.clearDebris()
  assert.ok(b.parts.size < n)
  assert.ok(b.lift(car.front.links[0], 2))
  assert.equal(b.parts.size, n + 1, 'whole again, and a jack')
})
