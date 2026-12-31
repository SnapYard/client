import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Football } from '../src/core/football.ts'
import { nextDown, whistle } from '../src/core/football/drives.ts'
import {
  qb,
  empty,
  assigned,
  captain,
  side,
  pos,
  control,
  throwing,
  actionFor,
  jumpNow,
  at,
  slot,
  START,
  LENGTH,
  GAIN,
  SIDE,
  END,
  TEAMS,
  LIMIT,
  winner,
  type Field,
} from '../src/core/football/field.ts'
import { align, route, pattern } from '../src/core/football/plays.ts'
import { Snap } from '../src/core/football/snap.ts'
import { Front } from '../src/core/football/front.ts'
import { width } from '../src/core/football/builds.ts'
import { attack, defense } from '../src/core/football/book.ts'
const spec = { drives: 2, huddle: 30 }
const step = 1 / 120
function winPlay(p: Field, yards: number) {
  p.players[p.carrier].y = p.spot + yards
  whistle(p, spec, p.spot + yards >= 100 ? 'Touchdown' : 'Tackle')
  return nextDown(p, spec)
}
function start() {
  const game = new Football(spec, () => 0)
  assert.equal(game.ask(0, { do: 'kickoff' }), '')
  align(game.field)
  return game
}

test('the whole field is measured from goal line to goal line', () => {
  assert.equal(LENGTH, 100)
  assert.equal(LENGTH + END * 2, 120)
  assert.equal(SIDE * 2, 160 / 3)
  assert.deepEqual(TEAMS, ['Tides', 'Sparks'])
  const s = start().field
  assert.deepEqual([s.spot, s.line, s.down], [25, 35, 1])
  winPlay(s, 9.999)
  assert.deepEqual([s.spot, s.line, s.down], [34, 35, 2])
  winPlay(s, -7)
  assert.deepEqual([s.spot, s.line, s.down], [27, 35, 3])
  winPlay(s, 0)
  winPlay(s, 8)
  assert.deepEqual([s.spot, s.line, s.down, s.result], [35, 45, 1, 'First down'])
  winPlay(s, 61)
  assert.deepEqual([s.spot, s.line, s.down], [96, 100, 1])
  winPlay(s, 3.9999)
  assert.equal(s.points[0], 0)
  winPlay(s, 1)
  assert.equal(s.result, 'Touchdown')
  assert.deepEqual(s.points, [7, 0])
  assert.equal(s.yards[0], 75)
  assert.deepEqual([s.spot, s.line, s.down, s.offense], [25, 35, 1, 1])
})
test('incomplete passes return to the spot, the fourth miss turns it over, a safety earns the other team two', () => {
  const s = start().field
  for (let k = 0; k < 4; k++) {
    s.players[s.carrier].y = 20
    whistle(s, spec, 'Incomplete')
    assert.equal(s.gain, 0)
    assert.equal(s.result, k < 3 ? 'Incomplete' : 'Turnover on downs')
    nextDown(s, spec)
  }
  assert.equal(s.drive, 1)
  assert.equal(s.offense, 1)
  s.carrier = qb(s)
  s.players[s.carrier].y = -1
  whistle(s, spec, 'Safety')
  assert.deepEqual(s.points, [2, 0])
  assert.equal(s.ended, true)
})
test('overtime gives each team a snap from the 12, compares yards, and repeats exact ties', () => {
  const s = start().field
  for (let n = 0; n < 4; n++) {
    assert.equal(s.offense, n % 2)
    assert.equal(s.spot, START)
    assert.ok(winPlay(s, LENGTH - START))
  }
  assert.deepEqual(s.points, [14, 14])
  assert.deepEqual([s.spot, s.line, s.down, s.drive], [88, 100, 1, 4])
  assert.ok(winPlay(s, 8))
  assert.ok(winPlay(s, 8))
  assert.equal(s.drive, 6)
  assert.ok(winPlay(s, 6))
  assert.equal(winPlay(s, 10), false)
  assert.equal(s.phase, 'over')
  assert.equal(winner(s), 1)
})
test('a full room needs both players to consent to a trade, every empty seat belongs to a bot', () => {
  const g = new Football(spec)
  for (let id = 1; id <= 5; id++) g.join(id)
  const seats = () => g.field.seats.map(p => p.owner)
  assert.deepEqual(seats(), [0, 2, 1, 3])
  assert.ok(g.ask(3, { do: 'kickoff' }))
  assert.ok(g.ask(2, { do: 'difficulty', level: 'hard' }))
  assert.ok(g.ask(0, { do: 'position', seat: 4 }))
  g.ask(2, { do: 'position', seat: 2 })
  assert.deepEqual(seats(), [0, 2, 1, 3])
  g.ask(1, { do: 'position', seat: 1 })
  assert.deepEqual(seats(), [0, 1, 2, 3])
  assert.ok(g.field.seats.every(p => p.trade === -1))
  g.leave(2)
  assert.deepEqual(seats(), [0, 1, -1, 3])
  assert.equal(g.ask(3, { do: 'position', seat: 2 }), '')
  assert.deepEqual(seats(), [0, 1, 3, -1])
  g.ask(0, { do: 'difficulty', level: 'hard' })
  g.ask(0, { do: 'kickoff' })
  const f = g.field
  assert.equal(f.level, 'hard')
  assert.equal(f.seats.length, 4)
  assert.equal(f.players.length, 22)
  assert.ok(g.ask(1, { do: 'call', play: 1, snap: f.snap }))
  assert.equal(slot(f, 3), 2)
  assert.equal(assigned(f, 0), 0)
  assert.equal(assigned(f, 1), 1)
  assert.ok(g.ask(0, { do: 'call', snap: f.snap, play: attack.length }))
  assert.ok(g.ask(3, { do: 'call', snap: f.snap, play: defense.length }))
  g.ask(0, { do: 'pass', snap: f.snap, target: 1 })
  g.ask(1, { do: 'action', snap: f.snap, button: 'main' })
  assert.equal(f.flight, null)
  assert.ok(f.players.every(p => p.move === 'idle'))
  assert.ok(g.ask(3, { do: 'role', snap: f.snap, unit: 'defend', role: 11 }))
})
test('solo QB, free defensive choice, and two independent jobs, including the line', () => {
  const g = new Football(spec, () => 0.43)
  const role = (id: number, unit: 'attack' | 'defend', n: number) =>
    g.ask(id, { do: 'role', snap: g.field.snap, unit, role: n })
  assert.ok(role(0, 'attack', 1))
  for (let n = 0; n < 11; n++) {
    assert.equal(role(0, 'defend', n), '')
    assert.equal(g.field.seats[0].defend, n)
  }
  g.join(1)
  g.join(2)
  assert.equal(role(0, 'attack', 1), '')
  assert.equal(g.field.seats[0].attack, 0, 'a request is not a trade')
  assert.equal(role(2, 'attack', 0), '')
  assert.deepEqual(
    g.field.seats.slice(0, 2).map(a => a.attack),
    [1, 0],
  )
  for (const n of [2, 3, 4, 5, 6, 7, 8, 9, 10]) {
    assert.equal(role(0, 'attack', n), '')
    assert.equal(g.field.seats[0].attack, n)
  }
  assert.equal(role(2, 'attack', 4), '')
  assert.equal(g.ask(0, { do: 'kickoff' }), '')
  assert.equal(captain(g.field, 0), 0)
  assert.deepEqual(
    g.field.seats.slice(0, 2).map(a => a.attack),
    [10, 4],
  )
  assert.ok(role(0, 'defend', 3), 'wrong side of the ball')
  assert.equal(role(2, 'attack', 0), '')
  assert.equal(captain(g.field, 0), 1, 'human QB takes play calls')
  g.leave(2)
  assert.equal(g.field.seats[0].attack, 0)
  assert.equal(captain(g.field, 0), 0)
})
test('ready belongs to the player across new plays, flips, personal assignments and mandatory handoffs', () => {
  const g = new Football(spec, () => 0)
  for (const id of [1, 2, 3]) g.join(id)
  g.ask(0, { do: 'kickoff' })
  const s = g.field,
    { snap } = s
  for (const [id, unit, role] of [
    [2, 'attack', 5],
    [3, 'defend', 8],
  ] as const) {
    assert.equal(g.ask(id, { do: 'role', unit, role, snap }), '')
    assert.equal(g.ask(id, { do: 'adjust', choice: 1, snap }), '')
    assert.equal(g.ask(id, { do: 'lock', snap }), '')
  }
  for (const id of [0, 1]) {
    assert.equal(g.ask(id, { do: 'call', play: 2, flip: true, snap }), '')
    const partner = s.seats[slot(s, id + 2)]
    assert.ok(partner.ready)
    assert.equal(partner.change, 1)
  }
  assert.equal(g.ask(0, { do: 'call', play: 16, snap }), '')
  assert.equal(s.seats[1].change, 0)
  assert.ok(s.seats[1].ready)
  assert.equal(g.ask(1, { do: 'role', unit: 'defend', role: 2, snap }), '')
  assert.ok(s.seats[3].ready)
  assert.equal(g.ask(3, { do: 'lock', snap }), '')
  assert.ok(!s.seats[3].ready)
  for (const id of [0, 1, 3]) assert.equal(g.ask(id, { do: 'lock', snap }), '')
  assert.equal(s.phase, 'set')
  assert.ok(s.exchange)
  assert.equal(s.calls[0], 16)
})
test('solo calls wait, routes mirror, a new teammate may change assignments or leave before the snap', () => {
  const g = start(),
    s = g.field,
    { snap } = s
  g.step(180)
  assert.equal(s.phase, 'huddle')
  assert.equal(s.left, spec.huddle)
  const first = route(s, 1)
  assert.equal(g.ask(0, { do: 'call', snap, play: 0, flip: true }), '')
  assert.deepEqual(
    route(s, 1),
    first.map(p => at(-p.x, p.y)),
  )
  g.join(1)
  assert.equal(g.ask(1, { do: 'position', seat: 1 }), '')
  assert.ok(g.ask(0, { do: 'position', seat: 3 }))
  assert.equal(g.ask(0, { do: 'call', snap, play: 8 }), '')
  assert.equal(g.ask(0, { do: 'lock', snap }), '')
  assert.equal(g.ask(1, { do: 'adjust', snap, choice: 2 }), '')
  assert.equal(pattern(s, 1), 'slant')
  assert.equal(s.calls[0], 8)
  assert.equal(s.phase, 'huddle')
  assert.equal(g.ask(0, { do: 'call', snap, play: 6 }), '')
  assert.ok(!s.seats[0].ready)
  assert.equal(g.ask(1, { do: 'role', snap, unit: 'attack', role: 5 }), '')
  assert.equal(g.ask(1, { do: 'adjust', snap, choice: 1 }), '')
  assert.equal(g.ask(0, { do: 'call', snap, play: 16 }), '')
  assert.equal(s.seats[1].change, 0)
  assert.ok(g.ask(1, { do: 'adjust', snap, choice: 3 }))
  g.ask(0, { do: 'lock', snap })
  g.leave(1)
  assert.equal(g.field.phase, 'set')
  assert.equal(g.newPlayers.size, 0)
  assert.ok(g.ask(0, { do: 'call', play: 2, snap }))
})
test('a clock prevents multiplayer stalemates, and a player reclaiming a bot starts on its side', () => {
  const g = start(),
    s = g.field
  g.join(1)
  const seat = slot(s, 1)
  assert.equal(side(seat), 1)
  for (let i = 0; i < (spec.huddle + 1.83) * 120; i++) g.step(step)
  assert.equal(s.phase, 'live')
  assert.equal(g.newPlayers.size, 0)
  assert.equal(throwing(s, 0), true)
  assert.ok(g.ask(0, { do: 'pass', snap: s.snap, target: 6 }))
  assert.ok(g.ask(0, { do: 'pass', snap: s.snap, target: 1.5 }))
  assert.ok(g.ask(0, { do: 'steer', snap: s.snap, x: 1.1, y: 0 }))
  g.ask(0, { do: 'action', button: 'main', snap: s.snap - 1 })
  assert.equal(s.flight, null)
  g.ask(0, { do: 'action', button: 'main', snap: s.snap })
  assert.ok(s.flight)
  assert.equal(actionFor(s, control(s, 0)), 'Jump')
  assert.equal(actionFor(s, control(s, seat)), 'Intercept')
  g.leave(1)
  assert.equal(s.seats[seat].owner, -1)
  g.join(1)
  assert.equal(s.seats[seat].owner, 1)
  assert.equal(g.newPlayers.has(1), true)
})
test('one forward pass, no throwing past the line, catch control and burst cooldown', () => {
  const s = start().field,
    snap = new Snap(s, () => 0.8)
  s.phase = 'live'
  s.left = LIMIT
  snap.press(0, 'burst')
  assert.ok(s.players[0].boost > 0)
  s.players[0].boost = 0
  snap.press(0, 'burst')
  assert.equal(s.players[0].boost, 0)
  s.players[0].y = s.spot + 0.9
  snap.pass(0, 3)
  assert.equal(s.flight, null)
  snap.step(step)
  assert.equal(actionFor(s, 0), 'Juke')
  snap.press(0, 'main')
  assert.equal(s.flight, null)
  assert.equal(s.players[0].move, 'juke')
  s.players[0].y = s.spot - 1.5
  snap.pass(0, 1)
  assert.equal(s.flight, null)
  s.carrier = 1
  assert.equal(control(s, 0), 1)
  s.seats[1].owner = 1
  assert.equal(control(s, 0), 0)
  assert.equal(actionFor(s, 0), 'Block')
  const b = start().field
  b.phase = 'live'
  b.left = LIMIT
  const play = new Snap(b, () => 0.47)
  play.pass(0, 3)
  assert.equal(b.flight?.target, 3)
  play.pass(0, 5)
  assert.equal(b.flight?.target, 3)
  assert.equal(control(b, 0), 3)
})
test('a held rollout does not pull the new receiver off the pass, but a new direction takes control', () => {
  const setup = () => {
    const game = start(),
      s = game.field,
      snap = new Snap(s, () => 0.83)
    s.phase = 'live'
    s.left = LIMIT
    snap.steer(0, 1, 0)
    snap.press(0, 'main')
    return { s, snap }
  }
  const shot = setup(),
    auto = setup(),
    change = setup()
  for (let n = 0; n < 20; n++) {
    shot.snap.steer(0, 1, 0)
    change.snap.steer(0, -1, 0)
    for (const { s, snap } of [shot, auto, change]) {
      s.left -= step
      snap.step(step)
    }
  }
  assert.equal(control(shot.s, 0), 1)
  assert.deepEqual(shot.s.players[1], auto.s.players[1])
  assert.ok(change.s.players[1].vx < -4)
  assert.notDeepEqual(change.s.players[1], shot.s.players[1])
  const { s } = shot,
    f = s.flight!
  Object.assign(s.players[1], f.to)
  f.age = f.duration - 0.3
  assert.ok(jumpNow(s, 1))
  assert.ok(!jumpNow(s, 0))
  shot.snap.press(0, 'main')
  assert.ok(!jumpNow(s, 1))
})

