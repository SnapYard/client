import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Football } from '../src/core/football.ts'
import {
  actionFor,
  at,
  ball,
  control,
  distance,
  empty,
  LIMIT,
  receiverPace,
  skillFor,
  type Flight,
} from '../src/core/football/field.ts'
import { animation, contest } from '../src/core/football/contact.ts'
import { align } from '../src/core/football/plays.ts'
import { catchCue } from '../src/core/football/receiver.ts'
import { Snap } from '../src/core/football/snap.ts'
import { board, accept } from '../src/net/football.ts'

const dt = 1 / 120
function practice(cpu = false, receiver = 1, call = 0, solo = false) {
  const s = empty()
  if (!solo) s.seats[1].owner = 1
  s.seats[1].attack = receiver
  if (cpu) s.seats[0].attack = 2
  s.phase = 'live'
  s.left = LIMIT
  s.calls = [call, 0]
  align(s)
  // Put the secondary on the sideline to isolate the pass from the coverage.
  for (const [i, p] of s.players.slice(11).entries()) {
    Object.assign(p, at((i - 5) * 3, 3))
    animation(p, 'down', 12)
  }
  const play = new Snap(s, () => 0.45)
  const step = () => {
    s.left -= dt
    return play.step(dt)
  }
  return { s, play, w: s.players[receiver], step }
}

test('a quick open pass needs no catch input even when the back clears the line or two routes cross', () => {
  // Quick slants to the back, Snag to either crossing receiver, and Levels.
  for (const [call, target, frame] of [
    [0, 5, 36],
    [3, 2, 15],
    [3, 2, 26],
    [3, 3, 36],
    [6, 5, 60],
  ]) {
    for (const solo of [true, false]) {
      const { s, play, step } = practice(false, target, call, solo)
      for (let n = 0; n < frame; n++) step()
      play.pass(0, target)
      const f = s.flight!
      assert.ok(distance(f.from, f.to) <= 16)
      assert.equal(control(s, solo ? 0 : 1), target)
      for (let n = 0; n < 120 && s.flight; n++) {
        assert.equal(catchCue(s, target), '')
        assert.equal(step(), null)
      }
      assert.equal(s.catch?.who, target)
      assert.equal(s.carrier, target)
    }
  }
})

test('a back steering upfield behind his line can keep running through a quick catch', () => {
  const { s, play, step } = practice(false, 5, 5)
  for (let n = 0; n < 24; n++) {
    play.steer(1, 0, 1)
    step()
  }
  play.pass(0, 5)
  assert.ok(s.flight && s.flight.duration < 0.6)
  for (let n = 0; n < 80 && s.flight; n++) {
    play.steer(1, 0, 1)
    assert.equal(catchCue(s, 5), '')
    assert.equal(step(), null)
  }
  assert.equal(s.catch?.who, 5)
})

test('host and guest agree on the finish of an open or covered short pass', () => {
  for (const covered of [false, true]) {
    const { s, play, w, step } = practice(false, 5)
    for (let n = 0; n < 36; n++) step()
    if (covered) Object.assign(s.players[18], { x: w.x + 1.5, y: w.y, move: 'idle' })
    play.pass(0, 5)
    assert.ok(s.flight && distance(s.flight.from, s.flight.to) <= 16)
    const spec = { drives: 2, huddle: 30 }
    const host = new Football(spec),
      guest = new Football(spec)
    host.field = s
    assert.ok(accept(guest, 1, board(host, 1)))
    for (const age of [0, 0.5, 1]) {
      const h = (f: Flight) => ball({ ...f, age: age * f.duration }).h
      assert.ok(Math.abs(h(guest.field.flight!) - h(s.flight)) < 0.02)
    }
    assert.equal(catchCue(s, 5), covered ? 'Jump' : '')
    assert.equal(catchCue(guest.field, 5), catchCue(s, 5))
  }
})

test('running deep on a called slant leads the receiver in stride, even if the stick is released or Burst expires', () => {
  for (const steer of [true, false])
    for (const burst of ['none', 'during', 'late']) {
      const { s, play, w, step } = practice()
      for (let frame = 0; frame < 288; frame++) {
        if (frame % 10 === 0) play.steer(1, 0, 1)
        if (frame === 267 && burst === 'during') play.press(1, 'burst')
        assert.equal(step(), null)
      }
      play.press(1, 'main')
      assert.ok(w.ask > 0)
      play.pass(0, 1)
      const f = s.flight!
      assert.equal(control(s, 1), 1)
      assert.equal(actionFor(s, 1), 'Jump')
      assert.equal(skillFor(s, 1), 'Dive')
      assert.equal(w.cool, 0)
      assert.ok(distance(f.from, f.to) > 42)
      const y = w.y + receiverPace(1) * (f.duration + 0.3 * w.boost)
      assert.ok(f.to.y > y && f.to.y < y + 1.2)
      if (!steer) play.steer(1, 0, 0)
      for (let frame = 0; frame < 400 && s.flight; frame++) {
        if (steer && frame % 10 === 0) play.steer(1, 0, 1)
        if (burst === 'late' && frame === 30) play.press(1, 'burst')
        assert.equal(catchCue(s, 1), '')
        assert.equal(step(), null)
      }
      assert.equal(s.catch?.who, 1)
      assert.ok(w.vy > 6)
    }
})

