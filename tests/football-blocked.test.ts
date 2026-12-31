// A blocked kick is a live ball: who may pick it up, how far he may take it, and where the next play starts.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Football } from '../src/core/football.ts'
import { blockedKick } from '../src/core/football/blocked.ts'
import { newSeries, nextTimed } from '../src/core/football/clock.ts'
import { nextDown, whistle } from '../src/core/football/drives.ts'
import { qb, team, type Finish } from '../src/core/football/field.ts'
import type { Package } from '../src/core/football/match.ts'
import { align } from '../src/core/football/plays.ts'
import { timedScore } from '../src/core/football/score.ts'
import { accept, board } from '../src/net/football.ts'

const dt = 1 / 60,
  spec = { quarter: 180, drives: 2, huddle: 30 } as const
/** Side 1 kicks and side 0 blocks it. A steady roll of a half always lets the rusher through. */
function block(unit: Package, spot: number, down = 4) {
  const g = new Football(spec, () => 0.5)
  g.join(1)
  g.ask(0, { do: 'kickoff' })
  const s = g.field
  newSeries(s, 1, spot)
  Object.assign(s, { unit, down, wind: 0, lane: unit === 'punt' ? 2 : 0 })
  align(s)
  for (const id of [0, 1]) assert.equal(g.ask(id, { do: 'lock', snap: s.snap }), '')
  for (const phase of ['power', 'accuracy'] as const) {
    g.step(0.49)
    assert.equal(g.ask(1, { do: 'kick', snap: s.snap, phase, elapsed: 0.49 }), '')
  }
  while (s.phase === 'live' && !s.fumble && s.kick!.elapsed < 1) {
    if (s.kick!.jump < 0 && s.kick!.elapsed >= -0.1) g.ask(0, { do: 'action', snap: s.snap, button: 'main' })
    g.step(dt)
  }
  assert.ok(blockedKick(s))
  assert.equal(s.phase, 'live')
  return g
}
/** Drop the ball in front of one man, with everybody else a long way off. */
function pickUp(g: Football, who: number, y: number) {
  const s = g.field
  for (const [i, p] of s.players.entries())
    Object.assign(p, {
      x: -24 + 2.2 * (i % 11),
      y: y > 50 ? 5 + 3 * team(i) : 90 + 3 * team(i),
      vx: 0,
      vy: 0,
      move: 'idle',
      link: -1,
      action: 0,
    })
  Object.assign(s.players[who], { x: 3, y })
  Object.assign(s.fumble!, { x: 3, y, h: 0.3, vx: 0, vy: 0, vz: 0, age: 0.7 })
  g.step(dt)
}

test('a blocked kick stays live, and a guest follows every frame of it', () => {
  for (const [unit, spot] of [
    ['punt', 30],
    ['field goal', 72],
    ['point', 85],
  ] as const) {
    const g = block(unit, spot),
      s = g.field
    const blocker = s.kick!.jump
    let frames = 0
    while (s.phase === 'live') {
      for (const id of [0, 1]) {
        const guest = new Football(spec)
        assert.ok(accept(guest, id, board(g, id)))
        assert.ok(blockedKick(guest.field))
      }
      g.step(dt)
      frames++
    }
    assert.ok(frames > 30)
    assert.ok(accept(new Football(spec), 1, board(g, 1)))
    // It is a block on the sheet, and nobody has lost a fumble.
    const mine = g.stats[0].players,
      all = g.stats.flatMap(c => c.players)
    assert.equal(team(blocker), 0)
    assert.equal(
      mine.reduce((n, p) => n + p.blocks, 0),
      1,
    )
    assert.equal(
      all.reduce((n, p) => n + p.forced + p.lost + p.recoveries, 0),
      0,
    )
    assert.equal(g.stats[1].team.turnovers, 0)
  }
})

test('the defense may pick it up and score', () => {
  const g = block('punt', 30),
    s = g.field
  pickUp(g, 3, 14)
  assert.equal(s.carrier, 3)
  assert.equal(s.picked, true)
  for (let n = 0; n < 600 && s.phase === 'live'; n++) g.step(dt)
  assert.equal(s.result, 'Return TD')
  assert.deepEqual(s.points, [6, 0])
  assert.equal(s.gain, 14)
  assert.ok(accept(new Football(spec), 1, board(g, 1)))
  g.step(20)
  assert.deepEqual([s.offense, s.unit], [0, 'point'])
})

test('4-3-2 (h), 11-3-1: no time runs on a try, not even while a blocked kick is run back', () => {
  const g = block('point', 85),
    s = g.field
  Object.assign(s.clock, { period: 4, time: 4, warned: true })
  assert.equal(s.clock.running, false)
  pickUp(g, 3, 88)
  assert.ok(s.picked)
  for (let n = 0; n < 900 && s.phase === 'live'; n++) {
    g.step(dt)
    assert.equal(s.clock.running, false)
  }
  assert.equal(s.clock.time, 4)
  assert.deepEqual([s.phase, s.clock.period], ['dead', 4])
})
test('the kickers may run with it from behind the line, and may only fall on it beyond', () => {
  const g = block('punt', 30),
    s = g.field
  pickUp(g, qb(s) + 4, 24)
  assert.equal(s.phase, 'live')
  assert.equal(s.picked, false)
  for (let n = 0; n < 30; n++) g.step(dt)
  assert.ok(s.players[s.carrier].y > 26)
  const beyond = block('punt', 30)
  pickUp(beyond, qb(beyond.field) + 4, 37)
  assert.equal(beyond.field.phase, 'dead')
  assert.equal(beyond.field.result, 'Blocked kick')
  assert.equal(beyond.field.next, 63)
  beyond.step(20)
  assert.deepEqual([beyond.field.offense, beyond.field.down, beyond.field.spot], [0, 1, 63])
})

