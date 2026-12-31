import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Quaternion, Vector3 } from 'three'
import { boundsOf, def } from '../src/core/catalog.ts'
import { Orientation } from '../src/core/orientation.ts'
import { Sim } from '../src/core/sim.ts'
import { buildRoadster, placer } from '../src/core/starter.ts'
import { PLATE, STUD } from '../src/core/units.ts'
import { run, upright } from './help.ts'

await RAPIER.init()

test('nudging: slides one stud, reconnects, undoes, and refuses what would fall or collide', () => {
  const sim = new Sim(RAPIER),
    put = placer(sim, 6, 6),
    b = sim.build,
    by = new Vector3(0, 0, STUD),
    back = by.clone().negate()
  const base = put('brick-2x4', 'Red', 0, 0, 0),
    top = put('brick-2x2', 'Blue', 0, 3, 0)
  const z = top.links[0].pos.z
  assert.equal(b.move(top, by), '')
  assert.ok(Math.abs(top.links[0].pos.z - z - STUD) < 1e-9)
  assert.equal(top.edges[0].studs, 2)
  assert.ok(top.links[0].group.fixed)
  assert.equal(b.move(top, by), 'Nothing to hold on to there')
  assert.ok(Math.abs(top.links[0].pos.z - z - STUD) < 1e-9, 'a refused nudge changes nothing')
  assert.ok(b.undo())
  assert.ok(Math.abs(top.links[0].pos.z - z) < 1e-9)
  assert.equal(top.edges[0].studs, 4)
  assert.ok(b.redo())
  assert.equal(top.edges[0].studs, 2)
  assert.equal(b.move(base, back), 'Something attached to it would fall off')
  assert.equal(b.move(base, by), '')
  assert.equal(top.edges.length, 1)
  assert.equal(base.ground, 8)
  put('brick-2x2', 'Red', 0, 0, 4)
  sim.step() // overlap checks see a new piece from the next step
  assert.equal(b.move(base, by), '')
  assert.equal(b.move(base, by), 'Something is in the way')
  assert.equal(b.move(top, by), '')
  sim.step()
  assert.equal(b.parts.size, 3)
})

test('nudging: an axle takes its wheels along, on the jack and after the drop', () => {
  const sim = new Sim(RAPIER),
    b = sim.build
  buildRoadster(sim, 0, 2)
  const axle = [...b.parts.values()].find(p => p.def.axle)!,
    wheel = axle.edges.find(e => e.kind === 'pin')!
  const w = wheel.a.part === axle ? wheel.b : wheel.a,
    gap = w.pos.clone().sub(axle.links[0].pos),
    n = b.parts.size
  const by = new Vector3(0, 0, axle.links[0].pos.z < 0 ? STUD : -STUD)
  const why = [by, by.clone().negate()].map(v => b.move(w.part, v))
  assert.ok(why.includes(''), why.join())
  assert.ok(w.pos.clone().sub(axle.links[0].pos).distanceTo(gap) < 1e-9)
  assert.equal(axle.edges.filter(e => e.kind === 'pin').length, 2)
  b.release(axle.links[0])
  run(sim, 2)
  const lamp = [...b.parts.values()].find(p => p.def.id === 'brick-1x1')!
  assert.ok(!lamp.links[0].group.fixed)
  const r = [new Vector3(0, 0, STUD), new Vector3(0, 0, -STUD), new Vector3(STUD, 0, 0), new Vector3(-STUD, 0, 0)].map(
    v => b.move(lamp, v),
  )
  assert.ok(r.every(s => typeof s === 'string'))
  run(sim, 1)
  assert.equal(b.parts.size, n - 1)
  assert.ok(upright(axle) > 0.95)
  assert.equal(sim.vehicles.machines.length, 1)
})

