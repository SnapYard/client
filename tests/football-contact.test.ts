import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Football } from '../src/core/football.ts'
import { actionFor, at, ball, empty, SIDE, type Field } from '../src/core/football/field.ts'
import { latch, struggle, effort } from '../src/core/football/wrap.ts'
import { whistle } from '../src/core/football/drives.ts'
import { carryGoal } from '../src/core/football/goal.ts'
import { clock } from '../src/core/football/match.ts'
import { Front } from '../src/core/football/front.ts'
import { width } from '../src/core/football/builds.ts'
import { receive } from '../src/core/football/contact.ts'
import { jockey, redirect, plant } from '../src/core/football/duel.ts'
import { accept, board } from '../src/net/football.ts'

const step = 1 / 120,
  spec = { drives: 2, huddle: 30 }
function field() {
  const s = empty()
  s.carrier = 5
  s.phase = 'live'
  s.left = 11
  s.passed = true
  for (const [i, p] of s.players.entries()) Object.assign(p, at(i * 2 - 22, 15))
  Object.assign(s.players[5], { x: 0, y: 34, vy: 8 })
  Object.assign(s.players[15], { x: 0, y: 35.52, vy: -7 })
  return s
}
function resolve(s: Field) {
  for (let i = 0; i < 120 && s.hold; i++) {
    const f = struggle(s, step)
    if (f) {
      whistle(s, spec, f)
      return s.result
    }
  }
  return null
}
test('momentum, extra effort and a second defender decide forward progress', () => {
  const carry = field(),
    square = field(),
    help = field(),
    push = field()
  Object.assign(carry.players[15], { y: 32.6, vy: 6.2 })
  Object.assign(help.players[14], { x: -width(help, 14, 5), y: 34 })
  for (const s of [carry, square, help, push]) {
    latch(s, 15, false)
    assert.equal(actionFor(s, 5), 'Push')
    assert.equal(actionFor(s, 15), 'Finish')
    assert.equal(struggle(s, 0.09), null)
  }
  assert.equal(help.hold?.second, 14)
  effort(help, 14)
  assert.equal(help.hold?.finish, true)
  effort(push, 5)
  const once = push.players[5].vy
  effort(push, 5)
  assert.equal(push.players[5].vy, once)
  for (const s of [carry, square, help, push]) resolve(s)
  assert.ok(carry.hold!.mark > square.hold!.mark)
  assert.ok(push.hold!.mark > square.hold!.mark)
  assert.ok(help.hold!.mark < square.hold!.mark)
  assert.equal(push.result, 'First down')
  assert.equal(help.result, 'Tackle')
})
test('the carried ball can score before the runner or trail a runner backing into the end zone', () => {
  const s = field(),
    r = s.players[s.carrier]
  for (const [y, vx, vy, hand, score] of [
    [99.02, 0, 8, 1, false],
    [99.13, 0, 8, 1, true],
    [99.13, 0, 8, -1, true],
    [99.5, 8, 0, 1, false],
    [99.5, 8, 0, -1, true],
    [100.15, 0, -8, 1, false],
    [100.6, 0, -8, 1, true],
  ] as const) {
    Object.assign(r, { y, vx, vy })
    s.tuck = hand
    assert.equal(carryGoal(s), score ? 'Touchdown' : null)
  }
  Object.assign(r, { x: SIDE, y: 99.8, vx: 0, vy: 6 })
  assert.equal(carryGoal(s), null)
})

test('a ball over the plane is a touchdown or conversion for either side and on a guest', () => {
  for (const timed of [false, true])
    for (const turnover of [false, true]) {
      const host = new Football(spec, () => 0.5),
        guest = new Football(spec)
      host.ask(0, { do: 'kickoff' })
      const s = host.field
      host.ask(0, { do: 'lock', snap: s.snap })
      host.step(1.81)
      s.players = field().players
      if (timed) {
        s.clock = clock(180)
        s.clock.period = 2
        s.unit = 'two'
      }
      s.carrier = turnover ? 15 : 5
      s.passed = true
      s.exchange = false
      s.picked = turnover
      const p = s.players[s.carrier]
      Object.assign(p, { y: turnover ? 0.55 : 99.45, vy: turnover ? -7 : 7 })
      host.step(step)
      assert.ok(p.y > 0 && p.y < 100)
      assert.equal(s.result, timed ? (turnover ? 'Defensive two' : 'Two points') : turnover ? 'Pick six' : 'Touchdown')
      const points = timed ? 2 : 7
      assert.deepEqual(s.points, turnover ? [0, points] : [points, 0])
      assert.ok(accept(guest, 0, board(host, 0)))
      assert.deepEqual(guest.field.points, s.points)
      assert.equal(guest.field.result, s.result)
      host.step(step)
      assert.deepEqual(s.points, guest.field.points)
    }
})

