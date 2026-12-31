import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Football } from '../src/core/football.ts'
import { qb, SIDE, team, type Finish } from '../src/core/football/field.ts'
import { whistle } from '../src/core/football/drives.ts'
import { Snap } from '../src/core/football/snap.ts'
import { latch } from '../src/core/football/wrap.ts'
import { newSeries, snapClock, stopClock } from '../src/core/football/clock.ts'
import { accept, board } from '../src/net/football.ts'

const spec = { drives: 2, huddle: 30, quarter: 180 } as const
/** One person, on defense for side 0, against a computer offense at its own 40. */
function defending(points: [number, number], period: number, time: number) {
  const g = new Football(spec, () => 0.5)
  g.ask(0, { do: 'kickoff' })
  const s = g.field
  newSeries(s, 1, 40)
  s.points = points
  s.clock.breaks = [3, 0]
  Object.assign(s.clock, { period, time, warned: true })
  return g
}
/** End the down under way with the carrier on this yard, then go on to the next huddle. */
function stop(g: Football, reason: Finish, yard: number, x = 0) {
  const s = g.field
  s.phase = 'live'
  s.picked = false
  s.fumble = null
  s.carrier = qb(s) + 5
  s.players[s.carrier].y = yard
  s.players[s.carrier].x = x
  snapClock(s)
  whistle(s, spec, reason)
}
function huddle(g: Football) {
  for (let n = 0; g.field.phase === 'dead' && n < 200; n++) g.step(0.1)
}
function snap(g: Football) {
  for (let n = 0; g.field.phase !== 'live' && g.field.phase !== 'dead' && n < 900; n++) g.step(0.05)
}

