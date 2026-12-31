import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Football } from '../src/core/football.ts'
import { empty, qb, base, type Field, type Finish } from '../src/core/football/field.ts'
import { beginDrive, nextDown, whistle } from '../src/core/football/drives.ts'
import { clock } from '../src/core/football/match.ts'
import {
  coach,
  counting,
  newSeries,
  tick,
  chooseUnit,
  stopClock,
  snapClock,
  timeOutAllowed,
} from '../src/core/football/clock.ts'
import { accept, board } from '../src/net/football.ts'

const spec = { drives: 2, huddle: 30, quarter: 180 } as const
function start() {
  const s = empty()
  s.clock = clock(180)
  s.clock.period = 1
  s.phase = 'huddle'
  beginDrive(s, spec)
  return s
}
function play(s: Field, reason: Finish, yard: number, pick = false) {
  s.phase = 'live'
  s.carrier = pick ? base(1 - s.offense) + 8 : qb(s) + 5
  s.players[s.carrier].y = yard
  s.left = 12
  s.picked = pick
  snapClock(s)
  whistle(s, spec, reason)
}
function next(s: Field) {
  assert.ok(nextDown(s, spec))
  s.kick = null
  s.phase = 'huddle'
  s.picked = false
  s.result = null
  s.ended = false
  s.gain = 0
}
test('changing to or from a punt leaves the other players ready for this down', () => {
  const g = new Football(spec, () => 0.5)
  for (const id of [1, 2, 3]) g.join(id)
  g.ask(0, { do: 'kickoff' })
  const s = g.field,
    { snap } = s
  newSeries(s, 0, 42)
  for (const id of [1, 2, 3]) assert.equal(g.ask(id, { do: 'lock', snap }), '')
  for (const unit of ['punt', 'regular', 'punt'] as const) {
    assert.equal(g.ask(0, { do: 'team', unit, snap }), '')
    assert.deepEqual(
      s.seats.map(p => p.ready),
      [false, true, true, true],
    )
    assert.equal(s.phase, 'huddle')
  }
  assert.equal(g.ask(0, { do: 'lock', snap }), '')
  assert.equal(s.phase, 'set')
  assert.equal(s.unit, 'punt')
})
test('the host controls the format, guests see the actual clock, teams take turns receiving between halves', () => {
  const a = new Football(spec, () => 0.5),
    b = new Football(spec)
  a.join(1)
  assert.ok(a.ask(1, { do: 'format', seconds: 0 }))
  assert.equal(a.ask(0, { do: 'format', seconds: 300 }), '')
  assert.ok(accept(b, 1, board(a, 1)))
  assert.equal(b.field.clock.time, 300)
  a.ask(0, { do: 'kickoff' })
  const s = a.field
  assert.equal(s.unit, 'kickoff')
  assert.equal(s.offense, 1)
  assert.ok(a.ask(0, { do: 'format', seconds: 0 }))
  s.clock.breaks = [0, 1]
  s.clock.period = 2
  s.clock.time = 0
  s.unit = 'regular'
  play(s, 'Incomplete', 0)
  // Go through the real halftime huddle. Both playbooks change sides.
  a.step(4)
  assert.deepEqual([s.offense, s.unit, s.clock.period, s.clock.time], [0, 'kickoff', 3, 300])
  assert.deepEqual(s.clock.breaks, [3, 3])
  assert.ok(accept(b, 1, board(a, 1)))
  const bad = board(a, 1)
  bad.clock[4] = 4
  assert.ok(!accept(b, 1, bad))
  assert.equal(b.field.clock.period, 3)
})
test('end of quarter carries the spot and down, the warning stops the clock once per half', () => {
  const s = start()
  s.clock.time = 0.4
  play(s, 'Tackle', 30)
  next(s)
  assert.equal(s.down, 2)
  assert.ok(tick(s, 0.44))
  assert.equal(s.result, 'End of quarter')
  next(s)
  assert.deepEqual([s.clock.period, s.down, s.spot, s.line], [2, 2, 30, 35])
  s.clock.running = true
  s.clock.time = 120.3
  assert.ok(tick(s, 0.6))
  assert.equal(s.clock.time, 120)
  assert.equal(s.clock.notice, 'Two-minute warning')
  assert.equal(s.clock.running, false)
  play(s, 'Tackle', 33)
  next(s)
  assert.ok(!tick(s, 0.4))
  assert.equal(s.clock.time, 119.6)
  assert.ok(s.clock.running)
  play(s, 'Out of bounds', 38)
  assert.equal(s.result, 'First down')
  assert.equal(s.clock.running, false)
})
test('a play in progress runs through the warning or the horn, including an untimed try', () => {
  const s = start()
  s.clock.period = 4
  s.clock.time = 121
  s.phase = 'live'
  snapClock(s)
  assert.equal(tick(s, 2), false)
  play(s, 'Tackle', 30)
  assert.equal(s.clock.time, 119)
  assert.equal(s.clock.notice, 'Two-minute warning')
  assert.ok(!s.clock.running)
  next(s)
  s.points = [0, 7]
  s.clock.time = 0.1
  s.phase = 'live'
  snapClock(s)
  assert.equal(tick(s, 0.35), false)
  play(s, 'Touchdown', 100)
  assert.deepEqual(s.points, [6, 7])
  next(s)
  assert.ok(chooseUnit(s, 'two'))
  assert.equal(s.spot, 98)
  play(s, 'Touchdown', 100)
  assert.equal(s.result, 'Two points')
  assert.deepEqual(s.points, [8, 7])
  assert.equal(nextDown(s, spec), false)
  assert.equal(s.phase, 'over')
})
test('timeouts stop a running huddle or set, reset the play clock, reject stale requests and cannot stack', () => {
  const g = new Football(spec)
  g.ask(0, { do: 'kickoff' })
  const s = g.field
  newSeries(s, 0, 42)
  s.clock.running = true
  s.left = 8.2
  const snap = s.snap
  assert.equal(g.ask(0, { do: 'timeout', snap }), '')
  assert.equal(s.clock.breaks[0], 2)
  assert.equal(s.left, spec.huddle)
  assert.ok(g.ask(0, { do: 'timeout', snap: s.snap }))
  assert.ok(g.ask(0, { do: 'lock', snap }))
  g.step(2.2)
  assert.equal(s.clock.time, 180)
  snapClock(s)
  assert.equal(g.ask(0, { do: 'lock', snap: s.snap }), '')
  assert.equal(s.phase, 'set')
  assert.equal(g.ask(0, { do: 'timeout', snap: s.snap }), '')
  assert.equal(s.phase, 'huddle')
  assert.equal(s.clock.breaks[0], 1)
  snapClock(s)
  assert.ok(stopClock(s, 0))
  s.clock.running = true
  assert.ok(!stopClock(s, 0))
})
test('the CPU defense protects time to answer a tying or go-ahead score at the new spot', () => {
  for (const [lead, yard, time = 68] of [
    [0, 67],
    [3, 71],
    [6, 81],
    [8, 96],
    [-4, 43],
    [-2, 83, 98],
  ]) {
    const s = start()
    newSeries(s, 0, yard - 12)
    s.points = [14, 14 + lead]
    Object.assign(s.clock, { period: 4, time, warned: true })
    play(s, 'Tackle', yard)
    assert.equal(s.result, 'First down')
    assert.deepEqual(s.clock.breaks, [3, 2])
    assert.equal(s.clock.notice, 'Timeout')
    assert.equal(s.clock.caller, 1)
    assert.ok(!s.clock.running && timeOutAllowed(s, 0))
    next(s)
    tick(s, 12)
    assert.equal(s.clock.time, time)
    play(s, 'Out of bounds', yard + 1)
    assert.deepEqual(s.clock.breaks, [3, 2])
    assert.equal(s.clock.caller, -1)
  }
})
test('a teammate sees the CPU timeout and a regular whistle, and the next snap restarts the game clock', () => {
  const host = new Football(spec),
    guest = new Football(spec)
  host.join(1)
  assert.equal(host.ask(1, { do: 'position', seat: 1 }), '')
  host.ask(0, { do: 'kickoff' })
  const s = host.field
  newSeries(s, 0, 58)
  s.calls = [0, 0]
  Object.assign(s.clock, { period: 4, time: 54, warned: true })
  play(s, 'Tackle', 70)
  assert.ok(accept(guest, 1, board(host, 1)))
  assert.equal(guest.field.clock.caller, 1)
  assert.equal(guest.field.clock.running, false)
  assert.deepEqual(guest.field.clock.breaks, [3, 2])
  assert.equal(guest.field.left, 2.45)
  host.step(2.5)
  assert.equal(s.phase, 'huddle')
  host.step(10)
  assert.equal(s.clock.time, 54)
  for (const id of [0, 1]) assert.equal(host.ask(id, { do: 'lock', snap: s.snap }), '')
  host.step(2)
  assert.equal(s.phase, 'live')
  assert.ok(s.clock.running)
  assert.equal(s.clock.caller, -1)
})
test('the CPU leaves timeouts to human captains and saves them when a stop buys no reply', () => {
  for (const reason of [
    'midfield',
    'need TD',
    'two scores',
    'too late',
    'human',
    'empty',
    'warning',
    'incomplete',
    'turnover',
    'scored',
  ]) {
    const s = start()
    newSeries(s, 0, reason === 'midfield' ? 32 : reason === 'need TD' ? 62 : 85)
    s.points = [14, reason === 'two scores' ? 23 : reason === 'need TD' ? 18 : 14]
    Object.assign(s.clock, { period: 4, time: reason === 'too late' ? 4 : 64, warned: reason !== 'warning' })
    if (reason === 'human') s.seats[3].owner = 1
    if (reason === 'empty') s.clock.breaks[1] = 0
    if (reason === 'turnover') s.down = 4
    const before = [...s.clock.breaks]
    play(s, reason === 'scored' ? 'Touchdown' : reason === 'incomplete' ? 'Incomplete' : 'Tackle', s.spot + 4)
    assert.deepEqual(s.clock.breaks, before, reason)
    assert.equal(s.clock.caller, -1, reason)
    if (reason === 'warning') assert.equal(s.clock.notice, 'Two-minute warning')
  }
})
test('two-minute drill repeats the call and orientation, and defensive stalling cannot consume time', () => {
  const g = new Football(spec)
  g.ask(0, { do: 'kickoff' })
  const s = g.field
  newSeries(s, 0, 33)
  s.calls[0] = 10
  s.wing[0] = -1
  play(s, 'Tackle', 37)
  assert.equal(g.ask(0, { do: 'hurry', snap: s.snap }), '')
  g.step(0.28)
  assert.equal(s.phase, 'set')
  assert.equal(s.calls[0], 10)
  assert.equal(s.wing[0], -1)
  assert.ok(s.left < 1)
  g.step(1)
  assert.equal(s.phase, 'live')
  const h = new Football(spec)
  h.join(1)
  h.ask(0, { do: 'kickoff' })
  const l = h.field
  newSeries(l, 0, 60)
  l.clock.period = 4
  l.clock.warned = true
  l.clock.running = true
  l.clock.time = 4.8
  h.ask(0, { do: 'lock', snap: l.snap })
  assert.ok(!counting(l))
  h.step(5)
  assert.equal(l.clock.time, 4.8)
})
test('give up the ball at forward progress, not a fresh 25. A pick six sends the kick to the intercepting team’s opponent', () => {
  const s = start()
  newSeries(s, 0, 46)
  s.down = 4
  play(s, 'Tackle', 54)
  assert.equal(s.result, 'Turnover on downs')
  next(s)
  assert.deepEqual([s.offense, s.spot, s.down], [1, 46, 1])
  play(s, 'Interception', 75, true)
  next(s)
  assert.deepEqual([s.offense, s.spot, s.down], [0, 25, 1])
  play(s, 'Pick six', 0, true)
  next(s)
  assert.equal(s.unit, 'point')
  assert.equal(s.offense, 1)
  chooseUnit(s, 'two')
  play(s, 'Incomplete', 0)
  next(s)
  assert.equal(s.unit, 'kickoff')
  assert.equal(s.offense, 1)
  play(s, 'Safety', 0)
  next(s)
  assert.equal(s.unit, 'kickoff')
  assert.equal(s.spot, 20)
  assert.deepEqual(s.points, [2, 6])
})
test('overtime opens with a kickoff, gives each side a turn and then goes to the next score', () => {
  const s = start()
  s.clock.period = 4
  s.clock.time = 0
  play(s, 'Incomplete', 0)
  next(s)
  assert.deepEqual([s.clock.period, s.unit, s.offense, s.spot], [5, 'kickoff', 1, 35])
  newSeries(s, 0, 30)
  for (const t of [0, 1]) {
    assert.equal(s.offense, t)
    s.down = 4
    play(s, 'Incomplete', 0)
    next(s)
  }
  assert.deepEqual([s.offense, s.spot, s.clock.extra], [0, 30, 2])
  play(s, 'Touchdown', 100)
  assert.equal(nextDown(s, spec), false)
})
test('a try that the defense runs back in overtime does not end it before that team has had the ball', () => {
  const s = start()
  s.clock.period = 4
  s.clock.time = 0
  play(s, 'Incomplete', 0)
  next(s)
  assert.deepEqual([s.clock.period, s.offense], [5, 1])
  newSeries(s, 0, 30)
  play(s, 'Touchdown', 100)
  next(s)
  assert.equal(s.unit, 'point')
  assert.ok(chooseUnit(s, 'two'))
  play(s, 'Pick six', 0, true)
  assert.equal(s.result, 'Defensive two')
  assert.deepEqual(s.points, [6, 2])
  next(s)
  assert.deepEqual([s.phase === 'over', s.unit, s.offense, s.clock.extra], [false, 'kickoff', 0, 1])
  // Their answer decides it: a touchdown puts them in front, and that is the end.
  newSeries(s, 1, 30)
  play(s, 'Touchdown', 100)
  assert.equal(nextDown(s, spec), false)
  assert.deepEqual(s.points, [6, 8])
})
test('the CPU punts from deep, knows when three is enough and when it must go for a touchdown', () => {
  const s = start()
  newSeries(s, 1, 21)
  s.down = 4
  coach(s, () => 0.7)
  assert.equal(s.unit, 'punt')
  newSeries(s, 1, 74)
  s.down = 4
  coach(s, () => 0.7)
  assert.equal(s.unit, 'field goal')
  s.clock.period = 4
  s.clock.time = 12
  s.points = [7, 0]
  newSeries(s, 1, 74)
  s.down = 4
  coach(s, () => 0.7)
  assert.equal(s.unit, 'regular')
})

