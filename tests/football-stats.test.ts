import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Football } from '../src/core/football.ts'
import { empty, base, qb, type Field } from '../src/core/football/field.ts'
import { clock, kickState } from '../src/core/football/match.ts'
import { boxScore, scoreLimit, KICKER, jersey, PUNTER, tally, starPlayer } from '../src/core/football/stats.ts'
import { board, accept } from '../src/net/football.ts'
import { readSheet, statSheet } from '../src/net/football-stats.ts'
import { whistle } from '../src/core/football/drives.ts'

const spec = { quarter: 180, drives: 2, huddle: 30 } as const
const end = (s: Field) =>
  Object.assign(s, { clock: clock(180), phase: 'live' as const, spot: 84, line: 90, down: 3, left: 12 })
test('a tipped score credits the passer, intended target, final receiver and blocker once', () => {
  const stats = boxScore(),
    s = end(empty())
  s.clock.period = 3
  s.carrier = 4
  s.catch = { who: 4, time: 2.7, hands: 1, sideline: false, yard: 94.5, opponent: 19 }
  s.tipper = 19
  whistle(s, spec, 'Touchdown')
  tally(stats, s, 'Touchdown', 2, [7])
  const [a, d] = stats
  assert.deepEqual([a.team.pass, a.team.rush, a.team.downs, a.team.third, a.team.converted], [16, 0, 1, 1, 1])
  const q = a.players[0],
    w = a.players[4]
  assert.deepEqual([q.attempts, q.complete, q.passing, q.scores], [1, 1, 16, 1])
  assert.deepEqual([w.catches, w.receiving, w.after, w.td], [1, 16, 6, 1])
  assert.deepEqual([a.players[2].targets, a.players[7].pancakes, d.players[19].tips], [1, 1, 1])
  assert.deepEqual(a.points, [0, 0, 6, 0, 0])
  assert.equal(starPlayer(stats, 0)?.jersey, 4)
  assert.deepEqual(readSheet(statSheet(stats)), stats)
})
test('a pick six is a defensive touchdown, a return is never a second interception', () => {
  const stats = boxScore(),
    s = end(empty())
  s.clock.period = 2
  s.offense = 1
  s.picked = true
  s.carrier = 8
  s.players[8].y = 0.73
  s.catch = { who: 8, time: 1.25, hands: 0, opponent: 13, sideline: false, yard: 92.98 }
  whistle(s, spec, 'Pick six')
  tally(stats, s, 'Pick six', 2, [])
  const defender = stats[0].players[19]
  assert.deepEqual([stats[1].players[0].picks, defender.interceptions, defender.td, defender.returning], [1, 1, 1, 93])
  s.unit = 'kickoff'
  s.catch = null
  s.kick = { ...kickState(), stage: 'return', caught: 88 }
  s.carrier = 10
  whistle(s, spec, 'Pick six')
  tally(stats, s, 'Pick six', 0, [])
  const returner = stats[0].players[21]
  assert.deepEqual([returner.interceptions, returner.returns, returner.returning, returner.td], [0, 1, 88, 1])
  assert.equal(stats[0].points[1], 12)
})
test('fourth-down sacks, tackles and assists survive the turnover ruling', () => {
  const stats = boxScore(),
    s = end(empty())
  s.offense = 1
  s.carrier = qb(s)
  s.down = 4
  s.hold = {
    kind: 'sack',
    lead: base(0) + 1,
    second: 5,
    third: 7,
    mark: 77,
    age: 0.47,
    span: 0.45,
    finish: true,
    drive: false,
  }
  whistle(s, spec, 'Sack')
  tally(stats, s, 'Sack', 0, [])
  const d = stats[0].players,
    a = stats[1]
  assert.equal(s.result, 'Turnover on downs')
  assert.deepEqual([d[12].sacks, d[12].tackles, d[16].assists, d[18].assists], [1, 1, 1, 1])
  assert.deepEqual([a.team.pass, a.team.rush, a.team.fourth, a.team.kept], [-7, 0, 1, 0])
})
test('field goals and punts use the actual specialist numbers and yardage', () => {
  const s = end(empty()),
    a = boxScore()
  s.unit = 'field goal'
  s.spot = 62
  s.carrier = 0
  s.kick = kickState()
  assert.equal(jersey(s, s.carrier), KICKER)
  whistle(s, spec, 'Field goal')
  tally(a, s, 'Field goal', 0, [])
  const k = a[0].players[KICKER]
  assert.deepEqual([k.made, k.kicks, k.long], [1, 1, 55])
  s.unit = 'punt'
  s.spot = 44
  s.kick = { ...kickState(), stage: 'return', caught: 91 }
  s.picked = true
  s.carrier = 21
  assert.equal(jersey(s, 0), PUNTER)
  s.players[21].y = 84
  whistle(s, spec, 'Tackle')
  tally(a, s, 'Tackle', 0, [])
  assert.deepEqual([a[0].players[PUNTER].punting, a[0].players[PUNTER].pinned, a[1].players[21].returning], [47, 1, 7])
})
test('a guest receives a bounded sheet in the huddle, a rematch starts from zero, bad totals do not partially apply', () => {
  const a = new Football(spec),
    b = new Football(spec)
  a.join(1)
  a.ask(0, { do: 'kickoff' })
  a.stats[1].players[8].pancakes = 4
  const packet = board(a, 1)
  assert.ok(accept(b, 1, packet))
  assert.deepEqual(b.stats, a.stats)
  const before = b.field
  for (const stats of [[], packet.stats.slice(1), [...packet.stats, 42], Array(5000).fill(0), ['<script>']]) {
    assert.equal(accept(b, 1, { ...packet, stats } as typeof packet), false)
    assert.equal(before, b.field)
  }
  a.end()
  assert.deepEqual(a.stats, boxScore())
  assert.equal(starPlayer(a.stats, 0), null)
})

