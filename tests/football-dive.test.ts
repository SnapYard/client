// A player who goes to the ground for a pass has caught it when he has come down in bounds with it, and not before: 8-1-3 and 8-1-4.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { clock } from '../src/core/football/match.ts'
import { whistle } from '../src/core/football/drives.ts'
import { empty, LIMIT, qb, SIDE, type Field } from '../src/core/football/field.ts'
import { align } from '../src/core/football/plays.ts'
import { Snap } from '../src/core/football/snap.ts'
import { boxScore, tally } from '../src/core/football/stats.ts'

const dt = 1 / 120,
  spec = { quarter: 180, drives: 2, huddle: 30 } as const
/** A pass to a receiver who is five yards from where it comes down and dives for it. Everybody else is out of the way. */
function thrown(to: { x: number; y: number }, from: { x: number; y: number }, tipped = false) {
  const s = empty()
  Object.assign(s, { phase: 'live', left: LIMIT - 3, spot: 40, line: 50, calls: [8, 4], passed: true })
  s.clock = clock(180)
  Object.assign(s.clock, { period: 4, time: 60, running: true, warned: true })
  s.seats[2].owner = 1
  align(s)
  const snap = new Snap(s, () => 0.5)
  for (const [i, p] of s.players.entries()) Object.assign(p, { x: (i % 11) * 2 - 24, y: 4 + (i >= 11 ? 4 : 0) })
  const p = s.players[1],
    far = Math.hypot(to.x - from.x, to.y - from.y)
  s.flight = { target: 1, from: { x: 0, y: 34 }, to, age: 0.8, duration: 1.2, loft: 1, high: false }
  if (tipped) s.moment = { kind: 'Pass breakup', star: 12, other: 1, at: 2 }
  Object.assign(p, from, { vx: (6 * (to.x - from.x)) / far, vy: (6 * (to.y - from.y)) / far })
  return { s, snap, p }
}
/** Dives and plays until the whistle, or until he has landed and lies there. */
function dive({ s, snap, p }: ReturnType<typeof thrown>, seen: (s: Field) => void = () => {}) {
  let why = null,
    dove = false,
    airborne = 0
  for (let n = 0; !why && p.move !== 'grounded'; n++) {
    assert.ok(n < 400)
    s.left -= dt
    snap.steer(0, Math.sign(p.vx), Math.sign(p.vy))
    if (!dove && s.flight && s.flight.duration - s.flight.age < 0.33) {
      snap.press(0, 'skill')
      dove = true
    }
    why = snap.step(dt)
    if (!s.flight && p.move === 'layout') airborne++
    seen(s)
  }
  return { why, airborne }
}

for (const [name, y] of [
  ['in the field', 60],
  ['in the end zone', 101],
] as const)
  test(`a diver who comes down out of bounds ${name} has not caught the pass`, () => {
    const play = thrown({ x: SIDE - 0.85, y }, { x: SIDE - 6.05, y }),
      { s, p } = play,
      { why, airborne } = dive(play)
    assert.equal(why, 'Incomplete')
    assert.ok(airborne > 3, 'he had it in his hands in the air')
    assert.ok(Math.abs(p.x) >= SIDE - 0.2, 'and landed over the sideline')
    // Everything is as after any other pass that nobody caught, but for the ball, which is still in his hands.
    assert.deepEqual([s.catch, s.picked, s.flight, s.carrier], [null, false, null, 1])
    assert.equal(s.moment?.kind, 'Pass attempt')
    whistle(s, spec, why!)
    assert.deepEqual([s.result, s.next, s.gain, s.points[0], s.hash], ['Incomplete', 40, 0, 0, 0])
    assert.equal(s.clock.running, false)
    const book = boxScore()
    tally(book, s, why!, 1, [])
    const passer = book[0].players[0]
    assert.deepEqual([passer.attempts, passer.complete, passer.picks], [1, 0, 0])
    assert.equal(book[0].players[1].targets, 1)
    assert.equal(book[0].players[1].catches, 0)
  })
test('what went before a dive that failed is still the moment of the play', () => {
  const play = thrown({ x: SIDE - 0.85, y: 60 }, { x: SIDE - 6.05, y: 60 }, true)
  assert.equal(dive(play).why, 'Incomplete')
  assert.equal(play.s.moment?.kind, 'Pass breakup')
})
test('a diver who comes down in bounds beside the sideline has caught it, and the yards after it count from there', () => {
  const play = thrown({ x: SIDE - 2.2, y: 60 }, { x: SIDE - 5, y: 55.9 }),
    { s, p } = play,
    { why, airborne } = dive(play)
  assert.equal(why, null)
  assert.ok(airborne > 3)
  assert.ok(Math.abs(p.x) < SIDE - 0.2)
  assert.equal(s.moment?.kind, 'Diving catch')
  assert.ok(Math.abs(s.catch!.yard - p.y) < 0.2, `${s.catch!.yard} and ${p.y}`)
})
test('a touchdown catch in the air is one when the diver has landed with it (11-2-1)', () => {
  const play = thrown({ x: 6, y: 101 }, { x: 6, y: 96 }),
    { s, p } = play
  const { why, airborne } = dive(play)
  assert.equal(why, 'Touchdown')
  assert.ok(airborne > 3)
  assert.equal(p.move, 'grounded')
  whistle(s, spec, why!)
  assert.equal(s.points[0], 6)
})
test('a diver who comes back out of the end zone for the ball has it where he lands', () => {
  const play = thrown({ x: 6, y: 98.6 }, { x: 6, y: 103.4 }),
    { s, p } = play
  assert.equal(dive(play).why, null)
  assert.ok(p.y < 100 && s.catch, 'he is down in the field of play')
  assert.deepEqual(s.points, [0, 0])
})
test('a defender who dives for it has not intercepted it until he lands in bounds', () => {
  for (const x of [SIDE - 0.85, 10]) {
    const play = thrown({ x, y: 60 }, { x: x - 5.2, y: 60 }),
      { s, snap } = play
    s.flight!.age = 1.12
    const d = s.players[18]
    Object.assign(s.players[1], { x: -10, y: 60 })
    Object.assign(d, { x: x - 1, y: 60, vx: 8, vy: 0, move: 'layout', action: 0.3, cool: 1 })
    let why = null
    for (let n = 0; n < 60 && !why && d.move !== 'grounded'; n++) why = snap.step(dt)
    if (x === 10) assert.deepEqual([why, s.picked, s.carrier, s.moment?.kind], [null, true, 18, 'Interception'])
    else {
      assert.deepEqual([why, s.picked, s.catch], ['Incomplete', false, null])
      const book = boxScore()
      whistle(s, spec, why!)
      tally(book, s, why!, 1, [])
      assert.equal(book[0].players[0].picks, 0)
      assert.equal(s.offense, 0)
    }
  }
})
test('a man on his feet who gets both of them down at the sideline has still caught it', () => {
  const { s, snap, p } = thrown({ x: SIDE - 0.5, y: 60 }, { x: SIDE - 0.95, y: 60 })
  Object.assign(p, { vx: 1.5, vy: 0 })
  let why = null
  for (let n = 0; n < 200 && !why && s.flight; n++) {
    s.left -= dt
    why = snap.step(dt)
  }
  assert.equal(why, null)
  assert.ok(s.catch?.sideline)
  assert.notEqual(s.carrier, qb(s))
})
