// The flying keys: which channels W, A, S and D work, and how a pilot changes that.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import type { Part } from '../src/core/build.ts'
import { islandOf } from '../src/core/island.ts'
import { Sim } from '../src/core/sim.ts'
import { FLYER_SPOT, startersOf } from '../src/core/starter.ts'
import { Terrain } from '../src/core/terrain.ts'
import { drive, run } from './help.ts'
import { aloft, WORLDS } from './starters.ts'

await RAPIER.init()

for (const world of WORLDS) {
  test(`${world}: only thrusters move it through the air, whichever keys you press`, () => {
    const { sim, flyer, c, m, body } = aloft(world)
    c.throttle = 1
    run(sim, 0.1)
    assert.equal(m().auto, 1 << 1)
    c.throttle = 0
    c.steer = -1
    run(sim, 0.1)
    assert.equal(m().auto, 1 << 5)
    c.steer = 1
    run(sim, 0.1)
    assert.equal(m().auto, 1 << 6)
    c.steer = 0
    run(sim, 3)
    for (const p of [...m().thrusters]) sim.build.remove(p)
    run(sim, 2)
    const a = body().translation(),
      y = body().rotation()
    c.throttle = 1
    c.steer = 1
    run(sim, 3)
    const b = body().translation(),
      z = body().rotation()
    assert.ok(Math.hypot(b.x - a.x, b.z - a.z) < 2.5, `drifted ${Math.hypot(b.x - a.x, b.z - a.z).toFixed(1)}`)
    assert.ok(Math.abs(y.x * z.x + y.y * z.y + y.z * z.z + y.w * z.w) > 0.99, 'and does not turn')
    assert.ok(flyer.seat.mounted !== undefined)
  })
  test(`${world}: a flying key can be put on any channel, for good or until it is given back`, () => {
    const { sim, flyer, c, m } = aloft(world),
      keys = () => sim.vehicles.flyKeys(m())
    assert.deepEqual(keys(), { w: [1], a: [5], s: [], d: [6] })
    sim.build.setKey(flyer.seat, 'w', [5])
    c.throttle = 1
    run(sim, 0.1)
    assert.equal(m().auto, 1 << 5)
    c.throttle = 0
    assert.deepEqual(keys().a, [5])
    const data = JSON.parse(JSON.stringify(sim.build.save()))
    sim.build.load(data)
    const seat = sim.build.parts.get(flyer.seat.id)!
    assert.deepEqual(sim.vehicles.flyKeys(sim.vehicles.machineOf(seat)!), { w: [5], a: [5], s: [], d: [6] })
    sim.build.setKey(seat, 'w', [])
    assert.deepEqual(sim.vehicles.flyKeys(sim.vehicles.machineOf(seat)!).w, [1])
  })
  test(`${world}: a number pressed for a flying key joins what the key works, the automatic choice too`, () => {
    const { sim, flyer, c, m } = aloft(world),
      v = sim.vehicles,
      press = (key: 'w' | 'a' | 's' | 'd', n: number) => {
        const channels = v.keyWith(m(), key, n)
        sim.build.setKey(flyer.seat, key, channels)
        return channels
      }
    // W keeps its engine beside the first number, and flies on both.
    assert.deepEqual(press('w', 5), [1, 5])
    assert.deepEqual(v.flyKeys(m()).w, [1, 5])
    c.throttle = 1
    run(sim, 0.1)
    assert.equal(m().auto, (1 << 1) | (1 << 5))
    c.throttle = 0
    assert.deepEqual(press('w', 6), [1, 5, 6])
    // With what was added taken off again, the key is automatic as before, not a choice of the same channel.
    press('w', 6)
    assert.deepEqual(press('w', 5), [])
    assert.deepEqual([flyer.seat.keys?.w, v.flyKeys(m()).w], [undefined, [1]])
    // The automatic channel comes off like any other, once something else is there to work.
    press('w', 5)
    assert.deepEqual(press('w', 1), [5])
    assert.deepEqual(press('w', 5), [], 'nothing left is automatic again')
    assert.deepEqual(press('w', 1), [], 'and the automatic channel alone cannot be taken off')
    // A key that nothing pushes takes the number by itself.
    assert.deepEqual(press('s', 3), [3])
    // A choice from an older save is added to and taken from as it stands.
    sim.build.setKey(flyer.seat, 'w', [5])
    assert.deepEqual(press('w', 6), [5, 6])
    assert.deepEqual(press('w', 6), [5])
    assert.deepEqual(flyer.seat.keys, { w: [5], s: [3] })
  })
}
test('W can press several channels, and takes the left and right thrusters together when nothing else goes ahead', () => {
  const sim = new Sim(RAPIER, new Terrain('desert')),
    b = sim.build,
    { seat } = startersOf(islandOf('desert')).flyer(sim, ...FLYER_SPOT)
  b.release(seat.links[0])
  run(sim, 1)
  // A thruster each side, on 4 and 5, both pushing ahead. Nothing on 1.
  const back = new Vector3(0, 0, 1),
    jets = [...b.parts.values()].filter(p => p.def.thrust),
    x = (p: Part) => p.links[0].pos.x - seat.links[0].pos.x
  for (const p of jets) {
    const ahead = back.clone().applyQuaternion(p.links[0].quat).z > 0.9
    if (!ahead || Math.abs(x(p)) < 0.1) b.remove(p, false)
    else b.setChannel(p, x(p) < 0 ? 4 : 5)
  }
  const c = drive(sim, seat),
    m = () => sim.vehicles.machineOf(seat)!
  sim.vehicles.press(m(), 2)
  run(sim, 4)
  const k = sim.vehicles.flyKeys(m())
  assert.deepEqual(
    k,
    { w: [4, 5], a: [5], s: [], d: [4] },
    `${JSON.stringify(k)} ${[4, 5].map(n => JSON.stringify(sim.vehicles.effect(m(), n)))} ${JSON.stringify(sim.vehicles.effect(m(), 4, 5))} ${jets.filter(p => b.parts.has(p.id)).map(p => `${p.def.id}@${x(p).toFixed(1)}`)}`,
  )
  const at = () => b.worldPose(seat.links[0]).pos.clone(),
    p0 = at()
  c.throttle = 1
  run(sim, 2)
  assert.equal(m().auto, (1 << 4) | (1 << 5))
  const p1 = at()
  assert.ok(
    p0.z - p1.z > 4 && Math.abs(p1.x - p0.x) < 2,
    `${(p0.z - p1.z).toFixed(1)} m ahead, ${(p1.x - p0.x).toFixed(1)} aside`,
  )
  c.throttle = 0
  b.setKey(seat, 'w', [5, 4])
  b.setKey(seat, 'a', [4])
  b.setKey(seat, 's', [5])
  const data = JSON.parse(JSON.stringify(b.save()))
  b.load(data)
  assert.deepEqual(b.parts.get(seat.id)!.keys, { w: [4, 5], a: [4], s: [5] })
  // Saves from when a key had one channel.
  data.parts.find((p: { id: number }) => p.id === seat.id).keys = { w: 3 }
  b.load(data)
  assert.deepEqual(b.parts.get(seat.id)!.keys, { w: [3] })
})
