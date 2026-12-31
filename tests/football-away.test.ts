import assert from 'node:assert/strict'
import { test } from 'node:test'
import { VICINITY } from '../src/core/football/away.ts'
import { ball, base, empty, EVENTS, LIMIT, SIDE, type Field, type Finish } from '../src/core/football/field.ts'
import { nextDown, whistle } from '../src/core/football/drives.ts'
import { clock } from '../src/core/football/match.ts'
import { align } from '../src/core/football/plays.ts'
import { Snap } from '../src/core/football/snap.ts'
import { Football } from '../src/core/football.ts'
import { accept, board } from '../src/net/football.ts'
import { boxScore, tally } from '../src/core/football/stats.ts'
import { yieldFor } from '../src/core/football/yield.ts'

const dt = 1 / 120
const spec = { drives: 2, huddle: 30 }

interface Scene {
  /** Where the passer stands, sideways and up the field. */
  x?: number
  y?: number
  spot?: number
  /** How far off a rusher is who comes straight at him. */
  rusher?: number
  /** Where the first receiver stands. Everybody else is in the middle of the field. */
  receiver?: [number, number]
  /** Where the passer has been before he came back to `x`. */
  via?: number
}
/** A passer behind his line, everybody else well out of the way, and the button to throw the ball away. */
function scene(o: Scene = {}) {
  const { x = 0, spot = 40, y = spot - 7, rusher = 3 } = o
  const s = empty()
  Object.assign(s, { phase: 'live', left: LIMIT - 2, spot, line: spot + 10, calls: [8, 4], level: 'medium' })
  align(s)
  const snap = new Snap(s, () => 0.5)
  const place = () => {
    for (const [i, p] of s.players.entries())
      if (i) Object.assign(p, { x: (i % 11) - 5, y: i < 11 ? spot + 18 : spot + 26, vx: 0, vy: 0, move: 'idle' })
    if (o.receiver) Object.assign(s.players[1], { x: o.receiver[0], y: o.receiver[1] })
  }
  if (o.via !== undefined) {
    place()
    Object.assign(s.players[0], { x: o.via, y })
    s.left -= dt
    snap.step(dt)
  }
  place()
  Object.assign(s.players[0], { x, y, vx: 0, vy: 0 })
  Object.assign(s.players[15], { x, y: y + rusher, vy: rusher < 9 ? -5 : 0 })
  return { s, snap }
}
/** Press the button and follow the ball to the whistle. */
function dump(o: Scene = {}, hold = true) {
  const { s, snap } = scene(o)
  let why: Finish | null = null
  const heights: number[] = []
  assert.equal(yieldFor(s, 0), 'Throw away')
  snap.press(0, 'yield')
  for (let n = 0; n < 600 && !why; n++) {
    // The rest of them stand where they were, so that each case is about one thing.
    if (hold && s.flight)
      for (const [i, p] of s.players.entries()) if (i !== 1) Object.assign(p, { vx: 0, vy: 0, action: 0, move: 'idle' })
    s.left = Math.max(0, s.left - dt)
    why = snap.step(dt)
    if (s.flight) heights.push(ball(s.flight).h)
  }
  return { s, snap, why, heights }
}

test('8-2-1: outside the pocket he may throw it away, over the nearer sideline and past the line', () => {
  for (const x of [-9, 9]) {
    const { s, why, heights } = dump({ x })
    assert.equal(why, 'Incomplete')
    assert.ok(s.flight!.to.x * Math.sign(x) > SIDE, 'out of bounds')
    assert.ok(s.flight!.to.y >= s.spot, 'at the line or past it')
    assert.ok(Math.max(...heights) > 3 && heights.at(-1)! < 0.4, 'it goes over their heads and comes down')
  }
})

test('3-25, 8-2-1 (1): once he has been outside the pocket he may still throw it away after he comes back', () => {
  assert.equal(dump({ x: 0, via: 8 }).why, 'Incomplete')
  assert.equal(dump({ x: 0, via: 2 }).why, 'Intentional grounding')
})

