import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Football } from '../src/core/football.ts'
import { attack, defense } from '../src/core/football/book.ts'
import { animation } from '../src/core/football/contact.ts'
import { control, empty, LIMIT, throwing } from '../src/core/football/field.ts'
import { jarLoose } from '../src/core/football/fumble.ts'
import { align } from '../src/core/football/plays.ts'
import { Snap } from '../src/core/football/snap.ts'
import { world } from './worlds.ts'

const dt = 1 / 120

/** A live pass play with the defense sent far away, so only the rule decides. */
function clear(human = true, play = 8) {
  const s = empty()
  s.phase = 'live'
  s.left = LIMIT - 1
  s.calls = [play, 4]
  if (!human) s.seats[0].owner = -1
  align(s)
  for (const [i, p] of s.players.entries()) if (i > 10) Object.assign(p, { x: (i - 16) * 4, y: 95 })
  const snap = new Snap(s, () => 0.5)
  const step = (frames = 1) => {
    for (let n = 0; n < frames; n++) {
      s.left -= dt
      assert.equal(snap.step(dt), null)
      for (let i = 11; i < 22; i++) Object.assign(s.players[i], { x: (i - 16) * 4, y: 95, vx: 0, vy: 0 })
    }
  }
  /** Up and down a lane outside the tight end, clear of the line. */
  const run = (y: number, until: () => boolean) => {
    s.players[0].x = 13
    for (let n = 0; n < 480 && !until(); n++) {
      if (n % 10 === 0) snap.steer(0, 0, y)
      step()
    }
    assert.ok(until())
  }
  return { s, q: s.players[0], snap, step, run }
}

test('the quarterback can throw up to the line, and not from beyond it', () => {
  for (const past of [false, true]) {
    const { s, q, snap, run } = clear()
    // Up to the line with his chest, or past it with all of him.
    run(1, () => q.y > s.spot + (past ? 0.4 : 0))
    assert.equal(q.y > s.spot + 0.4, past)
    snap.pass(0, 1)
    assert.equal(!!s.flight, !past)
  }
})

test('once he has crossed the line, coming back behind it does not give the pass back', () => {
  const { s, q, snap, run } = clear()
  run(1, () => q.y > s.spot + 0.42)
  run(-1, () => q.y < s.spot - 2)
  assert.equal(s.carrier, 0)
  assert.equal(throwing(s, 0), false)
  for (let target = 1; target <= 5; target++) snap.pass(0, target)
  snap.press(0, 'main')
  assert.equal(s.flight, null)
})

test('8-1-2 (1) (c): once all of the ball has been over the line, stepping back behind it does not give the pass back', () => {
  // The ball is about half a yard ahead of him, so some of him is still behind the line.
  const { s, q, snap, run } = clear()
  run(1, () => q.y > s.spot + 0.25)
  assert.ok(q.y < s.spot + 0.4)
  assert.equal(throwing(s, 0), true, 'and until he goes back he may still throw')
  run(-1, () => q.y < s.spot - 1.5)
  assert.equal(throwing(s, 0), false)
  snap.pass(0, 1)
  assert.equal(s.flight, null)
  // With the ball still on the line he may come back and throw.
  const near = clear()
  near.run(1, () => near.q.y > near.s.spot - 0.75)
  near.run(-1, () => near.q.y < near.s.spot - 2)
  near.snap.pass(0, 1)
  assert.ok(near.s.flight)
})
test('a windup that carries him over the line keeps the ball in his hands', () => {
  for (const back of [0.05, 2]) {
    const { s, q, snap, step } = clear()
    const rusher = s.players[14]
    Object.assign(q, { x: 0, y: s.spot - back, vy: 6.5 })
    // Close enough to make him wind up, and pulled away before he lands.
    Object.assign(rusher, { x: 0, y: q.y + 2, vx: 0, vy: -8 })
    snap.steer(0, 0, 1)
    snap.pass(0, 1)
    assert.equal(s.flight, null)
    assert.equal(q.move, 'throw')
    Object.assign(rusher, { x: 0, y: 95, vy: 0 })
    step(30)
    const crossed = back < 1
    assert.equal(!!s.flight, !crossed)
    assert.equal(s.passed, true)
    if (crossed) assert.ok(q.y > s.spot && s.carrier === 0)
  }
})

test('a bot quarterback beyond the line does not throw, even with a receiver calling for the ball', () => {
  for (const past of [false, true]) {
    const { s, q, step } = clear(false)
    if (past) {
      Object.assign(q, { y: s.spot + 0.3, vy: 0 })
      step()
      Object.assign(q, { y: s.spot - 4, vy: 0 })
    }
    s.players[1].ask = 1.3
    for (let n = 0; n < 200 && !s.flight; n++) step()
    assert.equal(!!s.flight, !past)
  }
})

