import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Quaternion, Vector3 } from 'three'
import type { Part } from '../src/core/build.ts'
import { boundsOf, def, PARTS } from '../src/core/catalog.ts'
import { holds, isKit, Plan, suggest, tidyKit, weight, type Kit, type KitBuild } from '../src/core/kit.ts'
import { tooMany } from '../src/net/budget.ts'
import { CAR_SPOT, FLYER_SPOT, placer, startersOf } from '../src/core/starter.ts'
import { Sim } from '../src/core/sim.ts'
import { islandOf } from '../src/core/island.ts'
import { Terrain } from '../src/core/terrain.ts'
import { drive, run, upright } from './help.ts'

await RAPIER.init()
const height = (sim: Sim) => (x: number, z: number) => sim.terrain.heightAt(x, z)
const S = 0.35
for (const world of ['island', 'desert'] as const)
  for (const kind of ['car', 'flyer'] as const)
    test(`${world}: a saved ${kind} goes down whole, whichever way it is turned, and works`, () => {
      const from = new Sim(RAPIER, new Terrain(world)),
        spot = kind === 'car' ? CAR_SPOT : FLYER_SPOT,
        made = startersOf(islandOf(world))[kind](from, ...spot),
        kit = JSON.parse(JSON.stringify(from.build.pack(made.seat.links[0])!)) as Kit
      assert.equal(kit.parts.length, from.build.parts.size)
      assert.ok(isKit({ ...kit, id: 'a', name: 'b', at: 0 }))
      assert.equal(suggest(kit, []), kind === 'car' ? 'Car' : 'Flyer')
      assert.equal(suggest(kit, ['car', 'Flyer', 'Car 2', 'flyer 2']), kind === 'car' ? 'Car 3' : 'Flyer 3')
      for (let turns = 0; turns < 4; turns++) {
        const sim = new Sim(RAPIER, new Terrain(world)),
          b = sim.build,
          plan = new Plan(kit, turns),
          { y, gap } = plan.rest(height(sim), 0, 0),
          at = new Vector3(0, y, 0)
        assert.ok(Math.abs(gap) < 0.01, `the jack stands on the platform: ${gap}`)
        assert.ok(holds(plan), 'a friend may bring it into a world')
        run(sim, 0.1)
        assert.ok(!b.blocked(plan, at))
        const parts = b.stamp(plan, at)
        run(sim, 0.1)
        assert.equal(b.parts.size, kit.parts.length)
        assert.ok(b.blocked(plan, at), 'no room for another')
        const seat = parts.find(p => p.def.seat)!
        assert.equal(b.jacksOf(seat.links[0]).length, 1)
        assert.equal(new Set(parts.map(p => p.links[0].group)).size, 1)
        // Channels and which balloons are up come along.
        const tell = (p: Part) => [p.def.id, p.color, p.channel ?? 0, p.up ?? false, p.edges.length].join()
        assert.deepEqual(parts.map(tell).sort(), [...from.build.parts.values()].map(tell).sort())
        assert.deepEqual(JSON.parse(JSON.stringify(b.pack(seat.links[0])!)).parts.length, kit.parts.length)
        b.release(seat.links[0])
        run(sim, 1.5)
        assert.equal(b.parts.size, kit.parts.length - 1, 'nothing broke')
        assert.ok(upright(seat) > 0.95)
        const c = drive(sim, seat),
          p0 = b.worldPose(seat.links[0]).pos.clone(),
          way = new Vector3(0, 0, -1).applyQuaternion(seat.links[0].quat)
        if (kind === 'car') c.throttle = 1
        else c.on = 1 << 1
        run(sim, 1.5)
        const went = b.worldPose(seat.links[0]).pos.sub(p0)
        assert.ok(went.dot(way) > 1, `turn ${turns} went ${went.dot(way).toFixed(1)} m ahead`)
      }
    })
