import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import type { Part } from '../src/core/build.ts'
import { def } from '../src/core/catalog.ts'
import { Orientation } from '../src/core/orientation.ts'
import { Sim } from '../src/core/sim.ts'
import { PLATE, STUD } from '../src/core/units.ts'
import { DOWN, run } from './help.ts'

await RAPIER.init()
const X = 14 * STUD + STUD / 2,
  Z = 10 * STUD
/** Points straight down at a spot and clicks, as a player would. */
function click(sim: Sim, id: string, o: Orientation, x: number, z: number, from = 12) {
  const eye = new Vector3(x, sim.terrain.heightAt(x, z) + from, z),
    s = sim.snapper.solve(def(id), o, sim.snapper.aim(eye, DOWN, 30), eye, DOWN, 30)!
  assert.ok(s?.valid && s.studs > 0, `${id}: ${s?.reason}`)
  const p = sim.build.place(id, 0, s.pose, s.group, s.clip)!
  sim.step()
  return p
}
const top = (p: Part) => {
  const c = def(p.def.id).connectors.filter(c => c.type === 'stud'),
    v = new Vector3()
  for (const s of c) v.add(s.pos)
  return v.divideScalar(c.length).applyQuaternion(p.links[0].quat).add(p.links[0].pos)
}
/** Walks at each point in turn and says how high the figure ends up. */
function walk(sim: Sim, start: Vector3, path: Vector3[], seconds: number) {
  const c = sim.character
  c.teleport(start)
  run(sim, 0.3)
  for (const to of path)
    run(sim, seconds, () => {
      const dx = to.x - c.pos.x,
        dz = to.z - c.pos.z,
        l = Math.hypot(dx, dz)
      sim.input.x = l > 0.12 ? dx / l : 0
      sim.input.z = l > 0.12 ? dz / l : 0
    })
  sim.input.x = sim.input.z = 0
  return c.pos
}
for (const id of ['stairs-4x2', 'stairs-4x4', 'stairs-7x4', 'stairs-rail-4x4'])
  test(`${id}: flights click end to end into even steps you can walk up`, () => {
    const sim = new Sim(RAPIER),
      o = new Orientation(),
      steps = def(id).p!.steps
    o.reset()
    let p = click(sim, id, o, X, Z)
    const ground = p.links[0].pos.y,
      first = p
    for (let i = 0; i < 2; i++) {
      const t = top(p),
        q = click(sim, id, o, t.x, t.z)
      assert.ok(Math.abs(q.links[0].pos.y - p.links[0].pos.y - steps * 2 * PLATE) < 1e-3, 'rises one flight')
      p = q
    }
    const up = new Vector3(0, 0, 1).applyQuaternion(first.links[0].quat),
      along = (q: Part) => q.links[0].pos.clone().sub(first.links[0].pos).dot(up)
    assert.ok(Math.abs(along(p) - steps * 2 * STUD) < 1e-3, 'every tread is one stud deep')
    const t = top(p),
      start = first.links[0].pos.clone().addScaledVector(up, -(steps / 2 + 2.5) * STUD)
    start.y = ground + 0.05
    const end = walk(sim, start, [t], 6)
    assert.ok(
      Math.abs(end.y - ground - steps * 6 * PLATE) < 0.12,
      `walked to ${(end.y - ground).toFixed(2)} of ${(steps * 6 * PLATE).toFixed(2)} m`,
    )
  })
test('a landing turns a staircase through a corner, and you can walk around it', () => {
  const sim = new Sim(RAPIER),
    o = new Orientation()
  o.reset()
  const a = click(sim, 'stairs-4x4', o, X, Z),
    ground = a.links[0].pos.y,
    up = new Vector3(0, 0, 1).applyQuaternion(a.links[0].quat),
    t = top(a)
  const land = click(sim, 'landing-4x4', o, t.x, t.z)
  assert.ok(
    Math.abs(land.links[0].pos.clone().sub(t).dot(up) - 1.5 * STUD) < 1e-3,
    'only its first row is on the ledge',
  )
  assert.ok(land && Math.abs(land.links[0].pos.y - ground - 6 * PLATE) < 1e-3)
  o.turn(1)
  o.turn(1)
  const across = new Vector3(0, 0, 1).applyQuaternion(o.quaternion()),
    mid = land.links[0].pos,
    edge = mid.clone().addScaledVector(across, 1.5 * STUD)
  const b = click(sim, 'stairs-4x4', o, edge.x, edge.z)
  assert.ok(Math.abs(b.links[0].pos.y - mid.y - 2 * PLATE) < 1e-3)
  const start = a.links[0].pos.clone().addScaledVector(up, -4 * STUD)
  start.y = ground + 0.05
  const end = walk(sim, start, [t, mid.clone(), top(b)], 2)
  assert.ok(end.y - ground > 13 * PLATE, `reached ${(end.y - ground).toFixed(2)} m`)
})
for (const [id, by] of [
  ['stairs-spiral', -1],
  ['stairs-spiral-left', 1],
] as const)
  test(`${id}: stacks on its own hub, a turn apart, and can be climbed`, () => {
    const sim = new Sim(RAPIER),
      o = new Orientation()
    o.reset()
    let p = click(sim, id, o, X, Z)
    const hub = p.links[0].pos.clone(),
      all = [p]
    for (let i = 0; i < 9; i++) {
      o.turn(by)
      const q = click(sim, id, o, hub.x, hub.z)
      assert.ok(
        Math.abs(q.links[0].pos.y - p.links[0].pos.y - 4 * PLATE) < 1e-3 &&
          Math.hypot(q.links[0].pos.x - hub.x, q.links[0].pos.z - hub.z) < 1e-3,
      )
      all.push((p = q))
    }
    // A point on one tread, counted up from the bottom one.
    const tread = (n: number) => {
      const a = (by * (n % 2 ? -11.25 : 11.25) * Math.PI) / 180,
        q = all[Math.max(0, Math.floor(n / 2))]
      return new Vector3(Math.sin(a), 0, -Math.cos(a))
        .multiplyScalar(2.6 * STUD)
        .applyQuaternion(q.links[0].quat)
        .add(q.links[0].pos)
    }
    const start = tread(0)
      .sub(hub)
      .applyAxisAngle(new Vector3(0, 1, 0), -by * 0.9)
      .add(hub)
    start.y = hub.y + 0.05
    const end = walk(
      sim,
      start,
      Array.from({ length: 20 }, (_, n) => tread(n)),
      0.4,
    )
    assert.ok(
      Math.abs(end.y - hub.y - 40 * PLATE) < 0.12,
      `climbed ${(end.y - hub.y).toFixed(2)} of ${(40 * PLATE).toFixed(2)} m`,
    )
  })
