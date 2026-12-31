// Where giving oneself up, a dive and a pass thrown away meet the spot, the hash marks, the clock, overtime and the kicks.
// The numbers in the names are rule, section and article of the professional rulebook.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Football } from '../src/core/football.ts'
import { stopClock } from '../src/core/football/clock.ts'
import { nextDown, whistle } from '../src/core/football/drives.ts'
import { ExtraTime } from '../src/core/football/extra.ts'
import { actionFor, empty, LIMIT, SIDE, type Field, type Finish } from '../src/core/football/field.ts'
import { ballSpan, ballX } from '../src/core/football/goal.ts'
import { INBOUNDS } from '../src/core/football/hash.ts'
import { kickOption } from '../src/core/football/kicking.ts'
import { LIE, SIT, SLIDE } from '../src/core/football/low.ts'
import { clock, kickState } from '../src/core/football/match.ts'
import { align } from '../src/core/football/plays.ts'
import { Snap } from '../src/core/football/snap.ts'
import { yieldFor } from '../src/core/football/yield.ts'
import { accept, board } from '../src/net/football.ts'

const dt = 1 / 120,
  timed = { quarter: 180, drives: 2, huddle: 30 } as const

/** The runner has the ball in the open, and everybody else is far away. A person plays both sides. */
function running(over: Partial<Field> = {}, at: { who?: number; x?: number; y?: number; vy?: number } = {}) {
  const { who = 0, x = 0, y = 46, vy = 7 } = at
  const s = empty()
  Object.assign(s, { phase: 'live', left: LIMIT - 3, spot: 40, line: 50, calls: [8, 4], ...over })
  s.clock = clock(180)
  Object.assign(s.clock, { period: 1, time: 100, running: true, breaks: [3, 3] })
  align(s)
  for (const [i, p] of s.players.entries())
    Object.assign(p, { x: (i % 11) * 2 - 24, y: who < 11 ? 4 + (i >= 11 ? 4 : 0) : 92 + (i >= 11 ? 4 : 0) })
  const snap = new Snap(s, () => 0.5)
  Object.assign(s, { carrier: who, passed: true, picked: who >= 11 })
  Object.assign(s.players[who], { x, y, vy: who < 11 ? vy : -vy, vx: 0 })
  s.seats[0].focus = s.seats[2].focus = who % 11
  s.seats[2].owner = 1
  return { s, snap, p: s.players[who] }
}
function step(s: Field, snap: Snap, seconds = 2) {
  for (let t = 0; t < seconds; t += dt) {
    s.left = Math.max(0, s.left - dt)
    const why = snap.step(dt)
    if (why) return why
  }
  return null
}
/** He gives himself up, and the whistle has gone. */
function down(over: Partial<Field> = {}, at: Parameters<typeof running>[1] = {}, clocks: object = {}) {
  const r = running(over, at)
  Object.assign(r.s.clock, clocks)
  r.snap.press(r.s.picked ? 2 : 0, 'yield')
  const why = step(r.s, r.snap)
  assert.ok(why)
  const front = ballSpan(r.s, r.p.y).front,
    x = ballX(r.s)
  whistle(r.s, timed, why)
  return { ...r, why, front, x }
}

test('7-2-1 (d), 3-2-4: a slide is spotted at the front of the ball, where it was when he sat down', () => {
  for (const y of [44.1, 44.4, 44.7]) {
    const { s, p, why, front } = down({}, { y })
    assert.equal(why, 'Slide')
    assert.ok(Math.abs(p.action - (SLIDE - SIT)) < 0.02)
    assert.equal(s.next, Math.floor(front))
    // He sits back, so the ball is no longer a stride ahead of him.
    assert.ok(front - p.y > 0 && front - p.y < 0.45, `${front - p.y}`)
  }
})
test('7-2-1 (a), 7-2-1 (d) (1): a knee and a runner who stays down are spotted at the front of the ball too', () => {
  const knee = down({}, { who: 5, y: 45.7, vy: 0 })
  assert.equal(knee.why, 'Down')
  assert.equal(knee.s.next, Math.floor(knee.front))
  const { s, snap, p } = running({}, { who: 1, y: 60.8, vy: 0 })
  Object.assign(p, { move: 'grounded', action: LIE - 0.3 })
  snap.press(0, 'yield')
  const why = step(s, snap)
  assert.equal(why, 'Down')
  assert.ok(Math.abs(s.mark! - ballSpan(s, p.y).front) < 0.02)
})

