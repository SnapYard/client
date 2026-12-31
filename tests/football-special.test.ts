import assert from 'node:assert/strict'
import { blockedKick } from '../src/core/football/blocked.ts'
import { progressAtWhistle } from '../src/core/football/fumble.ts'
import { test } from 'node:test'
import { liveReach } from '../src/render/football/reception.ts'
import { kickSpot } from '../src/render/football/kick.ts'
import { grid, YARD } from '../src/render/football/scale.ts'
import { Film } from '../src/render/football/replay.ts'
import { Football } from '../src/core/football.ts'
import { control, distance, END, goalLength, LENGTH, qb, returner, team } from '../src/core/football/field.ts'
import {
  caughtKick,
  fieldKick,
  kickBall,
  kickerAt,
  trajectory,
  through,
  tune,
  meter,
} from '../src/core/football/kicking.ts'
import { width } from '../src/core/football/builds.ts'
import { align } from '../src/core/football/plays.ts'
import { newSeries } from '../src/core/football/clock.ts'
import { type Package } from '../src/core/football/match.ts'
import { board, accept } from '../src/net/football.ts'
const spec = { quarter: 180, drives: 2, huddle: 30 } as const,
  dt = 1 / 120
function ready(unit: Package, y = 35, lane = 0, people = 2, random = () => 0.5) {
  const g = new Football(spec, random)
  for (let n = 1; n < people; n++) g.join(n)
  g.ask(0, { do: 'kickoff' })
  const s = g.field
  newSeries(s, 1, y)
  s.wind = 0
  if (unit === 'kickoff' || unit === 'point') s.unit = unit
  else assert.equal(g.ask(1, { do: 'team', unit, snap: s.snap }), '')
  if (unit === 'kickoff' || unit === 'punt') assert.equal(g.ask(0, { do: 'return', lane, snap: s.snap }), '')
  align(s)
  for (const p of s.seats) if (p.owner >= 0) assert.equal(g.ask(p.owner, { do: 'lock', snap: s.snap }), '')
  assert.equal(s.phase, 'set')
  return g
}
function launch(g: Football, t = 0.9135, second = 0.49) {
  const s = g.field
  for (const [phase, elapsed] of [
    ['power', t],
    ['accuracy', second],
  ] as const) {
    g.step(elapsed)
    assert.equal(g.ask(1, { do: 'kick', snap: s.snap, phase, elapsed }), '')
  }
  assert.equal(s.phase, 'live')
}
function finish(g: Football, key = 100) {
  const s = g.field
  for (let n = 0; n < 2820 && s.phase === 'live'; n++) {
    if (s.kick && s.kick.elapsed >= key) {
      g.ask(0, { do: 'action', snap: s.snap, button: 'main' })
      key = 100
    }
    g.step(dt)
  }
  assert.equal(s.phase, 'dead')
  return s.result
}
test('two taps, direction and crosswind change the real arc, and only the kicker may set the meter', () => {
  const g = ready('field goal', 58),
    s = g.field
  assert.equal(goalLength(s), 59)
  assert.equal(meter(s, 0, 'power', 0), false)
  assert.ok(g.ask(1, { do: 'aim', by: NaN, snap: s.snap }))
  assert.ok(g.ask(0, { do: 'aim', by: 1, snap: s.snap }))
  assert.ok(g.ask(1, { do: 'kick', phase: 'accuracy', elapsed: 0.49, snap: s.snap }))
  launch(g)
  const k = s.kick!
  assert.equal(through(k), 'Good')
  assert.ok(trajectory(k, k.hang * 0.5).h > 9)
  assert.equal(finish(g), 'Field goal')
  assert.equal(s.points[1], 3)
  assert.ok(kickBall(s)!.h > 3.3)
  g.step(10)
  assert.deepEqual([s.unit, s.offense], ['kickoff', 1])
  const miss = ready('field goal', 56)
  launch(miss, 0.28)
  assert.equal(finish(miss), 'Short')
  miss.step(10)
  assert.deepEqual([miss.field.offense, miss.field.spot], [0, 51])
  const bad = ready('field goal', 59)
  launch(bad, 0.91, 0.85)
  assert.equal(finish(bad), 'Wide right')
  const wide = ready('field goal', 59)
  launch(wide, 0.91, 0.12)
  assert.equal(finish(wide), 'Wide left')
})
test('the ball can strike the crossbar or an upright. An accurate chip clears a rush that is picked up', () => {
  const g = ready('field goal', 66),
    s = g.field,
    k = s.kick!
  k.aim = 3.2 / (0.091 * goalLength(s))
  tune(s, k, 1, 0)
  assert.equal(through(k), 'Off the post')
  k.aim = 0
  k.wind = 13
  tune(s, k, 1, 0)
  assert.ok(trajectory(k, k.hang).x > 4)
  const drive = ready('field goal', 65)
  launch(drive)
  assert.equal(finish(drive, 0), 'Blocked kick')
  assert.ok(blockedKick(drive.field))
  assert.equal(drive.field.moment?.star, drive.field.kick!.jump)
  // The same jump on a chip gets there only when the rusher has won his gap.
  const beaten = ready('field goal', 82)
  launch(beaten, 0.58)
  assert.equal(finish(beaten, 0), 'Blocked kick')
  const chip = ready('field goal', 82, 0, 2, () => 0.9)
  launch(chip, 0.58)
  assert.equal(finish(chip, 0), 'Field goal')
  // From the 15, ten yards of end zone and a hold eight yards back.
  const extra = ready('point', 85)
  assert.deepEqual([goalLength(extra.field), LENGTH + END - kickerAt(extra.field)], [33, 33])
  launch(extra, 0.57)
  assert.equal(finish(extra), 'Extra point')
  assert.equal(extra.field.points[1], 1)
})
test('returner can take the 35 or bring it out. No time runs off until first touch', () => {
  const fair = ready('kickoff')
  launch(fair, 0.78)
  assert.equal(finish(fair, 1), 'Touchback')
  assert.equal(fair.field.clock.time, 180)
  assert.equal(fair.field.next, 35)
  const g = ready('kickoff', 35, 1, 4),
    s = g.field
  assert.equal(control(s, 0), returner(s))
  assert.notEqual(control(s, 0), control(s, 1))
  launch(g, 0.78)
  const guest = new Football(spec)
  for (let n = 0; n < 2100 && s.phase === 'live'; n++) {
    if (n % 13 === 0) {
      assert.ok(accept(guest, 1, board(g, 1)))
      assert.equal(guest.field.kick?.stage, s.kick?.stage)
      for (let i = 0; i < 22; i++)
        for (let j = i + 1; j < 22; j++) {
          const a = s.players[i],
            b = s.players[j]
          assert.ok(Math.hypot(a.x - b.x, a.y - b.y) >= width(s, i, j) - 0.001)
        }
    }
    if (!s.picked) assert.equal(s.clock.time, 180)
    g.step(dt)
  }
  assert.equal(s.result, 'Kick return')
  assert.ok(s.clock.time < 180)
  const spot = s.next
  assert.ok(spot > 0 && spot < 100)
  assert.equal(team(s.carrier), 0)
  g.step(10)
  assert.deepEqual([s.offense, s.down, s.spot, s.unit], [0, 1, spot, 'regular'])
})
test('both teams see the fair catch spot, including the last yard before the end zone', () => {
  for (const unit of ['punt', 'kickoff'] as const) {
    // A kickoff has no fair catch. Only the knee in the end zone is left of it.
    const spots = [
      [95, 5],
      [99.96, 1],
      [100.1, unit === 'punt' ? 20 : 35],
    ]
    for (const [yard, next] of unit === 'punt' ? spots : spots.slice(2)) {
      const g = ready(unit, unit === 'punt' ? 54 : 35),
        s = g.field,
        k = s.kick!
      launch(g, 0.74)
      // Aim the descending kick through chest height at the requested field coordinate.
      k.range = ((yard - k.from) * k.hang) / fieldKick(s).time
      assert.equal(finish(g, 1.55), yard < 100 ? 'Fair catch' : 'Touchback')
      assert.equal(s.next, next)
      if (unit === 'kickoff') assert.equal(s.clock.time, 180)
      else assert.ok(s.clock.time < 180)
      if (yard < 100) assert.ok(Math.abs(k.caught - yard) < 1e-6)
      const guest = new Football(spec)
      assert.ok(accept(guest, 1, board(g, 1)))
      assert.equal(guest.field.next, next)
      g.step(10)
      assert.deepEqual([s.offense, s.down, s.spot, s.line], [0, 1, next, next + 10])
      assert.ok(accept(guest, 1, board(g, 1)))
      assert.equal(guest.field.spot, next)
    }
  }
})
test('fair catch spot, end-zone punt, an unblocked return and a blocked punt produce different field positions', () => {
  const fair = ready('punt', 31)
  launch(fair, 0.73)
  assert.equal(finish(fair, 1.8), 'Fair catch')
  assert.ok(fair.field.next > 20 && fair.field.next < 34)
  const deep = ready('punt', 60)
  launch(deep)
  assert.equal(finish(deep), 'Touchback')
  assert.equal(deep.field.next, 20)
  const punt = ready('punt', 37)
  launch(punt)
  assert.equal(finish(punt), 'Punt return')
  assert.ok(punt.field.gain > 0)
  const block = ready('punt', 37, 2)
  launch(block)
  assert.equal(finish(block, -0.11), 'Blocked kick')
  // The next drive starts where the loose ball was brought down, well behind the line.
  const stop = progressAtWhistle(block.field)
  assert.equal(block.field.next, 100 - Math.floor(stop))
  assert.ok(block.field.next > 63)
})
test('an untouched kick travels past the returner, never into his gloves or through his helmet', () => {
  for (const [unit, y, aim] of [
    ['kickoff', 35, 0],
    ['punt', 55, 0.5],
    ['punt', 73, -0.65],
  ] as const) {
    const g = ready(unit, y),
      s = g.field,
      k = s.kick!
    k.aim = aim
    launch(g)
    assert.ok(fieldKick(s).deep)
    const p = s.players[returner(s)]
    let watched = false
    for (let n = 0; n < 1200 && s.phase === 'live'; n++) {
      g.step(dt)
      if (k.stage !== 'air') continue
      const b = trajectory(k)
      if (b.y > 95) {
        watched = true
        assert.notEqual(p.move, 'reach')
        assert.equal(liveReach(s), undefined)
        if (b.h < 2.8) assert.ok(distance(p, b) > 2)
      }
    }
    assert.ok(watched)
    assert.equal(s.result, 'Touchback')
    assert.ok(k.elapsed >= k.hang || trajectory(k).y >= 110)
    assert.equal(caughtKick(s), false)
    assert.equal(s.next, unit === 'punt' ? 20 : 35)
    const spot = kickSpot(s, 0)
    assert.ok(Math.hypot(spot.x - p.x * YARD, spot.z - grid(p.y)) > 1.7)
    s.left -= 0.12
    assert.ok(kickSpot(s, 0).z <= spot.z)
    // Even a ball that crosses the back line in flight must come to rest on the turf.
    s.left -= Math.max(0, k.hang - k.elapsed) + 0.92
    const stopped = kickSpot(s, 0)
    assert.ok(stopped.y <= 0.2)
    s.left -= 0.21
    assert.deepEqual(kickSpot(s, 0), stopped)
  }
})
test('a shorter kickoff is fielded in front of the pads on a return or a signaled end-zone catch', () => {
  for (const fair of [false, true]) {
    const g = ready('kickoff'),
      s = g.field,
      k = s.kick!
    launch(g, 0.78)
    const { point, time, deep } = fieldKick(s)
    assert.equal(deep, false)
    assert.ok(point.y >= 100)
    for (let i = 0; i < 1100 && s.phase === 'live' && k.stage !== 'return'; i++) {
      if (fair && k.elapsed > time - 0.15 && !k.fair) g.ask(0, { do: 'action', snap: s.snap, button: 'main' })
      g.step(dt)
    }
    assert.equal(caughtKick(s), fair)
    assert.equal(s.result, fair ? 'Touchback' : null)
    assert.equal(k.stage, fair ? 'down' : 'return')
    assert.equal(liveReach(s)?.player, returner(s))
    const p = s.players[returner(s)]
    assert.ok(Math.abs(p.x - point.x) < 0.08)
    assert.ok(p.y - k.caught > 0.55 && p.y - k.caught < 0.96)
    assert.ok(Math.abs(k.elapsed - time) < dt)
  }
})
test('bad kick data is ignored whole and an idle human kicker cannot strand a game', () => {
  const g = ready('punt', 36)
  const guest = new Football(spec)
  const b = board(g, 1)
  assert.ok(accept(guest, 1, b))
  b.clock[14] = 3
  assert.equal(accept(guest, 1, b), false)
  g.step(9)
  assert.equal(g.field.phase, 'live')
  assert.equal(g.field.carrier, qb(g.field))
  finish(g)
  assert.ok(accept(guest, 1, board(g, 1)))
})
test('a spike spends a down and stops time, a kneel surrenders one yard with the clock running', () => {
  for (const unit of ['spike', 'kneel'] as const) {
    const h = new Football(spec)
    h.join(1)
    h.ask(0, { do: 'kickoff' })
    const s = h.field
    newSeries(s, 0, 42)
    s.clock.running = true
    h.ask(0, { do: 'team', unit, snap: s.snap })
    for (const owner of [0, 1]) h.ask(owner, { do: 'lock', snap: s.snap })
    h.step(2)
    finish(h)
    assert.equal(s.clock.running, unit === 'kneel')
    h.step(9)
    assert.equal(s.down, 2)
    assert.equal(s.spot, unit === 'kneel' ? 41 : 42)
  }
})

