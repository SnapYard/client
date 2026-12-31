import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Football } from '../src/core/football.ts'
import { nextDown, whistle } from '../src/core/football/drives.ts'
import { distance, empty, LIMIT, SIDE, type Field, type Finish } from '../src/core/football/field.ts'
import { clock } from '../src/core/football/match.ts'
import { align } from '../src/core/football/plays.ts'
import { Snap } from '../src/core/football/snap.ts'
import { boxScore, tally } from '../src/core/football/stats.ts'
import { slides, yieldFor } from '../src/core/football/yield.ts'
import { accept, board } from '../src/net/football.ts'

const dt = 1 / 120
const spec = { drives: 2, huddle: 30 }

/** A runner with the ball past the line, and everybody else far away. Seat 0 plays him unless `bot`. */
function running(o: { who?: number; y?: number; vy?: number; bot?: boolean; picked?: boolean } = {}) {
  const { who = 0, y = 46, vy = 7, bot = false, picked = false } = o
  const s = empty()
  Object.assign(s, { phase: 'live', left: LIMIT - 3, spot: 40, line: 50, calls: [8, 4], level: 'medium' })
  align(s)
  for (const [i, p] of s.players.entries()) Object.assign(p, { x: (i % 11) * 2 - 24, y: i < 11 ? 8 : 4 })
  const snap = new Snap(s, () => 0.5)
  Object.assign(s, { carrier: who, passed: true, picked })
  Object.assign(s.players[who], { x: 6, y, vy, vx: 0 })
  if (bot) s.seats[0].owner = -1
  else s.seats[0].focus = who % 11
  return { s, snap }
}
function step(s: Field, snap: Snap, seconds: number, each?: (t: number) => void) {
  for (let t = 0; t < seconds; t += dt) {
    each?.(t)
    s.left = Math.max(0, s.left - dt)
    const why = snap.step(dt)
    if (why) return why
  }
  return null
}

test('7-2-1 (d) (2): a runner who slides feet first is down the moment he sits, about a yard and a half on', () => {
  const { s, snap } = running()
  assert.equal(yieldFor(s, 0), 'Slide')
  snap.press(0, 'yield')
  assert.equal(s.players[0].move, 'slide')
  const { y } = s.players[0]
  let time = 0
  const why = step(s, snap, 1, t => (time = t))
  assert.equal(why, 'Slide')
  assert.ok(time > 0.15 && time < 0.25, `${time} s`)
  const far = s.players[0].y - y
  assert.ok(far > 0.9 && far < 1.7, `${far} yards`)
  const at = s.players[0].y
  whistle(s, spec, why)
  assert.equal(s.next, Math.floor(at), 'the ball is where he sat down')
  assert.equal(s.result, 'Slide')
})

test('7-2-1 (d) (2): a slide is not the front of the dive: he gets nothing for how far he slides on after it', () => {
  const { s, snap } = running({ y: 48.4 })
  snap.press(0, 'yield')
  const why = step(s, snap, 1)!
  // Past the line by the time he stops, but short of it when he sat down.
  assert.ok(s.players[0].y < 50)
  whistle(s, spec, why)
  assert.equal(s.result, 'Slide')
})

test('7-2-1 (d) (1): standing still he takes a knee instead, and is down at once', () => {
  const { s, snap } = running({ vy: 0, who: 5 })
  assert.equal(yieldFor(s, 5), 'Go down')
  snap.press(0, 'yield')
  assert.equal(s.players[5].move, 'kneel')
  assert.equal(step(s, snap, 0.1), 'Down')
})

test('7-2-1 (d): nobody tackles or strips a runner who slides, and whoever comes at him goes past', () => {
  for (const side of [-0.5, 0.5]) {
    const { s, snap } = running(),
      d = s.players[15]
    Object.assign(d, { x: 6 + side, y: 49.4, vy: -8, vx: 0 })
    snap.press(0, 'yield')
    assert.equal(s.players[0].move, 'slide')
    const why = step(s, snap, 1)
    assert.equal(why, 'Slide')
    assert.equal(s.hold, null)
    assert.equal(s.fumble, null)
    assert.ok(Math.hypot(d.vx, d.vy) > 1, 'he does not freeze')
    assert.ok(Math.abs(d.vx) > 1, 'he turns aside')
  }
})

test('7-2-1 (d) (2): he has to start before the hit is on him', () => {
  const { s, snap } = running()
  Object.assign(s.players[15], { x: 6, y: 47.9, vy: -7, vx: 0 })
  snap.press(0, 'yield')
  assert.notEqual(s.players[0].move, 'slide')
  const why = step(s, snap, 2)
  assert.equal(why, 'Tackle')
  // Wrapped up there is no such button any more.
  assert.equal(yieldFor(s, 0), '')
})