test('4-4: a computer in a hurry pays for lining up after a tackle in bounds, however fast the defense is ready', () => {
  for (const period of [2, 4])
    for (const points of [
      [7, 7],
      [10, 7],
    ] as [number, number][])
      for (const wait of [0.05, 1.5, 12]) {
        const g = defending([...points], period, 90),
          s = g.field
        stop(g, 'Tackle', 44)
        huddle(g)
        assert.equal(s.clock.time, 90)
        for (let t = 0; t < wait; t += 0.05) g.step(0.05)
        g.ask(0, { do: 'lock', snap: s.snap })
        snap(g)
        const spent = 90 - s.clock.time
        assert.ok(spent > 4.6 && spent < 5, spent + ' s with a defense ready after ' + wait)
      }
})
test('4-4: the clock can run out on a computer that is not lined up in time, and a stopped clock costs it nothing', () => {
  const g = defending([10, 7], 4, 3.5)
  stop(g, 'Tackle', 44)
  huddle(g)
  g.ask(0, { do: 'lock', snap: g.field.snap })
  snap(g)
  assert.equal(g.field.result, 'End of regulation')
  const h = defending([10, 7], 4, 60)
  stop(h, 'Incomplete', 44)
  huddle(h)
  h.ask(0, { do: 'lock', snap: h.field.snap })
  snap(h)
  assert.equal(h.field.phase, 'live')
  assert.equal(h.field.clock.time, 60)
})
test('the computer kicks for the lead while there is still time to line up', () => {
  for (const [time, unit] of [
    [11, 'field goal'],
    [20, 'regular'],
  ] as const) {
    const g = defending([7, 7], 4, time)
    stop(g, 'Tackle', 80)
    huddle(g)
    assert.equal(g.field.unit, unit)
  }
})
test('4-5-1: a timeout is there whenever the ball is dead, once for each side between downs', () => {
  const g = new Football(spec, () => 0.5)
  g.join(1)
  g.ask(0, { do: 'kickoff' })
  const s = g.field
  const call = (id: number) => g.ask(id, { do: 'timeout', snap: s.snap })
  newSeries(s, 0, 40)
  stop(g, 'Incomplete', 40)
  assert.equal(s.clock.running, false)
  // On the whistle, with the clock already stopped, and again by the other side.
  assert.equal(call(0), '')
  assert.ok(call(0))
  assert.equal(call(1), '')
  assert.ok(call(1))
  assert.deepEqual(s.clock.breaks, [2, 2])
  huddle(g)
  assert.ok(call(0) && call(1))
  stop(g, 'Incomplete', 40)
  huddle(g)
  // To think it over, and so as not to be late: the play clock starts again.
  g.step(29)
  assert.equal(call(0), '')
  assert.equal(s.left, 30)
  assert.equal(s.clock.time, 180)
  stop(g, 'Tackle', 45)
  assert.equal(call(0), '')
  stop(g, 'Tackle', 50)
  assert.ok(call(0), 'none left')
  assert.equal(call(1), '')
  assert.deepEqual(s.clock.breaks, [0, 1])
  s.phase = 'live'
  assert.ok(call(1), 'never during a play')
})
test('3-36-2: a kick at zero can be made to wait, and a finished period cannot', () => {
  const g = new Football(spec, () => 0.5)
  g.join(1)
  g.ask(0, { do: 'kickoff' })
  const s = g.field
  newSeries(s, 0, 90)
  s.points = [0, 7]
  Object.assign(s.clock, { period: 4, time: 0, warned: true })
  stop(g, 'Touchdown', 100)
  assert.ok(g.ask(1, { do: 'timeout', snap: s.snap }))
  huddle(g)
  assert.equal(s.unit, 'point')
  for (const id of [0, 1]) g.ask(id, { do: 'lock', snap: s.snap })
  assert.equal(s.phase, 'set')
  assert.equal(g.ask(1, { do: 'timeout', snap: s.snap }), '')
  assert.deepEqual([s.phase, s.unit, s.kick, ...s.clock.breaks], ['huddle', 'point', null, 3, 2])
})
test('4-3-2-a: out of bounds stops the clock until the snap only late in a half', () => {
  for (const [quarter, period, time, waits] of [
    [180, 1, 100, false],
    [180, 2, 150, false],
    [180, 2, 119, true],
    [180, 3, 20, false],
    [180, 4, 179, true],
    [300, 2, 290, false],
    [300, 3, 5, false],
    [300, 4, 300, true],
  ] as const) {
    const g = new Football({ ...spec, quarter }, () => 0.5)
    g.ask(0, { do: 'kickoff' })
    const s = g.field
    newSeries(s, 0, 40)
    Object.assign(s.clock, { period, time, warned: time <= 120 })
    stop(g, 'Out of bounds', 45, 26.7)
    huddle(g)
    g.step(2)
    assert.equal(s.clock.time, waits ? time : time - 2, [quarter, period, time].join(' '))
  }
})
test('4-3-2-a: after a change of possession the clock waits for the snap', () => {
  const g = new Football(spec, () => 0.5)
  g.ask(0, { do: 'kickoff' })
  const s = g.field
  newSeries(s, 0, 40)
  s.down = 4
  stop(g, 'Out of bounds', 45, 26.7)
  assert.equal(s.result, 'Turnover on downs')
  huddle(g)
  g.step(2)
  assert.equal(s.clock.time, 180)
})
test('4-3-2-f: a fumble that rolls out of bounds never holds the clock until the snap', () => {
  for (const [period, time] of [
    [1, 90],
    [2, 60],
    [4, 60],
  ]) {
    const g = new Football(spec, () => 0.5)
    g.ask(0, { do: 'kickoff' })
    const s = g.field
    newSeries(s, 0, 40)
    Object.assign(s.clock, { period, time, warned: true })
    s.phase = 'live'
    s.carrier = qb(s) + 5
    s.players[s.carrier].y = 44
    snapClock(s)
    s.fumble = {
      by: s.carrier,
      hit: 14,
      stripSack: false,
      spot: 44,
      won: -2,
      age: 1,
      x: 26.7,
      y: 46,
      h: 0.2,
      vx: 0,
      vy: 0,
      vz: 0,
    }
    whistle(s, spec, 'Out of bounds')
    huddle(g)
    assert.deepEqual([s.offense, s.spot, s.down], [0, 44, 2])
    g.step(2)
    assert.equal(s.clock.time, time - 2)
  }
})
/** A person on offense for side 0 who lets the play clock run out. */
function late(period: number, time: number, running: boolean, points: [number, number], breaks = 0) {
  const g = new Football(spec, () => 0.5)
  g.ask(0, { do: 'kickoff' })
  const s = g.field
  newSeries(s, 0, 40)
  s.points = points
  s.clock.breaks = [breaks, 0]
  Object.assign(s.clock, { period, time, running, warned: true })
  s.left = 0.1
  g.step(0.1)
  return g
}
test('4-3-2-e: a delay leaves the clock as it was, except late in the first half and all through the fourth', () => {
  for (const [period, time, running, after] of [
    [1, 100, true, true],
    [1, 100, false, false],
    [2, 150, true, true],
    [3, 50, true, true],
    [4, 170, true, false],
    [2, 100, false, false],
  ] as const) {
    const s = late(period, time, running, [0, 0]).field
    assert.equal(s.clock.notice, 'Delay of game')
    assert.equal(s.spot, 35)
    assert.equal(s.clock.running, after, period + ' ' + time)
    assert.ok(time - s.clock.time < 0.11)
  }
})
test('4-7-1: a delay after the two-minute warning costs a side that needs the time ten seconds', () => {
  for (const period of [2, 4]) {
    const g = late(period, 60.1, true, [0, 3], 1),
      s = g.field
    assert.ok(Math.abs(s.clock.time - 50) < 1e-6)
    assert.ok(s.clock.running)
    g.step(1)
    assert.ok(Math.abs(s.clock.time - 49) < 1e-6)
    // A timeout instead of the ten seconds, and the snap starts the clock.
    assert.equal(g.ask(0, { do: 'timeout', snap: s.snap }), '')
    assert.ok(Math.abs(s.clock.time - 60) < 1e-6)
    assert.ok(!s.clock.running)
    assert.equal(s.clock.breaks[0], 0)
  }
  // The defense turns the ten seconds down when it is behind, so stalling with a lead gains nothing.
  const ahead = late(4, 60.1, true, [3, 0]).field
  assert.ok(Math.abs(ahead.clock.time - 60) < 1e-6)
  assert.ok(!ahead.clock.running)
})
test('4-7-1: the ten seconds can end the half, unless there is a timeout to spend instead', () => {
  const s = late(4, 8, true, [0, 3]).field
  assert.deepEqual([s.phase, s.result, s.clock.time], ['dead', 'End of regulation', 0])
  const t = late(4, 8, true, [0, 3], 2).field
  assert.deepEqual([t.phase, t.clock.breaks[0], t.clock.running], ['huddle', 1, false])
  assert.ok(t.clock.time > 7.8)
  assert.equal(t.clock.notice, 'Delay of game')
  assert.equal(t.left, 10)
})
test('4-8-1: a runner who is still gaining ground when both the period and the countdown run out plays on', () => {
  for (const [period, points, after] of [
    [1, [0, 0], [1, 0, 'point']],
    [2, [0, 0], [2, 0, 'point']],
    [4, [0, 7], [4, 0, 'point']],
    [5, [0, 0], [5, 0, 'over']],
  ] as const) {
    const g = new Football(spec, () => 0.5)
    g.ask(0, { do: 'kickoff' })
    const s = g.field
    s.points = [...points]
    s.first = 0
    newSeries(s, 0, 30)
    Object.assign(s.clock, { period, time: 0.3, warned: true })
    g.ask(0, { do: 'call', snap: s.snap, play: 1 })
    g.ask(0, { do: 'lock', snap: s.snap })
    const phase = (): string => s.phase
    for (let n = 0; n < 999 && phase() !== 'live'; n++) g.step(0.02)
    assert.equal(phase(), 'live')
    Object.assign(s, { passed: true, carrier: 5, left: 0.2 })
    s.clock.time = 0.1
    for (const [i, p] of s.players.entries())
      Object.assign(p, { x: (i % 11) * 2 - 24, y: 4, move: 'down', action: 99, cool: 99 })
    Object.assign(s.players[5], { x: 0, y: 60, move: 'idle', action: 0, cool: 0 })
    g.step(0.3)
    assert.deepEqual([phase(), s.left, s.clock.time], ['live', 0, 0])
    for (let n = 0; n < 999 && phase() === 'live'; n++) g.step(1 / 60)
    assert.deepEqual([s.result, s.points[0], s.clock.running], ['Touchdown', 6, false])
    for (let n = 0; n < 999 && phase() === 'dead'; n++) g.step(0.05)
    assert.deepEqual([s.clock.period, s.offense, phase() === 'over' ? 'over' : s.unit], after)
  }
})
test('4-2-2: chance decides who receives first, once and for everybody, and the other side receives after halftime', () => {
  const received = [0, 0]
  let state = 5
  const random = () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296
  for (let n = 0; n < 400; n++) {
    const g = new Football(spec, random),
      guest = new Football(spec)
    g.join(1)
    g.ask(0, { do: 'kickoff' })
    const s = g.field,
      first = 1 - s.offense
    received[first]++
    assert.deepEqual([s.first, s.unit], [first, 'kickoff'])
    assert.ok(accept(guest, 1, board(g, 1)))
    assert.deepEqual([guest.field.first, guest.field.offense], [first, 1 - first])
    s.clock.period = 2
    s.clock.time = 0
    s.unit = 'regular'
    stop(g, 'Incomplete', 0)
    huddle(g)
    assert.deepEqual([s.clock.period, s.unit, 1 - s.offense], [3, 'kickoff', 1 - first])
  }
  assert.ok(Math.min(...received) > 160, received.join(' and '))
})