test('one undo takes a saved build away, one redo puts it back, and later pieces follow', () => {
  const sim = new Sim(RAPIER),
    b = sim.build,
    car = startersOf(islandOf('island')).car(sim, ...CAR_SPOT),
    n = b.parts.size,
    plan = new Plan(b.pack(car.seat.links[0])!)
  run(sim, 0.1)
  const at = new Vector3(-5 * S * 4, sim.terrain.heightAt(-7, 0.7), 0.7),
    parts = b.stamp(plan, at),
    hood = parts.find(p => p.def.id === 'plate-2x4')!.links[0]
  const extra = b.place(
    'brick-2x4',
    0,
    { pos: hood.pos.clone().setY(hood.pos.y + 0.14), quat: hood.quat.clone() },
    null,
  )!
  assert.ok(extra)
  assert.equal(b.parts.size, n * 2 + 1)
  assert.ok(b.undo())
  assert.ok(b.undo())
  assert.equal(b.parts.size, n)
  assert.ok(b.parts.has(car.seat.id))
  assert.ok(b.redo())
  assert.equal(b.parts.size, n * 2)
  assert.ok(b.redo())
  assert.equal(b.parts.size, n * 2 + 1)
  assert.ok(b.parts.get(extra.id)!.edges.length)
})
test('only what is on a jack can be saved, and nothing standing next to it comes too', () => {
  const sim = new Sim(RAPIER),
    b = sim.build,
    put = placer(sim, 0, 0),
    jack = put('jack', 'Yellow', 0, 0, 0)
  assert.equal(b.pack(jack.links[0]), null, 'a bare jack')
  const top = put('brick-2x4', 'Red', 0, def('jack').h, 0),
    other = put('brick-2x4', 'Blue', 8, 0, 0)
  assert.equal(b.pack(top.links[0])!.parts.length, 2)
  assert.equal(b.pack(other.links[0]), null)
  assert.equal(weight(b.pack(top.links[0])!), def('brick-2x4').mass)
  b.release(top.links[0])
  assert.equal(b.pack(top.links[0]), null)
})
test('hinges, turntables, odd turns and clipped pieces survive', () => {
  const sim = new Sim(RAPIER),
    b = sim.build,
    put = placer(sim, 0, 0),
    h = def('jack').h
  put('jack', 'Yellow', 0, 0, 0)
  const base = put('plate-4x12', 'Red', 0, h, 0, 2)
  const jointed = PARTS.filter(d => d.links === 2)
  assert.ok(jointed.length > 2)
  const joint = jointed.find(d => d.w <= 4 && d.d <= 4)!
  put(joint.id, 'Blue', 0, h + 1, 0)
  put('brick-1x1', 'White', 0.5, h + 1, 4.5)
  const side = b.place(
    'brick-2x4',
    3,
    {
      pos: new Vector3(0, base.links[0].pos.y + 0.42, -1.75),
      quat: new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.PI / 4),
    },
    null,
    base.links[0],
  )!
  assert.ok(side)
  const kit = b.pack(base.links[0])!,
    spare = new Sim(RAPIER),
    plan = new Plan(kit, 1),
    parts = spare.build.stamp(plan, new Vector3(0, spare.terrain.heightAt(0, 0), 0))
  assert.equal(parts.length, b.parts.size)
  assert.ok(holds(plan), 'a friend may bring it into a world')
  assert.equal(spare.build.mechanism(parts[0].links[0]).size, b.mechanism(base.links[0]).size)
  spare.build.release(parts.find(p => !p.def.jack)!.links[0])
  run(spare, 1)
  assert.equal(spare.build.parts.size, parts.length - 1)
})
test('on uneven ground it is held clear of the sand', () => {
  const home = new Sim(RAPIER, new Terrain('desert')),
    kit = home.build.pack(startersOf(islandOf('desert')).car(home, ...CAR_SPOT).seat.links[0])!
  let tried = 0
  for (const [x, z] of [
    [30, 75],
    [75, 60],
    [-20, 90],
    [40, 95],
  ])
    for (const turns of [0, 1]) {
      const sim = new Sim(RAPIER, home.terrain),
        b = sim.build,
        plan = new Plan(kit, turns),
        px = Math.round(x / S) * S,
        pz = Math.round(z / S) * S,
        { y, gap } = plan.rest(height(sim), px, pz),
        at = new Vector3(px, y, pz)
      sim.terrain.ensure(px, pz, 12)
      run(sim, 0.05)
      assert.ok(gap > -0.01)
      if (b.blocked(plan, at)) continue
      tried++
      for (const p of b.stamp(plan, at)) {
        const box = boundsOf(p.def, p.links[0].quat),
          c = p.links[0].pos
        assert.ok(c.y + box.min.y > sim.terrain.heightAt(c.x, c.z) - 0.02, p.def.id)
      }
    }
  assert.ok(tried >= 5, `${tried} of 8 fitted`)
})
test('damaged storage is refused', () => {
  const good = {
    id: 'x',
    name: 'y',
    at: 0,
    parts: [
      { def: 'jack', color: 0, pos: [0, 0, 0], quat: [0, 0, 0, 1] },
      { def: 'brick-2x4', color: 0, pos: [0, 1, 0], quat: [0, 0, 0, 1] },
    ],
    edges: [[0, 0, 1, 0, 8, 'stud']],
  }
  assert.ok(isKit(good))
  const seat = { def: 'seat', color: 0, pos: [0, 2, 0], quat: [0, 0, 0, 1] },
    with_ = (o: object) => ({ ...good, parts: [good.parts[0], { ...good.parts[1], ...o }] })
  // The older way to save a key is a bare number.
  for (const keys of [{}, { w: 3 }, { w: [1, 2], a: [5] }])
    assert.ok(isKit({ ...good, parts: [...good.parts, { ...seat, keys }] }))
  assert.ok(isKit(with_({ channel: 4, up: true, ground: 8 })))
  for (const bad of [
    null,
    {},
    { ...good, parts: [good.parts[0]], edges: [] },
    { ...good, parts: [good.parts[0], null] },
    { ...good, parts: [good.parts[0], { ...good.parts[1], color: 9999 }] },
    { ...good, edges: [[0, 0, 7, 0, 1, 'stud']] },
    { ...good, parts: [good.parts[0], { ...good.parts[1], def: 'gone' }] },
    { ...good, parts: [good.parts[1], good.parts[1]] },
    ...[-1, 0.5, 1, '0', null].flatMap(n => [
      { ...good, edges: [[0, n, 1, 0, 8, 'stud']] },
      { ...good, edges: [[0, 0, 1, n, 8, 'stud']] },
    ]),
    { ...good, edges: [['length', 0, 1, 0, 8, 'stud']] },
    ...[0, -1e9, 1e9, 1.5, null].map(n => ({ ...good, edges: [[0, 0, 1, 0, n, 'stud']] })),
    { ...good, edges: [[0, 0, 1, 0, 8, 'zzz']] },
    with_({ pos: [1e17, 0, 0] }),
    with_({ pos: [0, -1e300, 0] }),
    with_({ quat: [0, 0, 0, 0] }),
    with_({ color: 'length' }),
    with_({ color: -1 }),
    with_({ def: 'golden-frog' }),
    with_({ channel: '1'.repeat(50) }),
    with_({ channel: 12 }),
    with_({ up: 'yes' }),
    with_({ ground: 1e9 }),
    with_({ keys: 'x'.repeat(1000) }),
    with_({ keys: { w: 'x' } }),
    with_({ keys: { q: [1] } }),
    with_({ keys: { w: Array(50).fill(1) } }),
  ])
    assert.ok(!isKit(bad))
})

