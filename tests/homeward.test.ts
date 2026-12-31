// Back to the start: a player of an open world goes, alone, to where a new player first stands. Nothing else moves.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import { act, type Act, type Actor } from '../src/core/act.ts'
import type { Part, Told } from '../src/core/build.ts'
import { startOf, UP } from '../src/core/homeward.ts'
import { ISLANDS } from '../src/core/island.ts'
import { Other } from '../src/core/other.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import { placer } from '../src/core/starter.ts'
import { STEP } from '../src/core/units.ts'
import { apart, facts, same, type Seat, seatOf, start, world } from './worlds.ts'

await RAPIER.init()
const HOME = { do: 'home' } as const,
  FAR = { island: [-60, 40] as [number, number], desert: [90, -70] as [number, number] },
  OPEN = ['island', 'desert'] as const
const ground = (sim: Sim, x: number, z: number) => {
  sim.terrain.ensure(x, z, 15)
  return new Vector3(x, sim.terrain.heightAt(x, z) + 0.05, z)
}
function live(island: string) {
  const sim = new Sim(RAPIER, new Terrain(island)),
    me: Actor = { id: 0, pos: sim.character.pos, seat: null, here: true },
    run = (seconds: number) => {
      for (let i = 0; i < seconds / STEP; i++) sim.step()
    }
  return { sim, me, run, go: (a: unknown = HOME, who = me) => act(sim, who, a as Act).why }
}
const flat = (a: Vector3, b: Vector3) => Math.hypot(a.x - b.x, a.z - b.z)
/** Everything built, and where all of it is. */
const builds = (s: Sim) =>
  JSON.stringify([facts(s), [...s.build.groups].map(g => [g.id, g.body.translation(), g.body.rotation()])])

for (const id of OPEN)
  test(`on ${id} it puts us at the start from far away, facing as a new player does, and touches nothing`, () => {
    const { sim, run, go } = live(id),
      c = sim.character,
      { at, yaw } = startOf(sim.terrain)
    c.teleport(ground(sim, ...FAR[id]))
    placer(sim, 30, 0)('brick-2x4', 'Red', 0, 0, 0)
    run(1)
    const from = c.pos.clone(),
      stood = builds(sim)
    assert.ok(flat(from, at) > 50)
    assert.equal(go(), '')
    sim.input.z = -1
    sim.input.jump = true
    run(UP - 0.05)
    assert.ok(flat(c.pos, from) < 0.05, 'the keys do nothing on the way')
    run(0.5)
    assert.ok(c.pos.distanceTo(at) < 0.1, `at ${c.pos.toArray()}`)
    assert.ok(Math.abs(c.yaw - yaw) < 1e-6)
    sim.input.z = 0
    sim.input.jump = false
    run(1.2)
    assert.ok(c.pos.distanceTo(at) < 0.1 && c.grounded)
    assert.equal(sim.homeward.trips.size, 0, 'and it is over')
    assert.equal(builds(sim), stood)
    sim.input.z = -1
    run(0.5)
    assert.ok(c.pos.distanceTo(at) > 1, 'free to walk')
  })
