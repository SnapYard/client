// The rules of a hoist: what its lever does with what is on its rail, what a file may say, and whether it can be raised.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { checkDestination, DESTINATIONS } from '../src/core/destination.ts'
import { checkPuzzle, provePuzzle } from '../src/core/puzzles.ts'
import {
  answersOf,
  checkHoist,
  hoistPieces,
  judge,
  leftIn,
  level,
  liftOf,
  proveHoist,
  solve,
  sums,
  type HoistSpec,
  type Lifting,
} from '../src/core/puzzles/hoist.ts'
import { needle, riderAt } from '../src/core/puzzles/looks.ts'
import { balanceSays, liftSays, nextKind } from '../src/core/puzzles/rig.ts'
import { STUD } from '../src/core/units.ts'

const rock = DESTINATIONS.find(d => d.id === 'kestrel-rock')!,
  [crate, plank, shutter] = ['test-crate', 'long-plank', 'great-shutter'].map(
    id => rock.puzzles!.find(p => p.id === id) as HoistSpec,
  ),
  BIG = 'balloon',
  SMALL = 'balloon-small',
  STONE = 'windhover-core-small',
  on = (...l: [string, number][]): Lifting[] => l.map(([id, at]) => ({ id, at }))

test('a piece lifts what its shelf says, and the lift on a rail is the sum of them', () => {
  assert.deepEqual([BIG, SMALL, STONE, 'brick-2x4', 'nothing'].map(liftOf), [917, 255, 499, 0, 0])
  const some = sums(shutter, on([BIG, 1.5], [STONE, 3.5], [SMALL, 7]))
  assert.equal(some.lift, 1671)
  // Its middle is where the rail would balance on one finger, counted from the weight at stud 4.
  assert.ok(Math.abs(some.off - ((917 * 1.5 + 499 * 3.5 + 255 * 7) / 1671 - 4)) < 1e-9)
  assert.deepEqual(sums(crate, on([SMALL, 1], [SMALL, 4])), { lift: 510, off: 0 }, 'a crate does not care where')
  assert.deepEqual(sums(shutter, []), { lift: 0, off: 0 })
  assert.deepEqual(leftIn(shutter.tray && shutter, on([BIG, 1.5], [STONE, 3.5], [STONE, 7.5])), {
    [BIG]: 1,
    [SMALL]: 3,
    [STONE]: 0,
  })
})

test('one kilogram short does nothing, and the weight itself is enough', () => {
  // One lift stone is 499 kg, and the crate weighs 500.
  assert.equal(judge(crate, on([STONE, 1.5])), 'short')
  assert.equal(liftSays(crate, 499), '1 kg short')
  assert.equal(judge({ ...crate, load: 499 }, on([STONE, 1.5])), 'up')
  assert.equal(liftSays({ ...crate, load: 499 }, 499), 'Enough lift')
  assert.equal(judge(crate, []), 'short')
  assert.equal(liftSays(crate, 0), '500 kg short')
})

test('the most that it takes is still right, and one kilogram more is too much', () => {
  // The shutter takes 2050 kg. Two balloons and a small one are 2089.
  const much = on([BIG, 1.5], [BIG, 3.5], [SMALL, 7])
  assert.equal(sums(shutter, much).lift, 2089)
  assert.equal(judge(shutter, much), 'over')
  assert.equal(liftSays(shutter, 2089), '39 kg too many')
  assert.equal(liftSays(shutter, 2051), '1 kg too many')
  assert.equal(liftSays(shutter, 2050), 'Enough lift')
  assert.notEqual(judge({ ...shutter, most: 2089 }, much), 'over')
  assert.equal(judge({ ...shutter, most: 2088 }, much), 'over')
  // Too much is said before out of balance, and too little before both.
  assert.equal(judge({ ...shutter, load: 2090, most: 2090 }, much), 'short')
})

test('enough lift rises only with its middle over the weight, to the tolerance and no further', () => {
  // 0.137 studs to the right of the middle of the shutter, which allows 0.15.
  const near = on([BIG, 1.5], [STONE, 3.5], [SMALL, 9], [SMALL, 10]),
    { lift, off } = sums(shutter, near)
  assert.equal(lift, 1926)
  assert.ok(Math.abs(off - 0.137) < 0.001, `off by ${off}`)
  assert.equal(judge(shutter, near), 'up')
  assert.equal(judge({ ...shutter, tolerance: 0.13 }, near), 'tilt')
  assert.equal(judge({ ...shutter, tolerance: off }, near), 'up', 'the tolerance itself is level')
  assert.equal(judge({ ...shutter, tolerance: off - 0.001 }, near), 'tilt')
  assert.deepEqual(
    [level(shutter, 0.15), level(shutter, -0.15), level(shutter, 0.151), level(shutter, -0.151)],
    [true, true, false, false],
  )
  // Too far left, as the read-out says it.
  const left = on([BIG, 1.5], [STONE, 3.5], [STONE, 7.5]),
    far = sums(shutter, left)
  assert.equal(judge(shutter, left), 'tilt')
  assert.equal(balanceSays(shutter, far.lift, far.off), '0.4 studs too far left')
  assert.equal(balanceSays(shutter, lift, off), 'Level')
  assert.equal(balanceSays(shutter, 1416, 1.24), '1.2 studs too far right')
  assert.equal(balanceSays(shutter, 0, 0), '', 'nothing to say of an empty rail')
  assert.equal(balanceSays(crate, 510, 0), '', 'nor of one that does not care')
})