test('the last score ends regulation only if the try can no longer change the outcome', () => {
  for (const before of [0, 3, 4, 5, 6, 7, 8, 9, 10]) {
    const s = start()
    s.clock.period = 4
    s.clock.warned = true
    s.clock.time = 0
    s.points = [0, before]
    play(s, 'Touchdown', 100)
    const need = Math.abs(6 - before) <= 2
    assert.equal(nextDown(s, spec), need)
    if (need) assert.equal(s.unit, 'point')
    else assert.equal(s.phase, 'over')
  }
  const s = start()
  s.clock.period = 5
  s.clock.time = 0
  s.clock.extra = 1
  s.points = [0, 3]
  play(s, 'Touchdown', 100)
  assert.equal(nextDown(s, spec), false)
})
test('the offense can drain a running play clock by kneeling. The defense can stop it while lined up', () => {
  for (const stop of [false, true]) {
    const game = new Football(spec)
    game.join(1)
    game.ask(0, { do: 'kickoff' })
    const s = game.field
    newSeries(s, 0, 43)
    Object.assign(s.clock, { time: 20, period: 4, running: true, warned: true })
    s.points = [14, 10]
    assert.equal(game.ask(0, { do: 'team', unit: 'kneel', snap: s.snap }), '')
    game.ask(0, { do: 'lock', snap: s.snap })
    game.step(3)
    assert.equal(s.clock.time, 20)
    game.ask(1, { do: 'lock', snap: s.snap })
    game.step(1)
    assert.ok(s.clock.time < 15 && s.clock.time > 10)
    if (stop) {
      const left = s.clock.time
      assert.equal(game.ask(1, { do: 'timeout', snap: s.snap }), '')
      game.step(9)
      assert.equal(s.clock.time, left)
      assert.deepEqual(s.clock.breaks, [3, 2])
      assert.equal(s.phase, 'huddle')
    } else {
      game.step(2.1)
      assert.equal(s.result, 'End of regulation')
      game.step(3)
      assert.equal(s.phase, 'over')
    }
  }
})
test('a stop inside the one stays in play in either format, a safety still scores at zero', () => {
  for (const size of [0, 180] as const) {
    for (const yard of [0.01, 0.55, 0.99]) {
      const s = start()
      s.clock = clock(size)
      s.clock.period = size ? 1 : 0
      newSeries(s, 0, 3)
      play(s, 'Tackle', yard)
      assert.equal(s.next, 1)
      assert.equal(s.gain, -2)
      next(s)
      assert.deepEqual([s.spot, s.line, s.down], [1, 13, 2])
      play(s, 'Safety', -0.05)
      assert.deepEqual([s.next, s.gain, ...s.points], [0, -1, 0, 2])
    }
  }
  const s = start()
  newSeries(s, 0, 3)
  s.down = 4
  play(s, 'Sack', 0.3)
  assert.equal(s.next, 99)
  next(s)
  assert.deepEqual([s.offense, s.spot, s.line], [1, 99, 100])
})
test('a delay moves the spot back but keeps the sticks. The offense cannot stall the room forever', () => {
  for (const at of [1, 7, 35]) {
    const g = new Football(spec)
    g.join(1)
    g.ask(0, { do: 'kickoff' })
    const s = g.field
    s.calls = [0, 0]
    newSeries(s, 0, at)
    s.down = 2
    const snap = s.snap
    g.step(30.1)
    assert.equal(s.phase, 'huddle')
    assert.ok(s.snap > snap)
    assert.equal(s.down, 2)
    assert.equal(s.line, at + 10)
    assert.equal(s.spot, at === 1 ? 1 : at === 7 ? 4 : 30)
    assert.equal(s.clock.notice, 'Delay of game')
    assert.ok(accept(new Football(spec), 1, board(g, 1)))
    g.step(10.1)
    assert.equal(s.phase, 'set')
  }
})
test('the overtime response never settles for a field goal when trailing by more than three', () => {
  const s = start()
  s.clock.period = 5
  s.clock.extra = 1
  s.clock.time = 0
  s.points = [6, 0]
  newSeries(s, 1, 82)
  s.down = 4
  coach(s, () => 0.7)
  assert.equal(s.unit, 'regular')
})
