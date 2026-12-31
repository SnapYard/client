import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Quaternion, Vector3 } from 'three'
import { act } from '../src/core/act.ts'
import type { Part } from '../src/core/build.ts'
import { colorIndex } from '../src/core/catalog.ts'
import { buildPit } from '../src/core/pit.ts'
import { Sim } from '../src/core/sim.ts'
import { CAR_SPOT, FLYER_SPOT, placer, startersOf } from '../src/core/starter.ts'
import { Terrain } from '../src/core/terrain.ts'
import { PLATE, STUD } from '../src/core/units.ts'
import { drive, run } from './help.ts'
import { same, seatOf, world } from './worlds.ts'

await RAPIER.init()

const parts = (s: Sim, id: string) => [...s.build.parts.values()].filter(p => p.def.id === id)
const benchOf = (s: Sim) => parts(s, 'pit-station').at(-1)!

for (const island of ['island', 'desert'])
  test(island + ': the starter vehicles and workshop fit together without clipping', () => {
    const s = new Sim(RAPIER, new Terrain(island)),
      b = s.build,
      vehicles = startersOf(s.terrain.island)
    vehicles.car(s, ...CAR_SPOT)
    vehicles.flyer(s, ...FLYER_SPOT)
    buildPit(s)
    run(s, 0.1)
    for (const part of b.parts.values()) {
      const base = part.links[0]
      assert.ok(base.group.fixed, part.def.id + ' should be attached')
      let hit = ''
      const overlap = b.overlaps(part.def, b.worldPose(base), c => {
        const other = b.byCollider.get(c.handle)?.part
        if (!other || other === part) return true
        hit = other.def.id
        return false
      })
      assert.ok(!overlap, part.def.id + ' overlaps ' + hit)
    }
  })

function park(s: Sim, seat: Part, z = 0) {
  const b = s.build,
    l = seat.links[0],
    bay = s.garage.spot(benchOf(s))!
  s.character.teleport(bay.pos.clone().add(new Vector3(0, 0.1, -3.6)))
  assert.ok(b.release(l))
  run(s, 1)
  const body = l.group.body,
    at = b.worldPose(l).pos
  body.setTranslation(
    new Vector3().copy(body.translation()).add(new Vector3(bay.pos.x - at.x, 0, bay.pos.z + z - at.z)),
    true,
  )
  s.character.sit(seat)
  drive(s, seat)
  run(s, 0.7)
}
function job(s: Sim, action: 'repair' | 'paint' | 'lower', bench = benchOf(s)) {
  const seat = seatOf(s)
  return act(
    s,
    { id: 0, here: true, pos: s.character.pos, seat },
    { do: 'service', seat: seat.id, bench: bench.id, action },
  ).why
}

for (const island of ['island', 'desert'])
  test(island + ': a broken car is centered, repaired, painted and released intact', () => {
    const s = new Sim(RAPIER, new Terrain(island)),
      b = s.build,
      car = startersOf(s.terrain.island).car(s, ...CAR_SPOT)
    buildPit(s)
    const bench = benchOf(s),
      spot = s.garage.spot(bench)!
    assert.match(job(s, 'repair'), /bench/)
    park(s, car.seat)
    assert.equal(s.garage.bay(car.seat), bench)
    const n = b.parts.size
    assert.match(job(s, 'paint'), /Raise/)
    const lamp = parts(s, 'rally-fog')[0]
    b.break(lamp)
    assert.equal(b.clearDebris(), 1)
    assert.equal(job(s, 'repair'), '')
    run(s, 0.2)
    const seat = seatOf(s),
      jack = b.jacksOf(seat.links[0])
    assert.equal(jack.length, 1)
    assert.ok(b.worldPose(jack[0].links[0]).pos.distanceTo(spot.pos) < 0.01)
    assert.ok(b.worldPose(seat.links[0]).quat.angleTo(spot.quat) < 0.01)
    assert.equal(b.parts.size, n + 1)
    assert.equal(b.parts.get(lamp.id)?.def, lamp.def)
    assert.equal(job(s, 'paint'), '')
    const panels = [...b.mechanism(seat.links[0])].filter(l => l.part.def.bodywork)
    assert.ok(panels.length >= 3)
    assert.equal(new Set(panels.map(l => l.part.color)).size, 1)
    assert.equal(b.parts.get(lamp.id)?.color, lamp.color)
    assert.equal(job(s, 'lower'), '')
    run(s, 0.85)
    assert.equal(b.jacksOf(seat.links[0]).length, 0)
    assert.equal(b.parts.size, n)
    assert.equal(s.vehicles.machineOf(seat)?.wheels.length, 4)
    assert.equal(b.debris().length, 0)
  })