test('releasing movement in the last stride before a throw keeps the lead, even if the receiver called a different route', () => {
  for (const delay of [0, 10, 21]) {
    const { s, play, step, w } = practice()
    for (let frame = 0; frame < 250; frame++) {
      if (frame % 10 === 0) play.steer(1, 0, 1)
      step()
    }
    play.press(1, 'main')
    play.steer(1, 0, 0)
    for (let i = 0; i < delay; i++) step()
    play.pass(0, 1)
    const f = s.flight!
    assert.ok(f.to.y > w.y + receiverPace(1) * f.duration)
    assert.equal(f.to.x, w.x)
    for (let i = 0; i < 350 && s.flight; i++) step()
    assert.equal(s.catch?.who, 1)
  }
})
test('a slot receiver releasing the stick on a short route finishes the stride without needing a call', () => {
  const { s, play, w, step } = practice(false, 2)
  for (let frame = 0; frame < 120; frame++) {
    if (frame % 5 === 0 || frame >= 96) play.steer(1, 0, frame >= 96 ? 0 : 1)
    step()
  }
  assert.ok(w.vy > 7)
  play.pass(0, 2)
  const f = s.flight!
  assert.ok(f.to.y > w.y + w.vy * f.duration)
  for (let i = 0; i < 160 && s.flight; i++) step()
  assert.equal(s.catch?.who, 2)
})

test('a short throw to a back directly behind the quarterback stays on the near side of his pads', () => {
  for (const call of [10, 15]) {
    const { s, play, w, step } = practice(false, 5, call)
    for (let i = 0; i < 224; i++) {
      if (i % 6 === 0) play.steer(1, 0, 1)
      step()
    }
    play.pass(0, 5)
    const f = s.flight!
    assert.ok(f.to.y > w.y && f.to.y > f.from.y)
    for (let i = 0; i < 48 && s.flight; i++) {
      play.steer(1, 0, 1)
      assert.equal(catchCue(s, 5), '')
      step()
    }
    assert.equal(s.catch?.who, 5)
  }
})
test('the same hot read leaves time for a close rusher to sack the bot, but a late dive misses', () => {
  for (const gap of [2.7, 5.8]) {
    const { s, play, step } = practice(true)
    s.left = LIMIT - 0.75
    // Quick slants, with only the primary up. Already looking at the receiver
    // does not let the QB skip planting when he spots the free linebacker.
    for (const p of s.players.slice(2, 6)) animation(p, 'down', 8)
    const q = s.players[0],
      rusher = s.players[16]
    Object.assign(rusher, { x: q.x + gap, y: q.y, vx: -8, vy: 0 })
    animation(rusher, 'dive', 0.3)
    for (let tick = 0; tick < 12; tick++) assert.equal(step(), null)
    assert.equal(play.target, 0)
    assert.notEqual(q.move, 'throw')
    if (gap < 3) {
      assert.equal(s.hold?.kind, 'sack')
      let result = null
      for (let tick = 0; tick < 90 && !result; tick++) result = step()
      assert.equal(result, 'Sack')
      assert.equal(play.target, 0)
    } else {
      for (let tick = 0; tick < 18 && !s.flight; tick++) assert.equal(step(), null)
      assert.equal(s.flight?.target, 1)
    }
  }
})

test('a receiver going down during the bot quarterback’s progression gets replaced on the next read', () => {
  const { s, step } = practice(true)
  s.left = LIMIT - 2.7
  for (const i of [1, 3, 4, 5]) animation(s.players[i], 'down', 8)
  for (let tick = 0; tick < 7; tick++) assert.equal(step(), null)
  assert.equal(s.passed, false)
  animation(s.players[2], 'down', 8)
  animation(s.players[3], 'idle', 0)
  for (let tick = 0; tick < 84 && !s.flight; tick++) assert.equal(step(), null)
  assert.equal(s.flight?.target, 3)
})

test('a human quarterback can still throw immediately from a clean pocket', () => {
  const { s, play } = practice()
  play.pass(0, 1)
  assert.equal(s.flight?.target, 1)
})

test('a bot quarterback honors a call on an improvised route and the receiver can steer away from the pass', () => {
  for (const turn of [false, true]) {
    const { s, play, step, w } = practice(true)
    for (const p of s.players.slice(2, 6)) animation(p, 'down', 8)
    for (let i = 0; i < 120 && !s.flight; i++) {
      if (i % 10 === 0) play.steer(1, 0, 1)
      if (i === 48) play.press(1, 'main')
      step()
    }
    const f = s.flight!
    assert.equal(f.target, 1)
    assert.ok(f.to.y > w.y + f.duration * 9)
    for (let i = 0; i < 360 && s.flight; i++) {
      if (i % 10 === 0) play.steer(1, turn ? 1 : 0, 0)
      if (step()) break
    }
    assert.equal(s.catch?.who, turn ? undefined : 1)
    if (turn) assert.ok(w.x > f.to.x + 2)
  }
})

