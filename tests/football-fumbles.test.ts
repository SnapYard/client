import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Football } from '../src/core/football.ts'
import { control, loose, SIDE, team, type Field } from '../src/core/football/field.ts'
import { clock, kickState } from '../src/core/football/match.ts'
import { jarLoose, scramble } from '../src/core/football/fumble.ts'
import { nextDown, whistle } from '../src/core/football/drives.ts'
import { remember, replaySeconds } from '../src/core/football/moments.ts'
import { boxScore, scoring, tally } from '../src/core/football/stats.ts'
import { accept, board } from '../src/net/football.ts'
import { Film } from '../src/render/football/replay.ts'

const spec = { drives: 2, huddle: 30 }
const dt = 1 / 120

/** Start an actual snap with two human seats, then clear a lane for one hit. */
function lane(roll: number, arm = false) {
  const g = new Football(spec, () => roll)
  g.join(1)
  g.ask(0, { do: 'kickoff' })
  const s = g.field,
    snap = s.snap
  for (const id of [1, 0]) g.ask(id, { do: 'lock', snap })
  g.step(1.82)
  const hit = control(s, 2),
    by = arm ? 0 : 5
  s.carrier = by
  s.passed = !arm
  s.exchange = false
  for (const [i, p] of s.players.entries()) {
    Object.assign(p, {
      x: ((i % 11) - 5) * 2,
      y: i < 11 ? 6 : 38,
      vx: 0,
      vy: 0,
      move: 'idle',
      cool: 0,
      action: 0,
      link: -1,
    })
  }
  const y = arm ? 22 : 28
  Object.assign(s.players[by], { x: 0, y, vy: 5 })
  Object.assign(s.players[hit], { x: 0, y: y + 1.72, vy: -8 })
  return { g, s, hit, by, snap }
}
function collide(roll: number, arm = false) {
  const state = lane(roll, arm)
  const { g, snap } = state
  g.ask(1, { do: 'action', button: arm ? 'main' : 'skill', snap })
  if (arm) g.ask(0, { do: 'pass', target: 1, snap })
  g.step(dt)
  return state
}

test('A landed hard tackle spills 3%, contact during the throwing motion spills 10%, with one roll per hit', () => {
  for (const arm of [false, true]) {
    let spills = 0
    for (let j = 0; j < 1000; j++) {
      const { s, hit, by } = collide(j / 1000, arm)
      const b = loose(s)
      if (b) {
        spills++
        assert.equal(b.stripSack, arm)
        assert.equal(b.hit, hit)
        assert.equal(b.by, by)
        assert.ok(!s.hold && !s.flight)
        assert.equal(s.moment?.kind, 'Fumble')
        assert.equal(
          jarLoose(s, hit, arm, () => assert.fail('rerolled')),
          false,
        )
      } else assert.ok(arm ? s.flight : s.hold)
    }
    assert.equal(spills, arm ? 100 : 30)
  }
})
test('Ordinary hits, a diving sack and pressure without contact never jar the ball loose', () => {
  for (const arm of [false, true]) {
    const { s, g, snap } = lane(0, arm)
    g.ask(1, { do: 'action', button: 'main', snap })
    g.step(dt)
    assert.ok(s.hold)
    assert.equal(s.fumble, null)
  }
  const { s, g, snap, hit } = lane(0, true)
  const rusher = s.players[hit]
  rusher.y = 24.05
  g.ask(0, { do: 'pass', target: 1, snap })
  assert.equal(s.players[0].move, 'throw')
  rusher.x = 10
  g.step(0.12)
  assert.ok(s.flight)
  rusher.x = 0
  rusher.y = s.players[0].y + 1.4
  g.step(0.025)
  assert.ok(s.flight)
  assert.equal(s.fumble, null)
})

test('Both sides can switch toward the loose ball without taking over a teammate', () => {
  const { g, s, snap } = collide(0)
  const free = loose(s)!
  for (const [id, n] of [9, 20].entries()) {
    Object.assign(s.players[n], { x: free.x + free.vx * 0.21, y: free.y + free.vy * 0.21 })
    g.ask(id, { do: 'switch', snap })
    assert.equal(control(s, id * 2), n)
    const guest = new Football(spec)
    assert.ok(accept(guest, id, board(g, id)))
    assert.equal(control(guest.field, id * 2), n)
  }
  for (const id of [2, 3]) g.join(id)
  for (let i = 0; i < 4; i++) {
    g.ask(s.seats[i].owner, { do: 'switch', snap })
    assert.notEqual(control(s, i), control(s, i ^ 1))
  }
})