test('going down in the end zone on a kickoff is a touchback until the runner brings it out', () => {
  for (const retreated of [false, true]) {
    const game = ready('kickoff')
    launch(game, 0.719)
    const s = game.field
    for (let i = 0; i < 1200 && s.kick?.stage !== 'return'; i++) game.step(dt)
    assert.equal(s.kick?.stage, 'return')
    const runner = s.players[s.carrier]
    s.kick!.caught = 101
    runner.y = retreated ? 99 : 101
    game.step(dt)
    runner.y = 101
    runner.x = 26.7
    runner.vx = 5
    game.step(dt)
    assert.equal(s.result, retreated ? 'Safety' : 'Touchback')
    assert.deepEqual(s.points, [0, retreated ? 2 : 0])
    if (!retreated) assert.equal(s.next, 35)
  }
})

test('onside kicks must travel ten yards, and reading the right lane helps the hands team', () => {
  for (const [power, lane, recover] of [
    [0.66, -1, true],
    [0.66, 1, false],
    [0.25, -1, false],
  ] as const) {
    const g = new Football(spec, () => 0.5),
      copy = new Football(spec)
    g.join(1)
    g.ask(0, { do: 'kickoff' })
    const s = g.field,
      onside = () => g.ask(1, { do: 'team', unit: 'onside', snap: s.snap })
    s.points = [24, 22]
    Object.assign(s.clock, { period: 4, time: 36, warned: true, notice: '' })
    s.wind = -6
    assert.ok(g.ask(0, { do: 'team', unit: 'onside', snap: s.snap }))
    assert.equal(onside(), '')
    assert.equal(g.ask(0, { do: 'return', lane, snap: s.snap }), '')
    for (const id of [0, 1]) g.ask(id, { do: 'lock', snap: s.snap })
    for (let i = 0; i < 5; i++) assert.equal(g.ask(1, { do: 'aim', by: 1, snap: s.snap }), '')
    launch(g, (power - 0.13) * 1.05)
    assert.ok(accept(copy, 1, board(g, 1)))
    assert.equal(copy.field.kick!.onside, true)
    assert.equal(finish(g, s.kick!.hang * 0.66), recover ? 'Onside recovered' : 'Kick secured')
    assert.equal(team(s.carrier), Number(recover))
    const mark = s.next
    if (power < 0.4) assert.ok(s.kick!.caught < 45)
    if (recover) assert.ok(mark >= 45)
    assert.equal(s.clock.time, 36)
    assert.ok(accept(copy, 0, board(g, 0)))
    g.step(9)
    assert.deepEqual([s.offense, s.spot, s.unit, s.down], [Number(recover), mark, 'regular', 1])
  }
})
function onside(random: () => number, lane: number) {
  const g = new Football(spec, random)
  g.join(1)
  g.ask(0, { do: 'kickoff' })
  const s = g.field,
    { snap } = s
  s.offense = 1
  s.points = [24, 22]
  Object.assign(s.clock, { period: 4, time: 36, warned: true, notice: '' })
  assert.equal(g.ask(1, { do: 'team', unit: 'onside', snap }), '')
  assert.equal(g.ask(0, { do: 'return', lane, snap }), '')
  for (const id of [0, 1]) assert.equal(g.ask(id, { do: 'lock', snap }), '')
  return g
}
test('even the best bounce cannot be recovered shy of ten yards, including on a guest screen', () => {
  for (const yards of [9.999, 10, 10.001]) {
    const g = onside(() => 0.5, -1),
      copy = new Football(spec)
    const s = g.field,
      k = s.kick!
    k.aim = 0.5
    k.wind = -6
    launch(g, (0.66 - 0.13) * 1.05)
    k.range = yards
    const legal = yards >= 10
    assert.equal(finish(g), legal ? 'Onside recovered' : 'Kick secured')
    assert.ok(accept(copy, 0, board(g, 0)))
    for (const view of [s, copy.field]) {
      assert.equal(view.kick!.caught >= 45, legal)
      assert.equal(team(view.carrier), Number(legal))
      assert.equal(view.next, legal ? 45 : 56)
    }
    g.step(9)
    assert.equal(s.offense, Number(legal))
    assert.equal(s.down, 1)
  }
})