test('a turned shutter raises its physical panel, waits for an obstruction and closes when clear', () => {
  const s = new Sim(RAPIER, new Terrain('island')),
    put = placer(s, 0, 0)
  const door = put('pit-shutter', 'Blue', 0, 0, 0, 2),
    panel = door.links[0].colliders[0],
    full = panel.halfExtents()!.y
  const walk = (x: number) => s.character.teleport(new Vector3(x, s.terrain.heightAt(x, 0) + 0.08, 0))
  walk(-2.5)
  run(s, 0.32)
  assert.ok(s.garage.opening(door) > 0.3 && s.garage.opening(door) < 0.7)
  run(s, 0.55)
  assert.equal(s.garage.opening(door), 1)
  assert.ok(panel.halfExtents()!.y < 0.01)
  const block = put('brick-2x2', 'Black', 0, 0, 0)
  walk(6)
  run(s, 3)
  assert.equal(s.garage.opening(door), 1)
  s.build.remove(block)
  run(s, 1.4)
  assert.equal(s.garage.opening(door), 0)
  assert.ok(Math.abs(panel.halfExtents()!.y - full) < 0.01)
  s.build.remove(door)
  run(s, 0.1)
  assert.equal(s.garage.opening(door), 0)
})

test('repairs survive saving, even after clearing wreckage, without reviving deliberate edits', () => {
  const s = new Sim(RAPIER, new Terrain('island')),
    b = s.build
  const car = startersOf(s.terrain.island).car(s, ...CAR_SPOT)
  buildPit(s)
  park(s, car.seat)
  const [left, right] = parts(s, 'rally-fog'),
    lights = parts(s, 'lamp-head')
  b.remove(left)
  b.break(right)
  assert.equal(b.clearDebris(), 1)
  b.break(lights[0])
  const data = JSON.parse(JSON.stringify(b.save()))
  assert.equal(data.repairs[0].lost.length, 2)
  b.load(data)
  s.character.sit(seatOf(s))
  run(s, 0.2)
  assert.equal(job(s, 'repair'), '')
  assert.ok(!b.parts.has(left.id))
  assert.ok(b.parts.has(right.id))
  assert.equal(parts(s, 'lamp-head').length, 2)
  assert.equal(b.debris().length, 0)
  assert.equal(b.save().repairs, undefined)
})

test('a blocked lift and a moving car both leave the original vehicle alone', () => {
  const s = new Sim(RAPIER, new Terrain('island')),
    b = s.build
  const car = startersOf(s.terrain.island).car(s, ...CAR_SPOT)
  buildPit(s)
  park(s, car.seat, -3)
  const body = car.seat.links[0].group.body
  body.setLinvel({ x: 0, y: 0, z: 3 }, true)
  assert.match(job(s, 'repair'), /Brake/)
  body.setLinvel({ x: 0, y: 0, z: 0 }, true)
  const spot = s.garage.spot(benchOf(s))!,
    block = placer(s, spot.pos.x, spot.pos.z)('brick-2x2', 'Black', 0, 0, 1)
  run(s, 0.12)
  assert.match(job(s, 'repair'), /Clear/)
  assert.equal(seatOf(s), car.seat)
  assert.equal(b.jacksOf(car.seat.links[0]).length, 0)
  assert.ok(b.parts.has(block.id))
  b.remove(block)
  run(s, 0.1)
  assert.equal(job(s, 'repair'), '')
})

test('only the visiting driver can use their garage controls and both players see the repair', async () => {
  const w = await world(2, 'island', 3, ({ sim }) => {
    const car = startersOf(sim.terrain.island).car(sim, ...CAR_SPOT)
    buildPit(sim)
    park(sim, car.seat)
    sim.character.stand()
    const lamp = parts(sim, 'rally-fog')[0]
    sim.build.break(lamp)
    sim.build.clearDebris()
  })
  const [bo, cy] = w.players,
    s = w.h.sim,
    bench = benchOf(s)
  bo.seat = seatOf(bo.sim)
  bo.sim.character.sit(bo.seat)
  w.run(0.55)
  const request = { do: 'service', seat: bo.seat.id, bench: bench.id, action: 'repair' } as const
  assert.ok(await w.ask(cy, request))
  assert.equal(await w.ask(bo, request), '')
  assert.equal(parts(s, 'rally-fog').length, 2)
  bo.seat = seatOf(bo.sim)
  assert.equal(await w.ask(bo, { ...request, action: 'paint' }), '')
  assert.equal(parts(s, 'rally-hood')[0].color, colorIndex('Orange'))
  same(s, bo.sim)
  same(s, cy.sim)
  assert.equal(await w.ask(bo, { ...request, action: 'lower' }), '')
  w.run(1)
  assert.equal(s.build.jacksOf(seatOf(s).links[0]).length, 0)
  same(s, bo.sim, 0.1)
  same(s, cy.sim, 0.1)
})