function target(space: number) {
  const state = practice()
  const { s, play, w } = state
  Object.assign(w, { x: 0, y: 41, vx: 0, vy: receiverPace(1) })
  const flight: Flight = {
    from: at(0, 19),
    to: at(0, w.y + space),
    target: 1,
    loft: 4.1,
    duration: 1.4,
    age: 0.84,
  }
  s.flight = flight
  s.passed = true
  play.steer(1, 0, 1)
  return state
}
function finish(state: ReturnType<typeof practice>) {
  for (let n = 0; n < 120 && state.s.flight; n++) {
    if (n % 10 === 0) state.play.steer(1, 0, 1)
    const outcome = state.step()
    if (outcome) return outcome
  }
  return null
}
test('the same open throw is caught in stride by a human or a bot, without pressing Jump', () => {
  for (const human of [true, false]) {
    const { s, step } = target(5.6)
    if (!human) {
      s.seats[0].attack = 2
      s.seats[1].owner = -1
    }
    for (let n = 0; n < 120 && s.flight; n++) assert.equal(step(), null)
    assert.equal(s.catch?.who, 1)
  }
})
test('the green cue recommends a dive only for the stretched ball. Diving gets it, at the cost of the run', () => {
  for (const action of [false, true]) {
    const state = target(7.9)
    const { s, play, w } = state
    assert.equal(catchCue(s, 1), 'Dive')
    if (action) {
      play.press(1, 'skill')
      assert.equal(w.move, 'setDive')
    }
    assert.equal(finish(state), action ? null : 'Incomplete')
    assert.equal(s.catch?.who, action ? 1 : undefined)
    if (action) assert.equal(s.moment?.kind, 'Diving catch')
  }
  const short = target(5.6)
  assert.equal(catchCue(short.s, 1), '')
  assert.equal(finish(short), null)
  assert.equal(short.s.catch?.who, 1)
})

test('with a defender at the ball an early jump survives a guest update and takes the ball at its highest', () => {
  for (const jump of [true, false]) {
    const state = target(5.8)
    const { s, play } = state
    Object.assign(s.players[18], { x: 1.6, y: s.flight!.to.y + 0.9, move: 'idle', action: 0, cool: 0, vx: 0, vy: 0 })
    assert.equal(catchCue(s, 1), 'Jump')
    if (jump) {
      play.press(1, 'main')
      const spec = { drives: 2, huddle: 30 }
      const host = new Football(spec),
        guest = new Football(spec)
      host.field = s
      assert.ok(accept(guest, 1, board(host, 1)))
      assert.equal(guest.field.players[1].move, 'setJump')
      assert.equal(guest.field.flight?.target, 1)
    }
    assert.equal(finish(state), null)
    assert.equal(s.catch?.who, 1)
    assert.equal(s.moment?.kind, jump ? 'High point' : undefined)
  }
})

test('a tip cancels the previous jump or dive, including when it drops back to the same receiver', () => {
  const { s, w, step, play } = target(7.9)
  play.press(1, 'skill')
  assert.equal(w.move, 'setDive')
  s.flight!.tip = { by: 18, height: 2.7 }
  step()
  assert.equal(w.move, 'idle')
  assert.equal(w.cool, 0)
  assert.equal(catchCue(s, 1), '')
})
test('a trailing defender must be able to close before the tuck to force a drop', () => {
  const { s, w } = target(0.15)
  s.flight!.age = s.flight!.duration
  const b = ball(s.flight!),
    d = s.players[18]
  Object.assign(d, { x: w.x, y: w.y - 2.55, vy: 8.8, move: 'idle' })
  assert.equal(contest(s, b).help, 0)
  d.y = w.y - 1.65
  assert.equal(contest(s, b).help, 1)
  d.y = w.y - 2.55
  w.vy = 3.8
  assert.equal(contest(s, b).help, 1)
})

test('the arc, the speed and the lead of a pass: short, deep by the route, and where the receiver runs', () => {
  for (const [call, target, frames, upfield, to, duration, loft] of [
    [0, 5, 36, false, at(5.494081912730456, 22.131729864912195), 0.342525418794285, 1.073558768252387],
    [8, 1, 200, false, at(-18, 56.527707353742635), 1.9102874612127845, 6.730974090154605],
    [0, 1, 90, true, at(-18, 41.701166983389456), 1.1359194245831532, 2.641075626149633],
    [0, 1, 288, true, at(-18, 67.40934048813423), 2.209045453030174, 7.9163850318220375],
  ] as const) {
    const { s, play, step } = practice(false, target, call)
    for (let n = 0; n < frames; n++) {
      if (upfield && n % 10 === 0) play.steer(1, 0, 1)
      step()
    }
    play.pass(0, target)
    const f = s.flight!
    const same = (a: number, b: number) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`)
    same(f.to.x, to.x)
    same(f.to.y, to.y)
    same(f.duration, duration)
    same(f.loft, loft)
    same(ball({ ...f, age: f.duration }).h, 1.27)
  }
})
