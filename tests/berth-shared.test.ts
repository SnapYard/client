// The Emberkeel’s berth after a reload, and with friends.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { act } from '../src/core/act.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import { IDLE } from '../src/core/vehicle.ts'
import { isPatch } from '../src/net/messages.ts'
import { apart, docked, go, KEY, me, PIECES_OF_HER, poses, ship, SOLVED, TAKE, take } from './dock.ts'
import { drive, run } from './help.ts'
import { world } from './worlds.ts'

test('a reload keeps her where she was left, and the berth empty for whoever has her', () => {
  const sim = docked(),
    { seat, parts } = take(sim)
  drive(sim, seat).throttle = 1
  run(sim, 12)
  const saved = JSON.parse(JSON.stringify(sim.build.save())) as ReturnType<typeof sim.build.save>,
    was = poses(sim, parts)
  assert.equal(JSON.stringify(saved).includes('berthed'), false, 'a save needs nothing new')
  // Her finder's browser remembers that she is theirs, so nothing is wanted.
  const again = new Sim(RAPIER, new Terrain('island'))
  again.build.load(saved)
  const back = parts.map(p => again.build.parts.get(p.id)!)
  assert.ok(apart(was, poses(again, back))[0] < 0.01)
  assert.ok(again.terrain.solved.has(SOLVED))
  go(again, 49.9, 1.6, -6.2)
  run(again, 14)
  assert.equal(ship(again), null)
  assert.equal(again.terrain.berthed.size, 0)
  // One who had not taken her yet finds her there after a reload.
  const other = docked()
  const later = new Sim(RAPIER, new Terrain('island'))
  later.build.load(JSON.parse(JSON.stringify(other.build.save())) as typeof saved)
  later.berths.want(0, KEY, true)
  go(later, 49.9, 1.6, -6.2)
  run(later, 1)
  assert.equal(ship(later)?.length, PIECES_OF_HER)
  assert.equal(act(later, me(later), TAKE).why, '')
})

test('friends see one ship: whoever takes her has her, and another is there for the next', async () => {
  const w = await world(1, 'island', 3, h => h.sim.terrain.solve([SOLVED], true)),
    [bo] = w.players,
    stand = (s: Sim) => go(s, 49.9, 1.6, -6.2)
  w.h.sim.berths.want(0, KEY, true)
  stand(w.h.sim)
  stand(bo.sim)
  w.run(3)
  assert.equal(await w.ask(bo, { do: 'want', find: KEY, on: true }), '')
  w.run(1)
  // The guest has the very same ship at the berth, floating by itself.
  const gap = apart(poses(w.h.sim, ship(w.h.sim)!), poses(bo.sim, ship(bo.sim)!))
  console.log(`  before: ${(gap[0] * 100).toFixed(1)} cm between what the two see`)
  assert.ok(gap[0] < 0.12)
  // The host takes her. The friend sees the real one in her place.
  const { seat } = take(w.h.sim)
  w.h.seat = seat
  w.run(0.5)
  assert.ok(!ship(bo.sim))
  assert.equal(bo.sim.build.parts.size, PIECES_OF_HER)
  const same = apart(poses(w.h.sim, [...w.h.sim.build.parts.values()]), poses(bo.sim, [...bo.sim.build.parts.values()]))
  assert.ok(same[0] < 0.2, `${same[0]}`)
  assert.match((await w.ask(bo, TAKE)) ?? '', /taking it out/)
  w.h.controls = { ...IDLE, throttle: 1 }
  w.run(16)
  w.h.controls = { ...IDLE }
  stand(bo.sim)
  w.run(14)
  assert.equal(ship(bo.sim)?.length, PIECES_OF_HER, 'another for the friend')
  assert.equal(await w.ask(bo, TAKE), '')
  w.run(0.5)
  assert.equal(w.h.sim.build.parts.size, PIECES_OF_HER * 2)
  assert.equal(ship(bo.sim), null)
  // Nobody wants one now. A guest who goes away wants nothing either.
  w.run(16)
  assert.equal(w.h.sim.terrain.berthed.size, 0)
  assert.ok(isPatch({ gone: [], groups: [], parts: [], edges: [], berthed: [KEY] }))
  assert.ok(!isPatch({ gone: [], groups: [], parts: [], edges: [], berthed: [7] }))
})