/** Right clicks a placed stair piece, a little off its middle, however the held piece happens to be turned. */
function carryOn(sim: Sim, id: string, on: Part, dx = 0, dz = 0) {
  const link = on.links[0],
    s = sim.snapper.extend(def(id), {
      point: link.pos.clone().add(new Vector3(dx * STUD, 0.1, dz * STUD)),
      normal: new Vector3(0, 1, 0),
      distance: 1,
      link,
      ground: false,
    })
  assert.ok(s?.valid && s.studs > 0, `${id}: ${s?.reason}`)
  const p = sim.build.place(id, 0, s.pose, s.group, s.clip)!
  sim.step()
  return p
}
for (let turn = 0; turn < 8; turn++)
  test(`right click carries stairs on, facing ${turn * 45} degrees`, () => {
    const sim = new Sim(RAPIER),
      o = new Orientation()
    o.reset()
    o.turn(turn)
    const a = click(sim, 'stairs-4x4', o, X, Z),
      up = new Vector3(0, 0, 1).applyQuaternion(o.quaternion())
    let last = a
    for (const id of ['stairs-4x4', 'stairs-rail-4x4', 'stairs-7x2']) last = carryOn(sim, id, a) // always on the first one
    const t = top(last),
      rise = last.links[0].pos.clone().sub(a.links[0].pos)
    assert.ok(Math.abs(rise.y - 18 * PLATE) < 1e-3)
    const start = a.links[0].pos.clone().addScaledVector(up, -4 * STUD)
    start.y += 0.05
    const end = walk(sim, start, [t], 7)
    assert.ok(
      Math.abs(end.y - a.links[0].pos.y - 30 * PLATE) < 0.12,
      `walked to ${(end.y - a.links[0].pos.y).toFixed(2)} m`,
    )
  })
for (const [size, dx] of [
  ['4x4', 1.7],
  ['4x4', -1.7],
  ['6x6', 2.7],
] as const)
  test(`right click turns a corner from the ${dx > 0 ? 'left' : 'right'} edge of a ${size} landing`, () => {
    const sim = new Sim(RAPIER),
      o = new Orientation()
    o.reset()
    const a = click(sim, 'stairs-4x4', o, X, Z),
      land = carryOn(sim, `landing-${size}`, a),
      b = carryOn(sim, 'stairs-4x4', land, dx),
      c = carryOn(sim, 'stairs-4x4', a)
    assert.ok(
      Math.abs(c.links[0].pos.y - b.links[0].pos.y - 6 * PLATE) < 1e-3,
      'clicking the first flight follows it around the corner',
    )
    assert.equal(Math.sign(c.links[0].pos.x - b.links[0].pos.x), Math.sign(dx))
    const start = a.links[0].pos.clone()
    start.z -= 4 * STUD
    start.y += 0.05
    const mid = land.links[0].pos.clone(),
      end = walk(sim, start, [top(a), mid, top(c)], 3)
    assert.ok(
      Math.abs(end.y - a.links[0].pos.y - 20 * PLATE) < 0.12,
      `reached ${(end.y - a.links[0].pos.y).toFixed(2)} m`,
    )
  })
for (const id of ['stairs-spiral', 'stairs-spiral-left'])
  test(`right click winds ${id} on by one turn each time`, () => {
    const sim = new Sim(RAPIER),
      o = new Orientation()
    o.reset()
    const a = click(sim, id, o, X, Z),
      want = new Orientation()
    for (let i = 1; i < 9; i++) {
      const p = carryOn(sim, id, a)
      want.turn(def(id).p!.hand)
      assert.ok(
        Math.abs(p.links[0].pos.y - a.links[0].pos.y - i * 4 * PLATE) < 1e-3 &&
          Math.abs(p.links[0].quat.dot(want.quaternion())) > 0.9999,
      )
    }
  })
