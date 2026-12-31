// The lever of a hoist: what pulling it does, and what is left when the thing has gone up.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import { act } from '../src/core/act.ts'
import type { SaveData } from '../src/core/build.ts'
import { PART_BY_ID } from '../src/core/catalog.ts'
import { stock } from '../src/core/pit.ts'
import { LASTS, LET_GO, poseOn, STRAY, swayOf, WAIT } from '../src/core/puzzles/rig.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import { footAt } from '../src/core/terrain/doors.ts'
import { run } from './help.ts'
import { AX, AZ, BERTH, BIG, door, FAR, FLOOR, kept, loose, SMALL, STONE } from './hoisting.ts'
import { alone, CRATE, hang, hoist, lay, OVER, PLANK, pull, RAISES, rock, SHORT, SHUTTER, TILTS, who } from './rigs.ts'

await RAPIER.init()

/** Whether anything but the character is solid in a box, given by its middle and half its sides, in the rock's own meters. */
const solid = (s: Sim, [x, y, z]: number[], [hx, hy, hz]: number[]) =>
  s.physics.intersectionWithShape(
    { x: AX + x, y, z: AZ + z },
    { x: 0, y: 0, z: 0, w: 1 },
    new RAPIER.Cuboid(hx, hy, hz),
    undefined,
    undefined,
    s.character.collider,
  ) !== null

test('the lever is pulled from beside it, and says why it does nothing', () => {
  const s = alone(),
    h = hoist(s, SHUTTER),
    at = h.rig.lever,
    PULL = { do: 'pull', rig: SHUTTER } as const
  assert.equal(act(s, { ...who(at.clone().add(new Vector3(0, 0, 3.4))), here: true }, PULL).why, FAR)
  assert.equal(act(s, { ...who(at), here: true }, { do: 'pull', rig: 'kestrel-rock/winch' }).why, FAR)
  assert.equal(act(s, { ...who(at), seat: [...h.rig.parts][0] }, PULL).why, FAR, 'nor from a seat')
  // Somebody else's copy of the world is a little behind: they get more room.
  assert.equal(act(s, who(at.clone().add(new Vector3(0, 0, 3.4))), PULL).why, '')
  assert.equal(h.rig.play?.outcome, 'short', 'an empty rail is too little')
  assert.equal(pull(s, SHUTTER), WAIT)
  run(s, LASTS.short + 0.1)
  // Something fixed to it that is no lifting piece: nothing moves until it is gone.
  lay(s, SHUTTER, RAISES)
  const stray = s.build.place('brick-1x1', 0, poseOn(h.rig, PART_BY_ID.get('brick-1x1')!, 0), null)
  assert.ok(stray, 'put there by something that does not ask')
  run(s, 0.1)
  assert.equal(h.rig.stray, 1)
  assert.equal(pull(s, SHUTTER), STRAY)
  assert.ok(!h.solved)
  s.build.remove(stray)
  run(s, 0.1)
  assert.equal(pull(s, SHUTTER), '')
  assert.equal(h.rig.play?.outcome, 'up')
})