test('onside recoveries stay near one in ten over varied aim, timing and lane coverage', () => {
  let state = 92017
  const random = () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296
  const error = () => random() + random() + random() - 1.5
  let recovered = 0,
    covered = 0,
    contested = 0
  const attempts = 800
  for (let i = 0; i < attempts; i++) {
    const g = onside(random, Math.floor(random() * 3) - 1)
    const s = g.field,
      k = s.kick!
    k.aim = Math.floor(random() * 21 - 10) / 10
    launch(g, 0.5565 + error() * 0.133, 0.49 + error() * 0.133)
    const lane = Math.max(-1, Math.min(1, Math.round(trajectory(k, k.hang).x / 6.2)))
    const keep = finish(g, random() < 0.18 ? 100 : k.hang * (0.7 + error() * 0.16)) === 'Onside recovered'
    if (keep) recovered++
    if (s.lane === lane) {
      covered++
      if (keep) contested++
    }
  }
  const rate = recovered / attempts
  assert.ok(rate > 0.06 && rate < 0.14, 'Recovery rate ' + rate)
  assert.ok(contested / covered < (recovered - contested) / (attempts - covered))
})

test('the receiving bot can schedule a late dive on a high bounce without losing a guest update', () => {
  const g = new Football(spec, () => 0.9999)

  g.ask(0, { do: 'difficulty', level: 'easy' })
  g.ask(0, { do: 'kickoff' })
  const s = g.field,
    copy = new Football(spec)
  s.points = [22, 24]
  Object.assign(s.clock, { period: 4, time: 31, warned: true, notice: '' })
  s.offense = 0
  assert.equal(g.ask(0, { do: 'team', unit: 'onside', snap: s.snap }), '')
  assert.equal(g.ask(0, { do: 'lock', snap: s.snap }), '')
  for (const [phase, elapsed] of [
    ['power', 0.15],
    ['accuracy', 0.49],
  ] as const) {
    g.step(elapsed)
    assert.equal(g.ask(0, { do: 'kick', phase, elapsed, snap: s.snap }), '')
  }
  assert.ok(s.kick!.leap > 2.5)
  assert.ok(accept(copy, 0, board(g, 0)))
  assert.equal(finish(g), 'Kick secured')
})