test('walk-in orders put one car in the selected bay, check occupancy immediately and undo as one build', () => {
  const s = new Sim(RAPIER, new Terrain('island')),
    b = s.build
  buildPit(s)
  const bench = benchOf(s),
    spot = s.garage.spot(bench)!,
    n = b.parts.size
  const make = (car: 'roadster' | 'buggy') =>
    act(s, { id: 0, pos: s.character.pos, seat: null, here: true }, { do: 'assemble', bench: bench.id, car })
  s.character.teleport(new Vector3(8, 4, 8))
  assert.ok(make('buggy').why)
  s.character.teleport(spot.pos.clone().add(new Vector3(0, 0.1, 0)))
  assert.match(make('buggy').why, /Step back/)
  s.character.teleport(spot.pos.clone().add(new Vector3(0, 0.1, -3.8)))
  run(s, 1)
  for (const car of ['roadster', 'buggy'] as const) {
    const order = make(car)
    assert.equal(order.why, '')
    const seat = seatOf(s)
    assert.equal(b.jacksOf(seat.links[0]).length, 1)
    assert.equal(parts(s, car === 'buggy' ? 'roll-cage' : 'rally-screen').length, 1)
    assert.equal(s.garage.parked(bench), seat)
    const m = s.vehicles.machineOf(seat)!
    assert.equal(s.garage.visit(m)?.color, colorIndex(car === 'buggy' ? 'Teal' : 'Red'))
    assert.match(make(car).why, /vehicle/)
    assert.equal(b.undo(), true)
    assert.equal(b.parts.size, n)
    run(s, 0.12)
  }
})

test('a visitor can build in the empty bay without replacing a parked car', async () => {
  const w = await world(2, 'island', 3, ({ sim }) => buildPit(sim))
  const [bo, cy] = w.players,
    s = w.h.sim,
    bench = benchOf(s),
    at = s.garage.spot(bench)!.pos
  const order = { do: 'assemble', bench: bench.id, car: 'roadster' } as const
  assert.ok(await w.ask(bo, order))
  for (const [i, p] of [bo, cy].entries()) p.sim.character.teleport(at.clone().add(new Vector3(i ? 1 : -1, 0.1, -3.65)))
  w.run(1.3)
  assert.equal(await w.ask(bo, order), '')
  assert.match((await w.ask(cy, order)) ?? '', /vehicle/)
  assert.equal(parts(s, 'seat').length, 1)
  same(s, bo.sim)
  same(s, cy.sim)
})

test('a garage built at a quarter turn puts the car facing out', () => {
  const s = new Sim(RAPIER, new Terrain('island')),
    bench = placer(s, 0, 0)('pit-station', 'Teal', 0, 0, 0, 2)
  s.character.teleport(new Vector3(-6.3, 2.65, 0))
  run(s, 0.3)
  const order = act(
    s,
    { id: 0, pos: s.character.pos, seat: null, here: true },
    { do: 'assemble', bench: bench.id, car: 'roadster' },
  )
  assert.equal(order.why, '')
  const seat = seatOf(s),
    p = s.build.worldPose(seat.links[0])
  assert.ok(new Vector3(0, 0, -1).applyQuaternion(p.quat).x < -0.99)
  assert.equal(s.garage.bay(seat), bench)
})

/** A chassis with a seat on a jack, ready for more. */
function chassis(x = 0) {
  const s = new Sim(RAPIER),
    b = s.build,
    put = placer(s, x, 0),
    h = 9
  put('jack', 'Yellow', 0, 0, 0)
  const base = put('plate-4x12', 'Red', 0, h, 0, 2)
  put('seat', 'Black', 0, h + 1, 0)
  return { s, b, put, h, base }
}
const beside = (p: Part, x: number, y: number, z: number) => ({
  pos: p.links[0].pos.clone().add(new Vector3(x * STUD, y * PLATE, z * STUD)),
  quat: new Quaternion(),
})

