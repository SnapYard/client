// Overtime in a timed game: a new toss, a kickoff, a turn for each side, then the next score.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Football } from '../src/core/football.ts'
import { base, empty, qb, type Field, type Finish } from '../src/core/football/field.ts'
import { nextDown, whistle } from '../src/core/football/drives.ts'
import { clock, kickState, type Format, type Package } from '../src/core/football/match.ts'
import { chooseUnit, coach, newSeries, snapClock, stopClock, tick } from '../src/core/football/clock.ts'

const spec = { drives: 2, huddle: 30, quarter: 180 } as const
/** Regulation has just ended level. This side wins the toss and receives. */
function overtime(toss = 0, size: Format = 180) {
  const s = empty()
  s.clock = clock(size)
  s.points = [7, 7]
  Object.assign(s.clock, { period: 4, warned: true, time: 0, breaks: [0, 3] })
  newSeries(s, 0, 40)
  down(s, 'Incomplete')
  assert.ok(nextDown(s, spec, () => toss))
  s.phase = 'huddle'
  return s
}
interface Down {
  yard?: number
  /** The defense took the ball away. */
  picked?: boolean
  unit?: Package
  /** The shirt that let go of the ball, and the shirt that has it now. */
  fumble?: [number, number]
}
function down(s: Field, reason: Finish, { yard = 0, picked = false, unit, fumble }: Down = {}) {
  if (unit) s.unit = unit
  s.phase = 'live'
  s.picked = picked
  s.result = null
  s.ended = false
  s.gain = 0
  s.kick = ['kickoff', 'onside', 'punt', 'field goal', 'point'].includes(s.unit) ? kickState() : null
  s.carrier = fumble ? fumble[1] : picked ? base(1 - s.offense) + 8 : qb(s) + 5
  Object.assign(s.players[s.carrier], { x: 0, y: yard })
  s.fumble = fumble
    ? {
        by: fumble[0],
        won: fumble[1],
        hit: fumble[1],
        stripSack: false,
        spot: yard,
        age: 1,
        x: 0,
        y: yard,
        h: 0.2,
        vx: 0,
        vy: 0,
        vz: 0,
      }
    : null
  s.left = 12
  snapClock(s)
  whistle(s, spec, reason)
}
/** Play the down out. True if the game goes on. */
function goesOn(s: Field, reason: Finish, how?: Down) {
  down(s, reason, how)
  const on = nextDown(s, spec, () => assert.fail('no second toss'))
  if (on) s.phase = 'huddle'
  else assert.equal(s.phase, 'over')
  return on
}
const touchback = (s: Field) => assert.ok(goesOn(s, 'Touchback'))
const giveUp = (s: Field) => {
  s.down = 4
  return goesOn(s, 'Incomplete')
}
const tryIt = (s: Field, good = true) => goesOn(s, good ? 'Extra point' : 'Wide left')