test('a long scoring kick shows the plant and the uprights inside one highlight', () => {
  const g = ready('field goal', 64)
  const f = new Film()
  g.observe = s => f.record(s)
  launch(g)
  assert.equal(finish(g), 'Field goal')
  const s = g.field
  assert.equal(f.highlights, 1)
  s.phase = 'over'
  f.showHighlights(s, s.snap)
  const stages: string[] = []
  for (let j = 0; j < 850 && f.manual; j++) {
    f.update(s, dt)
    const shot = f.current
    if (!shot) continue
    if (shot.start) stages.push(shot.field.kick!.stage)
    assert.equal(shot.result, 'Field goal')
  }
  assert.deepEqual(stages, ['approach', 'air'])
  assert.equal(f.manual, false)
})

test('a kickoff and a punt can both be run back for six with the carrier still in front of the line', () => {
  for (const unit of ['kickoff', 'punt'] as const) {
    const g = ready(unit, 35),
      s = g.field
    launch(g, 0.36)
    for (let n = 0; n < 800 && s.kick?.stage !== 'return' && s.phase === 'live'; n++) g.step(dt)
    assert.equal(s.kick!.stage, 'return')
    const p = s.players[s.carrier]
    Object.assign(p, { x: 0, y: 0.53, vx: 0, vy: -8 })
    g.step(dt)
    assert.equal(s.result, 'Return TD')
    assert.ok(p.y > 0)
    assert.deepEqual(s.points, [6, 0])
    assert.equal(s.gain, Math.round(s.kick!.caught))
  }
})