test('7-6-1, 7-6-2: after a slide or a knee the ball goes where he went down, or to the nearer inbounds line', () => {
  for (const [who, vy] of [
    [0, 7],
    [5, 0],
  ] as const) {
    const inside = down({}, { who, vy, x: 1 })
    nextDown(inside.s, timed)
    assert.ok(Math.abs(inside.s.hash - inside.x) < 0.02)
    for (const x of [14, -14]) {
      const { s } = down({}, { who, vy, x })
      nextDown(s, timed)
      assert.ok(Math.abs(s.hash - Math.sign(x) * INBOUNDS) < 0.01)
    }
  }
})
test('7-6-2: a diver who is touched on the ground in a side zone brings the ball in to the nearer line', () => {
  const { s, snap, p } = running({}, { who: 1, x: 12, y: 60, vy: 0 })
  Object.assign(p, { move: 'grounded', action: LIE })
  Object.assign(s.players[18], { x: 12.9, y: 60 })
  const why = step(s, snap)
  assert.equal(why, 'Tackle')
  whistle(s, timed, why)
  nextDown(s, timed)
  assert.ok(Math.abs(s.hash - INBOUNDS) < 0.01)
})

/** A passer under pressure who gets rid of the ball. */
function thrown(over: Partial<Field> = {}, x = 0, y = 33, clocks: object = {}, receiver?: [number, number]) {
  const s = empty()
  Object.assign(s, { phase: 'live', left: LIMIT - 2, spot: 40, line: 50, calls: [8, 4], ...over })
  s.clock = clock(180)
  Object.assign(s.clock, { period: 1, time: 100, running: true, breaks: [3, 3], ...clocks })
  align(s)
  const snap = new Snap(s, () => 0.5)
  for (const [i, p] of s.players.entries())
    if (i) Object.assign(p, { x: s.hash + (i % 11) - 5, y: s.spot + (i < 11 ? 18 : 26), vx: 0, vy: 0, move: 'idle' })
  if (receiver) Object.assign(s.players[1], { x: receiver[0], y: receiver[1] })
  Object.assign(s.players[0], { x, y, vx: 0, vy: 0 })
  Object.assign(s.players[15], { x, y: y + 3, vx: 0, vy: -5 })
  snap.press(0, 'yield')
  const why = step(s, snap, 6)
  assert.ok(why)
  const flight = s.flight!
  whistle(s, timed, why)
  return { s, why, flight }
}
test('8-1-4: a ball thrown away comes back to the previous spot, sideways as well', () => {
  const { s, why } = thrown({ hash: 2.4 }, 14)
  assert.equal(why, 'Incomplete')
  nextDown(s, timed)
  assert.deepEqual([s.spot, s.hash], [40, 2.4])
})
test('8-2-1 penalty (a): ten yards from the previous spot, in line with it', () => {
  const { s, why } = thrown({ hash: 2.4 }, 2.4)
  assert.equal(why, 'Intentional grounding')
  nextDown(s, timed)
  assert.deepEqual([s.spot, s.hash], [30, 2.4])
})
test('8-2-1 penalty (b), 7-6-2 (d): enforced where he threw it, the ball is put down there or at the inbounds line', () => {
  const near = thrown({ hash: 2.4 }, 1.2, 26)
  assert.equal(near.why, 'Intentional grounding')
  nextDown(near.s, timed)
  assert.equal(near.s.spot, 26)
  assert.ok(Math.abs(near.s.hash - 1.2) < 0.02)
  const wide = thrown({ hash: INBOUNDS }, 6, 26)
  assert.equal(wide.why, 'Intentional grounding')
  nextDown(wide.s, timed)
  assert.ok(Math.abs(wide.s.hash - INBOUNDS) < 0.01)
})

test('8-2-1: from a hash the ball goes over the sideline on the short side, near a receiver there', () => {
  for (const side of [-1, 1]) {
    const hash = side * INBOUNDS
    const empty = thrown({ hash }, hash)
    assert.ok(empty.flight.to.x * side > SIDE)
    assert.equal(empty.why, 'Intentional grounding')
    const near = thrown({ hash }, hash, 33, {}, [side * (SIDE - 3), 50])
    assert.ok(near.flight.to.x * side > SIDE)
    assert.equal(near.why, 'Incomplete')
    // Nobody is on the short side, and somebody is on the wide one.
    const over = thrown({ hash }, hash, 33, {}, [-side * (SIDE - 3), 50])
    assert.ok(over.flight.to.x * side < -SIDE)
    assert.equal(over.why, 'Incomplete')
  }
})
test('3-25: the pocket goes with the tackles, wherever the ball was snapped', () => {
  for (const hash of [-INBOUNDS, 0, INBOUNDS]) {
    for (const side of [-1, 1]) {
      assert.equal(thrown({ hash }, hash + side * 3.4).why, 'Intentional grounding', `${hash} ${side}`)
      assert.equal(thrown({ hash }, hash + side * 6).why, 'Incomplete', `${hash} ${side}`)
    }
  }
})

