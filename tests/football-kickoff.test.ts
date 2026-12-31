// The landing-zone kickoff: where everybody stands, who may move and when, and every spot it can end on.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Football } from '../src/core/football.ts'
import { actionFor, control, pos, qb, returner, SIDE, team, type Field } from '../src/core/football/field.ts'
import { fieldKick, kickOption, launch, powerFor, powerTarget, tee, tune } from '../src/core/football/kicking.ts'
import {
  COVER_LINE,
  isReturner,
  MIDFIELD,
  pitch,
  released,
  SETUP_BACK,
  SETUP_LINE,
  ZONE,
} from '../src/core/football/landing.ts'
import { align } from '../src/core/football/plays.ts'
import { newSeries } from '../src/core/football/clock.ts'
import { Snap } from '../src/core/football/snap.ts'
import { timedScore } from '../src/core/football/score.ts'
import { board, accept } from '../src/net/football.ts'

const spec = { quarter: 180, drives: 2, huddle: 30 } as const,
  dt = 1 / 120
/** The numbers are twelve yards in from the sideline. Hash marks sit in line with the posts. */
const NUMBERS = SIDE - 12,
  HASH = 3.08
/** Side 1 kicks to side 0, whose first seat is a person. */
function ready(spot = 35, people = 2) {
  const g = new Football(spec, () => 0.5)
  for (let n = 1; n < people; n++) g.join(n)
  g.ask(0, { do: 'kickoff' })
  const s = g.field
  newSeries(s, 1, spot)
  s.unit = 'kickoff'
  s.wind = 0
  align(s)
  for (const p of s.seats) if (p.owner >= 0) assert.equal(g.ask(p.owner, { do: 'lock', snap: s.snap }), '')
  assert.equal(s.phase, 'set')
  return g
}
/** Kicks it so that the ball would first touch the turf on this yard. */
function kick(g: Football, land: number, x = 0) {
  const s = g.field
  for (const phase of ['power', 'accuracy'] as const) {
    g.step(0.49)
    assert.equal(g.ask(1, { do: 'kick', snap: s.snap, phase, elapsed: 0.49 }), '')
  }
  const k = s.kick!
  tune(s, k, powerFor(s, land), 0)
  k.range = land - k.from
  k.drift = x
  return k
}
function play(g: Football, each?: () => void) {
  for (let n = 0; n < 3000 && g.field.phase === 'live'; n++) {
    each?.()
    g.step(dt)
  }
  assert.equal(g.field.phase, 'dead')
  return [g.field.result, g.field.next]
}
const press = (g: Football) => g.ask(0, { do: 'action', snap: g.field.snap, button: 'main' })
/** Keeps both returners away from the ball. */
const clear = (s: Field) => () => {
  for (const i of [9, 10]) Object.assign(s.players[i], { x: 24, y: 88 + i, vx: 0, vy: 0 })
}

test('both lines are spread as the rule asks, from the 35 and after a safety', () => {
  for (const spot of [35, 20]) {
    const s = ready(spot).field
    const cover = s.players.filter((_, i) => team(i) === 1 && i !== qb(s))
    assert.equal(cover.length, 10)
    const ballSide = s.players[qb(s)]
    assert.ok(ballSide.y < spot)
    for (const p of cover) assert.ok(Math.abs(p.y - COVER_LINE) < 1 && p.y <= COVER_LINE)
    for (const side of [-1, 1]) {
      const x = cover.map(p => p.x * side)
      assert.ok(x.filter(v => v > NUMBERS && v < SIDE).length >= 2)
      assert.ok(x.filter(v => v > HASH && v < NUMBERS).length >= 2)
    }
    assert.ok(cover.filter(p => Math.abs(p.x) < HASH).length >= 2)

    const rest = s.players.filter((_, i) => team(i) === 0)
    const setup = rest.filter(p => p.y >= SETUP_LINE && p.y <= SETUP_BACK)
    assert.equal(setup.length, 9)
    const front = setup.filter(p => p.y < SETUP_LINE + 1),
      off = setup.filter(p => p.y >= SETUP_LINE + 1)
    assert.ok(front.length >= 5 && off.length <= 4)
    assert.ok(front.some(p => Math.abs(p.x) < HASH))
    for (const side of [-1, 1]) {
      assert.ok(front.some(p => p.x * side > HASH && p.x * side < NUMBERS))
      assert.ok(front.some(p => p.x * side > NUMBERS))
      assert.ok(setup.filter(p => p.x * side > HASH).length >= 3)
      assert.ok(off.filter(p => p.x * side > HASH && p.x * side < NUMBERS).length <= 2)
    }
    assert.ok(off.filter(p => Math.abs(p.x) < HASH).length <= 2)
    // The two returners wait in the landing zone, on either side.
    assert.deepEqual(
      rest.filter(p => p.y >= ZONE).map(p => Math.sign(p.x)),
      [-1, 1],
    )
  }
})

