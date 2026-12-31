import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Quaternion, Vector3 } from 'three'
import { act } from '../src/core/act.ts'
import { q4 } from '../src/core/build.ts'
import { def } from '../src/core/catalog.ts'
import { Sim } from '../src/core/sim.ts'
import { buildRoadster, fitWheels, placer } from '../src/core/starter.ts'
import { PLATE } from '../src/core/units.ts'
import type { Controls } from '../src/core/vehicle.ts'
import { drive, run, upright } from './help.ts'

await RAPIER.init()

test('a car on a jack is still; releasing the jack drops it onto its wheels', () => {
  const sim = new Sim(RAPIER),
    car = buildRoadster(sim, 0, -4)
  const g = car.seat.links[0].group
  assert.equal(sim.build.mechanism(car.seat.links[0]).size, sim.build.parts.size)
  run(sim, 0.5)
  assert.ok(g.fixed)
  assert.ok(sim.build.release(car.seat.links[0]))
  assert.ok(!g.fixed && !sim.build.parts.has(car.jack.id))
  let bounce = 0
  run(sim, 3, () => {
    bounce = Math.max(bounce, Math.abs(g.body.linvel().y))
  })
  console.log(
    `  mass ${g.body.mass().toFixed(0)} kg, fell at ${bounce.toFixed(2)} m/s, settled at ${g.body.linvel().y.toFixed(4)} m/s`,
  )
  assert.ok(bounce > 1.5 && Math.abs(g.body.linvel().y) < 0.02 && upright(car.seat) > 0.995)
  assert.equal(sim.vehicles.machineOf(car.seat)!.wheels.filter(w => w.contact || g.body.isSleeping()).length, 4)
})

for (const [name, o, zeroTo] of [
  ['compact', {}, 9],
  ['racing slicks', { wheel: 'wheel-slick', axle: 'axle' }, 9],
  ['monster', { wheel: 'wheel-monster' }, 9],
] as const)
  test(`driving: ${name}`, () => {
    const sim = new Sim(RAPIER)
    sim.build.rules.breakage = false
    // A long flat strip so the numbers are about the car.
    const pad = sim.physics.createCollider(RAPIER.ColliderDesc.cuboid(300, 1, 300).setTranslation(0, 59, 0))
    const car = buildRoadster(sim, 0, 0, o),
      link = car.seat.links[0]
    sim.build.release(link)
    const body = link.group.body
    body.setTranslation({ x: 0, y: 58.2, z: 200 }, true)
    run(sim, 2)
    const c: Controls = drive(sim, car.seat),
      m = sim.vehicles.machineOf(car.seat)!
    c.throttle = 1
    let t60 = 0
    run(sim, zeroTo, t => {
      if (!t60 && m.speed > 16.7) t60 = t
    })
    const top = m.speed,
      drift = Math.abs(body.translation().x)
    const x0 = body.translation().z
    c.throttle = 0
    c.brake = false
    c.throttle = -1
    let stopT = 0
    run(sim, 6, t => {
      if (!stopT && m.speed < 1) {
        stopT = t
        c.throttle = 0
        c.brake = true
      }
    })
    const stopD = Math.abs(body.translation().z - x0)
    c.brake = false
    c.throttle = 0.6
    c.steer = 1
    let lat = 0,
      tilt = 1
    run(sim, 6, () => {
      lat = Math.max(lat, Math.abs(body.angvel().y * m.speed))
      tilt = Math.min(tilt, upright(car.seat))
    })
    console.log(
      `  ${body.mass().toFixed(0)} kg, 0-60 km/h ${t60.toFixed(2)} s, ${(top * 3.6).toFixed(0)} km/h after ${zeroTo} s, drift ${drift.toFixed(2)} m, stop ${stopT.toFixed(2)} s / ${stopD.toFixed(1)} m, corner ${(lat / 9.81).toFixed(2)} g at ${(m.speed * 3.6).toFixed(0)} km/h, min upright ${tilt.toFixed(2)}`,
    )
    assert.ok((name === 'monster' ? top > 11 : t60 > 1 && t60 < 9) && drift < 1.5 && stopT > 0.8 && stopT < 5)
    assert.ok(body.angvel().y < 0, 'steering right turns right')
    void pad
  })

