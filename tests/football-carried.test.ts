// Whoever takes the ball away near their own goal line and is carried over it by momentum may go down there: 11-5-1 exception 2
// with 7-2-1 (d). The ball then belongs to their side where they got it. That is no touchback and no safety.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Football } from '../src/core/football.ts'
import { nextDown, whistle } from '../src/core/football/drives.ts'
import { empty, LENGTH, LIMIT, mayKneel, type Field } from '../src/core/football/field.ts'
import { clock, kickState, type Package } from '../src/core/football/match.ts'
import { align } from '../src/core/football/plays.ts'
import { Snap } from '../src/core/football/snap.ts'
import { yieldFor } from '../src/core/football/yield.ts'
import { accept, board } from '../src/net/football.ts'

const dt = 1 / 120,
  spec = { quarter: 180, drives: 2, huddle: 30 } as const
type Way = 'interception' | 'fumble' | 'kickoff' | 'punt'
/** Side 1 has just taken the ball at this yard, running this fast at its own goal line, with nobody near. */
function taken(way: Way, y = 97.4, vy = 8.5, person = true, g = new Football(spec, () => 0.5)) {
  g.join(1)
  g.ask(0, { do: 'kickoff' })
  const s = g.field,
    kick = way === 'kickoff' || way === 'punt'
  Object.assign(s, empty(), { seats: s.seats, snap: 3 })
  Object.assign(s, { phase: 'live', left: LIMIT - 3, spot: 40, line: 50, calls: [8, 4], passed: true })
  s.clock = clock(180)
  Object.assign(s.clock, { period: 1, time: 100, running: true })
  if (kick) s.unit = way as Package
  align(s)
  for (const [i, p] of s.players.entries())
    Object.assign(p, { x: (i % 11) * 2 - 24, y: i < 11 ? 30 : 34, move: 'idle' })
  const snap = new Snap(s, () => 0.5),
    who = kick ? 21 : 18,
    d = s.players[who]
  Object.assign(d, { x: 4, y, vy, vx: 0 })
  Object.assign(s, { picked: true, carrier: who })
  if (way === 'interception') s.catch = { who: 18, opponent: 1, yard: y, time: 2, hands: 0, sideline: false }
  if (way === 'fumble')
    s.fumble = { by: 5, hit: 18, stripSack: false, spot: y, won: 18, age: 1, x: 4, y, h: 0.3, vx: 0, vy: 0, vz: 0 }
  if (kick) s.kick = { ...kickState(), stage: 'return', caught: y }
  if (person) s.seats[2].focus = who - 11
  else s.seats[2].owner = -1
  return { g, s, snap, d, who }
}
function play(s: Field, snap: Snap, until: () => boolean, stick = 0) {
  for (let n = 0; n < 400 && !until(); n++) {
    s.left -= dt
    if (stick) snap.steer(2, 0, stick)
    const why = snap.step(dt)
    if (why) return why
  }
  return null
}

for (const way of ['interception', 'fumble', 'kickoff', 'punt'] as const)
  test(`after ${way === 'fumble' ? 'a fumble recovery' : way === 'interception' ? 'an interception' : 'a caught ' + way} momentum carries him in, and he may go down there`, () => {
    const { s, snap, d, who } = taken(way)
    assert.equal(
      play(s, snap, () => d.y > LENGTH + 0.8, 1),
      null,
    )
    assert.ok(d.y > LENGTH + 0.8)
    // It is not the knee for a touchback, which is for whoever got the ball in there.
    assert.equal(mayKneel(s), false)
    assert.equal(yieldFor(s, who), 'Go down')
    snap.press(2, 'yield')
    const why = play(s, snap, () => false)
    assert.ok(why)
    whistle(s, spec, why)
    assert.deepEqual(s.points, [0, 0])
    assert.notEqual(s.result, 'Touchback')
    assert.notEqual(s.result, 'Safety')
    nextDown(s, spec)
    assert.deepEqual([s.offense, s.spot, s.down], [1, 2, 1])
  })
test('whoever runs back in on his own, or has been out since, gets no such button', () => {
  for (const [y, vy] of [
    [90, 8.5],
    [97.4, 0],
  ] as const) {
    const { s, snap, d } = taken('interception', y, vy)
    play(s, snap, () => d.y > LENGTH + 0.8, 1)
    assert.ok(d.y > LENGTH)
    assert.equal(yieldFor(s, 18), '')
  }
  const { s, snap, d } = taken('interception')
  play(s, snap, () => d.y > LENGTH + 0.5, 1)
  play(s, snap, () => d.y < LENGTH - 1, -1)
  assert.equal(yieldFor(s, 18), 'Go down')
  play(s, snap, () => d.y > LENGTH + 0.5, 1)
  assert.equal(yieldFor(s, 18), '')
})
test('a computer that is carried in goes down there when somebody is near, and runs when nobody is', () => {
  for (const chased of [true, false]) {
    const { s, snap, d } = taken('interception', 97.9, 8.5, false)
    // He came down running from the leap that got him the ball.
    Object.assign(d, { move: 'jump', action: 0.3 })
    let deepest = 0
    const why = play(s, snap, () => {
      deepest = Math.max(deepest, d.y)
      if (chased && d.y > LENGTH) Object.assign(s.players[1], { x: d.x + 4.5, y: d.y - 2, vx: 0, vy: 0 })
      return d.y < LENGTH - 3 && deepest > LENGTH
    })
    assert.ok(deepest > LENGTH)
    if (!chased) assert.equal(why, null)
    else {
      assert.equal(s.hold, null)
      assert.ok(why)
      whistle(s, spec, why)
      assert.deepEqual([s.result, s.next], ['Interception', 2])
    }
  }
})
test('a guest is offered it as well', () => {
  const { g, s, snap, d } = taken('interception')
  play(s, snap, () => d.y > LENGTH + 0.8, 1)
  const guest = new Football(spec)
  assert.ok(accept(guest, 1, board(g, 1)))
  assert.equal(yieldFor(guest.field, 18), 'Go down')
  assert.equal(mayKneel(guest.field), false)
})