test('8-2-1: the pocket ends at the outside of the tackles', () => {
  assert.equal(dump({ x: 3.5 }).why, 'Intentional grounding')
  assert.equal(dump({ x: 6 }).why, 'Incomplete')
})

test('8-2-1: nobody has to throw toward a receiver while no rusher is near', () => {
  assert.equal(dump({ rusher: 15 }).why, 'Incomplete')
})

test('8-2-1: from the pocket it has to go out near a receiver', () => {
  const near = dump({ receiver: [SIDE - 3, 50] })
  assert.equal(near.why, 'Incomplete')
  assert.ok(near.s.flight!.to.x > SIDE, 'to the side he is on')
  assert.equal(dump({ receiver: [SIDE - VICINITY - 4, 50] }).why, 'Intentional grounding')
})

test('8-2-1 (2): a hit on the arm excuses the passer', () => {
  const { s, snap } = scene({ rusher: 1.9 })
  snap.press(0, 'yield')
  assert.ok(!s.passed, 'the ball is still in his hand')
  let why: Finish | null = null
  for (let n = 0; n < 600 && !why; n++) {
    if (!s.passed) s.players[15].vy = -6
    s.left -= dt
    why = snap.step(dt)
  }
  assert.ok(s.flight?.away)
  assert.equal(why, 'Incomplete')
})

const spotted = (o: Scene, change: Partial<Field> = {}, timed = true) => {
  const { s, snap, why } = dump(o)
  Object.assign(s, change)
  if (timed) {
    s.clock = clock(300)
    Object.assign(s.clock, { period: 2, time: 200, running: true })
  }
  assert.ok(why)
  whistle(s, spec, why)
  return { s, snap, why }
}
test('8-2-1 penalty (a): loss of down and ten yards from the previous spot', () => {
  for (const timed of [true, false]) {
    const { s } = spotted({ y: 34 }, {}, timed)
    assert.equal(s.result, 'Intentional grounding')
    assert.equal(s.next, 30)
    assert.deepEqual([s.gain, s.yards[0]], [0, 0], 'a penalty is not yards lost by anybody')
    assert.equal(s.clock.running, false)
    nextDown(s, spec)
    assert.deepEqual([s.down, s.spot, s.line], [2, 30, 50])
  }
})

test('8-2-1 penalty (b): from farther back than that, the next down starts where he threw it', () => {
  assert.equal(spotted({ y: 26.6 }).s.next, 26)
})

test('8-2-1 penalty: near his own goal line he loses no more than half the way to it, or the spot of the pass', () => {
  assert.equal(spotted({ spot: 12, y: 9 }).s.next, 6)
  assert.equal(spotted({ spot: 12, y: 3.5 }).s.next, 3)
})

test('8-2-1 penalty (c): all of him in his own end zone makes it a safety', () => {
  const { s, why } = spotted({ spot: 5, y: -2 })
  assert.equal(why, 'Safety')
  assert.deepEqual(s.points, [0, 2])
  // On the line it is only the penalty.
  assert.equal(spotted({ spot: 5, y: 0.2 }).s.result, 'Intentional grounding')
})

test('on fourth down a grounding hands the ball over at the spot after the penalty', () => {
  const { s } = spotted({}, { down: 4 })
  assert.equal(s.result, 'Intentional grounding')
  assert.ok(s.ended)
  assert.equal(s.next, 100 - 30)
})

test('a ball thrown away is an attempt that was meant for nobody, and grounding is no sack', () => {
  for (const [x, result] of [
    [9, 'Incomplete'],
    [0, 'Intentional grounding'],
  ] as const) {
    const { s, snap, why } = spotted({ x })
    assert.equal(s.result, result)
    const book = boxScore()
    tally(book, s, why, snap.target, [])
    const club = book[0]
    assert.equal(club.players[0].attempts, 1)
    assert.equal(club.players[0].complete, 0)
    assert.equal(
      club.players.reduce((n, p) => n + p.targets + p.carries, 0),
      0,
    )
    assert.equal(
      book[1].players.reduce((n, p) => n + p.sacks, 0),
      0,
    )
    assert.equal(club.team.pass, 0)
  }
})