test('too little strains and settles, too much jumps and is let down, out of balance tips: all is left as it was', () => {
  const s = alone(),
    h = hoist(s, SHUTTER),
    { rig } = h,
    heard: string[] = []
  s.puzzles.hoists.listeners.push((at, outcome) => heard.push(`${at.spec.id} ${outcome}`))
  const told: unknown[] = []
  s.build.listeners.push(e => e.type === 'pull' && told.push([e.rig, e.outcome, e.on.length]))
  for (const [on, outcome, lift, rise, tilt] of [
    // Leaning at rest, its light end is a little up already: these are from there.
    // Its foot stands 0.14 m under the floor of the hall: over that it is strained up more than a hand's breadth, and jumps 0.3 m and into its springs.
    [SHORT, 'short', 1416, 0.14 + 0.15, 0],
    [OVER, 'over', 2333, 0.14 + 0.306 + 0.06, 0],
    // Its left end comes up some 0.45 m over the floor, and its right end only to it.
    [TILTS, 'tilt', 1915, 0.14 + 0.23, -0.0216],
  ] as const) {
    assert.deepEqual(
      lay(s, SHUTTER, on),
      on.map(() => ''),
    )
    run(s, 2)
    const lean = rig.lean,
      rest = swayOf(rig, s.time).rise
    assert.equal(pull(s, SHUTTER), '', outcome)
    assert.deepEqual([rig.play!.outcome, rig.play!.lift, rig.play!.lifted.length], [outcome, lift, on.length])
    // While it plays nothing is built on it or taken off it, and the lever waits.
    assert.equal(hang(s, SHUTTER, [SMALL, 10]), WAIT)
    assert.equal(act(s, who(h.at), { do: 'remove', id: rig.on[0].part.id }).why, WAIT)
    assert.equal(pull(s, SHUTTER), WAIT)
    let most = 0,
      tip = 0
    run(s, LASTS[outcome] - 0.05, () => {
      const sway = swayOf(rig, s.time)
      most = Math.max(most, sway.rise - rest)
      if (Math.abs(sway.tilt - lean) > Math.abs(tip)) tip = sway.tilt - lean
    })
    assert.ok(Math.abs(most - rise) < 0.02, `${outcome} goes up ${most.toFixed(3)} m`)
    // A knock against the stops rattles it a little.
    assert.ok(Math.abs(tip - tilt) < 0.007, `${outcome} tips ${tip.toFixed(3)}`)
    assert.ok(rig.moving, 'and whoever draws it is told to look again')
    run(s, 0.2)
    assert.deepEqual(swayOf(rig, s.time), { rise: Math.abs(rig.lean) * rig.half, tilt: rig.lean }, 'back where it was')
    assert.deepEqual([h.solved, door(s, SHUTTER).open, rig.on.length, kept(s)], [false, 0, on.length, 13])
    assert.equal(hang(s, SHUTTER, [SMALL, 10]), '', 'and it can be built on again')
    assert.equal(act(s, who(h.at), { do: 'remove', id: rig.on.at(-1)!.part.id }).why, '')
  }
  assert.deepEqual(heard, ['great-shutter short', 'great-shutter over', 'great-shutter tilt'])
  assert.deepEqual(told, [
    [SHUTTER, 'short', 2],
    [SHUTTER, 'over', 3],
    [SHUTTER, 'tilt', 3],
  ])
  // A rail that is heavy on one side leans a little that way at rest: the gauge of its balance.
  lay(s, SHUTTER, TILTS)
  run(s, 2)
  assert.ok(rig.lean < -0.0005 && rig.lean > -0.006, `leans ${rig.lean}`)
  lay(s, SHUTTER, RAISES)
  run(s, 2)
  assert.ok(Math.abs(rig.lean) < 0.0001, `level, it leans ${rig.lean}`)
})

test('a load without a light end is heaved up by one side and then the other when the lift is too little', () => {
  const s = alone(),
    CRATE = 'kestrel-rock/test-crate',
    { rig } = hoist(s, CRATE)
  lay(s, CRATE, [[SMALL, 2]])
  run(s, 2)
  assert.equal(pull(s, CRATE), '')
  assert.equal(rig.play!.outcome, 'short')
  let right = 0,
    left = 0
  run(s, LASTS.short - 0.05, () => {
    const { rise, tilt } = swayOf(rig, s.time)
    // The side that is down stays on the floor, and does not go into it.
    assert.ok(Math.abs(rise - Math.abs(tilt) * rig.half) < 1e-9)
    right = Math.max(right, tilt * 2 * rig.half)
    left = Math.max(left, -tilt * 2 * rig.half)
  })
  assert.ok(right > 0.25 && right < 0.32, `its right side comes up ${right.toFixed(3)} m`)
  assert.ok(left > 0.25 && left < 0.32, `its left side comes up ${left.toFixed(3)} m`)
  run(s, 0.2)
  assert.deepEqual(swayOf(rig, s.time), { rise: 0, tilt: 0 }, 'back where it was')
})