test('under a second and a half, from asking to walking', () => {
  const { sim, run, go } = live('island')
  sim.character.teleport(ground(sim, -60, 40))
  go()
  run(1.1)
  assert.ok(!sim.homeward.away(0))
})
test('swimming, in the air on foot and in flight over the platform it goes at once', () => {
  const { sim, run, go } = live('island'),
    c = sim.character,
    { at } = startOf(sim.terrain)
  const arrive = (from: string) => {
    assert.equal(go(), '', from)
    run(1.6)
    assert.ok(c.pos.distanceTo(at) < 0.1, `${from}: ${c.pos.toArray()}`)
    assert.ok(!c.swimming && !c.flying)
  }
  let x = 60
  while (sim.terrain.heightAt(x, 0) > -4) x += 5
  c.teleport(new Vector3(x, 0, 0))
  run(1)
  assert.ok(c.swimming)
  arrive('swimming')
  c.teleport(ground(sim, -60, 40).setY(60))
  arrive('falling')
  c.teleport(ground(sim, 0, 0))
  run(0.2)
  assert.ok(c.takeOff())
  run(0.5)
  arrive('flying')
})
test('a worm, an eagle and a glider do not let go of anybody', () => {
  const sand = live('desert'),
    air = live('island')
  sand.sim.character.perch = { worm: sand.sim.worms.list[0], riding: true } as never
  assert.equal(sand.go(), 'Get off the worm first')
  air.sim.character.roost = { eagle: air.sim.eagles.list[0], riding: false } as never
  assert.equal(air.go(), 'Get off the eagle first')
  air.sim.character.roost = null
  air.sim.character.gliding = true
  assert.equal(air.go(), 'Land first')
  assert.equal(sand.sim.homeward.trips.size + air.sim.homeward.trips.size, 0)
})
/** At the wheel of a starting car or flyer, off its jack. */
function driving(flyer: boolean) {
  const v = live('island')
  start(v as unknown as Seat)
  const seat = seatOf(v.sim, flyer)
  return { ...v, seat, sit: () => sitIn(v.sim, seat), who: { ...v.me, seat } }
}
function sitIn(sim: Sim, seat: Part) {
  const m = sim.vehicles.machineOf(seat)!
  sim.character.sit(seat)
  m.occupied = true
  return m
}
test('out of a car that stands still, on its jack and off it, and the car stays; not out of one that drives', () => {
  const { sim, run, go, seat, sit, who } = driving(false),
    c = sim.character
  run(0.5)
  sit()
  assert.equal(sim.homeward.refuses(who), '', 'on its jack')
  sim.build.release(seat.links[0])
  run(2)
  const now = { ...who, seat: sim.build.parts.get(seat.id)! },
    m = sit(),
    body = m.frameLink.group.body
  body.setLinvel({ x: 6, y: 0, z: 0 }, true)
  assert.equal(go(HOME, now), 'Stop first')
  assert.equal(sim.homeward.trips.size, 0)
  body.setLinvel({ x: 0, y: 0, z: 0 }, true)
  run(1.5)
  const at = { ...body.translation() }
  assert.equal(go(HOME, now), '')
  run(1.6)
  assert.equal(c.seat, null)
  assert.ok(flat(c.pos, startOf(sim.terrain).at) < 12)
  assert.ok(!sim.vehicles.machineOf(now.seat)!.occupied)
  assert.ok(new Vector3().copy(body.translation() as Vector3).distanceTo(at as Vector3) < 0.3, 'the car stays')
})
test('not out of a flyer in the air, but out of one that has landed', () => {
  const { sim, run, go, seat, sit, who } = driving(true)
  sim.build.release(seat.links[0])
  run(1)
  const now = { ...who, seat: sim.build.parts.get(seat.id)! },
    m = sit()
  assert.equal(sim.homeward.refuses(now), '', 'on the ground')
  for (const p of m.balloons) p.up = true
  for (let i = 0; i < 1200; i++) {
    m.occupied = true
    sim.step()
  }
  const body = m.frameLink.group.body
  body.setLinvel({ x: 0, y: 0, z: 0 }, true)
  assert.ok(m.aloft && sim.character.pos.y > sim.terrain.heightAt(0, 0) + 4, 'it is up')
  assert.equal(go(HOME, now), 'Land first')
  body.setLinvel({ x: 9, y: 0, z: 0 }, true)
  assert.equal(go(HOME, now), 'Land first')
  assert.equal(sim.character.seat?.id, seat.id)
})
test('where the start is taken there is a place beside it, and with none at all we stay', () => {
  const { sim, go, run } = live('island'),
    { at } = startOf(sim.terrain),
    other = new Other(sim.build, 1)
  other.pos.copy(at)
  sim.others.set(1, other)
  sim.physics.createCollider(sim.build.rapier.ColliderDesc.capsule(0.52, 0.33).setTranslation(at.x, at.y + 0.85, at.z))
  sim.character.teleport(ground(sim, -60, 40))
  run(0.2)
  const spot = sim.homeward.room(0)!
  assert.ok(flat(spot, at) > 0.7 && flat(spot, at) < 3, `${flat(spot, at)} m from the start`)
  sim.homeward.trips.set(1, { to: spot.clone(), left: 0, came: null })
  assert.ok(flat(sim.homeward.room(0)!, spot) >= 1, 'nor where somebody else is about to land')
  sim.homeward.trips.clear()
  sim.homeward.room = () => null
  assert.equal(go(), 'There is no room at the start')
  assert.equal(sim.homeward.trips.size, 0)
})
test('there is none in a world for a game', () => {
  for (const { id } of ISLANDS) {
    if (id === 'island' || id === 'desert') continue
    const { sim, go } = live(id),
      was = sim.character.pos.clone()
    assert.ok(!sim.homeward.here, id)
    assert.ok(go(), `refused on ${id}`)
    sim.build.tell({ type: 'home', by: 0, pos: startOf(sim.terrain).at })
    assert.equal(sim.homeward.trips.size, 0, id)
    assert.ok(sim.character.pos.equals(was))
  }
})
for (const id of OPEN)
  test(`a guest on ${id} asks the host, and goes alone`, async () => {
    const { h, players, run, ask } = await world(2, id),
      [bo, cy] = players
    start(h)
    h.sim.character.teleport(ground(h.sim, 20, 12))
    bo.sim.character.teleport(ground(bo.sim, ...FAR[id]))
    cy.sim.character.teleport(ground(cy.sim, -16, 20))
    run(2)
    const at = startOf(h.sim.terrain).at,
      stood = facts(h.sim),
      ann = h.sim.character.pos.clone(),
      cys = cy.sim.character.pos.clone()
    h.events.length = cy.events.length = 0
    // Whoever else it names, only who asks goes.
    assert.equal(await ask(bo, { do: 'home', id: 2, who: 0, to: [0, 0, 0] } as never), '')
    run(2)
    const spot = bo.sim.character.pos
    assert.ok(flat(spot, at) < 0.1, `${spot.toArray()}`)
    assert.ok(h.sim.others.get(bo.net.id)!.pos.distanceTo(spot) < 0.1)
    assert.ok(cy.sim.others.get(bo.net.id)!.pos.distanceTo(spot) < 0.1)
    assert.ok(h.sim.character.pos.distanceTo(ann) < 0.02 && cy.sim.character.pos.distanceTo(cys) < 0.02)
    const heard = (e: Told[]) => e.filter(x => x.type === 'home').map(x => x.by)
    assert.deepEqual([heard(h.events), heard(cy.events)], [[bo.net.id], [bo.net.id]], 'everybody sees who goes')
    assert.deepEqual(facts(h.sim), stood)
    same(h.sim, bo.sim)
    assert.ok(apart(h.sim, cy.sim) < 0.02)
    for (const s of [h, bo, cy]) assert.equal(s.sim.homeward.trips.size, 0)
  })
