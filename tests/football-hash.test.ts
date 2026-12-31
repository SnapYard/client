import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Football } from '../src/core/football.ts'
import { chooseUnit, delay } from '../src/core/football/clock.ts'
import { nextDown, whistle } from '../src/core/football/drives.ts'
import { empty, LENGTH, SIDE, type Field, type Finish } from '../src/core/football/field.ts'
import { scramble } from '../src/core/football/fumble.ts'
import { ballX } from '../src/core/football/goal.ts'
import { across, EDGE, INBOUNDS } from '../src/core/football/hash.ts'
import { launch, powerTarget, tee, through, trajectory, tune } from '../src/core/football/kicking.ts'
import { clock, kickState, type Kick } from '../src/core/football/match.ts'
import { accept, board } from '../src/net/football.ts'
import { attack, defense } from '../src/core/football/book.ts'
import { align, front, matchup, route } from '../src/core/football/plays.ts'
import { Snap } from '../src/core/football/snap.ts'
import { crease } from '../src/core/football/pursuit.ts'

// The numbers in the names are rule, section and article of the professional rulebook.
const spec = { drives: 2, huddle: 30 },
  LINE = 3.08

/** A down in a timed game that was snapped `hash` yards from the middle. */
function down(over: Partial<Field> = {}, quarter: 0 | 180 = 180) {
  const s = empty()
  s.clock = clock(quarter)
  s.clock.period = 1
  s.phase = 'live'
  s.left = 10
  s.spot = 40
  s.line = 50
  s.passed = true
  Object.assign(s, over)
  align(s)
  return s
}
/** The runner goes down here. */
function stop(s: Field, who: number, x: number, y: number, why: Finish = 'Tackle') {
  s.carrier = who
  s.picked = who >= 11 !== (s.offense === 1)
  Object.assign(s.players[who], { x, y, vx: 0, vy: 0 })
  return after(s, why)
}
function after(s: Field, why: Finish) {
  whistle(s, spec, why)
  nextDown(s, spec)
  return s.hash
}
/** A kick that is `x` yards to the side when it is dead. */
function kicked(unit: Field['unit'], x: number, y: number, over: Partial<Kick> = {}, field: Partial<Field> = {}) {
  const s = down({ unit, spot: unit === 'kickoff' ? 35 : 40, ...field })
  const from = s.spot
  s.kick = { ...kickState(), stage: 'down', from, range: y - from, drift: x, hang: 3, elapsed: 3, caught: y, ...over }
  return s
}