test('nobody in either line moves until the ball lands or is caught, and the kicker stays short of midfield', () => {
  for (const [spot, land, x] of [
    [35, 97, 8],
    [35, 84, 0],
    [20, 92, -9],
  ]) {
    const g = ready(spot),
      s = g.field
    const start = s.players.map(p => ({ x: p.x, y: p.y }))
    const k = kick(g, land, x)
    let held = 0
    while (s.phase === 'live' && !released(k)) {
      for (const [i, p] of s.players.entries()) {
        if (i === qb(s)) assert.ok(p.y < MIDFIELD)
        else if (!isReturner(s, i)) assert.deepEqual({ x: p.x, y: p.y }, start[i])
      }
      held++
      g.step(dt)
    }
    assert.ok(held > 200)
    for (let n = 0; n < 60; n++) g.step(dt)
    const moved = s.players.filter(
      (p, i) => i !== qb(s) && !isReturner(s, i) && Math.hypot(p.x - start[i].x, p.y - start[i].y) > 0.5,
    )
    assert.ok(moved.length >= 18, `${moved.length} set off`)
  }
})

test('every way a kick can end gives the spot in the rule', () => {
  for (const [spot, penalty] of [
    [35, 40],
    [20, 50],
  ]) {
    // Short of the zone. The two men there leave it alone.
    let g = ready(spot)
    kick(g, 78)
    assert.deepEqual(play(g), ['Short', penalty])
    // A yard into the zone is a good kick, and it has to be returned.
    g = ready(spot)
    let k = kick(g, 81)
    assert.equal(play(g)[0], 'Kick return')
    assert.ok(k.caught >= ZONE - 2)
    // Out of bounds on the fly, and after a bounce.
    g = ready(spot)
    kick(g, 92, 31)
    assert.deepEqual(play(g), ['Kick out of bounds', penalty])
    g = ready(spot)
    k = kick(g, 88, 25.5)
    assert.ok(Math.abs(pitch(k).x) < SIDE)
    assert.deepEqual(play(g, clear(g.field)), ['Kick out of bounds', penalty])
    // Into the end zone in the air and left alone.
    g = ready(spot)
    kick(g, 110)
    assert.deepEqual(play(g), ['Touchback', 35])
    // Down in the landing zone first, then over the goal line and nobody goes near it.
    g = ready(spot)
    k = kick(g, 98)
    clear(g.field)()
    const far = play(g, clear(g.field))
    assert.ok(k.elapsed > k.hang)
    assert.equal(far[0], 'Kick return')
    // Whoever picks it up there at last can still go down for the 20.
    g = ready(spot)
    k = kick(g, 98)
    play(g, () => {
      if (k.stage === 'air' && k.elapsed < k.hang + 1.5) clear(g.field)()
      else if (actionFor(g.field, g.field.carrier) === 'Take a knee') press(g)
    })
    assert.ok(k.caught >= 100)
    assert.deepEqual([g.field.result, g.field.next], ['Touchback', 20])
  }
})

test('a returner in the end zone may take a knee before or after the catch, until he leaves it', () => {
  for (const when of ['before', 'after'] as const) {
    const g = ready(),
      s = g.field,
      k = kick(g, 103)
    assert.ok(fieldKick(s).point.y >= 100)
    const end = play(g, () => {
      if (when === 'before' && k.stage === 'air' && k.elapsed > 1 && !k.fair) {
        assert.equal(kickOption(s, 0), 'Take a knee')
        press(g)
        assert.equal(kickOption(s, 0), 'Knee called')
      }
      if (when === 'after' && k.stage === 'return') {
        assert.equal(actionFor(s, s.carrier), 'Take a knee')
        press(g)
      }
    })
    assert.deepEqual(end, ['Touchback', 35])
    assert.equal(s.clock.time, when === 'before' ? 180 : s.clock.time)
    assert.equal(s.points[0] + s.points[1], 0)
    assert.equal(
      g.stats[0].players.reduce((n, p) => n + p.returns, 0),
      0,
    )
  }
  // Out and back in again: no knee, and going down there is a safety.
  const g = ready(),
    s = g.field,
    k = kick(g, 103)
  while (k.stage !== 'return') g.step(dt)
  const p = s.players[s.carrier]
  p.y = 99
  g.step(dt)
  p.y = 102
  press(g)
  g.step(dt)
  assert.equal(s.phase, 'live')
  p.x = 26.7
  p.vx = 5
  g.step(dt)
  assert.equal(s.result, 'Safety')
})

test('there is no fair catch in the landing zone, and a punt still has one', () => {
  const g = ready(),
    s = g.field,
    k = kick(g, 94)
  const end = play(g, () => {
    if (k.stage !== 'air') return
    assert.equal(kickOption(s, 0), '')
    press(g)
    assert.equal(k.fair, false)
  })
  assert.equal(end[0], 'Kick return')
  newSeries(s, 1, 50)
  s.unit = 'punt'
  s.phase = 'set'
  tee(s)
  align(s)
  // Only a signal while the ball is in the air counts.
  assert.equal(kickOption(s, 0), '')
  tune(s, s.kick!, 0.5, 0)
  Object.assign(s.kick!, { stage: 'air', elapsed: 1 })
  assert.equal(kickOption(s, 0), 'Fair catch')
})

