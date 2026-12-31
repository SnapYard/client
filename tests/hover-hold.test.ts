// How a build on hover pads stops, stands and backs up when nothing on it pushes backwards.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import { run } from './help.ts'
import { barge, carry, FLAT, launch, raft, type Ride } from './skimmers.ts'

await RAPIER.init()
/** Level ground, or ground that falls away evenly toward +z and -x from z = 150. */
function ground(degrees = 0) {
  const terrain = new Terrain(FLAT, []),
    fall = Math.tan((degrees * Math.PI) / 180),
    level = terrain.heightAt(60, 150)
  if (degrees) terrain.heightAt = (x, z) => level + 30 + ((x - 60) * 0.6 - (z - 150) * 0.8) * fall
  const sim = new Sim(RAPIER, terrain)
  sim.worms.list.length = 0
  return sim
}
function up(sim: Sim, build: typeof raft | typeof barge = raft) {
  const r = launch(sim, build(sim).seat)
  carry(r, 60, 150)
  run(sim, 3)
  return r
}
const moved = (r: Ride, seconds: number) => {
  const a = r.now()
  run(r.sim, seconds)
  const b = r.now()
  return Math.hypot(a.x - b.x, a.z - b.z)
}

test('with nothing to push it back, S brakes a hovering build and then backs it up gently', () => {
  for (const build of [raft, barge]) {
    const r = up(ground(), build)
    assert.deepEqual(r.sim.vehicles.flyKeys(r.machine()).s, [])
    r.c.throttle = 1
    run(r.sim, 3)
    const from = r.now()
    r.c.throttle = -1
    let t = 0
    while (r.machine().speed > 0.2 && t < 10) {
      run(r.sim, 0.1)
      t += 0.1
    }
    run(r.sim, 4)
    const back = -r.machine().speed
    console.log(
      `  S from ${from.speed.toFixed(0)} m/s: stands after ${t.toFixed(1)} s, then backs up at ${back.toFixed(1)}`,
    )
    assert.ok(t < 6 && back > 0.8 && back < 3.2, 'gently')
    r.ease()
    run(r.sim, 3)
    assert.ok(r.now().speed < 0.05, 'and stops when it is let go')
    assert.deepEqual(r.lost, [])
  }
})

test('a thruster that does push backwards is what S fires, and the others stay as they are', () => {
  const r = up(ground()),
    m = r.machine()
  m.seat!.keys = { s: [5] }
  r.c.throttle = -1
  run(r.sim, 0.1)
  assert.ok(!m.backs && m.auto === 1 << 5)
})

test('nobody driving, it stays put on slopes up to 15 degrees, lets go for any key, and slides off steeper ones', () => {
  for (const degrees of [5, 10, 15]) {
    const r = up(ground(degrees)),
      crept = moved(r, 10)
    assert.ok(r.machine().occupied && r.machine().hovering)
    r.c.steer = 1
    run(r.sim, 0.02)
    assert.equal(r.machine().spot, null, 'steering lets go')
    r.c.steer = 0
    run(r.sim, 1)
    r.c.throttle = 1
    run(r.sim, 0.5)
    const { speed } = r.now()
    console.log(
      `  ${degrees} degrees: crept ${crept.toFixed(3)} m in 10 s, leaning ${r.now().tilt.toFixed(0)}, W ${speed.toFixed(1)} m/s in half a second`,
    )
    assert.ok(crept < 0.05, `crept ${crept.toFixed(2)} m`)
    assert.ok(speed > 3)
  }
  const steep = moved(up(ground(25)), 5)
  console.log(`  25 degrees: ${steep.toFixed(1)} m in 5 s`)
  assert.ok(steep > 1, 'it is a cushion and not an anchor')
})

test('holding on gives way to a shove, and it stays where that leaves it', () => {
  const r = up(ground()),
    a = r.now()
  for (const { body } of r.machine().groups) body.applyImpulse({ x: body.mass() * 3, y: 0, z: 0 }, true)
  run(r.sim, 4)
  const b = r.now()
  assert.ok(b.x - a.x > 0.5, `went ${(b.x - a.x).toFixed(2)} m`)
  assert.ok(moved(r, 4) < 0.05)
})