test('1-1-2, 3-11-7: the inbounds lines are 70 feet 9 inches from the sidelines, 18 feet 6 inches apart', () => {
  assert.ok(Math.abs((SIDE - INBOUNDS) * 3 - 70.75) < 1e-9)
  assert.ok(Math.abs(INBOUNDS * 2 * 3 - 18.5) < 1e-9)
})
test('7-6-1: a ball that is dead between the inbounds lines is snapped from there', () => {
  for (const x of [-2, 0, 2]) {
    const s = down()
    s.carrier = 5
    Object.assign(s.players[5], { x, y: 43, vx: 0, vy: 0 })
    const ball = ballX(s)
    assert.ok(Math.abs(ball - x) < 0.5)
    assert.ok(Math.abs(after(s, 'Tackle') - ball) < 0.006)
  }
})
test('7-6-2: a ball that is dead in a side zone or out of bounds comes in to the nearer inbounds line', () => {
  for (const [x, why] of [
    [9, 'Tackle'],
    [-9, 'Tackle'],
    [SIDE, 'Out of bounds'],
    [-SIDE, 'Out of bounds'],
    [-7, 'Sack'],
    [14, 'Time up'],
  ] as const)
    assert.equal(stop(down(), 5, x, 44, why), Math.sign(x) * LINE)
})
test('8-1-4: an incomplete pass, a spike and a pass thrown away go back to the previous spot', () => {
  for (const why of ['Incomplete', 'Spike'] as const) {
    const s = down({ hash: -1.7 })
    s.players[s.carrier].x = 12
    assert.equal(after(s, why), -1.7)
    assert.equal(s.spot, 40)
  }
})
test('7-3-2: the side that takes over looks the other way, so its ball is on the other hand', () => {
  // Downs, by a run into the side zone and by a pass that fell.
  assert.equal(stop(down({ down: 4 }), 5, 9, 41), -LINE)
  const fell = down({ down: 4, hash: 2.5 })
  assert.equal(after(fell, 'Incomplete'), -2.5)
  assert.deepEqual([fell.offense, fell.spot], [1, 60])
  // An interception that was run back.
  assert.equal(stop(down(), 18, -12, 60), LINE)
})
test('8-7-3: a fumble that goes out backward is spotted there, and one that goes out forward where it was lost', () => {
  const lost = (y: number) => {
    const s = down({ carrier: 5 })
    s.fumble = {
      by: 5,
      hit: 16,
      stripSack: false,
      spot: 44,
      side: 1.5,
      won: -1,
      age: 0.2,
      x: SIDE - 0.01,
      y,
      h: 0.21,
      vx: 5,
      vy: 0,
      vz: 0,
    }
    return s
  }
  for (const [y, hash, spot] of [
    [47, 1.5, 44],
    [42, LINE, 42],
  ]) {
    const s = lost(y)
    const why = scramble(s, 1 / 120)!
    assert.equal(why, 'Out of bounds')
    assert.equal(after(s, why), hash)
    assert.equal(s.spot, spot)
  }
})
test('6-1-1, 11-3-1: a free kick and a try start in the middle', () => {
  const s = down({ hash: LINE })
  assert.equal(stop(s, 5, 20, LENGTH, 'Touchdown'), 0)
  assert.equal(s.unit, 'point')
  s.phase = 'huddle'
  assert.ok(chooseUnit(s, 'two'))
  assert.equal(s.hash, 0)
  assert.equal(stop(s, 5, 20, LENGTH - 1), 0)
  assert.equal(s.unit, 'kickoff')
  const safety = down({ spot: 3, line: 13 })
  assert.equal(stop(safety, 5, -9, -4, 'Safety'), 0)
  assert.deepEqual([safety.unit, safety.spot], ['kickoff', 20])
  assert.equal(after(kicked('field goal', 0, 110, {}, { spot: 70, line: 80, hash: LINE }), 'Field goal'), 0)
})
test('11-6-3: after a touchback the ball may be anywhere between the inbounds lines, and is put in the middle', () => {
  assert.equal(after(kicked('kickoff', 9, 104), 'Touchback'), 0)
  assert.equal(after(kicked('punt', -9, 104), 'Touchback'), 0)
  assert.equal(stop(down(), 18, 12, 104, 'Touchback'), 0)
})
test('7-6-2: a punt is spotted across from where it was caught, downed or went out', () => {
  assert.equal(after(kicked('punt', 12, 80), 'Fair catch'), -LINE)
  assert.equal(after(kicked('punt', -1.2, 80), 'Downed punt'), 1.2)
  assert.equal(after(kicked('punt', -SIDE, 80), 'Punt out'), LINE)
  const back = kicked('punt', 0, 80, { stage: 'return' })
  assert.equal(stop(back, 21, 8, 74), -LINE)
})
test('6-2-4: a kickoff out of bounds or short of the landing zone costs 25 yards on the side where it went', () => {
  const out = kicked('kickoff', SIDE + 0.1, 85)
  out.next = 40
  assert.equal(after(out, 'Kick out of bounds'), -LINE)
  assert.deepEqual([out.offense, out.spot], [1, 40])
  assert.equal(after(kicked('kickoff', -2, 70), 'Short'), LINE)
})
test('11-4-2: a missed field goal comes out from the place it was snapped from', () => {
  for (const [spot, next] of [
    [60, 47],
    [90, 20],
  ]) {
    const s = kicked('field goal', 6, 110, {}, { spot, line: 100, hash: 2 })
    assert.equal(after(s, 'Wide right'), -2)
    assert.deepEqual([s.offense, s.spot], [1, next])
  }
})
test('7-3-1: an onside kick is spotted where either side fell on it', () => {
  const kept = kicked('onside', 0, 47, { stage: 'return', onside: true }, { spot: 35 })
  kept.carrier = 3
  kept.players[3].x = 9
  assert.equal(after(kept, 'Onside recovered'), LINE)
  assert.equal(kept.offense, 0)
  const lost = kicked('onside', 0, 47, { stage: 'return', onside: true }, { spot: 35 })
  lost.carrier = 14
  lost.picked = true
  lost.players[14].x = 9
  assert.equal(after(lost, 'Kick secured'), -LINE)
})
test('4-6-1: a delay of game moves the ball back and not sideways, and neither does the end of a quarter', () => {
  const s = down({ hash: LINE })
  s.phase = 'huddle'
  s.seats[0].ready = false
  assert.ok(delay(s))
  assert.deepEqual([s.spot, s.hash], [35, LINE])
  const quarter = down({ hash: -LINE })
  quarter.result = 'End of quarter'
  nextDown(quarter, spec)
  assert.equal(quarter.hash, -LINE)
})
test('Quick Play uses the inbounds lines too, and every drive of it starts in the middle', () => {
  const s = down({ clock: clock(0), first: 0, drive: 0 }, 0)
  assert.equal(stop(s, 5, 9, 44), LINE)
  s.clock = clock(0)
  s.down = 4
  s.result = null
  s.aside = null
  s.phase = 'live'
  assert.equal(stop(s, 5, 9, 45), 0)
  assert.deepEqual([s.offense, s.spot], [1, 25])
})
test('a whole game is never snapped from outside the inbounds lines, and often from one of them', () => {
  let seed = 5
  const g = new Football({ drives: 2, huddle: 30, quarter: 180 }, () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 2 ** 32
  })
  g.ask(0, { do: 'kickoff' })
  g.field.seats[0].owner = -1
  let snaps = 0,
    hashes = 0,
    was = ''
  for (let n = 0; n < 2e5 && g.field.phase !== 'over'; n++) {
    for (const p of g.field.seats) p.ready = true
    const { phase, kick } = g.field
    g.step(phase === 'live' || (phase === 'set' && kick) ? 1 / 60 : 0.1)
    const s = g.field
    if (s.phase === 'live' && was !== 'live') {
      snaps++
      assert.ok(Math.abs(s.hash) <= INBOUNDS)
      if (Math.abs(s.hash) === LINE) hashes++
    }
    was = s.phase
  }
  assert.equal(g.field.phase, 'over')
  assert.ok(hashes > snaps / 4, `${hashes} of ${snaps}`)
})

