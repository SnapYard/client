// Kicking rules: signals, the posts, momentum, the clock and onside kicks.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Football } from '../src/core/football.ts'
import { coach, newSeries } from '../src/core/football/clock.ts'
import { END, LENGTH, qb, returner, SIDE } from '../src/core/football/field.ts'
import { fieldKick, kickOption, kickStart, through, trajectory, tune } from '../src/core/football/kicking.ts'
import type { Package } from '../src/core/football/match.ts'
import { align } from '../src/core/football/plays.ts'
import { accept, board } from '../src/net/football.ts'

const dt = 1 / 60
/** Side 1 has kicked. Side 0 has a person returning, or nobody. */
function kicked(unit: Package, spot: number, land: number, returning = true) {
  const g = new Football({ quarter: 180, drives: 2, huddle: 30 }, () => 0.9)
  g.join(1)
  g.ask(0, { do: 'kickoff' })
  const s = g.field
  newSeries(s, 1, spot)
  s.unit = unit
  s.wind = 0
  s.lane = 0
  align(s)
  for (const id of [0, 1]) assert.equal(g.ask(id, { do: 'lock', snap: s.snap }), '')
  if (!returning) for (const seat of [0, 1]) s.seats[seat].owner = -1
  for (const phase of ['power', 'accuracy'] as const) {
    g.step(0.49)
    assert.equal(g.ask(1, { do: 'kick', snap: s.snap, phase, elapsed: 0.49 }), '')
  }
  const k = s.kick!
  tune(s, k, 0.7, 0)
  k.range = land - k.from
  k.drift = 0
  return g
}

