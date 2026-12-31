import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  at,
  ball,
  base,
  control,
  actionFor,
  empty,
  LENGTH,
  LIMIT,
  qb,
  jumpNow,
  diveNow,
  type Field,
  throwing,
} from '../src/core/football/field.ts'
import { align, route } from '../src/core/football/plays.ts'
import { animation, contest, receive, tackle } from '../src/core/football/contact.ts'
import { whistle } from '../src/core/football/drives.ts'
import { pressure, spiral } from '../src/core/football/passing.ts'
import { Snap } from '../src/core/football/snap.ts'
import { boxScore, tally } from '../src/core/football/stats.ts'
import { readSheet, statSheet } from '../src/net/football-stats.ts'
import { struggle } from '../src/core/football/wrap.ts'
const spec = { drives: 2, huddle: 30 },
  step = 1 / 120
const noRoll = () => assert.fail('uncontested catches and balls out of reach are physical')
function arrival(coverage: number, high = false, team = 0) {
  const s = empty()
  s.offense = team
  s.carrier = qb(s)
  s.phase = 'live'
  s.left = LIMIT - 2
  align(s)
  s.passed = true
  s.flight = { target: qb(s) + 1, from: at(0, 21), to: at(6, 55), duration: 1, age: 1, loft: 3, high }
  const w = s.players[s.flight.target]
  Object.assign(w, s.flight.to)
  if (high) animation(w, 'jump', 0.26)
  const opponents = s.players.slice(base(1 - team) + 7, base(1 - team) + 11)
  const radius = 1.62
  for (let n = 0; n < coverage; n++) {
    const angle = (n * 2 * Math.PI) / coverage
    Object.assign(opponents[n], at(w.x + radius * Math.cos(angle), w.y + radius * Math.sin(angle)))
  }
  return { s, w, opponents }
}
test('one decision at the catch point, including a very low ceiling on catches between three defenders', () => {
  for (const team of [0, 1])
    for (const high of [false, true]) {
      const made = [0, 0, 0, 0, 0]
      for (let n = 0; n < made.length; n++)
        for (let k = 0; k < 200; k++) {
          const { s } = arrival(n, high, team)
          let rolls = 0
          const r = receive(s, step, () => {
            rolls++
            return (k + 0.5) / 200
          })
          assert.equal(rolls, n ? 1 : 0)
          if (!r) {
            assert.equal(s.flight, null)
            assert.equal(s.carrier, qb(s) + 1)
            made[n]++
          } else assert.equal(r, 'Incomplete')
        }
      assert.equal(made[0], 200)
      assert.ok(made[1] > 85 && made[1] < 164)
      assert.ok(made[2] > 10 && made[2] < 52)
      assert.ok(made[3] > 0 && made[3] <= 12)
      assert.ok(made[4] < made[3])
    }
})
test('separation at the ball matters more than how many defenders were nearby at release', () => {
  const { s, opponents } = arrival(4, true)
  const check = () => contest(s, ball(s.flight!))
  assert.equal(check().help, 4)
  opponents[0].move = 'down'
  opponents[1].move = 'engaged'
  opponents[2].move = 'spin'
  opponents[3].y -= 5.5
  assert.deepEqual(check(), { chance: 1, nearest: -1, help: 0 })
  assert.equal(receive(s, step, noRoll), null)
  assert.equal(s.moment?.kind, 'High point')
})
test('a lob needs a timed jump, and a layout extends horizontal reach at the cost of running on', () => {
  const lob = arrival(0, true)
  lob.w.move = 'idle'
  lob.w.cool = lob.w.action = 0
  lob.s.flight!.age = 0.73
  assert.ok(jumpNow(lob.s, lob.s.flight!.target))
  lob.s.flight!.age = 1
  assert.equal(receive(lob.s, 0.08, noRoll), 'Incomplete')
  for (const action of [0.519, 0.012, 0.26]) {
    const { s, w } = arrival(0, true)
    w.action = action
    assert.equal(receive(s, 0.08, noRoll), action === 0.26 ? null : 'Incomplete')
  }
  for (const dive of [false, true]) {
    const { s, w } = arrival(0)
    w.x -= 2.42
    s.flight!.age = 0.78
    assert.ok(diveNow(s, s.flight!.target))
    s.flight!.age = 1
    if (dive) animation(w, 'layout', 0.24)
    assert.equal(receive(s, 0.08, noRoll), dive ? null : 'Incomplete')
    if (dive) assert.equal(s.moment?.kind, 'Diving catch')
  }
})
test('pass pressure changes a throw before release, quick passes travel a real arc', () => {
  const s = empty()
  align(s)
  const path = route(s, 1),
    normal = spiral(s, 1, path, 1)
  assert.equal(pressure(s), 0)
  assert.ok(ball({ ...normal, age: normal.duration / 2 }).h > 1.65)
  assert.equal(normal.age, 0)
  Object.assign(s.players[11], at(s.players[0].x, s.players[0].y + 2))
  assert.ok(pressure(s) > 0.7)
  const wild = spiral(s, 1, path, 1)
  assert.ok(Math.hypot(wild.to.x - normal.to.x, wild.to.y - normal.to.y) > 3)
  for (const p of s.players) p.x = 24
  s.flight = normal
  let result = null
  for (let i = 0; i < 300 && !result; i++) result = receive(s, step, noRoll)
  assert.equal(result, 'Incomplete')
})
test('a swat must reach the pass, a clean interception belongs to its returner, who can give up a safety', () => {
  const block = arrival(1)
  animation(block.opponents[0], 'swat', 0.235)
  assert.equal(receive(block.s, step, noRoll), 'Incomplete')
  assert.equal(block.s.moment?.kind, 'Pass breakup')
  const { s, w, opponents } = arrival(1)
  s.seats[2].owner = 1
  w.x -= 3.6
  const d = opponents[0]
  Object.assign(d, s.flight!.to)
  animation(d, 'jump', 0.26)
  assert.equal(receive(s, step, noRoll), null)
  assert.equal(s.carrier, 18)
  assert.equal(s.picked, true)
  assert.equal(control(s, 2), 18)
  assert.equal(s.moment?.kind, 'Interception')
  assert.equal(actionFor(s, 1), 'Tackle')
  Object.assign(w, at(0, LENGTH + 2))
  Object.assign(d, at(1.11, LENGTH + 2))
  assert.equal(tackle(s), null)
  let down = null
  while (!down) down = struggle(s, step)
  assert.equal(down, 'Safety')
  whistle(s, spec, 'Safety')
  assert.deepEqual(s.points, [2, 0])
  const other: Field = empty()
  align(other)
  other.passed = other.picked = true
  other.carrier = 18
  other.players[18].y = -0.1
  other.left = 7
  const result = new Snap(other, () => 0.85).step(step)
  assert.equal(result, 'Pick six')
  whistle(other, spec, result!)
  assert.equal(other.ended, true)
  assert.deepEqual(other.points, [0, 7])
})

