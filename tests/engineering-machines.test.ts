import assert from 'node:assert/strict'
import { test } from 'node:test'
import R from '@dimforge/rapier3d-compat'
import { Quaternion, Vector3 } from 'three'
import { act } from '../src/core/act.ts'
import {
  Ropeway,
  cabinCount,
  lap,
  lineX,
  highLine,
  valley,
  summit,
  returnRadius,
} from '../src/core/engineering/cable.ts'
import { cranes, crate, trip, Freight, consolePoint, shipZ, type Dispatch } from '../src/core/engineering/freight.ts'
import { groundsPlan, testPlan } from '../src/core/engineering/layout.ts'
import { point, sites } from '../src/core/engineering/sites.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import { world } from './worlds.ts'

const island = 'rivet-works'
const site = sites.lift
const eps = 1e-5
const dock = (x: number, y: number, z: number) => new Vector3().copy(point(site, x, y, z))

test('each high ridge grip stays on the haul rope and rounds both wheels without jumping or hitting another cabin', () => {
  const t = new Terrain(island)
  const line = new Ropeway()
  line.step(0)
  const starts = line.cars.map(c => c.center.clone())
  const before = line.cars.map(c => c.center.clone())
  const previous = line.cars.map(c => c.rotation.clone())
  assert.equal(line.cars.length, 6)
  assert.ok(!groundsPlan(t).items.some(f => /^Coach/.test(f.model)))
  const mount = new Vector3()
  for (let n = 0; n <= lap * 30; n++) {
    line.step(n / 30)
    for (const [i, c] of line.cars.entries()) {
      const d = sites.climb.z - c.grip.z
      if (d < valley || d > summit) {
        const end = d < valley ? valley : summit
        assert.ok(Math.abs(c.grip.y - highLine(end)) < eps)
        assert.ok(Math.abs(Math.hypot(c.grip.x - lineX, d - end) - returnRadius) < eps)
      } else assert.ok(Math.abs(Math.abs(c.grip.x - lineX) - returnRadius) < eps)
      assert.ok(mount.set(0, 3.611, 0).applyQuaternion(c.rotation).add(c.center).distanceTo(c.grip) < eps)
      assert.ok(c.center.distanceTo(before[i]) < 0.23)
      assert.ok(c.rotation.angleTo(previous[i]) < 0.03)
      before[i].copy(c.center)
      previous[i].copy(c.rotation)
      assert.ok(c.center.y - 1.515 - t.heightAt(c.center.x, c.center.z) > 6)
      for (let j = 0; j < i; j++) assert.ok(c.center.distanceTo(line.cars[j].center) > 5.4)
    }
  }
  for (let i = 0; i < cabinCount; i++) assert.ok(line.cars[i].center.distanceTo(starts[i]) < eps)
})

const delivery = (f: Freight, crane: number, bay: number): Dispatch => {
  const arm = f.arms[crane]
  return { do: 'dispatch', crane, bay, stop: arm.stop, version: arm.version }
}

test('all twelve crane journeys pick up, carry and release a single box over the matching deck sockets', () => {
  for (const [i, d] of cranes.entries())
    for (let from = 0; from < 3; from++)
      for (let to = 0; to < 3; to++) {
        if (from === to) continue
        const f = new Freight(),
          a = f.arms[i]
        const start = (from + 3) * trip - d.offset
        f.step(start)
        assert.equal(f.send(delivery(f, i, to)), '')
        const last = a.cargo.clone()
        const origin = d.bays[from],
          destination = d.bays[to]
        for (let n = 0; n <= trip * 30; n++) {
          f.step(start + n / 30)
          const pos = a.cargo
          assert.ok(pos.distanceTo(last) < 0.62, 'no teleport')
          last.copy(pos)
          assert.ok(a.reach >= 7 && a.reach <= 15.5)
          assert.ok(Math.hypot(pos.x - site.x, pos.z - site.z) > 10, 'lift and roof crew are clear')
          assert.ok(a.head >= pos.y + crate.height / 2 - eps)
          if (a.moving) {
            assert.equal(a.latch, 1)
            assert.ok(Math.abs(a.head - pos.y - crate.height / 2) < eps)
          }
          if (n / 30 >= 5.6 && n / 30 <= 10.6) assert.ok(pos.y - site.y - crate.height / 2 >= 12.99)
          if (n / 30 < 2.45 || n / 30 > 13.65) {
            const b = n / 30 < 2.45 ? origin : destination
            assert.ok(pos.distanceTo(dock(b.x, b.y + crate.height / 2, b.z)) < eps)
            assert.ok(Math.abs(a.turn - b.turn) < eps)
          }
        }
        assert.equal(a.from, to)
      }
})