test('an island with some pieces nobody knows any more still opens, without them', () => {
  const sim = new Sim(RAPIER),
    put = placer(sim, 0, 0),
    [a, b, c, d, e] = [0, 3, 6, 9, 12].map(x => put('brick-2x2', 'Red', x, 0, 0)),
    top = [0, 3, 6].map(x => put('brick-1x1', 'Blue', x + 0.5, 3, 0.5)),
    data = JSON.parse(JSON.stringify(sim.build.save()))
  data.parts[0].def = 'gone'
  data.parts[1].color = 'length'
  data.parts[2].pos[1] = null
  data.parts[3].groups = [99]
  data.parts.push(null, { ...data.parts[4] })
  data.groups.push({ t: [null, 0, 0], r: [0, 0, 0, 1], fixed: false })
  const { build } = new Sim(RAPIER)
  build.load(data)
  for (const p of [a, b, c, d]) assert.ok(!build.parts.has(p.id))
  assert.equal(build.parts.size, 4)
  assert.equal(build.parts.get(e.id)!.ground, 4)
  for (const p of top) assert.equal(build.parts.get(p.id)!.edges.length, 0, 'what it stood on has gone')
  assert.doesNotThrow(() => build.save())
})

test('a build keeps each join once, and a guest cannot put one up that is mostly joins', () => {
  const parts = [
      { def: 'jack', color: 0, pos: [0, 0, 0], quat: [0, 0, 0, 1] },
      { def: 'brick-2x4', color: 0, pos: [0, 1, 0], quat: [0, 0, 0, 1] },
    ],
    join = [0, 0, 1, 0, 8, 'stud'],
    // Written the other way around, to itself, and a second kind between the same two.
    kit = { parts, edges: [join, join, [1, 0, 0, 0, 8, 'stud'], [1, 0, 1, 0, 1, 'pin'], [0, 0, 1, 0, 1, 'clip']] }
  assert.deepEqual(tidyKit(kit as KitBuild).edges, [join, [0, 0, 1, 0, 1, 'clip']])
  const stamp = (edges: unknown[]) => ({ do: 'stamp', kit: { parts, edges }, at: [0, 0, 0], turns: 0 }) as never
  assert.equal(tooMany(stamp([join]), 100), '')
  assert.equal(tooMany(stamp(Array.from({ length: 28 }, () => join)), 100), '')
  assert.match(tooMany(stamp(Array.from({ length: 29 }, () => join)), 100), /joins/)
  assert.match(tooMany(stamp(Array.from({ length: 110_000 }, () => join)), 100), /joins/)
})