test('a catch at full stretch uses the ball at possession, with no credit for a loose ball or feet alone', () => {
  for (const [body, yard, result] of [
    [98.3, 100.25, 'Touchdown'],
    [98.3, 99.84, 'Touchdown'],
    [100.02, 99.46, null],
  ] as const) {
    const { s, w } = arrival(0)
    s.flight!.to = at(6, yard)
    Object.assign(w, at(6, body))
    animation(w, 'jump', 0.26)
    assert.equal(receive(s, step, noRoll), result)
    assert.equal(s.carrier, 1)
    // A diver has yet to land with it: football-dive.test.ts.
    const dive = arrival(0)
    dive.s.flight!.to = at(6, yard)
    Object.assign(dive.w, at(6, body))
    animation(dive.w, 'layout', 0.245)
    assert.equal(receive(dive.s, step, noRoll), null)
    assert.equal(dive.s.carrier, 1)
  }
  const { s, w } = arrival(0)
  w.y = 95
  s.flight!.to = at(6, 101)
  s.flight!.age = 1.08
  assert.equal(new Snap(s, () => 0.5).step(step), 'Incomplete')
  assert.equal(s.catch, null)
  const missed = arrival(0)
  missed.s.flight!.to = at(26.65, 100.1)
  Object.assign(missed.w, missed.s.flight!.to)
  assert.equal(receive(missed.s, step, noRoll), 'Incomplete')
})

test('the front of the ball can cross the near line on the interception itself', () => {
  const { s, w, opponents } = arrival(0)
  w.y = 12
  s.flight!.to = at(6, 0.12)
  Object.assign(opponents[0], at(6, 0.76))
  animation(opponents[0], 'jump', 0.26)
  assert.equal(receive(s, step, noRoll), 'Pick six')
  assert.ok(s.picked)
  assert.ok(s.players[s.carrier].y > 0)
})

test('8-1-5 (d): once a defender has touched a pass any of the offense may catch it, a lineman and the passer too', () => {
  for (const who of [0, 6, 8, 10])
    for (const tip of [true, false]) {
      const { s, w } = arrival(0),
        p = s.players[who],
        spot = at(3, s.spot - 2)
      Object.assign(w, at(-20, 60))
      Object.assign(p, spot, { move: 'idle', vx: 0, vy: 0 })
      s.flight = { target: 1, from: at(3, s.spot + 1), to: spot, duration: 0.62, age: 0.55, loft: 1.1, high: false }
      if (tip) s.flight.tip = { by: 14, height: 2.3 }
      const snap = new Snap(s, () => 0.5)
      let why = null
      for (let n = 0; n < 60 && s.flight && !why; n++) why = snap.step(step)
      if (!tip) {
        assert.equal(why, 'Incomplete')
        continue
      }
      assert.deepEqual([why, s.carrier, s.picked, s.moment?.kind], [null, who, false, 'Tipped catch'])
      // He runs with it, and there is no second pass.
      for (let n = 0; n < 60; n++) assert.equal(snap.step(step), null)
      assert.ok(p.y > spot.y + 1)
      assert.equal(throwing(s, who), false)
      whistle(s, spec, 'Tackle')
      const book = boxScore()
      tally(book, s, 'Tackle', 1, [])
      assert.equal(book[0].players[0].complete, 1)
      assert.equal(book[0].players.filter(l => l.catches === 1).length, 1)
      assert.ok(readSheet(statSheet(book)))
    }
})
