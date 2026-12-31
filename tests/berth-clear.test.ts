// Nothing lies in the Emberkeel's way: neither in her berth when she is laid there, nor in the hall when she sails.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import { act } from '../src/core/act.ts'
import { inBerth } from '../src/core/boatyard.ts'
import type { Part } from '../src/core/build.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import { tow } from '../src/core/towing.ts'
import { run } from './help.ts'
import {
  KEY,
  PIECES_OF_HER,
  SOLVED,
  TAKE,
  adrift,
  alone,
  apart,
  docked,
  go,
  me,
  poses,
  ship,
  take,
  touching,
} from './dock.ts'

for (const [what, id, east, south, bow] of [
  ['a friend’s Emberkeel that has not sailed yet', 'emberkeel', 0, 0, -Math.PI / 2],
  ['a skiff parked in the berth', 'plans', 3, 0.6, 0],
  ['a ship half out of the berth', 'emberkeel', 14, 0.4, -Math.PI / 2],
] as const)
  test(`she is never laid into ${what}`, () => {
    // She is promised while everybody is still on Green Isle, which is how two ships once came to lie in one another.
    const sim = new Sim(RAPIER, new Terrain('island')),
      b = sim.berths.of(KEY)!
    sim.terrain.solve([SOLVED], true)
    sim.berths.want(0, KEY, true)
    run(sim, 1)
    assert.ok(sim.terrain.berthed.has(KEY) && !ship(sim), 'promised, and not there yet')
    sim.terrain.ensure(b.x, b.z, 40)
    const other = adrift(sim, id, east, south, bow),
      start = poses(sim, other)
    go(sim, 49.9, 1.6, -6.2)
    run(sim, 20, () => assert.ok(!ship(sim), 'not while it lies there'))
    const [moved] = apart(start, poses(sim, other))
    console.log(`  in 20 s it moved ${moved.toFixed(2)} m`)
    assert.ok(moved < 1.5, 'and it is not thrown about')
    assert.notEqual(act(sim, me(sim), TAKE).why, '', 'nor can she be taken out from under it')
    assert.equal(sim.build.parts.size, other.length)
    // It goes, and then she comes.
    sim.build.clear()
    run(sim, 14)
    assert.equal(ship(sim)?.length, PIECES_OF_HER)
    assert.ok(alone(sim))
  })

test('boats left in the hall are out of her way before she sails: two at the pier, and more beside the arch', () => {
  const sim = docked(),
    left = [
      ['launch', 32, 0, 0],
      ['plans', 23, 0.6, -Math.PI / 2],
      ['launch', 14.5, 0.2, Math.PI / 2],
      ['launch', 38, 0.4, 0],
    ].map(([id, x, z, bow]) => adrift(sim, id as string, x as number, z as number, bow as number)),
    seats = left.map(p => p.find(q => q.def.seat)!),
    whereIs = (p: Part) => sim.build.worldPose(p.links[0]).pos,
    pier = sim.terrain.piers.find(p => p.land)!
  // Somebody sits in the last of them, and it is theirs to move.
  run(sim, 1)
  sim.others.set(3, { ...sim.character, id: 3, pos: whereIs(seats[3]).clone(), seat: seats[3] } as never)
  const its = whereIs(seats[3]).clone(),
    pieces = left.map(p => sim.vehicles.machineOf(p.find(q => q.def.seat)!)!.parts.size)
  const { parts } = take(sim)
  sim.others.clear()
  assert.ok(inBerth(sim, pier, false) && inBerth(sim, pier, true), 'both sides of the pier')
  const arch = sim.terrain.havens[0].mouth,
    third = seats
      .slice(0, 3)
      .map(whereIs)
      .find(p => p.distanceTo(new Vector3(pier.x, 0, pier.z)) > 20)!
  assert.ok(third.x > arch.x + 30 && Math.abs(third.z - arch.z) > 15, 'beside the way in')
  assert.ok(whereIs(seats[3]).distanceTo(its) < 0.5)
  sim.build.remove(seats[3])
  let hit = 0
  run(sim, 12, () => {
    hit += touching(sim, left.slice(0, 3).flat()).length
  })
  left.slice(0, 3).forEach((p, n) => {
    assert.equal(sim.vehicles.machineOf(seats[n])!.parts.size, pieces[n], 'whole')
    const up = new Vector3(0, 1, 0).applyQuaternion(sim.build.worldPose(p[0].links[0]).quat).y
    assert.ok(up > 0.9, 'and the right way up')
  })
  assert.equal(hit, 0, 'they touch nothing where they lie')
  assert.equal(parts.length, PIECES_OF_HER)
})

test('a boat that lies beside the arch already is not in the place of the next one', () => {
  const sim = docked(),
    pier = sim.terrain.piers.find(p => p.land)!,
    whereIs = (p: Part) => sim.build.worldPose(p.links[0]).pos,
    seatOf = (parts: Part[]) => parts.find(p => p.def.seat)!,
    left = [adrift(sim, 'launch', 32, 0, 0), adrift(sim, 'launch', 23, 0.6, 0), adrift(sim, 'launch', 14.5, 0.2, 0)],
    pieces = left[0].length
  run(sim, 1)
  tow(sim, pier.land!)
  assert.ok(inBerth(sim, pier, false) && inBerth(sim, pier, true), 'both sides of the pier are in use')
  run(sim, 3)
  // The next to take her finds one more boat in the hall.
  left.push(adrift(sim, 'launch', 32, 0, 0))
  run(sim, 1)
  tow(sim, pier.land!)
  const spots = left.map(p => whereIs(seatOf(p)).clone())
  spots.forEach((a, i) =>
    spots.slice(0, i).forEach(b => assert.ok(a.distanceTo(b) > 5, `boats ${a.distanceTo(b).toFixed(2)} m apart`)),
  )
  run(sim, 5)
  for (const p of left) assert.equal(sim.vehicles.machineOf(seatOf(p))?.parts.size, pieces, 'whole')
})
