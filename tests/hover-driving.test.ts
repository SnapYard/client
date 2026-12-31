// Driving a machine on hover pads: its keys, coasting, braking, turning, and that nothing speeds it up by itself.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { def } from '../src/core/catalog.ts'
import { placer } from '../src/core/starter.ts'
import { GRAVITY, STEP, STUD } from '../src/core/units.ts'
import { run } from './help.ts'
import { dunes, flat, LARGE, middle, ride } from './hovering.ts'
import { barque, carry, lanes, launch, raft } from './skimmers.ts'

test('W drives it with no lift but the pads, and the key sets it down and lifts it', () => {
  const sim = flat(),
    r = ride(raft(sim), sim),
    { vehicles } = sim
  assert.equal(r.machine().balloons.length, 0)
  assert.ok(r.machine().aloft && r.machine().hovering)
  assert.deepEqual(vehicles.flyKeys(r.machine()), { w: [1], a: [5], s: [], d: [6] })
  const z = r.now().z
  r.c.throttle = 1
  run(sim, 1)
  assert.ok(
    vehicles.firing(
      r.machine(),
      r.machine().thrusters.find(p => p.def.id === 'thruster')!,
    ),
  )
  assert.ok(r.now().z < z - 2, 'W goes ahead')
  r.ease()
  r.c.brake = true
  run(sim, 4)
  r.ease()
  assert.equal(vehicles.press(r.machine(), 2), null, 'nothing on 2')
  const off = vehicles.press(r.machine(), 7)!
  assert.ok(!off.up && off.pads && off.lift === 0)
  run(sim, 4)
  assert.ok(Math.max(...r.gaps()) < 0.02 && !r.machine().aloft, 'down')
  const at = r.now()
  r.c.throttle = 1
  run(sim, 1)
  assert.ok(Math.abs(r.now().z - at.z) < 0.02, 'W does nothing on the ground')
  r.ease()
  assert.ok(vehicles.press(r.machine())!.up, 'B works them too when there is no other lift')
  run(sim, 4)
  assert.ok(Math.abs(middle(r.gaps()) - LARGE.ride) < 0.03)
})

test('it coasts, brakes and turns on its thrusters', () => {
  const sim = flat(),
    r = ride(barque(sim), sim, 60, 235)
  r.c.throttle = 1
  while (r.now().speed < 20) sim.step()
  r.ease()
  let from = r.now(),
    t = 0
  while (r.now().speed > 0.3 && t < 40) {
    sim.step()
    t += STEP
  }
  const coast = from.z - r.now().z,
    slow = t
  r.c.throttle = 1
  while (r.now().speed < 20) sim.step()
  r.ease()
  r.c.brake = true
  from = r.now()
  t = 0
  let tilt = 0
  while (r.now().speed > 0.3 && t < 40) {
    sim.step()
    t += STEP
    tilt = Math.max(tilt, r.now().tilt)
  }
  const stop = from.z - r.now().z
  console.log(
    `  from 20 m/s: coasts ${coast.toFixed(0)} m in ${slow.toFixed(1)} s, brakes in ${stop.toFixed(0)} m, leaning ${tilt.toFixed(1)}`,
  )
  assert.ok(coast > 60 && coast < 160 && stop < 45 && stop > 15 && tilt < 5)
  assert.ok(Math.abs(r.now().x - from.x) < 1)

  for (const go of [0, 1]) {
    const [left, right] = [-1, 1].map(way => {
      const s = flat(),
        b = ride(barque(s), s, 90, 160)
      let lean = 0,
        turned = 0,
        was = b.now().yaw
      b.c.throttle = go
      run(s, 2)
      b.c.steer = way
      run(s, 4, () => {
        const n = b.now()
        lean = Math.max(lean, n.tilt)
        turned += ((n.yaw - was + 540) % 360) - 180
        was = n.yaw
        b.c.throttle = go && n.speed < 20 ? 1 : 0
      })
      b.c.steer = 0
      run(s, 2)
      const spin = Math.abs(b.body().angvel().y)
      assert.ok(lean < 25 && spin < 0.15, `leans ${lean.toFixed(0)}, still turning ${spin.toFixed(2)}`)
      return { turned, lean }
    })
    console.log(
      `  turns ${left.turned.toFixed(0)} and ${right.turned.toFixed(0)} in 4 s ${go ? 'at 20 m/s' : 'on the spot'}, leaning ${Math.max(left.lean, right.lean).toFixed(0)}`,
    )
    assert.ok(left.turned > 90 && right.turned < -90)
  }
})

test('left hovering it stays or creeps, and nothing ever speeds it up over the ground', () => {
  // The steepest places of a set of lanes are too short to creep on, so look for long even ones.
  const { terrain } = dunes(),
    speeds: string[] = []
  for (const l of lanes({ terrain }, 60, 300, true).slice(0, 6)) {
    const sim = dunes(),
      { seat, pads } = raft(sim),
      r = launch(sim, seat)
    carry(r, l.x, l.z, l.yaw)
    run(sim, 3)
    const slope = Math.hypot(
      terrain.heightAt(r.now().x + 3, r.now().z) - terrain.heightAt(r.now().x - 3, r.now().z),
      terrain.heightAt(r.now().x, r.now().z + 3) - terrain.heightAt(r.now().x, r.now().z - 3),
    )
    const creep = r.now().speed
    speeds.push(`${((slope / 6) * 100).toFixed(0)}% ${creep.toFixed(2)}`)
    if (slope / 6 < 0.18) assert.ok(creep < 0.1, `creeps at ${creep.toFixed(2)} m/s`)
    // Thrown forward at 18 m/s and left alone: what it has of speed and height above the sea can only go down.
    const v = { x: -Math.sin(l.yaw) * 18, y: 0, z: -Math.cos(l.yaw) * 18 }
    for (const g of r.machine().groups) g.body.setLinvel(v, true)
    const energy = () => r.now().speed ** 2 / 2 + GRAVITY * terrain.heightAt(r.now().x, r.now().z),
      first = energy()
    let most = 0
    run(sim, 8, () => {
      most = Math.max(most, energy() - first)
    })
    assert.ok(most < 6, `gained ${most.toFixed(1)} J/kg`)
    assert.ok(middle(r.gaps(pads)) < 2)
  }
  console.log(`  slope and creep in m/s: ${speeds.join(', ')}`)
})

test('a machine knows how far it reaches behind its seat, whichever way that faces', () => {
  // Studs from the seat to the edge at its back, on a deck 8 across and 16 long.
  for (const [turn, x, z, want] of [
    [0, -1, 4, 4],
    [2, -1, -2, 5],
    [4, -1, -2, 6],
  ]) {
    const sim = flat(),
      put = placer(sim, 0, 0),
      h = def('jack').h
    put('jack', 'Yellow', 0, 0, 0)
    put('plate-8x16', 'Tan', 0, h, 0, 2)
    const seat = put('seat', 'Black', x, h + 1, z, turn)
    assert.ok(Math.abs(sim.vehicles.machineOf(seat)!.behindSeat - want * STUD) < 0.01, `${turn}`)
  }
})
