// What is taken away while a guest watches it: nothing here may go on reading the bodies of pieces that have gone. Rapier does not
// forgive that. It fails at the first such reading, and then at every step for good.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { act, type Act } from '../src/core/act.ts'
import { stanceOf } from '../src/core/other.ts'
import { drop, facts, same, seatOf, start, world } from './worlds.ts'

/** A host with a car that has just come off its jack and stands on its wheels, and two guests who see it so. */
async function parked() {
  const w = await world(2, 'island', 3, start),
    { sim } = w.h,
    car = seatOf(sim),
    parts = [...sim.build.mechanism(car.links[0])].map(l => l.part)
  sim.build.release(car.links[0])
  w.run(2)
  for (const p of w.players)
    assert.ok(
      [...p.sim.vehicles.wheels.values()].some(s => s.contact),
      'it stands on its wheels for the guest too',
    )
  const alike = () => {
    w.run(1)
    for (const p of w.players) same(sim, p.sim, 0.05)
  }
  return { w, sim, car, parts: [...new Set(parts)].filter(p => !p.def.jack), alike }
}

test('the owner clears the island while a car stands on it, and the guests go on', async () => {
  const { w, sim, alike } = await parked()
  sim.build.clear()
  alike()
  assert.equal(w.players[0].sim.build.parts.size, 0)
  assert.equal(await w.ask(w.players[0], drop(w.players[0].sim, 'brick-2x4', -5, 5)), '', 'and can build')
})

test('a car is taken away in a single frame', async () => {
  const { sim, parts, alike } = await parked()
  for (const p of parts) if (sim.build.parts.has(p.id)) sim.build.remove(p)
  alike()
})

test('a car is stripped to an axle with its wheels, and then those go', async () => {
  const { w, sim, parts, alike } = await parked(),
    last = new Set(parts.filter(p => p.def.wheel || p.def.axle))
  for (const p of parts) if (!last.has(p)) sim.build.remove(p)
  alike()
  w.run(1)
  for (const p of last) if (sim.build.parts.has(p.id)) sim.build.remove(p)
  alike()
})

test('a car goes back on a jack, where its wheels are made again under their old numbers', async () => {
  const { w, sim, car, parts, alike } = await parked(),
    wheels = parts.filter(p => p.def.wheel),
    theirs = w.players.map(p => wheels.map(x => p.sim.build.parts.get(x.id)))
  // It has been driven a little way, or it would go back to the very same place and need no new pieces.
  for (const g of sim.vehicles.machineOf(car)!.groups) {
    const { x, y, z } = g.body.translation()
    g.body.setTranslation({ x: x + 2, y, z: z + 1 }, true)
  }
  w.run(1)
  assert.equal(
    act(sim, { id: 0, pos: sim.character.pos, seat: null, here: true }, {
      do: 'lift',
      at: [car.id, 0],
      color: 1,
    } as Act).why,
    '',
  )
  assert.ok(
    wheels.every(p => sim.build.parts.has(p.id) && sim.build.parts.get(p.id) !== p),
    'other pieces with the same numbers',
  )
  alike()
  w.players.forEach((p, n) =>
    wheels.forEach((x, i) => assert.notEqual(p.sim.build.parts.get(x.id), theirs[n][i], 'the guest has new ones too')),
  )
  // And down again: the copy follows the new ones.
  sim.build.release(sim.build.parts.get(car.id)!.links[0])
  w.run(2)
  alike()
  for (const p of w.players)
    for (const [id, s] of p.sim.vehicles.wheels)
      assert.equal(s.part, p.sim.build.parts.get(id), 'no wheel is an old one')
  assert.ok(facts(sim).length)
})

test('whoever stands on a build that goes while their line is down is still heard when it is back', async () => {
  const { w, sim, car } = await parked(),
    [bo] = w.players,
    c = bo.sim.character
  for (let i = 0; i < 90 && !c.on; i++) {
    if (i % 30 === 0) c.teleport(bo.sim.build.worldPose(bo.sim.build.parts.get(car.id)!.links[0]).pos.setY(4))
    w.run(1 / 30)
  }
  assert.ok(c.on, 'they stand on the car')
  w.cuts[0](true)
  sim.build.clear()
  w.run(0.5)
  w.cuts[0](false)
  w.run(1)
  same(sim, bo.sim)
})

test('what the owner stands on is swept away at the end of a step, and the game goes on for everybody', async () => {
  // As when the pieces of a broken fort are cleared away in a siege: after the figures have moved, before anybody is told where they are.
  const { w, sim, car } = await parked(),
    c = sim.character
  for (let i = 0; i < 90 && !c.on; i++) {
    if (i % 30 === 0) c.teleport(sim.build.worldPose(car.links[0]).pos.setY(4))
    w.run(1 / 30)
  }
  assert.ok(c.on, 'they stand on the car')
  sim.build.clear()
  const s = stanceOf(c, {}, sim.worms, sim.eagles)
  assert.deepEqual(
    [s.on, s.p],
    [undefined, c.pos.toArray().map(v => Math.round(v * 1000) / 1000)],
    'it says where in the world',
  )
  w.host.tick(1 / 60)
  w.run(1)
  for (const p of w.players) same(sim, p.sim)
})