test('going down behind his own goal line gives up a safety', () => {
  const { s, snap } = running({ y: -3, vy: 0 })
  snap.press(0, 'yield')
  assert.equal(step(s, snap, 0.1), 'Safety')
})

test('a computer quarterback slides when a tackler closes in, and fights when the yard matters', () => {
  const { s } = running({ bot: true, y: 52 })
  assert.equal(slides(s, 0), false, 'nobody near')
  Object.assign(s.players[15], { x: 6, y: 56.5, vy: -7 })
  assert.equal(slides(s, 0), true, 'the line to gain is behind him')
  s.line = 60
  assert.equal(slides(s, 0), true, 'and here it is out of reach')
  Object.assign(s, { line: 54, down: 3 })
  assert.equal(slides(s, 0), false, 'third and short')
  Object.assign(s, { line: 60, down: 4 })
  assert.equal(slides(s, 0), false, 'fourth down')
  Object.assign(s, { line: 50, down: 1 })
  s.clock = clock(300)
  Object.assign(s.clock, { period: 4, time: 60 })
  s.points = [0, 3]
  assert.equal(slides(s, 0), false, 'late and behind')
  s.points = [3, 0]
  assert.equal(slides(s, 0), true)
  assert.equal(slides(s, 5), false, 'only the quarterback')
})

/** A receiver who has just caught the ball in a dive, `gap` yards from the nearest defender. */
function dived(o: { gap?: number; bot?: boolean; y?: number; picked?: boolean } = {}) {
  const { gap = 30, bot = false, y = 60, picked = false } = o
  const who = picked ? 18 : 1,
    foe = picked ? 1 : 18
  const { s, snap } = running({ who, y, bot: bot || picked, picked })
  s.carrier = 0
  s.picked = false
  const p = s.players[who]
  Object.assign(p, { x: 0, y, vx: 0, vy: 9, move: 'layout', action: 0.25 })
  Object.assign(s.players[foe], { x: 0, y: y + 1.5 + gap, vx: 0, vy: 0 })
  // The ball arrives in his hands.
  s.flight = {
    target: 1,
    from: { x: 0, y: 30 },
    to: { x: 0, y: y + 1.6 },
    age: 0.9,
    duration: 1,
    loft: 0.6,
    high: false,
  }
  for (let n = 0; n < 30 && s.flight; n++) {
    s.left -= dt
    assert.equal(snap.step(dt), null, 'a diving catch does not end the play')
  }
  assert.equal(s.catch?.who, who)
  return { s, snap, p, foe: s.players[foe] }
}

test('7-2-1 (a), 8-1-3: untouched after a diving catch he may get up and run on', () => {
  const { s, snap, p } = dived()
  let risen = 0,
    down = 0
  const why = step(s, snap, 1.5, t => {
    snap.steer(0, 0, 1)
    if (p.move === 'grounded') down = t
    if (p.move === 'rise') risen = t
  })
  assert.equal(why, null)
  assert.equal(p.move, 'idle')
  assert.ok(risen - down > 0.4 && risen - down < 0.6, `${risen - down} s to get up`)
  assert.ok(p.y > s.catch!.yard + 6, 'and he is on his way')
})

test('any of the other buttons gets him up too', () => {
  const { s, snap, p } = dived()
  step(s, snap, 0.3)
  assert.equal(p.move, 'grounded')
  snap.press(0, 'main')
  step(s, snap, 0.1)
  assert.equal(p.move, 'rise')
})

test('7-2-1 (a): touched on the ground, or while he gets up, he is down there', () => {
  for (const up of [false, true]) {
    const { s, snap, p, foe } = dived()
    step(s, snap, up ? 0.4 : 0.25, () => up && snap.steer(0, 0, 1))
    assert.equal(p.move, up ? 'rise' : 'grounded')
    Object.assign(foe, { x: p.x + 1.7, y: p.y, vx: 0, vy: 0 })
    const why = step(s, snap, 0.3, () => up && snap.steer(0, 0, 1))
    assert.equal(why, 'Tackle')
    assert.equal(foe.move, 'tag')
    assert.equal(s.hold, null)
    const { y } = p
    s.passed = true
    whistle(s, spec, why)
    assert.equal(s.next, Math.floor(y))
    const book = boxScore()
    tally(book, s, why, 1, [])
    assert.equal(book[1].players[18].tackles, 1, 'whoever touched him has the tackle')
    assert.equal(book[0].players[1].catches, 1)
    assert.equal(book[0].players[1].after, s.next - Math.floor(s.catch!.yard))
  }
})

