// The rail of a hoist: where it stands, what goes on it, and what pointing at it means.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Vector3 } from 'three'
import { act } from '../src/core/act.ts'
import { PART_BY_ID } from '../src/core/catalog.ts'
import { surveyDestination } from '../src/core/destination-land.ts'
import { Orientation } from '../src/core/orientation.ts'
import { NO_MORE, NOT_TRAY, ON_RAIL, poseOn, SQUARE, TAKEN } from '../src/core/puzzles/rig.ts'
import { STUD } from '../src/core/units.ts'
import { run } from './help.ts'
import { AX, BIG, door, FLOOR, kept, SMALL, STONE } from './hoisting.ts'
import { alone, CRATE, hang, hoist, lay, PLANK, RAISES, rock, SHUTTER, who } from './rigs.ts'

test('three rails stand on the rock, each a hand’s reach above the floor, with its lever beside it', () => {
  const s = alone()
  assert.deepEqual(
    s.puzzles.hoists.list.map(h => [h.key, h.rig.studs.length, h.rig.door?.key, h.solved]),
    [
      [CRATE, 4, 'kestrel-rock/crate', false],
      [PLANK, 8, 'kestrel-rock/plank', false],
      [SHUTTER, 10, 'kestrel-rock/shutter', false],
    ],
  )
  for (const { rig, spec } of s.puzzles.hoists.list) {
    assert.ok(Math.abs(rig.studs[0].y - FLOOR - 0.98) < 0.01, `the rail of ${spec.id} is at ${rig.studs[0].y}`)
    assert.ok(Math.abs(rig.lever.y - FLOOR) < 0.01, `the lever of ${spec.id} stands at ${rig.lever.y}`)
    assert.equal(rig.parts.size, rig.pieces.length, 'every piece of it stands')
    assert.equal(rig.rail.length, rig.plates)
  }
  // The stud over the shutter's weight is in the middle of the shutter.
  assert.ok(Math.abs(hoist(s, SHUTTER).rig.pivot.x - AX - 10.5) < 1e-6)
  assert.equal(kept(s), 13)
})

test('a lever stands out of reach of whoever is spoken to with F, or the survey says so', () => {
  assert.deepEqual(surveyDestination(rock), [])
  // Beside where Wren walks, F would be hers and the lever could not be pulled.
  const near = structuredClone(rock),
    crate = near.puzzles!.find(p => p.id === 'test-crate')!
  assert.ok(crate.kind === 'hoist')
  crate.lever = [0.175, 2.6]
  const said = surveyDestination(near)
  assert.equal(said.length, 1)
  assert.match(
    said[0],
    /^the lever of the hoist test-crate stands 0\.1\d m from where Rigger Wren walks, and F there would speak to them\. Keep it 4\.2 m away$/,
  )
})