test('4-3-2: the clock runs on after a slide or a knee in bounds, early and late', () => {
  for (const vy of [7, 0]) {
    for (const [period, time] of [
      [1, 100],
      [2, 70],
      [4, 70],
    ]) {
      const { s } = down({}, { who: vy ? 0 : 5, vy }, { period, time, warned: period % 2 === 0 })
      assert.equal(s.clock.running, true, `${period} ${vy}`)
    }
  }
})
test('4-3-2 (d): a ball thrown away stops the clock', () => {
  for (const [period, time] of [
    [1, 100],
    [2, 70],
    [4, 70],
  ])
    assert.equal(thrown({}, 14, 33, { period, time, warned: period % 2 === 0 }).s.clock.running, false)
})
test('4-7-1: grounding after the two-minute warning costs ten seconds, or a timeout instead', () => {
  for (const period of [2, 4]) {
    const late = { period, time: 70, warned: true }
    const { s } = thrown({}, 0, 33, late)
    assert.equal(s.result, 'Intentional grounding')
    const { time } = s.clock
    assert.ok(time > 58 && time <= 60, `${time}`)
    assert.equal(s.clock.running, true, 'it starts on the signal')
    nextDown(s, timed)
    s.phase = 'huddle'
    assert.ok(stopClock(s, 0))
    assert.ok(Math.abs(s.clock.time - time - 10) < 1e-6)
    assert.deepEqual([s.clock.running, s.clock.breaks[0]], [false, 2])
  }
  // Not before the warning, not when the side is ahead and gains nothing by it, and not when the ball goes over.
  for (const [over, clocks] of [
    [{}, { period: 1, time: 70 }],
    [{}, { period: 3, time: 70 }],
    [{ points: [7, 0] }, { period: 4, time: 70, warned: true }],
    [{ down: 4 }, { period: 4, time: 70, warned: true }],
  ] as [Partial<Field>, object][]) {
    const { s } = thrown(over, 0, 33, clocks)
    assert.equal(s.result, 'Intentional grounding')
    assert.ok(s.clock.time > 68)
    assert.equal(s.clock.running, false)
  }
})
test('4-7-1: with under ten seconds left grounding ends the half, unless there is a timeout to spend', () => {
  for (const period of [2, 4]) {
    const last = thrown({ points: [0, 3] }, 0, 33, { period, time: 9, warned: true, breaks: [0, 3] }).s
    assert.equal(last.clock.time, 0)
    nextDown(last, timed)
    if (period === 4) assert.equal(last.phase, 'over')
    else assert.equal(last.clock.period, 3)
    const saved = thrown({ points: [0, 3] }, 0, 33, { period, time: 9, warned: true, breaks: [2, 3] }).s
    assert.ok(saved.clock.time > 6)
    assert.deepEqual([saved.clock.breaks[0], saved.clock.running], [1, false])
    assert.ok(nextDown(saved, timed))
    assert.equal(saved.spot, 30)
  }
})

test('16-1-3: in overtime a slide goes on with the drive, and on fourth down short of the line it ends it', () => {
  const over = { period: 5, time: 100 }
  const on = down({ points: [7, 7] }, {}, over).s
  assert.ok(nextDown(on, timed))
  assert.deepEqual([on.offense, on.down], [0, 2])
  for (const s of [
    down({ points: [7, 7], down: 4 }, { y: 44 }, over).s,
    thrown({ points: [7, 7], down: 4 }, 0, 33, over).s,
  ]) {
    assert.ok(nextDown(s, timed), 'the other side has its turn')
    assert.deepEqual([s.offense, s.down], [1, 1])
  }
})
test('16-1-3, 8-2-1 penalty (c): a grounding from his own end zone in overtime is a safety and ends the game', () => {
  const { s, why } = thrown({ points: [7, 7], spot: 5, line: 15 }, 0, -2, { period: 5, time: 100 })
  assert.equal(why, 'Safety')
  assert.equal(nextDown(s, timed), false)
  assert.deepEqual([s.phase, s.points], ['over', [7, 9]])
})

