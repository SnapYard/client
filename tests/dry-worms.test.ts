// The worms that take you over the sand: riding to the landing, resting there and going home.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import { Sim } from '../src/core/sim.ts'
import { HALF, Terrain } from '../src/core/terrain.ts'
import { GIRTH } from '../src/core/worm-body.ts'
import { Worm } from '../src/core/worms.ts'
import { run } from './help.ts'
import { dry, mark, random, shelf } from './sands.ts'

await RAPIER.init()

test('a worm with nobody on it never leaves the island', () => {
  const list = [
    [-60, 118, -Math.PI / 2, 4],
    [180, 60, Math.PI, 12],
    [170, -120, 0.2, 21],
  ].map(([x, z, yaw, wait]) => new Worm(dry, x, z, yaw, wait, random))
  let far = 0,
    out = 0,
    seen = 0
  for (let i = 0; i < 120 * 600; i++)
    for (const w of list) {
      w.step(1 / 120, { x: 230, z: -40, up: i % 9000 < 3000 }, list)
      far = Math.max(far, Math.abs(w.head.x), Math.abs(w.head.z))
      if (w.out >= 0) {
        out++
        seen = Math.max(seen, Math.abs(w.head.x), Math.abs(w.head.z))
      }
      assert.equal(w.berth, null)
    }
  // Deep under, the turn it makes at the edge may swing a little past it, as on any dry island.
  assert.ok(seen < HALF && far < HALF + 30 && out > 1000, `up at ${seen.toFixed(0)} m, under at ${far.toFixed(0)} m`)
})

/** Drops the figure on a worm that is up, and takes the ropes. */
function aboard() {
  const sim = new Sim(RAPIER, new Terrain('desert', [shelf])),
    w = sim.worms.list[1],
    c = sim.character,
    p = new Vector3()
  for (let n = 0; n < 90000 && w.out < 30; n++) sim.worms.step(1 / 120, [], c)
  w.at(w.s - 8, p)
  c.teleport(p.setY(p.y + GIRTH + 3))
  for (let i = 0; i < 120 && !c.perch; i++) {
    w.at(w.s - 8, p)
    c.pos.x = p.x
    c.pos.z = p.z
    c.vel.x = c.vel.z = 0
    sim.step()
  }
  assert.ok(sim.worms.mount(c))
  return { sim, w, c }
}
/** Hauls toward a place until it is this near. Says whether it got there with the rider still on. */
function haul(sim: Sim, w: Worm, to: { x: number; z: number }, near: number) {
  const gap = () => Math.hypot(w.head.x - to.x, w.head.z - to.z)
  for (let i = 0; i < 120 * 90 && gap() > near && sim.character.perch; i++) {
    const want = Math.atan2(w.head.x - to.x, w.head.z - to.z),
      off = Math.atan2(Math.sin(want - w.yaw), Math.cos(want - w.yaw))
    sim.input.steer = Math.max(-1, Math.min(1, -off * 3))
    sim.step()
  }
  sim.input.steer = 0
  return !!sim.character.perch && gap() <= near
}
test('a worm can be ridden to the landing, waits there, sets off when asked and goes home when left', () => {
  const { sim, w, c } = aboard(),
    t = sim.terrain,
    [l] = t.landings
  assert.ok(haul(sim, w, l.mark, 40), `got to ${w.head.x.toFixed(0)}, ${w.head.z.toFixed(0)}`)
  assert.ok(w.head.x > HALF + 100, 'over the open sand')
  // Off onto the shelf.
  const stand = new Vector3(l.x + 4, l.y + 0.1, l.z)
  c.hop(0, 0, 0)
  t.ensure(stand.x, stand.z, 26)
  c.teleport(stand)
  sim.step()
  assert.equal(w.out, -1, 'goes under')
  run(sim, 60)
  assert.deepEqual([w.speed, w.out > 0], [0, true])
  assert.ok(Math.hypot(w.head.x - l.mark.x, w.head.z - l.mark.z) < 0.5, 'its head is at the mark')
  assert.ok(Math.abs(Math.sin(w.yaw)) < 0.03, 'along the lane')
  assert.ok(Math.abs(c.pos.y - l.y) < 0.2 && c.grounded, 'and nobody on the shelf is thrown')
  const lie = w.head.clone(),
    s = w.s
  run(sim, 5)
  assert.ok(w.s === s && w.head.equals(lie), 'it lies still')

  // A run and a jump from the shelf lands on its back. It stays while you only stand there.
  sim.input.x = l.out
  sim.input.run = true
  for (let i = 0; i < 360 && !c.perch; i++) {
    sim.input.jump = Math.abs(c.pos.x - l.x) < 0.6
    sim.step()
  }
  sim.input.x = 0
  sim.input.jump = sim.input.run = false
  assert.ok(c.perch?.worm === w, 'aboard')
  run(sim, 3)
  assert.ok(c.perch && w.speed === 0 && w.s === s, 'still resting')
  // Off its back while it lies still, you go straight up.
  sim.input.jump = true
  sim.step()
  sim.input.jump = false
  assert.ok(Math.hypot(c.vel.x, c.vel.z) < 0.5, 'nothing carries you along')
  run(sim, 2)
  assert.ok(c.perch, 'and come down on it')

  assert.ok(sim.worms.mount(c))
  run(sim, 6)
  assert.ok(c.perch && w.speed > 12.9 && w.s > s + 40, `sets off: ${w.speed.toFixed(1)} m/s`)

  // Left again, and everybody goes far away.
  c.hop(0, 0, 0)
  c.teleport(stand)
  run(sim, 70)
  assert.equal(w.speed, 0)
  c.teleport(new Vector3(0, t.heightAt(0, 9) + 0.1, 9))
  run(sim, 55)
  assert.equal(w.speed, 0, 'waits a while')
  run(sim, 60)
  assert.equal(w.berth, null)
  assert.ok(Math.abs(w.head.x) < HALF, `home by ${w.head.x.toFixed(0)}`)
})

test('a second worm goes home when the landing is taken, and makes way for one that is ridden in', () => {
  const at = (n: number) => {
    const w = new Worm(dry, mark.x - 60 - 40 * n, mark.z, -Math.PI / 2, 9, random)
    w.watched = true
    return w
  }
  const [a, b] = [at(0), at(1)],
    list = [a, b]
  const go = (seconds: number) => {
    for (let i = 0; i < seconds * 120; i++) for (const w of list) w.step(1 / 120, null, list)
  }
  go(90)
  assert.ok(a.berth && a.speed === 0 && !b.berth)
  assert.ok(Math.abs(b.head.x) < HALF)
  b.head.set(mark.x - 20, b.head.y, mark.z)
  b.rider = 0
  b.roped = true
  a.step(1 / 120, null, list)
  assert.ok(!a.berth && a.homing)
})

test('a guest sees a resting worm rest', () => {
  const sim = new Sim(RAPIER, new Terrain('desert', [shelf])),
    [w] = sim.worms.list,
    { x, y, z } = w.head
  let s = w.s,
    v = 13
  const copy = () =>
    sim.worms.step(1 / 120, [], sim.character, undefined, [], o => o.follow(x, y, z, 0, o === w ? s : o.s, 5, 0))
  for (let i = 0; i < 360; i++) {
    s += v / 120
    copy()
  }
  assert.ok(Math.abs(w.speed - 13) < 0.2)
  v = 0
  for (let i = 0; i < 360; i++) copy()
  assert.ok(w.speed < 0.01 && w.s === s)
})