test('a blocker can engage one defender at a time and the defender can swim free', () => {
  const s = start().field
  const p = s.players[8]
  Object.assign(p, at(1, 50))
  Object.assign(s.players[11], at(0.16, 51.29))
  Object.assign(s.players[12], at(1.84, 51.27))
  const line = new Front(s, () => 0.6)
  line.step(0.65, step)
  line.step(0.66, step)
  const near = [11, 12].filter(n => s.players[n].move === 'engaged')
  assert.equal(p.move, 'engaged')
  assert.equal(near.length, 1)
  line.fight(near[0], true)
  for (let n = 0; n < 25; n++) line.step(0.67 + n * step, step)
  assert.equal(s.players[near[0]].move, 'swim')
  assert.ok(line.escaped[near[0]] > 0)
})
test('all calls fit inside both end lines, with tackles behind the guards and separate shoulder widths', () => {
  assert.equal(attack.length, 24)
  assert.equal(attack.filter(a => a.run).length, 8)
  assert.equal(defense.length, 20)
  for (const y of [1, START, 50, LENGTH - 1])
    for (const t of [0, 1])
      for (const wing of [-1, 1])
        for (const d of [1, -1]) {
          const s = empty()
          s.offense = t
          s.wing[t] = wing
          s.wing[1 - t] = d
          s.spot = y
          s.line = Math.min(y + GAIN, LENGTH)
          s.carrier = qb(s)
          for (let n = 0; n < attack.length; n++) {
            s.calls[t] = n
            s.calls[1 - t] = n % defense.length
            align(s)
            const [lt, lg, c, rg, rt] = s.players.slice(qb(s) + 6, qb(s) + 11)
            assert.ok(lt.x < lg.x && lg.x < c.x && c.x < rg.x && rg.x < rt.x)
            assert.ok(lt.y < lg.y && rt.y < rg.y && lg.y < c.y && rg.y < c.y)
            for (const [i, p] of s.players.entries()) {
              const r = route(s, i)
              assert.ok(r.length > 1 && r.every(q => Math.abs(q.x) <= SIDE && q.y <= LENGTH + END && q.y >= -END))
              assert.equal(pos(i), i % 11)
              for (let j = i + 1; j < s.players.length; j++)
                assert.ok(Math.hypot(p.x - s.players[j].x, p.y - s.players[j].y) >= width(s, i, j) - 0.0001)
            }
          }
        }
})