test('a parked car holds on a slope and a lifted car comes back level with lost parts restored', () => {
  const sim = new Sim(RAPIER),
    car = buildRoadster(sim, 0, -4),
    link = car.seat.links[0]
  sim.build.release(link)
  run(sim, 1)
  const wing = [...sim.build.parts.values()].find(p => p.def.id === 'plate-2x4')!,
    count = sim.build.parts.size
  sim.build.break(wing)
  assert.notEqual(wing.links[0].group, link.group)
  link.group.body.setRotation(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), 0.4), true)
  run(sim, 1)
  assert.ok(sim.build.lift(link, 2))
  assert.equal(sim.build.parts.size, count + 1)
  const seat = [...sim.build.parts.values()].find(p => p.def.seat)!
  assert.equal(sim.build.mechanism(seat.links[0]).size, count + 1)
  assert.ok(seat.links[0].group.fixed)
  sim.build.release(seat.links[0])
  run(sim, 2)
  assert.ok(upright(seat) > 0.99)
})

test('hard crashes knock parts off, gentle bumps do not', () => {
  const crash = (speed: number) => {
    const sim = new Sim(RAPIER)
    sim.physics.createCollider(RAPIER.ColliderDesc.cuboid(300, 1, 300).setTranslation(0, 59, 0))
    sim.physics.createCollider(RAPIER.ColliderDesc.cuboid(20, 10, 1).setTranslation(0, 65, 0))
    const car = buildRoadster(sim, 0, 0),
      body = car.seat.links[0].group.body
    sim.build.release(car.seat.links[0])
    let broken = 0
    sim.build.listeners.push(e => {
      if (e.type === 'break') broken++
    })
    body.setTranslation({ x: 0, y: 58.2, z: 12 }, true)
    run(sim, 1)
    body.setLinvel({ x: 0, y: 0, z: -speed }, true)
    run(sim, 3)
    return broken
  }
  const slow = crash(5),
    fast = crash(28)
  console.log(`  parts lost: ${slow} at 18 km/h, ${fast} at 100 km/h`)
  assert.equal(slow, 0)
  assert.ok(fast > 2)
})

test('a crane that stands on the ground cannot be put on a jack by its arm', () => {
  const sim = new Sim(RAPIER),
    put = placer(sim, 6, -6)
  const foot = put('brick-4x4', 'Yellow', 0, 0, 0),
    t = put('turntable-motor', 'Dark Gray', 0, 3, 0),
    arm = sim.build.place(
      'plate-4x12',
      2,
      { pos: t.links[1].pos.clone().add(new Vector3(0, 2 * PLATE, 0)), quat: new Quaternion() },
      t.links[1].group,
    )!
  run(sim, 0.2)
  assert.ok(foot.links[0].group.fixed && !arm.links[0].group.fixed)
  const before = [...sim.build.parts.keys()],
    who = { id: 0, pos: sim.character.pos, seat: null, here: true }
  sim.character.teleport(sim.build.worldPose(arm.links[0]).pos.add(new Vector3(0, 0, 1.2)))
  assert.match(act(sim, who, { do: 'lift', at: [arm.id, 0], color: 0 }).why, /jack/)
  assert.equal(sim.build.lift(arm.links[0], 0), false)
  assert.deepEqual([...sim.build.parts.keys()], before, 'nothing was taken down and put up again')
  assert.ok(foot.ground && foot.links[0].group.fixed, 'and it stands on the ground as before')
})

test('turntable motor turns a grounded crane', () => {
  const sim = new Sim(RAPIER),
    put = placer(sim, 6, -6)
  put('brick-4x4', 'Yellow', 0, 0, 0)
  const t = put('turntable-motor', 'Dark Gray', 0, 3, 0),
    at = t.links[1].pos
  const arm = sim.build.place(
    'plate-4x12',
    2,
    { pos: at.clone().add(new Vector3(0, 2 * PLATE, 0)), quat: new Quaternion() },
    t.links[1].group,
  )!
  const seat = sim.build.place(
    'seat',
    2,
    { pos: at.clone().add(new Vector3(0, 3 * PLATE, 0)), quat: new Quaternion() },
    t.links[1].group,
  )!
  assert.notEqual(t.links[0].group, t.links[1].group)
  assert.ok(t.links[0].group.fixed && !arm.links[0].group.fixed)
  drive(sim, seat).turn = 1
  run(sim, 1.5)
  const a = q4(arm.links[0].group.body.rotation()),
    angle = 2 * Math.atan2(a.y, a.w)
  console.log(`  turned ${(angle * 57.3).toFixed(0)} degrees`)
  assert.ok(Math.abs(angle) > 1 && upright(arm) > 0.99)
})