/** Every call of both books, both ways round, with the ball on each hash and in the middle. */
function* looks() {
  for (const hash of [-LINE, 0, LINE])
    for (const wing of [1, -1])
      for (let n = 0; n < Math.max(attack.length, defense.length); n++) {
        const s = down({
          passed: false,
          hash,
          wing: [wing, 1],
          calls: [n % attack.length, n % defense.length],
          phase: 'set',
          spot: 30,
          line: 40,
        })
        yield s
      }
}
test('both lines and everybody near them line up on the ball, wherever it is', () => {
  for (const s of looks()) {
    const middle = structuredClone(s)
    middle.hash = 0
    align(middle)
    for (const [i, p] of s.players.entries()) {
      const was = middle.players[i]
      assert.ok(Math.abs(p.y - was.y) < 0.02, `shirt ${i} keeps his depth`)
      if (Math.abs(was.x) < 9.9) assert.ok(Math.abs(p.x - was.x - s.hash) < 0.02, `shirt ${i} moves with the ball`)
    }
    // The center is over the ball, and the quarterback behind him.
    assert.ok(Math.abs(s.players[8].x - s.hash - front[2]) < 0.02)
    assert.ok(Math.abs(s.players[0].x - s.hash) < 0.02)
  }
})
test('splits and routes are squeezed toward the near sideline and stretched toward the far one', () => {
  const s = down({ hash: LINE })
  // The widest split in the book, 17.65 yards from the ball: seven and a half yards of room by the near sideline, ten and a half by the far one.
  assert.ok(Math.abs(SIDE - across(s, 17.65) - 7.42) < 0.05)
  assert.ok(Math.abs(across(s, -17.65) + SIDE - 10.6) < 0.05)
  // What is drawn along a sideline runs along that sideline, and nothing that is drawn is run out of bounds.
  assert.ok(Math.abs(across(s, EDGE) - EDGE) < 1e-9)
  assert.ok(Math.abs(across(s, -EDGE) + EDGE) < 1e-9)
  let last = -Infinity
  for (let x = -EDGE; x <= EDGE; x += 0.1) {
    assert.ok(across(s, x) > last)
    last = across(s, x)
  }
  for (const look of looks())
    for (let i = 0; i < 22; i++) {
      const path = route(look, i)
      assert.ok(Math.abs(path[0].x) < SIDE - 5)
      assert.ok(path.every(p => Math.abs(p.x) <= EDGE))
    }
})
test('the coverage and the run fits go with the ball', () => {
  for (const s of looks())
    if (defense[s.calls[1]].jobs[7] === 'man')
      for (const n of [7, 10]) {
        const gap = Math.abs(s.players[11 + n].x - s.players[matchup(s, n)].x)
        assert.ok(gap < 1, `a corner is ${gap} from his man`)
      }
  const lane = (hash: number) => crease(down({ hash, calls: [21, 4] }), { x: hash, y: 34 }).x
  assert.ok(Math.abs(lane(LINE) - lane(0) - LINE) < 1e-9)
})
test('a quarterback who kneels or spikes the ball is behind it', () => {
  for (const unit of ['kneel', 'spike'] as const) {
    const s = down({ unit, hash: -LINE, left: 15, passed: false })
    const snap = new Snap(s, () => 0.5)
    let why: Finish | null = null
    while (!why) {
      s.left -= 1 / 120
      why = snap.step(1 / 120)
    }
    assert.ok(Math.abs(s.players[0].x + LINE) < 0.3)
  }
})

