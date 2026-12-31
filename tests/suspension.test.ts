import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Quaternion, Vector3 } from 'three'
import { v3 } from '../src/core/build.ts'
import { islandOf } from '../src/core/island.ts'
import { Sim } from '../src/core/sim.ts'
import { buildRoadster, CAR_SPOT, startersOf } from '../src/core/starter.ts'
import { Terrain } from '../src/core/terrain.ts'
import { PLATE } from '../src/core/units.ts'
import type { Machine } from '../src/core/vehicle.ts'
import { drive, run, upright } from './help.ts'

await RAPIER.init()

function start(world: 'island' | 'desert') {
  const sim = new Sim(RAPIER, new Terrain(world)),
    { seat } = startersOf(islandOf(world)).car(sim, ...CAR_SPOT),
    frame = seat.links[0]
  sim.build.release(frame)
  const controls = drive(sim, seat)
  return { sim, seat, controls, body: frame.group.body, m: sim.vehicles.machineOf(seat)! }
}

// Enter each bend with the tread already rolling at road speed.
function roll(m: Machine, speed: number) {
  for (const w of m.wheels) w.omega = speed / w.part.def.wheel!.radius
}

test('only wheels on the same suspension axle share a bar, even after taking a wheel off and putting it back', () => {
  const sim = new Sim(RAPIER)
  const { seat } = buildRoadster(sim, 0, 0, { wheel: 'wheel-slick' })
  const wheels = () => sim.vehicles.machineOf(seat)!.wheels
  const pairs = () => wheels().filter(w => w.opposite)
  const steering = pairs().find(w => w.steered)!
  assert.equal(pairs().length, 2)
  assert.equal(steering.axle, steering.opposite!.axle)
  assert.notEqual(steering.part, steering.opposite!.part)
  sim.build.remove(steering.opposite!.part)
  assert.equal(wheels().length, 3)
  assert.equal(pairs().length, 1)
  assert.ok(!pairs()[0].steered)
  assert.ok(sim.build.undo())
  assert.equal(pairs().length, 2)
  assert.ok(pairs().every(w => w.opposite!.axle === w.axle && wheels().includes(w.opposite!)))
})

for (const [world, bend, speed, steer] of [
  ['island', 682, 18, 1],
  ['desert', 328, 22, -1],
] as const) {
  test(`${world}: the starter holds a fast bend at full lock`, () => {
    const { sim, seat, controls, body, m } = start(world)
    const p = sim.terrain.road[bend],
      q = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.atan2(-p.tx, -p.tz))
    sim.terrain.ensure(p.x, p.z, 40)
    body.setRotation(q, true)
    body.setTranslation(new Vector3(p.x, p.y + 1.22, p.z).sub(v3(body.localCom()).applyQuaternion(q)), true)
    run(sim, 1.5)
    body.setLinvel({ x: p.tx * speed, y: 0, z: p.tz * speed }, true)
    roll(m, speed)
    controls.throttle = 1
    let least = 1,
      lifted = 0,
      grip = 0
    run(sim, 3, t => {
      controls.steer = t < 10 / 120 ? 0 : steer
      least = Math.min(least, upright(seat))
      if (m.wheels.some(w => !w.contact)) lifted++
      if (m.wheels.every(w => w.load > 10)) grip++
    })
    assert.ok(least > 0.95, `minimum upright ${least.toFixed(3)}`)
    assert.ok(lifted < 12, `a tire lifted for ${lifted} ticks`)
    assert.ok(grip > 240, 'the inside tires still take weight')
    assert.ok(
      m.speed > speed * 0.8 && body.angvel().y * steer < -0.15,
      `speed ${m.speed.toFixed(1)}, yaw ${body.angvel().y.toFixed(2)}`,
    )
    assert.equal(sim.vehicles.machineOf(seat)!.wheels.length, 4)
  })

  test(`${world}: each shock follows staggered bumps and lets go over a drop`, () => {
    const { sim, seat, body, controls, m } = start(world)
    // A test track above the island. Each bump is one plate high and reaches only one side.
    const slab = (x: number, top: number, z: number, halfWidth: number, halfLength: number) =>
      sim.physics.createCollider(RAPIER.ColliderDesc.cuboid(halfWidth, 1, halfLength).setTranslation(x, top - 1, z))
    slab(0, 150, 40, 25, 40)
    for (let i = 0; i < 8; i++) slab(i % 2 ? -2 : 2, 150 + PLATE, 63 - 5 * i, 2, 0.7)
    body.setTranslation(new Vector3(0, 151.2, 75).sub(v3(body.localCom())), true)
    run(sim, 1.5)
    body.setLinvel({ x: 0, y: 0, z: -23 }, true)
    roll(m, 23)
    controls.throttle = 1
    let lifted = 0,
      difference = 0,
      least = 1
    run(sim, 2.5, () => {
      if (m.wheels.some(w => !w.contact)) lifted++
      least = Math.min(least, upright(seat))
      for (const w of m.wheels) if (w.opposite) difference = Math.max(difference, Math.abs(w.lift - w.opposite.lift))
    })
    assert.ok(difference > 0.1, `wheel travel differs by ${difference.toFixed(2)} m`)
    assert.ok(lifted < 18 && least > 0.97, `lost contact for ${lifted} ticks, minimum upright ${least.toFixed(2)}`)
    run(sim, 1.5)
    assert.ok(body.worldCom().y < 149 && body.linvel().y < -4, 'falls under gravity')
    assert.ok(
      m.wheels.every(w => !w.contact && w.load === 0 && w.lift < -0.15),
      'all shocks extend in the air',
    )
  })
}
