// The flyer that an island starts with: taking off, landing, staying level, and what it withstands.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Quaternion, Vector3 } from 'three'
import { islandOf } from '../src/core/island.ts'
import { Sim } from '../src/core/sim.ts'
import { FLYER_SPOT, startersOf } from '../src/core/starter.ts'
import { Terrain } from '../src/core/terrain.ts'
import { drive, run, upright } from './help.ts'
import { aloft, start, WORLDS } from './starters.ts'

await RAPIER.init()

for (const world of WORLDS) {
  test(`${world}: the landing command brakes a short climb and cushions touchdown`, () => {
    const { sim, flyer } = start(world),
      seat = flyer.seat
    sim.build.release(seat.links[0])
    run(sim, 1.3)
    drive(sim, seat)
    const m = sim.vehicles.machineOf(seat)!,
      body = seat.links[0].group.body,
      base = body.translation().y
    const height = () => body.translation().y - base
    sim.vehicles.press(m, 2)
    for (let i = 0; i < 600 && height() < 4; i++) sim.step()
    const from = height()
    assert.ok(from >= 4 && body.linvel().y > 3, 'still climbing when the pilot taps Land')
    sim.vehicles.press(m, 2)
    let peak = from,
      speed = 0
    run(sim, 7, () => {
      peak = Math.max(peak, height())
      if (height() > 0.1) speed = body.linvel().y
    })
    assert.ok(peak - from < 2, `coasted ${(peak - from).toFixed(2)} m`)
    assert.ok(speed < -0.7 && speed > -2, `touchdown at ${speed.toFixed(2)} m/s`)
    assert.ok(Math.abs(height()) < 0.1 && upright(seat) > 0.99, 'on the ground and level')
    assert.ok(Math.abs(body.linvel().y) < 0.2, 'settled in under seven seconds')
  })
  test(`${world}: the flyer takes off on one channel, steers on two more and lands softly on another`, () => {
    const { sim, flyer } = start(world),
      n = sim.build.parts.size
    sim.build.release(flyer.seat.links[0])
    run(sim, 2)
    const engines = sim.vehicles.machineOf(flyer.seat)!.balloons
    assert.equal(engines.filter(p => p.def.id === 'antigravity').length, 2)
    assert.equal(engines.filter(p => p.def.id === 'antigravity-small').length, 4)
    assert.ok(
      engines.every(p => p.def.gravity),
      'no balloon over the wings',
    )
    assert.ok(upright(flyer.seat) > 0.98, `stands level ${upright(flyer.seat)}`)
    const c = drive(sim, flyer.seat),
      v = sim.vehicles,
      m = () => v.machineOf(flyer.seat)!,
      body = () => flyer.seat.links[0].group.body,
      y = () => body().translation().y,
      low = y()
    const small = v.balance(m())
    assert.ok(
      small.lift > small.weight * 0.75 && small.lift < small.weight * 0.97,
      `landing cores hold ${(small.lift / small.weight).toFixed(2)}`,
    )
    assert.deepEqual(
      [1, 5, 6].map(k => v.effect(m(), k).turn),
      [0, 1, -1],
    )
    run(sim, 1)
    assert.ok(y() < low + 0.3, 'stays down until told')
    v.press(m(), 4)
    run(sim, 1.5)
    v.press(m(), 4)
    run(sim, 4)
    assert.ok(y() < low + 0.3, 'the landing cores alone never lift it')
    const r = v.press(m(), 2)!
    assert.ok(r.up && r.lift > r.weight * 1.3)
    run(sim, 5)
    assert.ok(
      y() > low + 9 && upright(flyer.seat) > 0.95,
      `up ${(y() - low).toFixed(1)}, level ${upright(flyer.seat).toFixed(2)}`,
    )
    const nose = () => new Vector3(0, 0, -1).applyQuaternion(new Quaternion().copy(body().rotation() as Quaternion)),
      spin: number[] = []
    for (const [k, way] of [
      [5, 1],
      [6, -1],
    ]) {
      const from = nose()
      c.on = 1 << k
      run(sim, 1.5)
      c.on = 0
      const turned = Math.atan2(from.z * nose().x - from.x * nose().z, from.dot(nose()))
      spin.push(turned)
      assert.ok(turned * way > 0.6 && turned * way < 3, `channel ${k} turned ${turned.toFixed(2)}`)
      assert.ok(upright(flyer.seat) > 0.95)
      run(sim, 1.5)
    }
    let least = 1
    const from = nose()
    c.on = 1 << 1
    run(sim, 2, () => {
      least = Math.min(least, upright(flyer.seat))
    })
    c.on = 0
    const f = body().linvel(),
      quick = Math.hypot(f.x, f.z),
      straight = nose().setY(0).normalize().dot(from.setY(0).normalize())
    assert.ok(quick > 9, `boosts to ${quick.toFixed(1)}`)
    assert.ok(least > 0.7 && straight > 0.97, `tips ${least.toFixed(2)}, holds its line ${straight.toFixed(2)}`)
    c.throttle = -1
    run(sim, 3)
    c.throttle = 0
    const top = y()
    let highest = top,
      fastest = 0
    v.press(m(), 2)
    run(sim, 100, () => {
      fastest = Math.min(fastest, body().linvel().y)
      highest = Math.max(highest, y())
    })
    assert.ok(highest < top + 9, `coasts up ${(highest - top).toFixed(1)}`)
    assert.ok(fastest > -3.5 && fastest < -0.8, `comes down at ${fastest.toFixed(1)}`)
    assert.ok(
      Math.abs(body().linvel().y) < 0.3 && upright(flyer.seat) > 0.8,
      `lands upright ${upright(flyer.seat).toFixed(2)}`,
    )
    assert.equal(sim.build.parts.size, n - 1, 'nothing broke off')
    console.log(
      `  ${world}: small hold ${(small.lift / small.weight).toFixed(2)}, all ${(r.lift / r.weight).toFixed(2)}, turns ${spin.map(s => s.toFixed(2))}, ${quick.toFixed(0)} m/s, steady ${least.toFixed(2)}, peak descent ${(-fastest).toFixed(1)} m/s`,
    )
  })
  test(`${world}: a flyer that has fallen asleep at the top of its climb sinks when its pilot brakes`, () => {
    const { sim, c, m, body } = aloft(world)
    run(sim, 60)
    const top = body().translation().y
    assert.ok(body().isSleeping() && top > 80, `hangs still at ${top.toFixed(1)}`)
    c.brake = true
    run(sim, 3)
    assert.ok(body().linvel().y < -3 && top - body().translation().y > 6, `${body().linvel().y.toFixed(1)} m/s`)
    c.brake = false
    run(sim, 3)
    assert.ok(body().linvel().y > 0.5, 'let go, it climbs again')
    // Down to the ground on the brake: it comes to rest there, and sleeps as soon as the brake is let go.
    c.brake = true
    run(sim, 40)
    sim.vehicles.press(m(), 2)
    run(sim, 6)
    const v = body().linvel()
    assert.ok(Math.hypot(v.x, v.y, v.z) < 0.05 && top - body().translation().y > 60, 'at rest with the brake held')
    run(sim, 1, () => assert.ok(sim.homeward.down(m()), 'which counts as down at every moment'))
    c.brake = false
    run(sim, 5)
    assert.ok(body().isSleeping(), 'and asleep without it')
    c.brake = true
    run(sim, 1)
    assert.ok(body().isSleeping(), 'which the brake does not end, as nothing hangs there')
  })
  test(`${world}: sustained full thrust keeps the nose level`, () => {
    const { sim, flyer, c, m } = aloft(world)
    c.throttle = 1
    let least = 1
    const watch = () => {
      least = Math.min(least, upright(flyer.seat))
    }
    run(sim, 5, watch)
    const cruise = m().speed
    assert.ok(cruise > 12, `cruising at ${cruise.toFixed(1)} m/s`)
    if (world === 'island') c.on = 1 << 3 // add the tail rocket to the propeller
    run(sim, 6, watch)
    assert.ok(least > 0.95, `minimum upright ${least.toFixed(3)}`)
    assert.ok(m().speed > 18, `still flying forwards at ${m().speed.toFixed(1)} m/s`)
    if (world === 'island') assert.ok(m().speed > cruise * 1.25, 'the rocket adds thrust')
  })
  test(`${world}: losing a lift core tips it toward the empty side`, () => {
    const { sim, flyer, body } = aloft(world),
      level = upright(flyer.seat)
    assert.ok(level > 0.99, `hangs level ${level}`)
    sim.build.remove(flyer.pods[0])
    run(sim, 6)
    const right = new Vector3(1, 0, 0).applyQuaternion(new Quaternion().copy(body().rotation() as Quaternion)),
      lean = (Math.asin(right.y) * 180) / Math.PI
    assert.ok(lean > 10 && lean < 60, `leans ${lean.toFixed(0)} degrees`)
  })
}
test('runners stay on over open sand, off the edge of the yard and through a hard landing', () => {
  const gone: string[] = []
  let least = 99
  for (const [x, z] of [
    [9.8, -1],
    [30, 75],
    [75, 60],
    [-20, 90],
    [106, -42],
    [40, 95],
  ])
    for (const folded of [false, true]) {
      // The island by itself: a folded flyer rammed into a dune is on a knife edge, and anything else in the world shifts where it lands.
      const sim = new Sim(RAPIER, new Terrain('desert', [])),
        b = sim.build,
        { seat } = startersOf(islandOf('desert')).flyer(sim, ...FLYER_SPOT)
      b.release(seat.links[0])
      run(sim, 1)
      // Set it down on the highest ground beneath it.
      const g = seat.links[0].group.body,
        t = g.translation()
      let up = -99
      for (let a = -5; a <= 5; a++) for (let c = -3; c <= 3; c++) up = Math.max(up, sim.terrain.heightAt(x + a, z + c))
      if (x !== 9.8) {
        sim.terrain.ensure(x, z, 26)
        g.setTranslation({ x: t.x + x - 9.8, y: t.y + up - 2.52 + 0.1, z: t.z + z + 1 }, true)
      }
      const c = drive(sim, seat)
      if (folded) sim.vehicles.press(sim.vehicles.machineOf(seat)!, 4)
      run(sim, 2)
      const from = b.worldPose(seat.links[0]).pos.clone(),
        far = () => b.worldPose(seat.links[0]).pos.distanceTo(from)
      b.listeners.push(e => {
        if (e.type === 'break') gone.push(`${e.part.def.id} after ${far().toFixed(0)} m from ${x},${z}`)
      })
      c.on = 1 << 1
      run(sim, 1.4)
      c.on = 0
      run(sim, 1)
      least = Math.min(least, far())
    }
  assert.ok(least > 5, `each run went somewhere: ${least.toFixed(0)} m`)
  for (const high of [3, 6]) {
    const sim = new Sim(RAPIER, new Terrain('desert')),
      b = sim.build,
      { seat } = startersOf(islandOf('desert')).flyer(sim, ...FLYER_SPOT)
    b.release(seat.links[0])
    run(sim, 1)
    b.listeners.push(e => {
      if (e.type === 'break') gone.push(`${e.part.def.id} dropped ${high} m`)
    })
    drive(sim, seat)
    sim.vehicles.press(sim.vehicles.machineOf(seat)!, 4)
    run(sim, 1)
    const g = seat.links[0].group.body,
      t = g.translation()
    g.setTranslation({ x: t.x, y: t.y + high, z: t.z }, true)
    run(sim, 3)
  }
  console.log('  lost:', gone.join(', ') || 'nothing')
  assert.deepEqual(
    gone.filter(g => /skid|plate/.test(g)),
    [],
  )
})