test('the right pieces and the lever raise it for good: the rail and what lifted it go up with it and leave the world', () => {
  const s = alone(),
    h = hoist(s, SHUTTER),
    { rig } = h,
    d = door(s, SHUTTER),
    berth = s.berths.of(BERTH)!,
    before = loose(s)
  assert.ok(!s.berths.open(berth))
  lay(s, SHUTTER, RAISES)
  run(s, 3)
  assert.equal(pull(s, SHUTTER), '')
  assert.ok(h.solved && s.terrain.solved.has(SHUTTER) && s.terrain.fresh.has(SHUTTER))
  assert.ok(s.berths.open(berth), 'the Windhover can be had')
  assert.deepEqual([kept(s), loose(s)], [6, before], 'its rail, its frame and the three that lifted it are gone')
  assert.deepEqual(
    rig.play!.lifted.map(l => [l.id, l.at, !!l.spread]),
    [
      [STONE, 1.5, false],
      [BIG, 3.5, true],
      [STONE, 7.5, false],
    ],
    'and are remembered for whoever draws them going up',
  )
  assert.equal(pull(s, SHUTTER), 'It is up already')
  assert.notEqual(hang(s, SHUTTER, [SMALL, 1]), '', 'there is no rail to build on')
  run(s, 5)
  assert.ok(d.open > 0.3 && d.open < 0.6, `on its way: ${d.open}`)
  assert.ok(rig.moving)
  run(s, d.seconds - 5 + LET_GO + 0.5)
  assert.equal(d.open, 1)
  assert.ok(Math.abs(footAt(d) - d.y - 8.84) < 1e-6, 'its foot is at the lintel')
  assert.ok(!rig.moving)
  // The other two are as they were.
  assert.deepEqual([hoist(s, CRATE).solved, hoist(s, PLANK).solved, door(s, CRATE).open], [false, false, 0])
  // Saved and loaded, it is up at once, and no rail is put up again.
  const save = JSON.parse(JSON.stringify(s.build.save())) as SaveData,
    later = new Sim(RAPIER, new Terrain('island', [rock]))
  later.build.load(save)
  stock(later, [rock.id, CRATE, PLANK, SHUTTER])
  run(later, 0.2)
  assert.deepEqual(
    [hoist(later, SHUTTER).solved, door(later, SHUTTER).open, kept(later), later.terrain.fresh.size],
    [true, 1, 6, 0],
  )
  // Nor for somebody whose save does not say what had been put up.
  const bare = new Sim(RAPIER, new Terrain('island', [rock]))
  bare.build.load(save)
  stock(bare, [rock.id])
  assert.equal(kept(bare), 6)
  // Starting the world over brings it back.
  later.build.clear()
  stock(later)
  run(later, d.seconds + 0.5)
  assert.deepEqual([hoist(later, SHUTTER).solved, door(later, SHUTTER).open, kept(later)], [false, 0, 13])
})

test('a thing that has been raised is solid where it hangs, and leaves the floor under it free', () => {
  const s = alone(),
    lever = hoist(s, SHUTTER).rig.lever
  // Shut, the shutter fills its doorway, and its lever stands in the way that it will open.
  assert.ok(solid(s, [10.5, FLOOR + 4, -61.65], [9, 3, 0.05]))
  assert.ok(solid(s, [lever.x - AX, FLOOR + 0.5, lever.z - AZ], [0.05, 0.3, 0.05]), 'a lever is there to walk into')
  lay(s, SHUTTER, RAISES)
  assert.equal(pull(s, SHUTTER), '')
  run(s, 12)
  assert.ok(!solid(s, [10.5, FLOOR + 4.03, -61], [10.2, 3.97, 1.6]), 'nothing is left in the doorway, nor before it')
  assert.ok(solid(s, [10.5, FLOOR + 8.84 + 4, -61.65], [9, 3, 0.05]), 'it hangs over the doorway')
  // The crate goes up 2.4 m and stays there: under it there is room to stand, and it can be bumped into.
  assert.ok(solid(s, [-1.9, FLOOR + 0.5, -39.9], [0.3, 0.3, 0.3]))
  lay(s, CRATE, [
    [SMALL, 1],
    [SMALL, 4],
  ])
  assert.equal(pull(s, CRATE), '')
  assert.equal(hoist(s, CRATE).rig.play!.outcome, 'up')
  run(s, 5)
  assert.ok(!solid(s, [-1.5, FLOOR + 1.1, -39.9], [0.85, 1.05, 1.2]), 'under the crate')
  assert.ok(solid(s, [-1.9, FLOOR + 2.4 + 0.5, -39.9], [0.3, 0.3, 0.3]), 'the crate itself')
  assert.deepEqual([...s.terrain.solved].sort(), [SHUTTER, CRATE].sort())
})
