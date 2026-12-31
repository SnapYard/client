// Where the car and the flyer of an island stand at the start, and more of them after those.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import { STEERING } from '../src/core/catalog.ts'
import { islandOf } from '../src/core/island.ts'
import { Sim } from '../src/core/sim.ts'
import { CAR_SPOT, FLYER_SPOT, freeSpot, startersOf } from '../src/core/starter.ts'
import { Terrain } from '../src/core/terrain.ts'
import { run } from './help.ts'
import { start, WORLDS } from './starters.ts'

await RAPIER.init()

for (const world of WORLDS) {
  test(`${world}: the car and the flyer both wait on their own jacks`, () => {
    const { sim, car, flyer } = start(world),
      n = sim.build.parts.size
    run(sim, 2)
    for (const v of [car, flyer]) {
      assert.deepEqual(
        sim.build.jacksOf(v.seat.links[0]).map(p => p.id),
        [v.jack.id],
      )
      assert.ok(v.seat.links[0].group.fixed)
    }
    assert.equal(sim.build.parts.size, n)
    assert.notEqual(sim.vehicles.machineOf(car.seat), sim.vehicles.machineOf(flyer.seat))
    const data = JSON.parse(JSON.stringify(sim.build.save()))
    sim.build.load(data)
    assert.equal(sim.build.parts.size, n)
  })
  test(`${world}: steering wheels are clear of every other piece`, () => {
    for (const kit of [startersOf(islandOf(world)).car, startersOf(islandOf(world)).flyer]) {
      const sim = new Sim(RAPIER, new Terrain(world)),
        { seat } = kit(sim, 0, 0)
      run(sim, 0.05)
      const p = seat.links[0],
        tilt = (STEERING.tilt * Math.PI) / 180
      for (let a = 0; a < 6.28; a += 0.3)
        for (const r of [0.1, STEERING.r + 0.02]) {
          const x = Math.cos(a) * r,
            z = Math.sin(a) * r,
            at = new Vector3(x, STEERING.y - z * Math.sin(tilt), STEERING.z + z * Math.cos(tilt))
              .applyQuaternion(p.quat)
              .add(sim.build.worldPose(p).pos),
            hits: string[] = []
          sim.physics.intersectionsWithPoint(at, o => {
            const l = sim.build.byCollider.get(o.handle)
            if (l && l.part !== seat) hits.push(l.part.def.id)
            return true
          })
          assert.deepEqual(hits, [])
        }
    }
  })
}
for (const world of ['island', 'desert'] as const)
  test(`${world}: more vehicles go in clear places, each on a jack of its own, before anything has moved`, () => {
    const sim = new Sim(RAPIER, new Terrain(world)),
      kit = startersOf(islandOf(world)),
      seats = [kit.car(sim, ...CAR_SPOT), kit.flyer(sim, ...FLYER_SPOT)].map(v => v.seat)
    let car,
      flyer,
      sets = 0
    while (sets < 20 && (car = freeSpot(sim, CAR_SPOT, 1.7, 2.7))) {
      seats.push(kit.car(sim, ...car).seat)
      if ((flyer = freeSpot(sim, FLYER_SPOT, 4.5, 2.7))) seats.push(kit.flyer(sim, ...flyer).seat)
      sets++
    }
    assert.ok(sets > 1 && sets < 20, `${sets} more sets, then full`)
    for (const s of seats) assert.equal(sim.build.jacksOf(s.links[0]).length, 1)
  })