test('Live fumbles, pickups, returns and the box score survive the round trip to a guest', () => {
  for (const arm of [false, true]) {
    const { g, s, hit, by } = collide(0.02, arm)
    const guest = new Football(spec)
    const broken = board(g, 1)
    broken.play[17] = by
    assert.equal(accept(guest, 1, broken), false)
    let hops = 0
    for (let n = 0; n < 2100 && s.phase === 'live'; n++) {
      const before = loose(s)?.vz ?? 0
      g.step(dt)
      if (before < 0 && (loose(s)?.vz ?? 0) > 0) hops++
      if (n % 6 === 0) {
        assert.ok(accept(guest, 1, board(g, 1)))
        assert.equal(guest.field.fumble?.won, s.fumble?.won)
        assert.ok(Math.abs(guest.field.fumble!.x - s.fumble!.x) < 0.006)
      }
    }
    assert.ok(hops > 0)
    assert.equal(s.phase, 'dead')
    assert.ok(accept(guest, 1, board(g, 1)))
    assert.equal(guest.field.result, s.result)
    assert.equal(s.result, 'Fumble lost')
    assert.equal(s.moment?.kind, 'Fumble')
    const won = s.fumble!.won
    for (const { stats } of [guest, g]) {
      assert.equal(stats[0].team.turnovers, 1)
      assert.equal(stats[0].players[by].lost, 1)
      assert.equal(stats[1].players[hit].forced, 1)
      assert.equal(stats[1].players[hit].sacks, arm ? 1 : 0)
      assert.equal(stats[1].players[won].recoveries, 1)
      assert.equal(stats[0].players[0].picks, 0)
      assert.equal(stats[0].players[0].attempts, 0)
    }
    g.step(s.left + 0.1)
    assert.equal(s.fumble, null)
    assert.equal(s.offense, 1)
  }
})

/** Put a shirt on the ground ball only after it has bounced. */
function pickup(s: Field, shirt: number, yard = 27) {
  const b = loose(s)!
  while (b.age < 0.64) assert.equal(scramble(s, dt), null)
  b.x = 0
  b.y = yard
  b.vx = b.vy = 0
  Object.assign(s.players[shirt], { x: b.x, y: b.y, move: 'idle' })
  const raw = scramble(s, dt)
  assert.equal(s.carrier, shirt)
  assert.equal(s.fumble?.won, shirt)
  assert.equal(s.picked, team(shirt) !== s.offense)
  assert.equal(control(s, s.picked ? 2 : 0), shirt)
  return raw
}