test('nobody intercepts a ball thrown away unless he is squarely in its path', () => {
  // A leaping defender two yards inside the sideline cannot get to it.
  const { s, snap } = scene({ x: 9 })
  snap.press(0, 'yield')
  const { from, to } = s.flight!
  const k = (SIDE - 4 - from.x) / (to.x - from.x)
  Object.assign(s.players[18], { x: SIDE - 4, y: from.y + (to.y - from.y) * k })
  let why: Finish | null = null
  for (let n = 0; n < 600 && !why; n++) {
    Object.assign(s.players[18], { move: 'jump', action: 0.26, vx: 0, vy: 0 })
    s.left -= dt
    why = snap.step(dt)
  }
  assert.equal(why, 'Incomplete')
  assert.equal(s.picked, false)
  // Thrown straight at his chest, it is his.
  const low = scene({ x: 9 })
  low.snap.press(0, 'yield')
  Object.assign(low.s.flight!, { loft: 0.2 })
  const f = low.s.flight!
  Object.assign(low.s.players[18], { x: (f.from.x + f.to.x) / 2, y: (f.from.y + f.to.y) / 2 })
  for (let n = 0; n < 600 && !low.s.picked && low.s.flight; n++) {
    Object.assign(low.s.players[18], { vx: 0, vy: 0, move: 'jump', action: 0.26 })
    low.s.left -= dt
    low.snap.step(dt)
  }
  assert.ok(low.s.picked)
})

test('the button is there only while he can still throw', () => {
  const { s } = scene()
  s.players[0].y = s.spot + 2
  s.passed = true
  assert.notEqual(yieldFor(s, 0), 'Throw away')
  assert.equal(yieldFor(s, 1), '')
  assert.equal(yieldFor(s, base(1)), '')
  assert.ok(EVENTS.includes('Intentional grounding'))
})

test('a guest sees the ball thrown away and the penalty for it, and may press the button', () => {
  const g = new Football({ drives: 2, huddle: 30 }, () => 0.5),
    guest = new Football({ drives: 2, huddle: 30 })
  g.join(1)
  g.ask(0, { do: 'kickoff' })
  const s = g.field
  for (const id of [0, 1]) g.ask(id, { do: 'lock', snap: s.snap })
  while (s.phase !== 'live') g.step(1 / 60)
  assert.equal(g.ask(0, { do: 'action', snap: s.snap, button: 'yield' }), '')
  assert.ok(s.flight?.away)
  assert.ok(accept(guest, 1, board(g, 1)))
  assert.equal(guest.field.flight?.away, true)
  assert.ok(Math.abs(guest.field.flight!.to.x - s.flight!.to.x) < 0.01)
  s.result = 'Intentional grounding'
  s.phase = 'dead'
  assert.ok(accept(guest, 1, board(g, 1)))
  assert.equal(guest.field.result, 'Intentional grounding')
})
test('a computer throws the ball away now and then when it is about to be sacked, and never against the rules', () => {
  let state = 5
  const g = new Football({ drives: 2, huddle: 30, quarter: 180 }, () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0
    return state / 4294967296
  })
  g.ask(0, { do: 'kickoff' })
  let throws = 0,
    away = 0
  for (let n = 0; n < 2_000_000 && throws < 1500; n++) {
    const s = g.field
    if (s.phase === 'over') g.ask(0, { do: 'kickoff' })
    s.seats[0].owner = -1
    s.seats[0].ready = true
    const was = s.phase
    g.step(was === 'live' ? 1 / 60 : 0.05)
    if (s.phase === 'over') s.seats[0].owner = 0
    if (was !== 'live' || s.phase !== 'dead' || !s.flight) continue
    throws++
    if (s.flight.away) away++
    assert.notEqual(s.result, 'Intentional grounding')
  }
  assert.ok(away > throws * 0.02 && away < throws * 0.25, `${away} of ${throws} that nobody caught`)
})