test('16-1-2, 16-1-3: a new toss, a kickoff, one short period and two timeouts each', () => {
  for (const [size, time, warned] of [
    [180, 120, true],
    [300, 200, false],
  ] as const)
    for (const toss of [0, 1]) {
      const s = overtime(toss, size)
      assert.deepEqual([s.clock.period, s.unit, s.offense, s.spot], [5, 'kickoff', 1 - toss, 35])
      assert.deepEqual([s.clock.time, s.clock.warned, ...s.clock.breaks], [time, warned, 2, 2])
      touchback(s)
      assert.deepEqual([s.offense, s.clock.extra], [toss, 0])
      down(s, 'Tackle', { yard: 40 })
      assert.ok(s.clock.running)
    }
})
test('the host makes the toss again, and either side can win it', () => {
  const won = [0, 0]
  let state = 11
  const random = () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296
  for (let n = 0; n < 200; n++) {
    const g = new Football(spec, random)
    g.ask(0, { do: 'kickoff' })
    const s = g.field
    Object.assign(s.clock, { period: 4, time: 0 })
    s.unit = 'regular'
    down(s, 'Incomplete')
    for (let i = 0; i < 99 && s.phase === 'dead'; i++) g.step(0.1)
    assert.deepEqual([s.clock.period, s.unit], [5, 'kickoff'])
    won[1 - s.offense]++
  }
  assert.ok(Math.min(...won) > 75, won.join(' and '))
})
test('3-41: a period longer than two minutes has a two-minute warning', () => {
  const s = overtime(0, 300)
  touchback(s)
  s.clock.time = 120.2
  s.clock.running = true
  assert.ok(tick(s, 0.4))
  assert.deepEqual([s.clock.notice, s.clock.time, s.clock.running], ['Two-minute warning', 120, false])
})
test('16-1-3-a: a touchdown by the first side is answered, whatever the try', () => {
  for (const good of [true, false]) {
    const s = overtime()
    touchback(s)
    assert.ok(goesOn(s, 'Touchdown', { yard: 100 }))
    assert.deepEqual([s.unit, s.spot], ['point', 85])
    assert.ok(tryIt(s, good))
    assert.deepEqual([s.unit, s.offense, s.clock.extra], ['kickoff', 0, 1])
    touchback(s)
    assert.equal(s.offense, 1)
    assert.equal(giveUp(s), false)
  }
})
test('16-1-3-a: so is a kickoff run all the way back', () => {
  const s = overtime()
  assert.ok(goesOn(s, 'Pick six', { picked: true }))
  assert.deepEqual([s.points[0], s.unit, s.offense], [13, 'point', 0])
  assert.ok(tryIt(s))
  assert.deepEqual([s.unit, s.offense, s.clock.extra], ['kickoff', 0, 1])
})
test('16-1-3-b: the second side wins with more, loses with less, and plays on if it draws level', () => {
  const answer = (first: 'touchdown' | 'field goal') => {
    const s = overtime()
    touchback(s)
    if (first === 'touchdown') {
      assert.ok(goesOn(s, 'Touchdown', { yard: 100 }))
      assert.ok(tryIt(s))
    } else assert.ok(goesOn(s, 'Field goal', { unit: 'field goal' }))
    touchback(s)
    return s
  }
  let s = answer('field goal')
  assert.equal(goesOn(s, 'Touchdown', { yard: 100 }), false)
  s = answer('field goal')
  assert.ok(goesOn(s, 'Field goal', { unit: 'field goal' }))
  assert.deepEqual([s.unit, s.offense, s.clock.extra], ['kickoff', 1, 2])
  s = answer('field goal')
  assert.equal(goesOn(s, 'Short', { unit: 'field goal' }), false)
  s = answer('touchdown')
  assert.ok(goesOn(s, 'Touchdown', { yard: 100 }))
  assert.equal(tryIt(s, false), false)
  s = answer('touchdown')
  assert.ok(goesOn(s, 'Touchdown', { yard: 100 }))
  assert.ok(tryIt(s))
  assert.equal(s.clock.extra, 2)
  s = answer('touchdown')
  assert.ok(goesOn(s, 'Touchdown', { yard: 100 }))
  assert.ok(chooseUnit(s, 'two'))
  assert.equal(goesOn(s, 'Touchdown', { yard: 100 }), false)
  assert.deepEqual(s.points, [14, 15])
})
test('16-1-3-c: with a turn each and the score level, the next score of any kind wins', () => {
  const ways: ((s: Field) => boolean)[] = [
    s => goesOn(s, 'Field goal', { unit: 'field goal' }),
    s => goesOn(s, 'Touchdown', { yard: 100 }),
    s => goesOn(s, 'Safety'),
    s => goesOn(s, 'Pick six', { picked: true }),
  ]
  for (const score of ways) {
    const s = overtime()
    touchback(s)
    assert.ok(giveUp(s) && giveUp(s))
    assert.deepEqual([s.offense, s.clock.extra], [0, 2])
    assert.ok(goesOn(s, 'Tackle', { yard: s.spot + 3 }))
    assert.equal(score(s), false)
  }
  // The second side needs no answer of its own if the first did not score.
  const s = overtime()
  touchback(s)
  assert.ok(giveUp(s))
  assert.equal(goesOn(s, 'Field goal', { unit: 'field goal' }), false)
})
test('16-1-3-a: a safety against the first side ends it', () => {
  const s = overtime()
  touchback(s)
  assert.equal(goesOn(s, 'Safety'), false)
  assert.deepEqual(s.points, [7, 9])
  const t = overtime()
  assert.equal(goesOn(t, 'Safety', { picked: true, yard: 100 }), false)
  assert.deepEqual(t.points, [7, 9])
})
test('16-1-5-a: a ball taken away and scored with ends it, one only taken away does not', () => {
  let s = overtime()
  touchback(s)
  assert.equal(goesOn(s, 'Pick six', { picked: true }), false)
  s = overtime()
  assert.equal(goesOn(s, 'Touchdown', { yard: 100, fumble: [9, 15] }), false)
  assert.deepEqual([s.result, ...s.points], ['Fumble TD', 7, 13])
  s = overtime()
  touchback(s)
  assert.ok(goesOn(s, 'Interception', { picked: true, yard: 60 }))
  assert.deepEqual([s.offense, s.clock.extra], [1, 1])
  // Ahead, the first side wins as soon as it takes the ball back.
  s = overtime()
  touchback(s)
  assert.ok(goesOn(s, 'Field goal', { unit: 'field goal' }))
  touchback(s)
  assert.equal(goesOn(s, 'Interception', { picked: true, yard: 60 }), false)
})
test('16-1-5-a: a ball that changes hands twice in a down uses up both turns', () => {
  const s = overtime()
  touchback(s)
  // Side 1 picks it off and fumbles it back.
  assert.ok(goesOn(s, 'Tackle', { yard: 50, fumble: [15, 5] }))
  assert.deepEqual([s.offense, s.clock.extra], [0, 2])
  assert.equal(goesOn(s, 'Field goal', { unit: 'field goal' }), false)
})
test('16-1-5-c: a kickoff the kickers get back was a turn for the other side', () => {
  let s = overtime()
  assert.ok(goesOn(s, 'Onside recovered', { unit: 'onside' }))
  assert.deepEqual([s.offense, s.clock.extra], [1, 1])
  assert.equal(goesOn(s, 'Field goal', { unit: 'field goal' }), false)
  s = overtime()
  touchback(s)
  assert.ok(goesOn(s, 'Field goal', { unit: 'field goal' }))
  assert.equal(goesOn(s, 'Onside recovered', { unit: 'onside' }), false)
})
test('16-1-3-d: the period ends on the clock, and a side that is ahead then has won', () => {
  const s = overtime()
  touchback(s)
  s.clock.time = 0
  assert.equal(goesOn(s, 'Touchdown', { yard: 100 }), false)
  assert.deepEqual(s.points, [13, 7])
  const t = overtime()
  touchback(t)
  assert.ok(goesOn(t, 'Field goal', { unit: 'field goal' }))
  touchback(t)
  t.left = 30
  t.clock.time = 0.1
  t.clock.running = true
  assert.ok(tick(t, 0.2))
  assert.equal(nextDown(t, spec), false)
})
test('4-8-2-c: a try that can still level it is played after the clock has run out', () => {
  const s = overtime()
  touchback(s)
  assert.ok(goesOn(s, 'Touchdown', { yard: 100 }))
  assert.ok(tryIt(s))
  touchback(s)
  s.clock.time = 0
  assert.ok(goesOn(s, 'Touchdown', { yard: 100 }))
  assert.equal(s.unit, 'point')
  assert.equal(tryIt(s, false), false)
})
test('11-3-2-c: the one point of a safety on a try counts in overtime, and can settle it', () => {
  // Against the first side: the answer still comes, to a lead of five.
  let s = overtime()
  touchback(s)
  assert.ok(goesOn(s, 'Touchdown', { yard: 100 }))
  assert.ok(chooseUnit(s, 'two'))
  assert.ok(goesOn(s, 'Safety'))
  assert.deepEqual([s.unit, s.offense, s.spot, s.clock.extra, ...s.points], ['kickoff', 0, 35, 1, 13, 8])
  touchback(s)
  assert.equal(goesOn(s, 'Touchdown', { yard: 100 }), false)
  assert.deepEqual(s.points, [13, 14])
  // The answer has drawn level, and the try decides it either way.
  for (const picked of [false, true]) {
    s = overtime()
    touchback(s)
    assert.ok(goesOn(s, 'Touchdown', { yard: 100 }))
    assert.ok(tryIt(s, false))
    touchback(s)
    assert.ok(goesOn(s, 'Touchdown', { yard: 100 }))
    assert.ok(chooseUnit(s, 'two'))
    assert.equal(goesOn(s, 'Safety', { picked }), false)
    assert.deepEqual(s.points, picked ? [13, 14] : [14, 13])
  }
})
test('the computer plays each turn for what it needs', () => {
  const call = (s: Field, yard: number, fourth = true) => {
    newSeries(s, s.offense, yard)
    if (fourth) s.down = 4
    coach(s, () => 0.7)
    return s.unit
  }
  const ready = (extra: number, offense: number, points: [number, number]) => {
    const s = overtime()
    for (const p of s.seats) p.owner = -1
    s.offense = offense
    s.clock.extra = extra
    s.points = points
    return s
  }
  // The first turn is ordinary football.
  assert.equal(call(ready(0, 0, [7, 7]), 30), 'punt')
  assert.equal(call(ready(0, 0, [7, 7]), 75), 'field goal')
  // Behind on the last chance: never punt, and three is no use against seven.
  assert.equal(call(ready(1, 1, [14, 7]), 20), 'regular')
  assert.equal(call(ready(1, 1, [14, 7]), 75), 'regular')
  assert.equal(call(ready(1, 1, [10, 7]), 20), 'regular')
  assert.equal(call(ready(1, 1, [10, 7]), 75), 'field goal')
  // Level, any three points win it.
  assert.equal(call(ready(1, 1, [7, 7]), 75), 'field goal')
  assert.equal(call(ready(2, 0, [7, 7]), 97), 'field goal')
  assert.equal(call(ready(2, 0, [7, 7]), 30), 'punt')
  // Two behind after a touchdown, kicking one would lose.
  for (const [points, unit] of [
    [[15, 13], 'two'],
    [[14, 13], 'point'],
    [[13, 13], 'point'],
  ] as const) {
    const s = ready(2, 1, [...points])
    s.unit = 'point'
    s.spot = 85
    coach(s, () => 0.7)
    assert.equal(s.unit, unit)
  }
})
test('16-1-3-e: timeouts, spikes and the clock work in overtime as in the fourth quarter', () => {
  const s = overtime()
  s.seats[0].owner = 0
  touchback(s)
  s.clock.breaks = [2, 0]
  down(s, 'Tackle', { yard: 40 })
  assert.ok(s.clock.running)
  assert.ok(stopClock(s, 0))
  assert.equal(s.clock.breaks[0], 1)
  assert.ok(nextDown(s, spec))
  s.phase = 'huddle'
  down(s, 'Out of bounds', { yard: 45 })
  assert.ok(!s.clock.running)
  assert.ok(nextDown(s, spec))
  s.phase = 'huddle'
  s.clock.running = true
  assert.ok(chooseUnit(s, 'spike') && chooseUnit(s, 'kneel') && chooseUnit(s, 'punt'))
})
/** The clock runs out between two downs. */
function runOut(s: Field, toss: () => number = () => assert.fail('no toss now')) {
  s.left = 30
  s.clock.time = 0.1
  s.clock.running = true
  assert.ok(tick(s, 0.2))
  assert.ok(nextDown(s, spec, toss))
  s.phase = 'huddle'
}
test('16-1-4-d, f: a period that ends level is followed by another, with the drive where it was', () => {
  const s = overtime()
  touchback(s)
  s.clock.breaks = [1, 2]
  assert.ok(goesOn(s, 'Tackle', { yard: s.spot + 4 }))
  const before = [s.offense, s.down, s.spot, s.line]
  runOut(s)
  assert.deepEqual([s.phase, s.clock.period, s.clock.time], ['huddle', 5, 120])
  assert.deepEqual([s.offense, s.down, s.spot, s.line], before)
  assert.deepEqual([s.clock.extra, ...s.clock.breaks], [0, 1, 2])
  // Still the first side's turn, and still an answer to come.
  assert.ok(goesOn(s, 'Field goal', { unit: 'field goal' }))
  assert.equal(s.clock.extra, 1)
})
test('16-1-4-d: a field goal that levels it on the last play is followed by its kickoff in the next period', () => {
  const s = overtime()
  touchback(s)
  assert.ok(goesOn(s, 'Field goal', { unit: 'field goal' }))
  touchback(s)
  s.clock.time = 0
  assert.ok(goesOn(s, 'Field goal', { unit: 'field goal' }))
  assert.deepEqual([s.unit, s.offense, s.clock.time, s.clock.extra], ['kickoff', 1, 120, 2])
})
test('16-1-4-e, i: the side that lost the toss receives in the third period, and there is a new toss for the fifth', () => {
  const s = overtime(0)
  touchback(s)
  assert.ok(giveUp(s) && giveUp(s))
  s.clock.breaks = [0, 0]
  runOut(s)
  assert.equal(s.unit, 'regular')
  runOut(s)
  assert.deepEqual([s.unit, 1 - s.offense, ...s.clock.breaks], ['kickoff', 1, 2, 2])
  touchback(s)
  runOut(s)
  runOut(s, () => 1)
  assert.deepEqual([s.unit, 1 - s.offense], ['kickoff', 1])
  touchback(s)
  assert.equal(goesOn(s, 'Field goal', { unit: 'field goal' }), false)
})
test('the computer saves its long kick when a level period is only a change of ends', () => {
  const s = overtime()
  for (const p of s.seats) p.owner = -1
  touchback(s)
  for (const [round, unit] of [
    [1, 'regular'],
    [2, 'field goal'],
  ] as const) {
    newSeries(s, 0, 65)
    s.clock.rounds = round
    s.clock.time = 5
    s.clock.running = false
    coach(s, () => 0.7)
    assert.equal(s.unit, unit)
  }
})
test('five hundred overtimes between computers all have a winner, and no side is favored by the toss', () => {
  let state = 1234567,
    received = 0,
    longer = 0,
    touchdowns = 0,
    kicks = 0
  const games = 500
  const random = () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296
  for (let n = 0; n < games; n++) {
    const g = new Football(spec, random)
    g.ask(0, { do: 'kickoff' })
    const s = g.field
    Object.assign(s.seats[0], { owner: -1, ready: true })
    s.points = [14, 14]
    s.unit = 'regular'
    s.phase = 'dead'
    s.result = 'End of regulation'
    s.left = 0
    Object.assign(s.clock, { period: 4, time: 0, warned: true })
    g.step(0.05)
    const { first } = s
    const phase = (): string => s.phase
    for (let i = 0; i < 300_000 && phase() !== 'over'; i++) g.step(phase() === 'live' ? 1 / 60 : 0.05)
    assert.equal(phase(), 'over')
    const margin = s.points[first] - s.points[1 - first]
    assert.ok(margin, 'nobody won')
    received += Number(margin > 0)
    longer += Number(s.clock.rounds! > 1)
    touchdowns += Number(Math.abs(margin) >= 6)
    kicks += Number(Math.abs(margin) === 3)
  }
  assert.ok(received > games * 0.35 && received < games * 0.65, received + ' won by the side that received')
  assert.ok(longer < games * 0.5, longer + ' went past one period')
  assert.ok(touchdowns > games * 0.2 && kicks > games * 0.15, touchdowns + ' by a touchdown, ' + kicks + ' by a kick')
})