test('3-12-1, 7-2-1 (b): a runner stopped in bounds and driven back out of them does not stop the clock', () => {
  // Driven back over the line, and driven forward over it.
  for (const back of [true, false]) {
    const g = defending([0, 0], 4, 60),
      s = g.field,
      who = qb(s) + 5
    s.phase = 'live'
    s.left = 9
    for (const [i, p] of s.players.entries()) Object.assign(p, { x: (i % 11) * 2 - 24, y: 4 + 4 * team(i) })
    snapClock(s)
    const snap = new Snap(s, () => 0.5)
    Object.assign(s, { passed: true, carrier: who })
    Object.assign(s.players[who], { x: SIDE - 0.9, y: 46, vx: 4, vy: 0 })
    Object.assign(s.players[4], { x: SIDE - 1.9, y: back ? 47 : 45, vx: 9, vy: back ? -7 : 7 })
    latch(s, 4, false)
    let why = null
    for (let n = 0; !why && n < 400; n++) why = snap.step(1 / 120)
    assert.ok(why && s.hold)
    assert.ok(Math.abs(s.players[who].x) > SIDE - 0.21, 'he is over the line')
    whistle(s, spec, why)
    assert.equal(s.clock.running, back)
  }
})
test('4-7-1: late grounding costs ten seconds or a timeout, never both', () => {
  // A computer that would rather have the time spends the timeout, and gets the ten seconds back.
  const g = defending([0, 0], 4, 40),
    s = g.field
  s.clock.breaks = [0, 2]
  stop(g, 'Intentional grounding', 36)
  assert.deepEqual([s.clock.breaks[1], s.clock.time, s.clock.running], [1, 40, false])
  // With no timeout it loses the time.
  const poor = defending([0, 0], 4, 40).field
  poor.clock.breaks = [0, 0]
  stop(Object.assign(g, { field: poor }), 'Intentional grounding', 36)
  assert.deepEqual([poor.clock.time, poor.clock.running], [30, true])
  // A person decides, also after the defense has stopped the clock for reasons of its own.
  for (const first of [false, true]) {
    const h = defending([0, 0], 4, 70),
      f = h.field
    h.join(1)
    f.clock.breaks = [3, 3]
    const seat = f.seats.findIndex(p => p.owner === 1)
    assert.equal(seat, 2)
    stop(h, 'Intentional grounding', 36)
    assert.deepEqual([f.clock.time, f.clock.breaks[1]], [60, 3])
    if (first) assert.ok(stopClock(f, 0))
    assert.ok(stopClock(f, 2))
    assert.deepEqual([f.clock.time, f.clock.breaks[1], f.clock.running], [70, 2, false])
  }
})