test('A teammate can save the drive, a defender can return it, and the completion still counts', () => {
  for (const won of [3, 18]) {
    const { s, by } = collide(0)
    s.clock = clock(180)
    s.clock.period = 2
    s.catch = { who: by, opponent: -1, yard: 26, time: 0.2, hands: 0, sideline: false }
    assert.equal(pickup(s, won), null)
    s.players[won].y = won === 3 ? 39 : 19
    whistle(s, spec, 'Tackle')
    const book = boxScore()
    tally(book, s, 'Tackle', by, [])
    assert.equal(book[0].players[by].catches, 1)
    assert.equal(book[0].players[0].picks, 0)
    assert.equal(book[0].team.turnovers, team(won))
    assert.equal(book[team(won)].players[won].recoveries, 1)
    assert.equal(s.result, won === 3 ? 'First down' : 'Fumble lost')
    nextDown(s, spec)
    assert.equal(s.down, 1)
    assert.equal(s.offense, team(won))
    assert.equal(s.spot, won === 3 ? 39 : 81)
  }
})
test('Forward fumbles out of bounds cannot buy yards or score on their own', () => {
  for (const yard of [43, 19, 101, -1]) {
    const { s } = collide(0)
    const b = loose(s)!
    Object.assign(b, { x: SIDE - 0.01, y: yard, vx: 6, vy: 0 })
    const raw = scramble(s, dt)!
    assert.equal(b.won, -2)
    assert.equal(b.y, yard)
    whistle(s, spec, raw)
    if (yard === 101) {
      assert.equal(s.result, 'Touchback')
      assert.equal(s.ended, true)
    } else if (yard < 0) {
      assert.equal(s.result, 'Safety')
      assert.deepEqual(s.points, [0, 2])
    } else {
      assert.equal(s.result, 'Out of bounds')
      assert.equal(s.next, Math.floor(Math.min(b.spot, yard)))
      assert.equal(s.ended, false)
    }
  }
})
test('Scoop and score gives the defense the points and no extra offensive drive', () => {
  for (const mode of ['quick', 'timed', 'try']) {
    const { s } = collide(0)
    if (mode !== 'quick') {
      s.clock = clock(180)
      s.clock.period = 2
    }
    if (mode === 'try') s.unit = 'two'
    const raw = pickup(s, 18, -0.5)!
    whistle(s, spec, raw)
    const pts = mode === 'quick' ? 7 : mode === 'timed' ? 6 : 2
    assert.deepEqual(s.points, [0, pts])
    assert.equal(s.result, mode === 'try' ? 'Defensive two' : 'Fumble TD')
    assert.equal(scoring(s)?.side, 1)
    assert.equal(scoring(s)?.points, pts)
    assert.equal(s.moment?.kind, 'Fumble')
    nextDown(s, spec)
    if (mode === 'quick') {
      assert.equal(s.drive, 2)
      assert.equal(s.offense, 0)
    } else {
      assert.equal(s.unit, mode === 'try' ? 'kickoff' : 'point')
      assert.equal(s.offense, mode === 'try' ? 0 : 1)
    }
  }
})
test('A returner can fumble a kick or a pick back to the original team', () => {
  for (const kick of [false, true]) {
    const { s, by, hit } = lane(0)
    s.clock = clock(180)
    s.clock.period = 2
    s.picked = true
    s.carrier = hit
    if (kick) {
      s.unit = 'punt'
      s.kick = { ...kickState(), stage: 'return', caught: 68 }
    } else s.catch = { who: hit, opponent: -1, yard: 66, time: 1, hands: 0, sideline: false }
    s.players[by].move = 'rip'
    assert.ok(jarLoose(s, by, false, () => 0))
    assert.equal(pickup(s, 3, 30), null)
    s.players[3].y = 36
    whistle(s, spec, 'Tackle')
    const book = boxScore()
    tally(book, s, 'Tackle', kick ? 0 : 1, [])
    assert.deepEqual(
      book.map(c => c.team.turnovers),
      [kick ? 0 : 1, 1],
    )
    assert.equal(book[0].players[0].picks, kick ? 0 : 1)
    nextDown(s, spec)
    assert.equal(s.offense, 0)
    assert.equal(s.spot, 36)
    assert.equal(s.down, 1)
  }
})

test('Every fumble gets the impact in slow motion even after a bigger play or a long touchdown return', () => {
  for (const score of [false, true]) {
    const { s, by, hit } = lane(0)
    const film = new Film()
    const frame = () => {
      s.left -= 1 / 60
      film.record(s)
    }
    for (let i = 0; i < 60; i++) frame()
    remember(s, 'Interception', by, hit)
    s.players[hit].move = 'rip'
    assert.ok(jarLoose(s, hit, false, () => 0))
    for (let i = 0; i < 39; i++) {
      assert.equal(scramble(s, 1 / 60), null)
      frame()
    }
    const won = score ? 18 : 3
    assert.equal(pickup(s, won), null)
    for (let i = 0; i < (score ? 180 : 25); i++) {
      s.players[won].y += (score ? -9 : 8) / 60
      frame()
    }
    whistle(s, spec, score ? 'Pick six' : 'Tackle')
    film.record(s)
    assert.equal(film.highlights, 1)
    assert.equal(s.moment?.kind, 'Fumble')
    assert.ok(film.available(s))
    const seen = new Set<string>()
    for (let n = 0; n < Math.ceil((replaySeconds + 0.5) * 60); n++) {
      s.left -= 1 / 60
      film.update(s, 1 / 60)
      const shot = film.current
      if (!shot) continue
      if (shot.moment.kind === 'Return TD') seen.add('score')
      else {
        assert.equal(shot.moment.kind, 'Fumble')
        assert.equal(shot.moment.star, hit)
        const b = shot.field.fumble
        if (!b) seen.add('before')
        if (b?.won === -1 && Math.abs(shot.offset) < 0.1 && shot.speed < 0.5) seen.add('impact')
        if (b?.won === -1 && b.vz > 0 && b.age > 0.5) seen.add('bounce')
        if (b?.won === won) seen.add('pickup')
      }
    }
    assert.deepEqual([...seen], ['before', 'impact', 'bounce', 'pickup', ...(score ? ['score'] : [])])
    assert.equal(s.fumble!.won, won)
  }
})