test('a blocked kick is no fumble: any kicker may carry it on, on fourth down and after the two-minute warning', () => {
  for (const [unit, spot] of [
    ['punt', 30],
    ['field goal', 72],
    ['point', 85],
  ] as const) {
    const g = block(unit, spot),
      s = g.field
    s.clock.warned = true
    pickUp(g, qb(s) + 4, spot - 6)
    assert.equal(s.phase, 'live')
    assert.equal(s.carrier, qb(s) + 4)
    for (let n = 0; n < 20; n++) g.step(dt)
    assert.ok(s.players[s.carrier].y > spot - 5)
  }
})

test('every end of a blocked kick is spotted and scored by the rule', () => {
  // unit, down, line of scrimmage, who has it (or -2 for out of bounds), where it ends, the raw ruling,
  // then the result, the points, and the next offense, down and spot.
  const rows: [
    Package,
    number,
    number,
    'defense' | 'kickers' | 'nobody',
    number,
    Finish,
    string,
    number[],
    number[],
  ][] = [
    ['punt', 4, 30, 'defense', 21, 'Tackle', 'Blocked kick', [0, 0], [0, 1, 79]],
    ['punt', 4, 30, 'kickers', 24, 'Tackle', 'Turnover on downs', [0, 0], [0, 1, 76]],
    ['punt', 3, 30, 'kickers', 24, 'Tackle', 'Blocked kick', [0, 0], [1, 4, 24]],
    ['punt', 4, 30, 'kickers', 42, 'Tackle', 'First down', [0, 0], [1, 1, 42]],
    ['punt', 4, 30, 'nobody', 18, 'Out of bounds', 'Blocked kick', [0, 0], [0, 1, 82]],
    ['punt', 4, 9, 'nobody', -4, 'Safety', 'Safety', [2, 0], []],
    ['punt', 4, 9, 'kickers', -3, 'Safety', 'Safety', [2, 0], []],
    ['punt', 4, 9, 'defense', -3, 'Pick six', 'Return TD', [6, 0], []],
    ['field goal', 4, 72, 'defense', 60, 'Tackle', 'Blocked kick', [0, 0], [0, 1, 40]],
    ['field goal', 3, 72, 'kickers', 64, 'Tackle', 'Blocked kick', [0, 0], [1, 4, 64]],
    // It crossed the line and the receivers never touched it there: back to the spot of the kick.
    ['field goal', 4, 72, 'nobody', 80, 'Out of bounds', 'Blocked kick', [0, 0], [0, 1, 35]],
    ['field goal', 4, 72, 'kickers', 100, 'Touchdown', 'Touchdown', [0, 6], []],
    ['point', 1, 85, 'defense', 0, 'Pick six', 'Defensive two', [2, 0], []],
    ['point', 1, 85, 'kickers', 100, 'Touchdown', 'Two points', [0, 2], []],
    ['point', 1, 85, 'kickers', 80, 'Tackle', 'Try failed', [0, 0], []],
    ['point', 1, 85, 'defense', 103, 'Safety', 'Safety', [0, 1], []],
  ]
  for (const [unit, down, spot, who, y, raw, result, points, next] of rows) {
    const s = block(unit, spot, down).field
    const man = who === 'defense' ? 3 : qb(s) + (who === 'kickers' ? 4 : 0)
    Object.assign(s, { carrier: man, picked: who === 'defense', hold: null, points: [0, 0] })
    Object.assign(s.fumble!, { won: who === 'nobody' ? -2 : man, y })
    s.players[man].y = y
    timedScore(s, raw)
    const name = [unit, who, y].join(' ')
    assert.equal(s.result, result, name)
    assert.deepEqual(s.points, points, name)
    if (!next.length) continue
    nextTimed(s)
    assert.deepEqual([s.offense, s.down, s.spot], next, name)
  }
})
test('after a blocked kick the ball is put down across the field from where it was dead', () => {
  // Side 0 takes a blocked field goal out toward one sideline: the nearer inbounds line, in the new offense's own frame.
  const g = block('field goal', 72),
    s = g.field
  pickUp(g, 5, 60)
  Object.assign(s.players[5], { x: 12, y: 50, vx: 0, vy: 0 })
  whistle(s, spec, 'Tackle')
  nextDown(s, spec)
  assert.equal(s.offense, 0)
  assert.equal(s.hash, -3.08)
  // One that crosses the line and rolls dead comes out from where it was kicked, like a miss.
  const dead = block('field goal', 72)
  Object.assign(dead.field, { hash: 2 })
  Object.assign(dead.field.fumble!, { x: 15, y: 80, won: -2 })
  whistle(dead.field, spec, 'Out of bounds')
  nextDown(dead.field, spec)
  assert.equal(dead.field.hash, -2)
})