test('the crate rises with one set of pieces, the plank three ways and the shutter ten', () => {
  const c = solve(crate),
    p = solve(plank),
    s = solve(shutter)
  assert.deepEqual([c.sets, c.proved], [['balloon-small+balloon-small'], true])
  assert.equal(c.answers, c.enough, 'wherever they stand')
  assert.deepEqual([p.answers, p.enough, p.sets], [3, 42, ['balloon-small+windhover-core-small']])
  assert.deepEqual([s.answers, s.enough, s.sets.length], [10, 150, 2])
  assert.equal(answersOf(shutter), '10 of 150 ways with enough lift raise it, with 2 sets of pieces')
  assert.equal(answersOf(crate), '6 of 6 ways with enough lift raise it, with 1 set of pieces')
  for (const spec of [crate, plank, shutter]) assert.deepEqual(provePuzzle(spec, 'p'), [])
  // Every answer that is counted is one that the lever takes.
  assert.equal(judge(plank, on([SMALL, 2], [STONE, 3.5])), 'up')
  assert.equal(judge(plank, on([SMALL, 3], [STONE, 3.5])), 'tilt')
  assert.equal(judge(shutter, on([STONE, 1.5], [BIG, 3.5], [STONE, 7.5])), 'up')
})

test('a hoist that nothing in its tray could raise is refused, and so is one too big to prove', () => {
  assert.deepEqual(proveHoist({ ...shutter, load: 2040, most: 2050 }, 'p'), [
    'p cannot be raised with what is in its tray: change load, most, center or the tray',
  ])
  assert.deepEqual(proveHoist({ ...shutter, center: 9.5 }, 'p'), [
    'p cannot be raised with what is in its tray: change load, most, center or the tray',
  ])
  const vast = { ...shutter, rail: 16, blocked: undefined, tray: { [SMALL]: 6, [BIG]: 6, [STONE]: 6 }, most: 9000 }
  assert.deepEqual(proveHoist(vast, 'p'), [
    'p has too many ways to lay its pieces to prove: give it a shorter rail or a smaller tray',
  ])
  // The whole file says so too.
  const bad = { ...rock, puzzles: rock.puzzles!.map(p => (p === shutter ? { ...shutter, load: 2040 } : p)) }
  assert.ok(checkDestination(bad).some(s => s.includes('cannot be raised')))
  assert.deepEqual(checkDestination(rock), [])
})

test('what is wrong with the file of a hoist is said in plain words', () => {
  const wrong = (change: object) => checkHoist({ ...shutter, ...change }, 'p')
  assert.deepEqual(checkHoist(shutter, 'p'), [])
  assert.deepEqual(wrong({ tray: { 'brick-2x4': 1 } }), [
    'p.tray: brick-2x4 lifts nothing. Only pieces that lift go in a tray',
  ])
  assert.deepEqual(wrong({ tray: { wings: 1 } }), ['p.tray: the name wings: there is no piece called wings'])
  assert.deepEqual(wrong({ most: 1800 }), ['p.most is less than load: nothing could raise it'])
  const { tolerance: _, ...loose } = shutter
  assert.deepEqual(checkHoist(loose, 'p'), ['p needs center and tolerance together, or neither'])
  assert.deepEqual(wrong({ blocked: [5, 11] }), ['p.blocked: the rail has no stud 11'])
  assert.deepEqual(wrong({ blocked: [5, 5] }), ['p.blocked names a stud twice'])
  assert.deepEqual(wrong({ center: 11 }), ['p.center is past the end of the rail'])
  assert.deepEqual(wrong({ at: [9.3, -60.025] }), [`p.at is off the studs: use whole multiples of ${STUD / 2}`])
  assert.deepEqual(wrong({ frame: [['plate-1x6', 'Dark Gray', 2.5, 0.5, 0, 1]] }), [
    'p.frame[0] is in the way of stud 3 of the rail: move it, or add the stud to blocked',
  ])
  assert.deepEqual(wrong({ rail: 17 }), ['p.rail should be a whole number from 2 to 16'])
  assert.ok(wrong({ lever: [20, 0] }).length)
  assert.ok(wrong({ was: ['Wind Wall'] }).length)
  assert.ok(wrong({ surprise: 1 }).length, 'a field that nobody knows')
})

