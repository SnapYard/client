// The car that an island starts with: that it drives, and holds together in a knock.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import { islandOf } from '../src/core/island.ts'
import { Sim } from '../src/core/sim.ts'
import { startersOf } from '../src/core/starter.ts'
import { Terrain } from '../src/core/terrain.ts'
import { drive, run, upright } from './help.ts'
import { start, WORLDS } from './starters.ts'

await RAPIER.init()

for (const world of WORLDS) {
  test(`${world}: the car drops off and drives`, () => {
    const { sim, car } = start(world),
      n = sim.build.parts.size
    sim.build.release(car.seat.links[0])
    run(sim, 1.5)
    assert.ok(upright(car.seat) > 0.98, 'stands level')
    const c = drive(sim, car.seat),
      from = new Vector3().copy(car.seat.links[0].group.body.translation() as Vector3)
    c.throttle = 1
    run(sim, 3)
    const p = car.seat.links[0].group.body.translation()
    assert.ok(
      from.z - p.z > 8 && Math.abs(p.x - from.x) < 1,
      `went ${(from.z - p.z).toFixed(1)} m, ${(p.x - from.x).toFixed(2)} aside`,
    )
    assert.ok(upright(car.seat) > 0.95)
    assert.equal(sim.build.parts.size, n - 1, 'only the jack has gone')
  })
  test(`${world}: wheels stay on through a knock`, () => {
    for (const off of [0, 1, 2])
      for (const kmh of [30, 50]) {
        const sim = new Sim(RAPIER, new Terrain(world)),
          car = startersOf(islandOf(world)).car(sim, 0, 8)
        sim.build.release(car.seat.links[0])
        run(sim, 1.2)
        const wall = sim.physics.createRigidBody(
          RAPIER.RigidBodyDesc.fixed().setTranslation(off, sim.terrain.heightAt(0, -4) + 1, -4),
        )
        sim.physics.createCollider(RAPIER.ColliderDesc.cuboid(off === 2 ? 1.2 : 0.4, 1, 0.5), wall)
        drive(sim, car.seat)
        for (const g of sim.vehicles.machineOf(car.seat)!.groups) g.body.setLinvel({ x: 0, y: 0, z: -kmh / 3.6 }, true)
        run(sim, 2.5)
        const all = sim.build.mechanism(car.seat.links[0])
        assert.equal(
          car.wheels.filter(w => w.mounted && all.has(w.links[0])).length,
          4,
          `at ${kmh} km/h, ${off} m off center`,
        )
      }
  })
}