test('a wrap can cross the goal line, and driving a runner backwards never erases the first down', () => {
  const s = field()
  s.players[5].y = 99.06
  s.players[15].y = 98.5
  latch(s, 15, false)
  assert.equal(resolve(s), 'Touchdown')
  assert.ok(s.players[5].y < 100)
  const stopped = field()
  Object.assign(stopped.players[5], { y: 35.1, vy: 0 })
  stopped.players[15].y = 36.65
  latch(stopped, 15, false)
  assert.equal(resolve(stopped), 'First down')
  assert.ok(stopped.players[5].y < 35)
  assert.equal(stopped.next, 35)
  const pick = field()
  pick.carrier = 15
  pick.picked = true
  pick.players[15].y = 0.08
  pick.players[5].y = 1.65
  latch(pick, 5, false)
  assert.equal(resolve(pick), 'Pick six')
  assert.ok(pick.players[15].y > 0)
})
test('a late helper binds, a guest sees the wrap, and duplicate tacklers are refused', () => {
  const host = new Football(spec),
    guest = new Football(spec)
  host.join(1)
  host.ask(0, { do: 'kickoff' })
  host.ask(0, { do: 'lock', snap: host.field.snap })
  host.ask(1, { do: 'lock', snap: host.field.snap })
  host.step(2)
  const s = host.field
  s.players = field().players
  s.carrier = 5
  s.passed = true
  latch(s, 15, false)
  struggle(s, 0.14)
  assert.equal(s.hold?.second, -1)
  Object.assign(s.players[14], { x: -width(s, 14, 5), y: s.players[5].y })
  struggle(s, step)
  const packet = board(host, 1)
  assert.ok(accept(guest, 1, packet))
  assert.equal(guest.field.hold?.second, 14)
  packet.play[3] = 15
  assert.equal(accept(guest, 1, packet), false)
})
test('the inside guard helps at the hip and can drive the defender to the turf', () => {
  const s = field()
  s.players[5].y = 19
  s.carrier = 0
  s.calls[0] = 16
  s.passed = false
  Object.assign(s.players[8], at(0, 24))
  Object.assign(s.players[9], at(1.62, 24))
  Object.assign(s.players[12], at(0.47, 25.62))
  const front = new Front(s, () => 0.95)
  front.step(0.29, step)
  assert.equal(s.players[8].link, 12)
  assert.equal(s.players[9].link, 12)
  front.fight(9)
  for (let k = 0; k < 120 && s.players[12].move !== 'pancake'; k++) front.step(0.3 + k * step, step)
  assert.equal(s.players[12].move, 'pancake')
  assert.equal(s.players[9].link, -1)
  assert.equal(s.players[12].link, 8)
})
test('a defender can tip a ball to a different receiver but never create a second chain of tips', () => {
  const s = field()
  s.carrier = 0
  s.flight = { target: 1, from: at(0, 18), to: at(0, 41), age: 0.9, duration: 1, loft: 2, high: false }
  const b = ball(s.flight)
  Object.assign(s.players[19], { ...at(-0.3, b.y), move: 'swat' })
  Object.assign(s.players[3], at(2.33, b.y + 1.45))
  assert.ok(redirect(s, 19, b))
  assert.equal(s.flight.target, 3)
  assert.equal(ball(s.flight).h, b.h)
  s.flight.age = 0.29
  assert.equal(redirect(s, 19, b), false)
  for (let k = 0; k < 82 && s.flight; k++)
    assert.equal(
      receive(s, step, () => 0),
      null,
    )
  assert.equal(s.carrier, 3)
  assert.equal(s.moment?.kind, 'Tipped catch')
  assert.equal(s.tipper, 19)
})
test('body position changes pursuit and the second foot has to fit on both sidelines', () => {
  const s = field(),
    w = s.players[1],
    d = s.players[19]
  s.flight = { target: 1, from: at(0, 18), to: at(0, 41), age: 0.4, duration: 1, loft: 2, high: false }
  Object.assign(w, { x: 0, y: 36, vx: 2 })
  Object.assign(d, { x: width(s, 1, 19), y: 36, vx: -4 })
  s.players[15].x = -7
  jockey(s, 0.03)
  assert.equal(w.link, 19)
  assert.equal(d.link, 1)
  assert.ok(w.vx < 2 && d.vx > -4)
  for (const sign of [-1, 1]) {
    Object.assign(w, { x: sign * (SIDE - 0.45), vx: sign * 8 })
    assert.equal(plant(w, w, false), 'out')
    assert.equal(plant(w, w, true), 'toes')
  }
})