test('only lifting pieces of its own tray go on a rail: square on free studs, one to a stud, as many as it has', () => {
  const s = alone(),
    { rig } = hoist(s, SHUTTER)
  assert.equal(hang(s, SHUTTER, ['brick-1x1', 3]), NOT_TRAY)
  assert.equal(hang(s, SHUTTER, ['antigravity-small', 3]), NOT_TRAY, 'nor one that lifts and is not in the tray')
  assert.equal(hang(s, SHUTTER, [SMALL, 5]), SQUARE, 'a stud that something sits on')
  assert.equal(hang(s, SHUTTER, [BIG, 4.5]), SQUARE)
  assert.equal(hang(s, SHUTTER, [BIG, 10.5]), SQUARE, 'half off the end')
  assert.equal(hang(s, SHUTTER, [SMALL, 0]), ON_RAIL, 'on what holds the rail')
  assert.deepEqual(
    lay(s, SHUTTER, [
      [SMALL, 1],
      [SMALL, 2],
      [SMALL, 3],
    ]),
    ['', '', ''],
  )
  assert.equal(hang(s, SHUTTER, [SMALL, 4]), NO_MORE)
  assert.equal(hang(s, SHUTTER, [SMALL, 2]), TAKEN)
  assert.equal(hang(s, SHUTTER, [STONE, 2.5]), TAKEN, 'under a stud that has one on top')
  assert.equal(hang(s, SHUTTER, [STONE, 7.5]), '', 'a lift stone hangs under the rail')
  assert.equal(hang(s, SHUTTER, [BIG, 7.5]), TAKEN, 'and nothing goes over it')
  run(s, 0.1)
  assert.deepEqual(
    rig.on.map(o => [o.id, o.at]),
    [
      [SMALL, 1],
      [SMALL, 2],
      [SMALL, 3],
      [STONE, 7.5],
    ],
  )
  assert.deepEqual([rig.lift, rig.left, rig.stray], [3 * 255 + 499, { [BIG]: 2, [SMALL]: 0, [STONE]: 1 }, 0])
  // Nothing else holds on to anything of it, and the rail's own pieces are nobody's to take.
  const stone = rig.on[3].part,
    top = s.build.worldPose(stone.links[0]).pos
  assert.equal(hang(s, SHUTTER, ['brick-1x1', 0]), NOT_TRAY, 'on what holds the rail')
  assert.equal(act(s, who(top), { do: 'remove', id: [...rig.parts][0].id }).why, 'That belongs to the puzzle')
  // X takes one off, and it is back in the tray.
  assert.equal(act(s, who(top), { do: 'remove', id: rig.on[1].part.id }).why, '')
  run(s, 0.1)
  assert.deepEqual([rig.on.length, rig.left[SMALL], rig.lift], [3, 1, 2 * 255 + 499])
  // Moved along, it has to land as it would have been put.
  const first = rig.on[0].part
  assert.equal(act(s, who(top), { do: 'move', id: first.id, by: [0.35 * 2, 0, 0] }).why, TAKEN)
  assert.equal(act(s, who(top), { do: 'move', id: first.id, by: [0.35 * 4, 0, 0] }).why, SQUARE)
  assert.equal(act(s, who(top), { do: 'move', id: first.id, by: [0.35, 0, 0] }).why, '')
  run(s, 0.1)
  assert.deepEqual(
    rig.on.map(o => o.at),
    [2, 3, 7.5],
  )
  // The other rails know nothing of it, and take only their own.
  assert.equal(hang(s, CRATE, [BIG, 1.5]), NOT_TRAY)
  assert.equal(hoist(s, CRATE).rig.on.length, 0)
})