test('a pick six caught behind the goal line makes a sheet that guests can still read', () => {
  const a = boxScore(),
    s = end(empty())
  s.clock.period = 2
  s.carrier = 21
  s.picked = true
  s.players[21].y = 0
  s.catch = { who: 21, opponent: 4, yard: -6.4, time: 1.2, hands: 1, sideline: false }
  whistle(s, spec, 'Pick six')
  tally(a, s, 'Pick six', 0, [])
  const play = a[1].scoring.at(-1)!
  assert.deepEqual([play.kind, play.yards], ['Pick six', 0])
  assert.deepEqual(
    readSheet(statSheet(a)),
    a,
    'or every guest would be left with the play before, for the rest of the match',
  )
})

test('the scoring summary preserves the scoreboard at the whistle, including returns and overtime', () => {
  const a = boxScore(),
    s = end(empty())
  s.clock.period = 4
  s.clock.time = 66.12
  s.snap = 7
  s.spot = 70
  s.unit = 'field goal'
  s.carrier = qb(s)
  s.kick = kickState()
  whistle(s, spec, 'Field goal')
  tally(a, s, 'Field goal', 0, [])
  assert.deepEqual(a[0].scoring[0], {
    snap: 7,
    period: 4,
    time: 67,
    kind: 'Field goal',
    yards: 47,
    shirt: KICKER,
    home: 3,
    away: 0,
  })
  s.unit = 'kickoff'
  s.kick = { ...kickState(), stage: 'return', caught: 96.2 }
  s.snap++
  s.clock.time = 54.9
  s.carrier = 21
  s.picked = true
  s.players[21].y = 0
  whistle(s, spec, 'Pick six')
  tally(a, s, 'Pick six', 0, [])
  assert.deepEqual(a[1].scoring[0], {
    snap: 8,
    period: 4,
    time: 55,
    kind: 'Return TD',
    yards: 96,
    shirt: 21,
    home: 3,
    away: 6,
  })
  s.unit = 'two'
  s.kick = null
  s.clock.period = 5
  s.clock.extra = 2
  s.snap++
  whistle(s, spec, 'Pick six')
  tally(a, s, 'Pick six', 0, [])
  assert.deepEqual(a[1].scoring.at(-1), {
    snap: 9,
    period: 5,
    time: 55,
    kind: 'Defensive two',
    yards: 0,
    shirt: 21,
    home: 3,
    away: 8,
  })
  const sheet = statSheet(a)
  assert.deepEqual(readSheet(sheet), a)
  for (const [offset, value] of [
    [8, 0],
    [7, 6],
    [6, -1],
    [5, 88],
    [4, 111],
    [3, 24],
    [2, -3],
    [1, -4],
  ]) {
    const copy = sheet.slice()
    copy[copy.length - offset] = value
    assert.equal(readSheet(copy), null)
  }
})
test('only the most recent scores are sent, even in a long tie', () => {
  const a = boxScore(),
    s = end(empty())
  s.clock.period = 5
  s.clock.time = 0
  s.kick = kickState()
  s.unit = 'field goal'
  for (let j = 0; j < scoreLimit + 3; j++) {
    s.snap++
    s.clock.extra = j * 2
    whistle(s, spec, 'Field goal')
    tally(a, s, 'Field goal', 0, [])
  }
  assert.equal(a[0].scoring.length, scoreLimit)
  assert.equal(a[0].scoring[0].snap, 4)
  assert.equal(a[0].points[4], 3 * (scoreLimit + 3))
  assert.deepEqual(readSheet(statSheet(a)), a)
})