for (const cleared of [true, false])
  test(`the jack leaves a replacement alone, with the wreckage ${cleared ? 'cleared' : 'lying about'}`, () => {
    const { s, b, put, h, base } = chassis(),
      lost = put('brick-2x2', 'Blue', 0, h + 1, 5),
      other = put('brick-2x2', 'Blue', 0, h + 1, -5)
    run(s, 0.1)
    b.release(base.links[0])
    run(s, 1)
    for (const p of [lost, other]) b.break(p)
    // Well out of the way, as after a drive.
    for (const p of [lost, other]) p.links[0].group.body.setTranslation({ x: 15, y: 5, z: 0 }, true)
    if (cleared) assert.equal(b.clearDebris(), 2)
    const fitted = b.place('brick-2x2', 3, beside(base, 0, 1, 5), base.links[0].group)!
    run(s, 0.2)
    assert.ok(b.lift(base.links[0], 0))
    const build = [...b.mechanism(b.parts.get(base.id)!.links[0])].map(l => l.part.id)
    assert.ok(build.includes(fitted.id))
    assert.ok(!build.includes(lost.id), 'not two in one place')
    assert.ok(build.includes(other.id), 'the one nothing replaced is back')
    assert.equal(b.parts.has(lost.id), !cleared)
  })

test('a car keeps its lift and what each glued piece is glued to when it goes on the jack', () => {
  const { s, b, put, h, base } = chassis()
  put('brick-2x4', 'Blue', 0, h + 1, 5)
  const top = put('brick-2x4', 'White', 0, h + 4, 5),
    core = put('antigravity-small', 'White', 0.5, h + 7, 5.5)
  core.up = true
  run(s, 0.1)
  const tiles = [-0.5, 0.5].map(x => b.place('tile-1x1', 2, beside(top, x, 1, 1.5), null, top.links[0])!)
  assert.ok(tiles.every(t => t.edges[0].kind === 'clip'))
  run(s, 0.1)
  b.release(base.links[0])
  run(s, 1)
  // One of them comes off, and nothing remembers how it was held.
  b.break(tiles[1])
  tiles[1].links[0].group.body.setTranslation({ x: 15, y: 5, z: 0 }, true)
  run(s, 0.1)
  assert.ok(b.lift(base.links[0], 0))
  assert.equal(b.parts.get(core.id)!.up, true)
  const on = (id: number) =>
    b.parts.get(id)!.edges.map(e => `${e.kind} ${e.a.part.id === id ? e.b.part.id : e.a.part.id}`)
  assert.deepEqual(on(tiles[0].id), [`clip ${top.id}`])
  assert.ok([`clip ${top.id}`, `clip ${tiles[0].id}`].includes(on(tiles[1].id).join()), on(tiles[1].id).join())
  b.remove(b.parts.get(top.id)!)
  assert.ok(!b.parts.get(tiles[0].id)!.links[0].group.fixed, 'it falls with what held it')
})

test('a core knocked off comes back as it was then, not as it was when the jack went away', () => {
  const { s, b, put, h, base } = chassis(),
    core = put('antigravity-small', 'White', 0.5, h + 1, 5.5)
  run(s, 0.1)
  b.release(base.links[0])
  core.up = true
  b.break(core)
  assert.equal(b.clearDebris(), 1)
  assert.ok(b.lift(base.links[0], 0))
  assert.equal(b.parts.get(core.id)!.up, true)
})

test('a car under a roof stays where it is until there is room for it on a jack', () => {
  const { s, b, put, base } = chassis()
  b.release(base.links[0])
  run(s, 1)
  for (const x of [-3.5, 3.5]) for (let i = 0; i < 4; i++) put('brick-1x1', 'Blue', x, i * 3, 0.5)
  const roof = put('plate-2x8', 'Blue', 0, 12, 0)
  run(s, 0.1)
  const n = b.parts.size,
    who = { id: 0, pos: s.character.pos, seat: null, here: true },
    lift = () => act(s, who, { do: 'lift', at: [base.id, 0], color: 0 }).why
  assert.match(lift(), /jack/)
  assert.equal(b.parts.size, n)
  assert.equal(b.parts.get(base.id), base)
  b.remove(roof)
  // Whoever asks may be standing on it.
  b.rules.breakage = false
  s.character.teleport(b.worldPose(base.links[0]).pos.add(new Vector3(0, 0, 1.2)))
  run(s, 0.1)
  assert.equal(lift(), '')
})
