import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Football } from '../src/core/football.ts'
import { book } from '../src/core/football/book.ts'
import { slot, side, assigned } from '../src/core/football/field.ts'
import { align } from '../src/core/football/plays.ts'
import { accept, board, Scorekeeper } from '../src/net/football.ts'
import { readSheet, statSheet } from '../src/net/football-stats.ts'
import { world } from './worlds.ts'
const spec = { drives: 2, huddle: 30 }

test('four copies see the same team swaps, private calls, live controls and loss of a teammate', async () => {
  const w = await world(3, 'blitz-bay', 4)
  const g = w.h.sim.football!,
    [a, b, c] = w.players
  const copies = () => [w.h, ...w.players].map(p => p.sim.football!.field)
  assert.deepEqual(g.spec, { ...spec, quarter: 180 })
  assert.equal(g.ask(0, { do: 'format', seconds: 0 }), '')
  assert.ok(copies().every(s => s.seats.map(p => p.owner).join() === '0,2,1,3'))
  assert.ok(await w.ask(a, { do: 'undo' }))
  assert.ok(await w.ask(a, { do: 'football', request: { do: 'kickoff' } }))
  assert.equal(await w.ask(a, { do: 'football', request: { do: 'position', seat: 1 } }), '')
  assert.equal(slot(g.field, 1), 2)
  assert.equal(await w.ask(b, { do: 'football', request: { do: 'position', seat: 2 } }), '')
  assert.equal(slot(g.field, 1), 1)
  assert.equal(g.ask(0, { do: 'kickoff' }), '')
  const s = g.field,
    { snap } = s
  g.ask(0, { do: 'call', snap, play: 1 })
  assert.equal(await w.ask(a, { do: 'football', request: { do: 'adjust', snap, choice: 3 } }), '')
  assert.equal(await w.ask(b, { do: 'football', request: { do: 'call', snap, play: 12 } }), '')
  assert.equal(await w.ask(c, { do: 'football', request: { do: 'adjust', snap, choice: 2 } }), '')
  assert.ok(await w.ask(c, { do: 'football', request: { do: 'call', snap, play: 8 } }))
  w.run(0.3)
  assert.deepEqual(
    copies().map(f => f.calls),
    [
      [1, 12],
      [1, -1],
      [-1, 12],
      [-1, 12],
    ],
  )
  assert.deepEqual(
    copies().map(f => f.seats.map(p => p.change)),
    [
      [0, 3, 0, 2],
      [0, 3, 0, 0],
      [0, 0, 0, 2],
      [0, 0, 0, 2],
    ],
  )
  assert.deepEqual(
    copies().map((f, i) => assigned(f, i)),
    [0, 1, 16, 18],
  )
  assert.ok(copies().every(s => s.players.length === 22))
  for (const p of [a, b, c]) assert.equal(await w.ask(p, { do: 'football', request: { do: 'lock', snap } }), '')
  g.ask(0, { do: 'lock', snap })
  w.run(1.94)
  assert.deepEqual(
    copies().map(f => f.phase),
    ['live', 'live', 'live', 'live'],
  )
  const before = s.players[1].x
  assert.equal(await w.ask(a, { do: 'football', request: { do: 'steer', snap, x: 1, y: 0 } }), '')
  w.run(0.1)
  assert.ok(s.players[1].x > before + 0.3)
  assert.ok(Math.abs(a.sim.football!.field.players[1].x - s.players[1].x) < 1.3)
  assert.equal(await w.ask(a, { do: 'football', request: { do: 'action', snap, button: 'main' } }), '')
  assert.ok(s.players[1].ask > 0)
  g.ask(0, { do: 'pass', snap, target: 1 })
  w.run(0.12)
  assert.ok(copies().every(f => f.passed && f.flight?.target === 1))
  w.host.remove(3)
  w.run(0.2)
  for (const p of [w.h, a, b]) assert.equal(p.sim.football!.field.seats[3].owner, -1)
  g.end()
  w.run(0.3)
  for (const p of [a, b]) assert.equal(p.sim.football!.field.phase, 'lobby')
  w.host.close()
})
test('spill no hidden choices to the other team, including the side of a flipped formation', () => {
  const g = new Football(spec, () => 0)
  g.join(1)
  g.ask(0, { do: 'kickoff' })
  const { snap } = g.field
  const before = board(g, 1)
  g.ask(0, { do: 'call', snap, play: 3 })
  g.ask(0, { do: 'call', snap, play: 3, flip: true })
  assert.deepEqual(board(g, 1), before)
  assert.notDeepEqual(board(g, 0), before)
})
test('a late arrival takes a vacant place, sees the current score and can join the host on their first play', async () => {
  const w = await world(0, 'blitz-bay')
  const h = w.h.sim.football!
  h.ask(0, { do: 'format', seconds: 0 })
  h.ask(0, { do: 'kickoff' })
  h.field.points = [14, 7]
  const p = await w.join('Pat')
  assert.deepEqual(p.sim.football!.field.points, [14, 7])
  assert.ok(p.sim.football!.newPlayers.has(1))
  assert.equal(await w.ask(p, { do: 'football', request: { do: 'position', seat: 1 } }), '')
  w.run(0.3)
  assert.equal(slot(p.sim.football!.field, 1), 1)
  w.cuts[0](true)
  const { snap } = h.field
  h.ask(0, { do: 'call', snap, play: 3 })
  w.run(0.7)
  w.cuts[0](false)
  w.run(1)
  assert.equal(p.sim.football!.field.calls[0], 3)
  assert.equal(slot(h.field, 1), 1)
  w.host.close()
})
test('a bad or stale scoreboard is ignored whole, and an idle lobby uses no stream of updates', () => {
  const game = new Football(spec),
    copy = new Football(spec)
  const news = new Scorekeeper()
  game.join(1)
  assert.equal(news.changed(game), true)
  assert.equal(news.changed(game), false)
  const stale = board(game, 1)
  game.ask(0, { do: 'kickoff' })
  assert.equal(news.changed(game), true)
  const good = board(game, 1)
  assert.ok(accept(copy, 1, good))
  const old = copy.field
  assert.equal(accept(copy, 1, stale), false)
  for (const [index, value] of [
    [0, 200],
    [1, 9],
    [2, -1],
    [3, Infinity],
    [11, 24],
    [12, 20],
    [13, 0],
    [16, 100],
    [18, 22],
    [21, 42],
    [28, 2],
    [30, 999],
    [34, 22],
    [34, 3],
    [35, 0],
    [36, 309],
    [36, -2667],
  ]) {
    const v = structuredClone(good)
    v.game[index] = value
    assert.equal(accept(copy, 1, v), false)
  }
  for (const [index, value] of [
    [0, 2801],
    [1, 11001],
    [2, 3000],
    [4, 1e9],
    [6, -1],
    [9, -1],
  ]) {
    const v = structuredClone(good)
    v.shirts[0][index] = value
    assert.equal(accept(copy, 1, v), false)
  }
  for (const [index, value] of [
    [0, 1],
    [1, 6],
    [2, 2],
    [3, 11],
    [4, -1],
    [5, 8],
    [7, 11],
  ]) {
    const v = structuredClone(good)
    v.seats[0][index] = value
    assert.equal(accept(copy, 1, v), false)
  }
  assert.equal(accept(copy, 1, { ...good, shirts: good.shirts.slice(1) }), false)
  assert.equal(accept(copy, 1, { ...good, pass: [0, 0, 0, 0, 0, 0, 0] }), false)
  assert.equal(copy.field, old)
  assert.ok(game.ask(0, { do: 'call', snap: old.snap, play: NaN }))
  assert.ok(game.ask(0, { do: 'call', snap: old.snap, play: 1.5 }))
})