/** Side 1 returns a kick, and its captain is seat 2. */
function returning(unit: 'kickoff' | 'punt', y: number, caught = y, vy = 0) {
  const r = running({ unit, offense: 0, spot: 35 }, { who: 21, y, vy })
  r.s.kick = { ...kickState(), stage: 'return', from: 35, range: caught - 35, caught, hang: 3, elapsed: 3.2 }
  return r
}
test('7-2-1 (d): whoever returns a punt or a kickoff may give himself up', () => {
  for (const unit of ['kickoff', 'punt'] as const) {
    const { s, snap, p } = returning(unit, 70, 85, 7)
    assert.equal(yieldFor(s, 21), 'Go down')
    snap.press(2, 'yield')
    assert.equal(p.move, 'slide')
    const why = step(s, snap)
    assert.equal(why, 'Slide')
    assert.ok(Math.abs(s.mark! - ballSpan(s, p.y).front) < 0.02)
    assert.ok(s.mark! < p.y, 'the front of the ball is the other way')
    assert.equal(s.fumble, null)
  }
})
test('7-2-1 (d): so may whoever picks up a blocked kick', () => {
  for (const who of [18, 4]) {
    const { s, snap } = running({ unit: 'punt', down: 4 }, { who, y: who === 18 ? 30 : 34, vy: 0 })
    s.kick = { ...kickState(), stage: 'return', from: 40, jump: 16, caught: 30, hang: 3, elapsed: 1 }
    s.fumble = {
      ...{ by: 0, hit: 16, won: who, stripSack: false, spot: 33, age: 1, x: 0, y: 30, h: 0.2 },
      ...{ vx: 0, vy: 0, vz: 0 },
    }
    s.seats[who > 10 ? 2 : 0].focus = who % 11
    assert.equal(yieldFor(s, who), 'Go down')
    snap.press(who > 10 ? 2 : 0, 'yield')
    assert.equal(step(s, snap, 0.3), 'Down')
  }
})

test('11-6: in his own end zone with a kick the button takes a knee for the touchback', () => {
  const { s, snap } = returning('kickoff', 103)
  assert.equal(yieldFor(s, 21), 'Take a knee')
  snap.press(2, 'yield')
  assert.equal(step(s, snap), 'Touchback')
  // Out in the field and back in: a knee would be a safety now, so nobody offers him one, and Space jukes again.
  const back = returning('kickoff', 99.5, 103)
  assert.equal(step(back.s, back.snap, 0.05), null)
  Object.assign(back.p, { y: 101, vy: 0 })
  assert.equal(step(back.s, back.snap, 0.02), null)
  assert.equal(yieldFor(back.s, 21), '')
  assert.equal(actionFor(back.s, 21), 'Juke')
  back.snap.press(2, 'yield')
  assert.equal(step(back.s, back.snap, 0.05), null)
})
test('the same button calls the knee while the kickoff is still in the air. A fair catch stays on its own', () => {
  const { s, snap } = returning('kickoff', 103)
  Object.assign(s, { picked: false, carrier: 0 })
  s.kick = { ...s.kick!, stage: 'air', from: 35, range: 68, hang: 3.6, elapsed: 1.5, fair: false }
  assert.equal(kickOption(s, 2), 'Take a knee')
  snap.press(2, 'yield')
  assert.equal(kickOption(s, 2), 'Knee called')
  s.unit = 'punt'
  s.kick = { ...s.kick, range: 40, fair: false }
  assert.equal(kickOption(s, 2), 'Fair catch')
  snap.press(2, 'yield')
  assert.equal(kickOption(s, 2), 'Fair catch')
  snap.press(2, 'main')
  assert.equal(kickOption(s, 2), 'Fair called')
})
test('a guest is told when the knee is gone', () => {
  const g = new Football(timed, () => 0.5),
    guest = new Football(timed)
  g.join(1)
  g.ask(0, { do: 'kickoff' })
  for (const out of [true, false]) {
    g.field.out = out
    assert.ok(accept(guest, 1, board(g, 1)))
    assert.equal(guest.field.out, out)
  }
})

test('a runner who is getting up is on his way, so the long-play whistle waits for him', () => {
  const { s, p } = running({ left: 0 }, { who: 1, y: 60, vy: 0 })
  const extra = new ExtraTime()
  let over = false
  const wait = (seconds: number) => {
    for (let t = 0; t < seconds; t += dt) over ||= extra.over(s, dt)
  }
  p.move = 'grounded'
  wait(0.9)
  p.move = 'rise'
  wait(0.5)
  p.move = 'idle'
  wait(0.9)
  assert.equal(over, false)
  wait(0.3)
  assert.equal(over, true)
})
const finishes: Finish[] = ['Slide', 'Down']
test('giving himself up on the last play of a half ends it', () => {
  const { s, why } = down({ points: [0, 3] }, {}, { period: 4, time: 0, warned: true })
  assert.ok(finishes.includes(why))
  assert.equal(nextDown(s, timed), false)
  assert.equal(s.phase, 'over')
})