test('machines are known before the first physics step', () => {
  const sim = new Sim(RAPIER),
    car = buildRoadster(sim, 0, 0)
  assert.equal(sim.vehicles.machines[0]?.seat, car.seat)
  sim.build.clear()
  assert.equal(sim.vehicles.machines.length, 0)
})

test('channels: boosters fire on their own key, and assignments survive saving, undo and the jack', () => {
  const sim = new Sim(RAPIER),
    put = placer(sim, 6, 6),
    b = sim.build
  put('jack', 'Yellow', 0, 0, 0)
  const deck = put('plate-4x8', 'Red', 0, 9, 0),
    seat = put('seat', 'Red', 0, 10, -1),
    one = put('thruster', 'Red', -3, 10, 0),
    two = put('thruster', 'Red', 3, 10, 0)
  b.setChannel(two, 5)
  const c = drive(sim, seat),
    m = sim.vehicles.machineOf(seat)!
  c.on = 1 << 1
  assert.deepEqual(
    [one, two].map(p => sim.vehicles.firing(m, p)),
    [true, false],
  )
  c.on = 1 << 5
  assert.deepEqual(
    [one, two].map(p => sim.vehicles.firing(m, p)),
    [false, true],
  )
  c.on = 0
  c.boost = true
  assert.deepEqual(
    [one, two].map(p => sim.vehicles.firing(m, p)),
    [true, true],
  )
  c.boost = false
  b.remove(two)
  b.undo()
  assert.equal(b.parts.get(two.id)!.channel, 5)
  b.release(deck.links[0])
  run(sim, 1)
  assert.ok(b.lift(deck.links[0], 2))
  assert.equal(b.parts.get(two.id)!.channel, 5)
  const data = JSON.parse(JSON.stringify(b.save()))
  b.load(data)
  assert.equal(b.parts.get(two.id)!.channel, 5)
})

test('standing on a loose car is quiet: it does not shake, creep or bang', () => {
  for (const [id, up] of [
    ['plate-2x4', 0.14],
    ['brick-1x4', 0.42],
  ] as const) {
    const sim = new Sim(RAPIER),
      car = buildRoadster(sim, 0, 2, { wheel: 'wheel-offroad' }),
      c = sim.character
    sim.build.release(car.seat.links[0])
    run(sim, 2)
    const p = [...sim.build.parts.values()].find(p => p.def.id === id)!
    c.teleport(sim.build.worldPose(p.links[0]).pos.add(new Vector3(0, up + 0.1, 0)))
    run(sim, 1)
    let bangs = 0
    sim.build.listeners.push(e => {
      if (e.type === 'impact') bangs++
    })
    const at = c.pos.clone()
    run(sim, 3)
    assert.equal(bangs, 0, id)
    assert.ok(c.grounded)
    assert.ok(c.pos.distanceTo(at) < 0.08, `${id} moved ${c.pos.distanceTo(at)}`)
  }
})

test('reverse follows how far the stick is pushed', () => {
  const back = (throttle: number) => {
    const sim = new Sim(RAPIER),
      { seat } = buildRoadster(sim, 0, 2)
    sim.build.release(seat.links[0])
    run(sim, 1.5)
    drive(sim, seat).throttle = throttle
    run(sim, 1)
    return -sim.vehicles.machineOf(seat)!.speed
  }
  const [little, full] = [back(-0.3), back(-1)]
  console.log(`  reverse: ${little.toFixed(2)} m/s at 0.3, ${full.toFixed(2)} m/s at 1`)
  assert.ok(full > 1.5 && little > 0.1 && little < full * 0.5)
})
test('a wheel on its own steers the same wherever it was built', () => {
  for (const z of [-12, 0, 12]) {
    const sim = new Sim(RAPIER),
      put = placer(sim, 0, z),
      h = def('jack').h
    put('jack', 'Yellow', 0, 0, 0)
    put('plate-4x4', 'Red', 0, h, 0)
    const seat = put('seat', 'Black', 0, h + 1, 0)
    fitWheels(sim, put('axle-single-steer', 'Red', 0, h - 1, 0), 'wheel-road', 'Red')
    drive(sim, seat).steer = 0.3
    run(sim, 1)
    const m = sim.vehicles.machineOf(seat)!
    assert.equal(m.wheels.length, 1)
    assert.ok(m.steer > 0.1 && Math.abs(m.wheels[0].steer - m.steer) < 1e-6, `at ${z}: ${m.wheels[0].steer}`)
  }
})