test('the ball goes to the returner on its side, and two people on one team never share a player', () => {
  for (const x of [-9, 9]) {
    const g = ready(35, 4),
      s = g.field,
      guest = new Football(spec)
    kick(g, 96, x)
    assert.equal(returner(s), x < 0 ? 9 : 10)
    let n = 0
    const end = play(g, () => {
      assert.notEqual(control(s, 0), control(s, 1))
      if (n++ % 7 === 0) {
        assert.ok(accept(guest, 1, board(g, 1)))
        assert.equal(returner(guest.field), returner(s))
        assert.equal(released(guest.field.kick!), released(s.kick!))
      }
    })
    assert.equal(end[0], 'Kick return')
    assert.equal(s.carrier, returner(s))
    assert.ok(accept(guest, 1, board(g, 1)))
    assert.deepEqual([guest.field.result, guest.field.next], end)
  }
})

test('short kicks and knees reach a guest with the same result and spot', () => {
  for (const [land, knee] of [
    [75, false],
    [103, true],
  ] as const) {
    const g = ready(),
      s = g.field,
      guest = new Football(spec),
      k = kick(g, land)
    const end = play(g, () => {
      if (knee && k.elapsed > 1 && !k.fair) press(g)
    })
    assert.ok(accept(guest, 1, board(g, 1)))
    assert.deepEqual([guest.field.result, guest.field.next], end)
    g.step(10)
    assert.deepEqual([s.offense, s.down, s.spot], [0, 1, end[1]])
  }
})

test('gold on the power meter lands a straight kick in the zone from either tee', () => {
  for (const spot of [35, 20]) {
    const s = ready(spot).field,
      k = s.kick!
    s.wind = k.wind = 0
    tune(s, k, powerTarget(s), 0)
    assert.ok(pitch(k).y >= 90 && pitch(k).y < 100, String(pitch(k).y))
    tune(s, k, 0.05, 0)
    assert.ok(pitch(k).y < ZONE)
    tune(s, k, 1, 0)
    assert.ok(pitch(k).y >= (spot === 35 ? 100 : 98))
  }
})

test('the computer kicks to be returned, and drives start about where they do in real games', () => {
  let state = 90210
  const random = () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296
  for (const level of ['easy', 'medium', 'hard'] as const) {
    const starts: number[] = [],
      ends: Record<string, number> = {}
    const N = 300
    for (let n = 0; n < N; n++) {
      const g = new Football(spec, random)
      g.ask(0, { do: 'kickoff' })
      const s = g.field
      for (const p of s.seats) p.owner = -1
      s.level = level
      newSeries(s, n % 2, 35)
      s.unit = 'kickoff'
      s.wind = Math.round(9 * Math.sin(n))
      s.phase = 'set'
      tee(s)
      align(s)
      const snap = new Snap(s, random)
      launch(s, random)
      s.phase = 'live'
      s.left = 22
      s.carrier = qb(s)
      assert.ok(s.kick!.range > 20 && s.kick!.range <= 80 && s.kick!.hang <= 5)
      assert.ok(Math.abs(s.kick!.aim) <= 1)
      let r = null
      for (let i = 0; i < 4000 && !r; i++) {
        s.left = Math.max(0, s.left - dt)
        r = snap.step(dt)
      }
      assert.ok(r)
      timedScore(s, r)
      ends[s.result!] = (ends[s.result!] ?? 0) + 1
      if (!s.fumble && s.result !== 'Return TD') starts.push(s.next)
    }
    const mean = starts.reduce((a, b) => a + b, 0) / starts.length
    const share = (k: string) => (ends[k] ?? 0) / N
    assert.ok(mean > 29 && mean < 34, `${level}: ${mean}`)
    assert.ok(share('Kick return') > 0.68 && share('Kick return') < 0.9, JSON.stringify(ends))
    assert.ok(share('Touchback') > 0.08 && share('Touchback') < 0.28, JSON.stringify(ends))
    assert.ok(share('Short') + share('Kick out of bounds') < 0.07, JSON.stringify(ends))
    assert.ok(share('Return TD') < 0.02, JSON.stringify(ends))
    assert.equal(ends['Fair catch'], undefined)
  }
})

test('a person returning does not have the ball left for a touchback that he could run out', () => {
  const g = ready(),
    s = g.field
  kick(g, 103)
  assert.equal(fieldKick(s).deep, false)
  s.seats[0].owner = -1
  assert.equal(fieldKick(s).deep, true)
  assert.equal(pos(returner(s)), 10)
})