test('pointing at a rail with a piece of its tray in hand means its top, or its underside for one that hangs', () => {
  const s = alone(),
    { rig } = hoist(s, SHUTTER),
    { hoists } = s.puzzles,
    turned = new Orientation(),
    eye = rig.studs[4].clone().add(new Vector3(0, 0.75, 2.2)),
    stud = (n: number) => rig.studs[0].clone().addScaledVector(rig.right, (n - 1) * STUD),
    // The side of the rail that a builder sees.
    front = (n: number) => stud(n).add(new Vector3(0, -0.07, STUD / 2))
  /** Where the piece would go for somebody who points there: which stud its middle is over, or why it cannot go. */
  const point = (id: string, to: Vector3, put = false) => {
    const d = PART_BY_ID.get(id)!,
      dir = to.clone().sub(eye).normalize(),
      aim = hoists.aim(d, s.snapper.meant(d, eye, dir, 8.5, s.snapper.aim(eye, dir, 8.5), undefined, true)),
      snap = hoists.checked(d, s.snapper.solve(d, turned, aim, eye, dir, 8.5))!
    if (!snap.valid) return snap.reason
    if (put) assert.ok(s.build.place(id, 3, snap.pose, snap.group, snap.clip))
    run(s, 0.05)
    for (let at = 1; at <= 10; at += 0.5) if (poseOn(rig, d, at).pos.distanceTo(snap.world.pos) < 0.01) return at
    return `somewhere else: ${snap.world.pos.toArray()}`
  }
  assert.deepEqual([point(SMALL, stud(3)), point(SMALL, front(3)), point(SMALL, front(10))], [3, 3, 10])
  assert.deepEqual([point(BIG, stud(3.5)), point(BIG, front(3.5)), point(BIG, front(1))], [3.5, 3.5, 1.5])
  // A lift stone holds on by the studs on its top: it goes under, from wherever the rail is pointed at.
  assert.deepEqual([point(STONE, stud(3.5)), point(STONE, front(3.5)), point(STONE, front(10))], [3.5, 3.5, 9.5])
  assert.ok(Math.abs(poseOn(rig, PART_BY_ID.get(STONE)!, 3.5).pos.y - (rig.studs[0].y - 0.42)) < 1e-9)
  // Pointing at the box on the blocked studs means the rail beside it.
  const box = (n: number) => stud(n).add(new Vector3(0, 0.2, STUD / 2))
  assert.deepEqual([point(SMALL, box(5.2)), point(SMALL, box(5.9))], [4, 7])
  // On the second plate of the rail as on the first, and what is put there counts.
  assert.deepEqual([point(BIG, stud(3.5), true), point(STONE, front(7.5), true)], [3.5, 7.5])
  assert.deepEqual(
    rig.on.map(o => [o.id, o.at]),
    [
      [BIG, 3.5],
      [STONE, 7.5],
    ],
  )
  // Pointing at a piece that is on the rail means the rail there, and that is taken.
  const pod = rig.on[0].pos.clone().add(new Vector3(0, 0.2, 0.3)),
    hung = rig.on[1].pos.clone().add(new Vector3(0, 0.1, 0.3))
  assert.deepEqual([point(STONE, pod), point(BIG, hung)], [TAKEN, TAKEN])
  assert.equal(point(STONE, front(1.5), true), 1.5)
  assert.equal(rig.lift, 1915)
  // Anything else is left as it was pointed.
  const brick = PART_BY_ID.get('brick-1x1')!,
    dir = stud(9).sub(eye).normalize(),
    hit = s.snapper.aim(eye, dir, 8.5)
  assert.equal(hoists.aim(brick, hit), hit)
  assert.equal(hoists.checked(brick, s.snapper.solve(brick, turned, hit, eye, dir, 8.5))!.reason, NOT_TRAY)
})

test('what is on a rail stands as it does in use, full and up, and pushes nothing', () => {
  const s = alone(),
    { rig } = hoist(s, SHUTTER),
    colliders = () => s.physics.colliders.len()
  s.character.teleport(new Vector3(rig.studs[2].x, FLOOR + 0.2, rig.studs[2].z + 1.2))
  run(s, 0.5)
  const stood = s.character.pos.clone(),
    before = colliders()
  assert.deepEqual(lay(s, SHUTTER, RAISES), ['', '', ''])
  const made = colliders() - before
  run(s, 4)
  assert.ok(rig.on.every(o => o.part.up))
  const balloon = rig.on.find(o => o.id === BIG)!,
    state = s.vehicles.balloons.get(balloon.part.id)!
  assert.ok(state.fill > 0.99, `the balloon is ${state.fill} full`)
  assert.ok(state.spread.y > 0.5, 'and floats over its pod')
  assert.equal(colliders() - before, made, 'an envelope over a rail is nothing to run into')
  assert.ok(s.character.pos.distanceTo(stood) < 0.02, 'whoever stands under it is left alone')
  assert.ok(
    rig.on.every(o => o.part.links[0].group.fixed),
    'and the rail stays where it is',
  )
  // Putting the right pieces on is not what raises it.
  assert.ok(!hoist(s, SHUTTER).solved)
  assert.equal(door(s, SHUTTER).open, 0)
})