test('7-2-1 (a): hit in the air after the catch, he is down where he lands', () => {
  const { s, snap, p, foe } = dived({ gap: 2 })
  const why = step(s, snap, 1, t => {
    // The hit is over before he lands.
    Object.assign(foe, t < 0.1 ? { x: p.x + 1.2, y: p.y } : { x: 20, y: 90 })
    snap.steer(0, 0, 1)
  })
  assert.equal(p.move, 'grounded')
  assert.equal(why, 'Tackle')
})

test('7-2-1 (d) (1): he may stay down, and whoever does nothing has given himself up', () => {
  const a = dived()
  assert.equal(yieldFor(a.s, 1), '', 'nothing to choose before he lands')
  step(a.s, a.snap, 0.3)
  assert.equal(yieldFor(a.s, 1), 'Stay down')
  a.snap.press(0, 'yield')
  assert.equal(step(a.s, a.snap, 0.1), 'Down')
  const b = dived()
  let time = 0
  assert.equal(
    step(b.s, b.snap, 3, t => (time = t)),
    'Down',
  )
  assert.ok(time > 1.2 && time < 2, `${time} s`)
})

test('7-2-1 (a): a defender who dives for an interception may get up with it as well', () => {
  const { s, snap, p } = dived({ picked: true })
  assert.ok(s.picked)
  assert.equal(step(s, snap, 1.4), null)
  assert.equal(p.move, 'idle')
  assert.ok(p.vy < -3, 'the other way')
})

test('sliding on over the goal line untouched, he has scored', () => {
  const { s, snap } = dived({ y: 97.6 })
  assert.equal(
    step(s, snap, 1, () => snap.steer(0, 0, 1)),
    'Touchdown',
  )
})

test('a computer gets up when it has room, and stays down with a tackler on top', () => {
  const free = dived({ bot: true })
  assert.equal(step(free.s, free.snap, 1.2), null)
  assert.equal(free.p.move, 'idle')
  const close = dived({ bot: true, gap: 3 })
  let rose = false
  const why = step(close.s, close.snap, 1.5, () => (rose ||= close.p.move === 'rise'))
  assert.equal(why, 'Tackle')
  assert.equal(rose, false)
})

test('the nearest defenders run to a runner on the ground and touch him. Nobody stands and watches or dives at him', () => {
  const { s, snap, p, foe } = dived({ gap: 7 })
  Object.assign(s.players[19], { x: 8, y: 62 })
  const before = distance(foe, p)
  let dove = false
  const why = step(s, snap, 1.4, () => (dove ||= s.players.some(d => d.move === 'dive' || d.move === 'rip')))
  assert.equal(why, 'Tackle')
  assert.equal(dove, false)
  assert.ok(before > 4)
})

test('going out of bounds along the ground ends the play there', () => {
  const { s, snap, p } = dived()
  // He comes down a yard inside the line, and slides on over it.
  Object.assign(p, { x: SIDE - 1 - 9 * p.action, vx: 9 })
  assert.equal(step(s, snap, 1), 'Out of bounds')
  assert.equal(p.move, 'grounded')
})

test('guests see every pose of it', () => {
  const g = new Football(spec, () => 0.5),
    guest = new Football(spec)
  g.join(1)
  g.ask(0, { do: 'kickoff' })
  const s = g.field
  for (const id of [0, 1]) g.ask(id, { do: 'lock', snap: s.snap })
  while (s.phase !== 'live') g.step(1 / 60)
  s.passed = true
  for (const move of ['slide', 'grounded', 'rise', 'tag'] as const) {
    s.players[0].move = move
    assert.ok(accept(guest, 1, board(g, 1)), move)
    assert.equal(guest.field.players[0].move, move)
  }
  for (const why of ['Slide', 'Down'] as const) {
    s.result = why as Finish
    s.phase = 'dead'
    assert.ok(accept(guest, 1, board(g, 1)))
    assert.equal(guest.field.result, why)
  }
})
test('a slide is a down like any other', () => {
  const { s, snap } = running({ y: 44 })
  snap.press(0, 'yield')
  whistle(s, spec, step(s, snap, 1)!)
  const book = boxScore()
  tally(book, s, 'Slide', 0, [])
  assert.equal(book[0].players[0].carries, 1)
  assert.equal(
    book[1].players.reduce((n, p) => n + p.tackles, 0),
    0,
  )
  nextDown(s, spec)
  assert.equal(s.down, 2)
  assert.equal(s.spot, s.next)
})