test('an order after swing starts queues the next stop. A stale request cannot change it or overwrite a teammate', () => {
  const f = new Freight()
  const west = f.arms[0]
  const first = delivery(f, 0, 2)
  const east = delivery(f, 1, 0)
  assert.equal(f.send(first), '')
  assert.equal(f.send(east), '')
  assert.ok(f.send(first))
  assert.ok(f.send(delivery(f, 0, 0)))
  const late = delivery(f, 0, 1)
  f.step(8)
  assert.ok(f.send(late))
  const pos = west.cargo.clone()
  assert.equal(f.send(delivery(f, 0, 1)), '')
  assert.equal(west.to, 2)
  assert.equal(west.target, 1)
  assert.deepEqual(west.cargo, pos)
  f.step(trip)
  assert.deepEqual([west.from, west.to], [2, 1])
  for (let t = 2; t < 20; t++) {
    f.step(t * trip + 0.6)
    assert.equal(f.send(delivery(f, 0, (west.from + 2) % 3)), '')
  }
  const lateJoin = new Freight()
  lateJoin.receive(f.snapshot())
  assert.ok(f.snapshot().routes.every(r => r.length <= 4))
  for (const t of [19 * trip - 1, 19 * trip + 4, 20 * trip + 6, 5200]) {
    f.step(t)
    lateJoin.step(t)
    for (const [i, a] of f.arms.entries()) assert.deepEqual(a.cargo, lateJoin.arms[i].cargo)
  }
})

test('containers and coaches are solid at their current simulated positions. A walker can cross the gangway', () => {
  const sim = new Sim(R, new Terrain(island)),
    who = sim.character,
    state = sim.engineering!
  const hits = (at: Vector3) => {
    const found: R.Collider[] = []
    sim.physics.intersectionsWithPoint(at, c => {
      found.push(c)
      return true
    })
    return found
  }
  const arm = state.freight.arms[0],
    car = state.ropeway.cars[0]
  const oldBox = arm.cargo.clone(),
    oldCabin = car.center.clone()
  const load = hits(oldBox)[0],
    cabin = hits(oldCabin)[0]
  assert.ok(load && cabin)
  sim.time = 7.5
  sim.step()
  assert.ok(!hits(oldBox).some(c => c.handle === load.handle))
  assert.ok(!hits(oldCabin).some(c => c.handle === cabin.handle))
  assert.ok(hits(arm.cargo).some(c => c.handle === load.handle))
  assert.ok(hits(car.center).some(c => c.handle === cabin.handle))
  assert.ok(new Quaternion().copy(cabin.rotation()).normalize().angleTo(car.rotation) < 0.001)
  const actor = { id: 0, pos: who.pos, seat: null }
  const request = delivery(state.freight, 0, 0)
  assert.ok(act(sim, actor, request).why)
  who.teleport(new Vector3().copy(consolePoint).add(new Vector3(0, 0, 2.3)))
  for (const invalid of [{ bay: 3 }, { bay: -1 }, { bay: 1.2 }, { stop: NaN }, { crane: 4 }, { version: 5 }])
    assert.ok(act(sim, actor, { ...request, ...invalid }).why)
  const before = state.book()
  assert.equal(act(sim, actor, request).why, '')
  assert.deepEqual(state.book(), before)
  assert.ok(testPlan('lift').items.some(f => f.model === 'Coaster'))
  who.teleport(dock(0, 0.5, -15.2))
  for (let i = 0; i < 50; i++) sim.step()
  sim.input.z = -1
  for (let n = 0; n < 600 && who.pos.z > site.z + shipZ; n++) sim.step()
  assert.ok(who.pos.z <= site.z + shipZ, 'walk onto the ship ' + who.pos.toArray())
  assert.ok(Math.abs(who.pos.y - site.y) < 0.15)
  sim.input.z = 1
  for (let n = 0; n < 600 && who.pos.z < site.z - 15.2; n++) sim.step()
  assert.ok(who.pos.z >= site.z - 15.2, 'return to the quay ' + who.pos.toArray())
  assert.ok(Math.abs(who.pos.y - site.y) < 0.15)
})

test('a guest can dispatch from the controls and a second player joining mid-lift sees the same orders', async () => {
  const w = await world(1, island, 3)
  const guest = w.players[0]
  const local = guest.sim.engineering!.freight,
    host = w.h.sim.engineering!.freight
  assert.ok(await w.ask(guest, delivery(local, 0, 2)), 'the world spawn cannot control a crane')
  guest.sim.character.teleport(dock(3.1, 0.51, 13.4))
  w.run(0.6)
  assert.equal(await w.ask(guest, delivery(local, 0, 2)), '')
  w.run(2)
  assert.equal(host.arms[0].to, 2)
  assert.deepEqual(local.snapshot(), host.snapshot())
  const other = await w.join('Ela')
  const later = other.sim.engineering!.freight
  assert.deepEqual(later.snapshot(), host.snapshot())
  const sample = new Freight()
  sample.receive(host.snapshot())
  for (let i = 0; i < 10; i++) {
    w.run(0.5)
    for (const f of [local, later]) {
      assert.ok(Math.abs(host.time - f.time) < 0.5)
      sample.step(f.time)
      for (const [j, arm] of f.arms.entries()) assert.ok(arm.cargo.distanceTo(sample.arms[j].cargo) < eps)
    }
  }
})