test('no one else can throw, and there is no second pass on a down', () => {
  // A receiver with the ball behind the line, and the same after a catch.
  for (const carrier of [1, 5]) {
    const { s, snap } = clear()
    s.carrier = carrier
    s.players[carrier].y = s.spot - 3
    snap.pass(0, 2)
    snap.pass(1, 2)
    assert.equal(s.flight, null)
  }
  const { s, q, snap, step } = clear()
  snap.pass(0, 1)
  const first = s.flight
  assert.ok(first)
  snap.pass(0, 2)
  assert.equal(s.flight, first)
  // The ball comes back to the quarterback behind the line.
  s.flight = null
  s.carrier = 0
  animation(q, 'idle', 0)
  snap.pass(0, 2)
  step()
  snap.pass(0, 2)
  assert.equal(s.flight, null)
})

test('a handoff, a kept option, a recovered fumble or an interception ends the chance to pass', () => {
  for (const play of [16, 23])
    for (const keep of [false, true]) {
      const { s, snap, step } = clear(true, play)
      s.exchange = true
      s.left = LIMIT
      snap.pass(0, 1)
      assert.equal(s.flight, null, 'not before the ball is given')
      if (keep) snap.press(0, 'main')
      step(140)
      assert.equal(s.exchange, false)
      assert.equal(s.carrier, keep ? 0 : 5)
      s.players[s.carrier].y = s.spot - 4
      snap.pass(0, 1)
      s.carrier = 0
      snap.pass(0, 1)
      assert.equal(s.flight, null)
    }
  const lost = clear()
  animation(lost.q, 'throw', 0.45)
  assert.ok(jarLoose(lost.s, 14, true, () => 0))
  lost.s.fumble!.won = 0
  animation(lost.q, 'idle', 0)
  lost.snap.pass(0, 1)
  assert.equal(lost.s.flight, null)
  const { s, snap } = clear()
  snap.pass(0, 1)
  s.flight = null
  s.picked = true
  s.carrier = 18
  for (const seat of [0, 1, 2, 3]) snap.pass(seat, 1)
  assert.equal(s.flight, null)
})

test('the host refuses a guest quarterback who crossed the line and came back, by any button', async () => {
  const w = await world(1, 'blitz-bay', 4)
  const g = w.h.sim.football!,
    [a] = w.players
  g.ask(0, { do: 'format', seconds: 0 })
  g.ask(0, { do: 'kickoff' })
  const s = g.field,
    { snap } = s
  // The guest's team has the ball.
  s.offense = 1
  s.carrier = 11
  assert.equal(await w.ask(a, { do: 'football', request: { do: 'call', snap, play: 8 } }), '')
  for (const id of [1, 0]) g.ask(id, { do: 'lock', snap })
  w.run(1.94)
  assert.equal(s.phase, 'live')
  const seat = s.seats.findIndex(p => p.owner === 1)
  assert.equal(control(s, seat), 11)
  const q = s.players[11]
  for (let i = 0; i < 11; i++) Object.assign(s.players[i], { x: (i - 5) * 4, y: 95 })
  Object.assign(q, { x: 24, y: s.spot + 0.5, vx: 0, vy: 1 })
  w.run(1 / 60)
  Object.assign(q, { x: 24, y: s.spot - 3, vx: 0, vy: 0 })
  w.run(0.2)
  assert.equal(s.carrier, 11)
  assert.equal(throwing(a.sim.football!.field, 11), false)
  await w.ask(a, { do: 'football', request: { do: 'pass', snap, target: 1 } })
  await w.ask(a, { do: 'football', request: { do: 'action', snap, button: 'main' } })
  w.run(0.1)
  assert.equal(s.flight, null)
  assert.equal(s.carrier, 11)
  w.host.close()
})

test('the computer’s quarterback throws every pass in the book from behind the line', () => {
  let passes = 0
  for (const [o, play] of attack.entries()) {
    if (play.run) continue
    for (let d = 0; d < defense.length; d += 3) {
      let state = 1000 + o * 97 + d * 37
      const g = new Football(
        { drives: 2, huddle: 30 },
        () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296,
      )
      g.ask(0, { do: 'kickoff' })
      const s = g.field
      s.offense = 1
      s.carrier = 11
      s.calls = [d, o]
      g.ask(0, { do: 'lock', snap: s.snap })
      g.step(1.81)
      let thrown = false
      for (let n = 0; s.phase === 'live' && n < 2400; n++) {
        g.step(dt)
        if (!s.flight || thrown) continue
        thrown = true
        passes++
        assert.ok(s.flight.from.y <= s.spot, play.name)
      }
    }
  }
  assert.ok(passes > 60, `${passes} passes`)
})