test('a guest is refused by the host, whatever their own page thinks', async () => {
  const { h, players, ask, run } = await world(1),
    [bo] = players,
    o = h.sim.others.get(bo.net.id)!,
    was = bo.sim.character.pos.clone()
  h.sim.homeward.refuses = () => 'Land first'
  assert.equal(await ask(bo, HOME), 'Land first')
  run(1)
  assert.ok(o.pos.distanceTo(was) < 0.1)
})
test('nonsense goes nowhere', () => {
  const { sim, go } = live('island'),
    other = new Other(sim.build, 1),
    was = sim.character.pos.clone()
  sim.others.set(1, other)
  for (const a of [
    null,
    1,
    'home',
    ['home'],
    { do: ['home'] },
    { do: 'homeward' },
    { do: { home: 1 } },
    { do: 'Home' },
  ])
    assert.ok(go(a), JSON.stringify(a))
  for (const id of [2, -1, NaN, '1', null])
    assert.ok(go(HOME, { id, pos: was, seat: null } as never), `${id} is nobody`)
  assert.equal(sim.homeward.trips.size, 0)
  // What a host tells a guest is no more trusted.
  const { terrain, build } = sim
  for (const pos of [new Vector3(900, 5, 900), new Vector3(NaN, 0, 0)]) build.tell({ type: 'home', by: 0, pos })
  build.tell({ type: 'home', by: 7, pos: startOf(terrain).at })
  assert.equal(sim.homeward.trips.size, 0)
  assert.ok(sim.character.pos.equals(was))
})