test('a punt is a fair catch only after a signal given while it is in the air', () => {
  for (const signal of [false, true]) {
    const g = kicked('punt', 40, 85),
      s = g.field,
      k = s.kick!
    while (k.stage === 'approach') {
      assert.equal(kickOption(s, 0), '')
      g.ask(0, { do: 'action', snap: s.snap, button: 'main' })
      g.step(dt)
    }
    assert.equal(k.fair, false)
    const { time } = fieldKick(s)
    while (s.phase === 'live' && k.stage === 'air') {
      // Put a coverage man on the returner's toes.
      if (k.elapsed > time - 0.2) {
        const p = s.players[returner(s)]
        Object.assign(s.players[qb(s) + 1], { x: p.x, y: p.y - 1.9, vx: 0, vy: 0 })
      }
      if (signal && k.elapsed > 1 && !k.fair) g.ask(0, { do: 'action', snap: s.snap, button: 'main' })
      g.step(dt)
    }
    assert.equal(s.result === 'Fair catch', signal)
    if (!signal) assert.equal(k.stage, 'return')
  }
})
test('a computer returner signals when the coverage will be on top of him', () => {
  for (const crowded of [false, true]) {
    const g = kicked('punt', 40, 85, false),
      s = g.field,
      k = s.kick!
    while (s.phase === 'live' && k.stage !== 'return') {
      if (k.stage === 'air')
        for (let i = qb(s) + 1; i < qb(s) + 11; i++)
          Object.assign(s.players[i], { x: i - 12, y: crowded && i === qb(s) + 1 ? 82 : 45, vx: 0, vy: 0 })
      g.step(dt)
    }
    assert.equal(s.result === 'Fair catch', crowded)
    assert.equal(k.fair, crowded)
    assert.ok(k.caught < LENGTH)
  }
})
test('a kick that touches a post or the bar and goes through is good', () => {
  const g = kicked('field goal', 72, 120),
    k = g.field.kick!
  tune(g.field, k, 0.8, 0)
  const travel = LENGTH + END - k.from
  const across = (yards: number) => {
    k.drift = (yards * k.range) / travel
    return through(k)
  }
  assert.equal(across(0), 'Good')
  // The middle of the post is 3.08 yards out. Inside of that the ball is turned in, outside it is turned away.
  assert.equal(across(2.95), 'Good')
  assert.equal(across(-2.95), 'Good')
  assert.equal(across(3.2), 'Off the post')
  assert.equal(across(3.5), 'Wide right')
  // On top of the crossbar and over, or into the front of it.
  const height = (h: number) => {
    k.drift = 0
    let low = travel + 0.01,
      high = travel * 1.6
    for (let n = 0; n < 60; n++) {
      k.range = (low + high) / 2
      if (trajectory(k, (k.hang * travel) / k.range).h < h) low = k.range
      else high = k.range
    }
    return through(k)
  }
  assert.equal(height(3.3), 'Good')
  assert.equal(height(3.0), 'Off the post')
  assert.equal(height(2.5), 'Short')
})
/** Run the ball carrier along for a while with nobody near him, or bring him down where he is. */
function carry(g: Football, vy: number, until: (y: number) => boolean) {
  const s = g.field
  for (let n = 0; n < 200 && s.phase === 'live' && !until(s.players[s.carrier].y); n++) {
    for (let i = qb(s); i < qb(s) + 11; i++) Object.assign(s.players[i], { y: 30, vx: 0, vy: 0 })
    const p = s.players[s.carrier]
    Object.assign(p, { x: 0, vx: 0, vy })
    g.step(dt)
  }
}
function bringDown(g: Football) {
  const s = g.field,
    y = s.players[s.carrier].y
  for (let n = 0; n < 90 && s.phase === 'live'; n++) {
    Object.assign(s.players[s.carrier], { x: 0, y, vx: 0, vy: 0 })
    Object.assign(s.players[qb(s) + 1], { x: 0, y: y - 1.3, vx: 0, vy: 3, move: 'dive', action: 0.2 })
    g.step(dt)
  }
  assert.equal(s.phase, 'dead')
}
/** Side 0 catches this kick while running back toward its own goal line at a yard rate of vy. */
function caught(unit: Package, spot: number, land: number, vy: number) {
  const g = kicked(unit, spot, land),
    k = g.field.kick!
  while (k.stage !== 'return') {
    if (k.stage === 'air' && k.elapsed > fieldKick(g.field).time - 0.05) g.field.players[returner(g.field)].vy = vy
    g.step(dt)
  }
  return g
}
test('momentum that takes a returner into his own end zone is not a safety, and going back on his own is', () => {
  for (const [unit, spot] of [
    ['punt', 58],
    ['kickoff', 35],
  ] as const) {
    const g = caught(unit, spot, 97.5, 9),
      s = g.field,
      at = s.kick!.caught
    assert.ok(at > 95 && at < LENGTH)
    carry(g, 8, y => y > 100.8)
    bringDown(g)
    assert.equal(s.result, unit === 'punt' ? 'Punt return' : 'Kick return')
    assert.deepEqual(s.points, [0, 0])
    assert.equal(s.next, Math.floor(LENGTH - at))
    // He stopped in the field of play first.
    const own = caught(unit, spot, 97.5, 0)
    carry(own, -2, y => y < 97)
    carry(own, 8, y => y > 101.5)
    bringDown(own)
    assert.equal(own.field.result, 'Safety')
    assert.deepEqual(own.field.points, [0, 2])
  }
})
test('a returner who fumbles in his own end zone and falls on it there has not given up a safety', () => {
  // A punt that comes down behind the line is left alone, so this one is carried in by his momentum.
  for (const unit of ['kickoff', 'punt'] as const) {
    const g = unit === 'kickoff' ? caught(unit, 35, 104, 0) : caught(unit, 58, 97.5, 9),
      s = g.field
    const fumble = (y: number) => {
      const by = s.carrier
      for (const [i, p] of s.players.entries())
        Object.assign(p, { x: -22 + 2 * (i % 11), y: 40 + Math.floor(i / 11) * 4, vx: 0, vy: 0 })
      Object.assign(s.players[by], { x: 0, y, move: 'idle', action: 0, cool: 0 })
      s.moment = { kind: 'Fumble', star: qb(s) + 1, other: by, at: 5 }
      s.fumble = {
        by,
        hit: qb(s) + 1,
        stripSack: false,
        spot: y,
        won: -1,
        age: 0.7,
        x: 0,
        y,
        h: 0.3,
        vx: 0,
        vy: 0,
        vz: 0,
      }
      g.step(dt)
      assert.equal(s.fumble!.won, by)
    }
    if (unit === 'punt') carry(g, 8, y => y > 100.8)
    assert.ok(s.players[s.carrier].y > LENGTH)
    fumble(unit === 'punt' ? 101.5 : 103)
    bringDown(g)
    assert.equal(s.result, unit === 'punt' ? 'Punt return' : 'Touchback')
    assert.deepEqual(s.points, [0, 0])
    assert.equal(s.next, unit === 'punt' ? Math.floor(LENGTH - s.kick!.caught) : 35)
  }
})
test('a kickoff caught in the end zone starts the clock only when it comes out', () => {
  const g = kicked('kickoff', 35, 104),
    s = g.field,
    k = s.kick!
  while (k.stage !== 'return') g.step(dt)
  assert.ok(k.caught >= LENGTH)
  const p = s.players[s.carrier]
  for (let n = 0; n < 30; n++) {
    Object.assign(p, { y: 103, vy: 0 })
    g.step(dt)
  }
  assert.equal(s.phase, 'live')
  assert.equal(s.clock.time, 180)
  for (let n = 0; n < 20; n++) {
    Object.assign(p, { y: 97 })
    g.step(dt)
  }
  assert.ok(s.clock.time < 180)
  // In the field of play the catch itself starts it.
  const short = kicked('kickoff', 35, 96)
  while (short.field.kick!.stage !== 'return') short.step(dt)
  short.step(dt)
  assert.ok(short.field.clock.time < 180)
})
test('a person may call an onside kick at any time, and after a safety. The computer only does when chasing late', () => {
  const g = new Football({ quarter: 180, drives: 2, huddle: 30 }, () => 0.5)
  g.join(1)
  g.ask(0, { do: 'kickoff' })
  const s = g.field
  for (const [points, period, spot] of [
    [[0, 0], 1, 35],
    [[0, 9], 2, 35],
    [[3, 14], 4, 35],
    [[2, 0], 3, 20],
  ] as const) {
    Object.assign(s, { points: [...points], spot, unit: 'kickoff', offense: 1 })
    Object.assign(s.clock, { period, time: 100 })
    assert.equal(g.ask(1, { do: 'team', unit: 'onside', snap: s.snap }), '')
    assert.equal(s.unit, 'onside')
    assert.equal(g.ask(1, { do: 'team', unit: 'kickoff', snap: s.snap }), '')
  }
  for (const seat of s.seats) if (seat !== s.seats[0]) seat.owner = -1
  const calls = (points: number[], period: number, spot: number) => {
    Object.assign(s, { points, spot, unit: 'kickoff', offense: 1 })
    Object.assign(s.clock, { period, time: 40 })
    coach(s, () => 0.5)
    return s.unit
  }
  assert.equal(calls([7, 0], 4, 35), 'onside')
  assert.equal(calls([7, 0], 2, 35), 'kickoff')
  assert.equal(calls([0, 7], 4, 35), 'kickoff')
  assert.equal(calls([7, 7], 4, 35), 'kickoff')
  assert.equal(calls([7, 0], 4, 20), 'kickoff')
})
test('both sides of an onside kick line up as the rule asks, and the ball never runs past the setup zone', () => {
  for (const spot of [35, 20]) {
    const g = kicked('onside', spot, spot + 12),
      s = g.field
    const kickers = Array.from({ length: 10 }, (_, n) => kickStart(s, n + 1, true))
    for (const side of [-1, 1]) {
      const five = kickers.filter(p => p.x * side > 0)
      assert.equal(five.length, 5)
      assert.ok(five.filter(p => Math.abs(p.x) > 14.67 && Math.abs(p.x) < SIDE).length >= 2)
      assert.ok(five.filter(p => Math.abs(p.x) > 3.08 && Math.abs(p.x) < 12.67).length >= 2)
    }
    assert.ok(kickers.every(p => p.y < spot && p.y > spot - 0.6))
    const hands = Array.from({ length: 11 }, (_, n) => kickStart(s, n, false).y - spot)
    const zone = hands.filter(y => y > 10 && y <= 25).length
    assert.ok(zone >= 8 && zone <= 9, String(zone))
    assert.ok(hands.every(y => y > 10))
    // The hardest onside kick there is stays in front of the end of the zone.
    tune(s, s.kick!, 1, 0)
    assert.ok(s.kick!.range < 25)
    const guest = new Football({ quarter: 180, drives: 2, huddle: 30 })
    assert.ok(accept(guest, 0, board(g, 0)))
    assert.equal(guest.field.unit, 'onside')
  }
})
