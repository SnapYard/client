import assert from 'node:assert/strict'
import { test } from 'node:test'
import { ThrowAway } from '../src/core/football/away.ts'
import { Escape } from '../src/core/football/escape.ts'
import { empty, LIMIT } from '../src/core/football/field.ts'
import { align } from '../src/core/football/plays.ts'
import { Football } from '../src/core/football.ts'

/** A passer seven yards behind the line with a rusher `behind` him, and one more defender at `lane`. */
function chased(o: { behind?: number; deep?: number; lane?: [number, number] } = {}) {
  const { behind = 5, deep = 4, lane } = o
  const s = empty()
  Object.assign(s, { phase: 'live', left: LIMIT - 2, spot: 40, line: 50, calls: [8, 4], level: 'medium' })
  align(s)
  for (const [i, p] of s.players.entries()) Object.assign(p, { x: i % 2 ? 20 : -20, y: 65, vx: 0, vy: 0, move: 'idle' })
  Object.assign(s.players[0], { x: 0, y: 40 - deep })
  Object.assign(s.players[15], { x: 0, y: 40 - deep - behind, vy: 6 })
  if (lane) Object.assign(s.players[16], { x: lane[0], y: lane[1] })
  return s
}
const runs = (s: ReturnType<typeof empty>, time = 2, roll = 0.1) =>
  new Escape(s, new ThrowAway(s), () => roll).takesOff(time)

test('a computer passer runs for it only when he beats the rush to the line and nobody stands there', () => {
  assert.ok(runs(chased()))
  assert.ok(!runs(chased(), 1), 'the play has only just begun')
  assert.ok(!runs(chased({ behind: 20 })), 'nobody is after him')
  assert.ok(!runs(chased({ lane: [1, 41] })), 'a defender waits at the line')
  assert.ok(!runs(chased({ deep: 9, behind: 3 })), 'he would be caught on the way')
  assert.ok(!runs(chased(), 2, 0.9), 'not every time')
})
test('he thinks of it once', () => {
  const s = chased(),
    rolls = [0.9, 0.1],
    escape = new Escape(s, new ThrowAway(s), () => rolls.shift()!)
  assert.ok(!escape.takesOff(2))
  assert.ok(!escape.takesOff(2.1))
})
test('on the easy level he waits for a receiver more often than he runs', () => {
  const at = (skill: number, roll: number) => {
    const s = chased()
    return new Escape(s, new ThrowAway(s), () => roll).takesOff(2, skill)
  }
  assert.deepEqual([at(0, 0.2), at(0, 0.45), at(0.92, 0.45), at(1.68, 0.45)], [true, false, true, true])
})
test('computers scramble, slide, dive for a pass and get up, all of it now and then', () => {
  let state = 9
  const g = new Football({ drives: 2, huddle: 30, quarter: 180 }, () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0
    return state / 4294967296
  })
  g.ask(0, { do: 'kickoff' })
  const seen = { slide: 0, grounded: 0, rise: 0, tag: 0 },
    moves = g.field.players.map(p => p.move)
  let plays = 0
  for (let n = 0; n < 3_000_000 && plays < 2500; n++) {
    const s = g.field
    if (s.phase === 'over') g.ask(0, { do: 'kickoff' })
    s.seats[0].owner = -1
    s.seats[0].ready = true
    const was = s.phase
    g.step(was === 'live' ? 1 / 60 : 0.05)
    if (s.phase === 'over') s.seats[0].owner = 0
    if (was === 'live' && s.phase === 'dead') plays++
    for (const [i, p] of s.players.entries()) {
      if (p.move !== moves[i] && p.move in seen) seen[p.move as keyof typeof seen]++
      moves[i] = p.move
    }
  }
  for (const [move, times] of Object.entries(seen))
    assert.ok(times > 0 && times < plays * 0.05, `${move}: ${times} times in ${plays} plays`)
})