test('a puzzle of a kind that nobody knows is refused, and is never taken for another kind', () => {
  const said = checkPuzzle({ ...shutter, kind: 'winch' }, 'p')
  assert.equal(said.length, 1)
  assert.match(said[0], /^p\.kind should be one of: .*hoist/)
  // A destination whose hoist opens nothing that rises, or stands in for a puzzle that is still there.
  const sunk = { ...rock, doors: rock.doors!.map(({ rises: _, ...d }) => d) },
    twice = { ...rock, puzzles: rock.puzzles!.map(p => (p === shutter ? { ...shutter, was: ['long-plank'] } : p)) }
  assert.ok(
    checkDestination(sunk).some(s => /great-shutter/.test(s) && /rises/.test(s)),
    checkDestination(sunk).join(),
  )
  assert.ok(
    checkDestination(twice).some(s => /long-plank/.test(s)),
    checkDestination(twice).join(),
  )
})

test('its rail is plates one stud deep, held by its frame, with a box on every blocked stud', () => {
  const { back, picture } = hoistPieces(shutter)
  assert.deepEqual(
    back.map(l => l.def.id),
    ['plate-1x8', 'plate-1x2', 'plate-1x6', 'plate-1x6'],
  )
  assert.deepEqual(
    picture.map(l => l.def.id),
    ['brick-1x2', 'brick-1x2', 'tile-1x2'],
  )
  assert.equal(hoistPieces(crate).picture.length, 0)
})

test('C gives the first kind that the tray has some left of, then the next, and round again', () => {
  const rig = { spec: shutter, left: { ...shutter.tray } }
  assert.equal(nextKind(rig), BIG)
  assert.equal(nextKind(rig, BIG), SMALL)
  assert.equal(nextKind(rig, SMALL), STONE)
  assert.equal(nextKind(rig, STONE), BIG)
  assert.equal(nextKind(rig, 'brick-2x4'), BIG, 'whatever else is in hand')
  // With both balloons on the rail the small ones come first, and a kind that has run out is passed over.
  rig.left[BIG] = 0
  assert.deepEqual(
    [nextKind(rig), nextKind(rig, SMALL), nextKind(rig, STONE), nextKind(rig, BIG)],
    [SMALL, STONE, SMALL, SMALL],
  )
  rig.left[STONE] = 0
  assert.equal(nextKind(rig, SMALL), SMALL, 'the only kind left stays in hand')
  rig.left[SMALL] = 0
  assert.equal(nextKind(rig), undefined)
  assert.equal(nextKind(rig, SMALL), undefined)
})

test('the dial is in its green exactly while there is enough lift, and never goes back as more is added', () => {
  const p = { load: 1900, most: 2050 },
    at = (kg: number) => needle(p, kg, 12, 115)
  assert.equal(at(0), -115, 'an empty rail')
  assert.ok(at(1899) < -12 && at(2051) > 12, 'a kilogram either way is out of the green')
  assert.equal(at(1900), -12)
  assert.equal(at(2050), 12)
  assert.equal(at(1e6), 115, 'and it stops at its end')
  for (let kg = 1; kg < 4000; kg++) assert.ok(at(kg) >= at(kg - 1), `at ${kg} kg`)
})
test('the rider of the balance is over the middle of the lift, and at the weight when that is level', () => {
  const p = { center: 4, rail: 10 }
  assert.equal(riderAt(p, 0, 0), null, 'nowhere on an empty rail')
  assert.ok(Math.abs(riderAt(p, 1900, 0)! - 3.5 * STUD) < 1e-9)
  assert.ok(Math.abs(riderAt(p, 1900, -0.4)! - 3.1 * STUD) < 1e-9, 'too far left')
  assert.equal(riderAt(p, 900, 99), 10 * STUD, 'and never off the rail')
  assert.equal(riderAt({ rail: 4 }, 900, 0), null, 'nor for a rig that does not care')
})
test('the looks of a hoist name a set of models that there is', () => {
  const p = shutter,
    wrong = (looks: unknown) => checkHoist({ ...p, looks }, 'puzzles[0]').join(' ')
  assert.equal(wrong(p.looks), '')
  assert.match(wrong({ style: 'nobody' }), /no file of models has rigs called nobody\. There is: .*skyworksRig/)
  assert.match(wrong({ ...p.looks, stops: [[0, 0, 0, 2]] }), /should be one of: 1, -1/)
  assert.match(wrong({ ...p.looks, chains: [[0, 0, 0, 0, 0, 0]] }), /has no length/)
})