/** A field goal from the 70 or so, on the tee, from this far to the side. */
function placed(hash: number, spot = 70) {
  const s = down({ unit: 'field goal', phase: 'set', spot, line: 100, hash })
  tee(s)
  align(s)
  return { s, k: s.kick! }
}
/** Where the ball crosses the plane of the posts. */
const crossing = (k: Kick) => trajectory(k, (k.hang * (LENGTH + 10 - k.from)) / k.range)

test('11-4-1: a field goal is kicked from where the ball is, at an angle to the posts', () => {
  for (const spot of [72, 85, 95])
    for (const hash of [-LINE, 0, 2, LINE]) {
      const { s, k } = placed(hash, spot)
      tune(s, k, powerTarget(s), 0)
      assert.equal(trajectory(k, 0).x, hash)
      // Aimed straight and struck cleanly it goes over the middle of the bar.
      assert.ok(Math.abs(crossing(k).x) < 1e-9)
      assert.equal(through(k), 'Good')
      // The snapper is over the ball and the holder and the kicker are behind it.
      for (const [i, off] of [
        [8, 0],
        [5, 1.1],
        [0, -2.25],
      ])
        assert.ok(Math.abs(s.players[i].x - hash - off) < 0.3)
    }
})
test('from a hash mark the posts are a narrower target, and the kick is a little longer', () => {
  // The same mishit to either side of the line, measured where it passes the posts.
  const spread = (hash: number) => {
    const [a, b] = [-0.4, 0.4].map(miss => {
      const { s, k } = placed(hash, 90)
      tune(s, k, 0.7, miss)
      return crossing(k).x
    })
    return b - a
  }
  assert.ok(spread(LINE) > spread(0) * 1.005)
  assert.ok(powerTarget(placed(LINE, 70).s) > powerTarget(placed(0, 70).s))
})
test('the computer kicks as well from a hash mark as from the middle', () => {
  const made = (hash: number) => {
    let seed = 11,
      good = 0
    for (let n = 0; n < 600; n++) {
      const { s, k } = placed(hash, 76)
      s.seats[0].owner = -1
      launch(s, () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 2 ** 32)
      if (through(k) === 'Good') good++
    }
    return good / 600
  }
  assert.ok(Math.abs(made(LINE) - made(0)) < 0.05)
  assert.ok(made(LINE) > 0.6)
})
test('a punt is kicked from behind the ball, and a guest sees every kick leave from there', () => {
  const s = down({ unit: 'punt', phase: 'set', hash: -LINE })
  tee(s)
  align(s)
  tune(s, s.kick!, 0.8, 0)
  assert.equal(trajectory(s.kick!, 0).x, -LINE)
  assert.ok(Math.abs(s.players[0].x + LINE + 0.35) < 0.02)
  const game = new Football(spec),
    copy = new Football(spec)
  game.join(1)
  Object.assign(game.field, { ...s, seats: game.field.seats, snap: 1 })
  assert.ok(accept(copy, 1, board(game, 1)))
  const there = trajectory(copy.field.kick!, 1),
    here = trajectory(s.kick!, 1)
  assert.ok(Math.hypot(there.x - here.x, there.y - here.y) < 0.02)
})