test('a guest sees the ball on the hash mark where the host put it', () => {
  const game = new Football(spec),
    copy = new Football(spec)
  game.join(1)
  game.ask(0, { do: 'kickoff' })
  for (const hash of [-3.08, 1.27, 3.08]) {
    game.field.hash = hash
    align(game.field)
    assert.ok(accept(copy, 1, board(game, 1)))
    assert.equal(copy.field.hash, hash)
    assert.ok(Math.abs(copy.field.players[8].x - hash) < 0.02)
  }
})

/** The game of a host and a guest on the other side, at the end of a level regulation. */
function overtime(quarter: 180 | 300, seed: number) {
  let state = seed
  const g = new Football(
    { ...spec, quarter },
    () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296,
  )
  g.join(1)
  g.ask(0, { do: 'kickoff' })
  const s = g.field
  s.points = [14, 14]
  Object.assign(s, { unit: 'regular', phase: 'dead', result: 'End of regulation', left: 0 })
  Object.assign(s.clock, { period: 4, time: 0, warned: true })
  g.step(0.05)
  assert.equal(s.clock.period, 5)
  return g
}
test('a guest reads the running clock of an overtime, and refuses a time no such period has', () => {
  for (const [quarter, longest] of [
    [180, 120],
    [300, 200],
  ] as const) {
    const g = overtime(quarter, 5),
      guest = new Football(spec)
    g.field.clock.running = true
    for (const time of [longest, 61.25, 0]) {
      g.field.clock.time = time
      assert.ok(accept(guest, 1, board(g, 1)), quarter + ' ' + time)
      assert.deepEqual([guest.field.clock.period, guest.field.clock.time], [5, time])
      assert.ok(guest.field.clock.running)
    }
    const read = guest.field
    for (const time of [longest + 0.01, quarter, -0.01]) {
      g.field.clock.time = time
      assert.equal(accept(guest, 1, board(g, 1)), false, quarter + ' ' + time)
      assert.equal(guest.field, read)
    }
    // A quarter still has its whole length.
    Object.assign(g.field.clock, { period: 4, time: quarter })
    assert.ok(accept(guest, 1, board(g, 1)))
  }
})
test('two people play overtimes to the end, and the guest reads every board and every stat sheet of them', () => {
  let boards = 0,
    sheets = 0
  for (let n = 0; n < 6; n++) {
    const g = overtime(n % 2 ? 300 : 180, 100 + n),
      guest = new Football(spec),
      s = g.field
    const phase = (): string => s.phase
    let last = ''
    for (let i = 0; i < 100_000 && last !== 'over'; i++) {
      if (phase() === 'huddle' && s.left < 22)
        for (const id of [0, 1]) {
          const plays = book(side(slot(s, id)) === s.offense).length
          g.ask(id, { do: 'call', snap: s.snap, play: (s.snap * 7 + n) % plays })
          g.ask(id, { do: 'lock', snap: s.snap })
        }
      // Each of them throws to one receiver after another.
      if (phase() === 'live' && !s.kick && i % 90 === 0)
        for (const id of [0, 1]) g.ask(id, { do: 'pass', snap: s.snap, target: 1 + ((i / 90 + n) % 5) })
      if (i % 397 === 0) g.ask(n % 2, { do: 'timeout', snap: s.snap })
      g.step(phase() === 'live' ? 1 / 60 : 0.05)
      const at = `overtime ${n}, step ${i}: ${phase()}, ${s.result}`
      assert.ok(accept(guest, 1, structuredClone(board(g, 1))), at)
      boards++
      const a = guest.field.clock,
        b = s.clock
      assert.ok(Math.abs(a.time - b.time) < 0.011, at)
      assert.deepEqual(
        [guest.field.first, guest.field.points, a.period, a.extra, a.running, a.breaks],
        [s.first, s.points, b.period, b.extra, b.running, b.breaks],
        at,
      )
      if (phase() !== last && (phase() === 'dead' || phase() === 'over')) {
        const sheet = statSheet(g.stats)
        assert.deepEqual(readSheet(sheet), g.stats, at)
        sheets++
      }
      last = phase()
    }
    assert.equal(guest.field.phase, 'over')
    assert.notEqual(guest.field.points[0], guest.field.points[1])
  }
  assert.ok(boards > 10_000 && sheets > 100, boards + ' boards and ' + sheets + ' sheets')
})