test('centering: keeps the held turn, sits in the middle of the face, and finds studs when the middle has none', () => {
  const sim = new Sim(RAPIER),
    put = placer(sim, 6, 6),
    o = new Orientation(),
    sn = sim.snapper
  const a = put('brick-2x4', 'Red', 0, 0, 0).links[0]
  sim.step()
  const point = (x: number, y: number, z: number, n: Vector3) => ({
    point: a.pos.clone().add(new Vector3(x * STUD, y * PLATE, z * STUD)),
    normal: n,
    distance: 1,
    link: a,
    ground: false,
  })
  const top = new Vector3(0, 1, 0),
    side = new Vector3(0, 0, 1)
  const off = (s: { pose: { pos: Vector3 } } | null) => {
    const v = s!.pose.pos.clone().sub(a.pos)
    return [v.x / STUD, v.y / PLATE, v.z / STUD].map(n => Math.round(n * 100) / 100 + 0)
  }
  const same = (s: { pose: { quat: Quaternion } }) =>
    assert.ok(Math.abs(s.pose.quat.dot(o.quaternion())) > 0.9999, 'not turned')
  let s = sn.center(def('brick-2x4'), o, point(1.6, 3, 0.7, top), null)!
  assert.deepEqual(off(s), [0, 3, 0])
  assert.equal(s.studs, 8)
  same(s)
  o.turn(2)
  s = sn.center(def('brick-2x4'), o, point(1.6, 3, 0.7, top), null)! // across it
  assert.deepEqual(off(s), [0, 3, 0])
  assert.equal(s.studs, 4)
  assert.ok(s.valid)
  same(s)
  s = sn.center(def('brick-2x4'), o, point(1.6, 1, 1, side), null)!
  assert.deepEqual(off(s), [0, 0, 3])
  assert.ok(s.valid)
  same(s)
  s = sn.center(def('brick-1x1'), o, point(0.2, 3, -0.2, top), null)! // no stud in the middle: the closest one, on the side clicked
  assert.deepEqual(off(s), [0.5, 3, -0.5])
  assert.equal(s.studs, 1)
  o.reset()
  o.stand(new Vector3(0, 0, -1), new Vector3(1, 0, 0), true)
  s = sn.center(def('brick-2x4'), o, point(1.6, 3, 0.7, top), null)!
  const box = boundsOf(def('brick-2x4'), s.pose.quat),
    mid = box.min.clone().add(box.max).multiplyScalar(0.5).add(s.pose.pos).sub(a.pos)
  assert.ok(Math.abs(mid.x) < 1e-6 && Math.abs(mid.z) < 1e-6, 'standing in the middle')
  assert.ok(Math.abs(box.min.y + s.pose.pos.y - a.pos.y - 3 * PLATE) < 1e-6)
  assert.ok(s.valid)
  same(s)
})

test('nudging: a refused nudge leaves a bush alone, one that works joins it', () => {
  const sim = new Sim(RAPIER),
    b = sim.build,
    t = sim.terrain,
    flat = new Quaternion(),
    up = new Vector3(0, PLATE, 0)
  let tried = 0
  for (const n of t.bushes.keys()) {
    const plan = t.plan(n)!
    t.ensure(plan.pos.x, plan.pos.z, 8)
    sim.step()
    const top = plan.pieces.reduce((a, c) => (c.pos.y > a.pos.y ? c : a)),
      half = top.def.endsWith('2x2') ? STUD / 2 : 0,
      at = top.pos
        .clone()
        .applyQuaternion(plan.quat)
        .add(plan.pos)
        .add(new Vector3(half, def(top.def).h * PLATE, half)),
      by = [new Vector3(STUD, 0, 0), new Vector3(-STUD, 0, 0)].find(
        v => !b.groundStuds(def('plate-1x1'), { pos: at.clone().sub(v), quat: flat }),
      )
    if (!by || !b.groundStuds(def('plate-1x1'), { pos: at, quat: flat })) continue
    // It rests beside the bush with a brick on it that only it holds up.
    const from = at.clone().sub(by),
      p = b.place('plate-1x1', 0, { pos: from, quat: flat }, null, 'ground')!,
      on = b.place('brick-1x1', 0, { pos: from.clone().add(up), quat: flat }, null)!
    sim.step()
    assert.equal(b.move(p, by), 'Something attached to it would fall off')
    assert.ok(!t.opened.has(n), 'still whole')
    b.remove(on)
    sim.step()
    assert.equal(b.move(p, by), '')
    assert.ok(t.opened.has(n))
    assert.ok(
      p.edges.some(e => e.kind === 'stud' && (e.a.part.of === n || e.b.part.of === n)),
      'it stands on the bush',
    )
    tried++
    break
  }
  assert.equal(tried, 1)
})
