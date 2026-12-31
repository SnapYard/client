// The play picker stays where the player left it.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Football } from '../src/core/football.ts'
import type { Field } from '../src/core/football/field.ts'
import { newSeries } from '../src/core/football/clock.ts'
import { accept, board } from '../src/net/football.ts'
import { openPage } from '../src/core/football/view.ts'

const spec = { drives: 2, huddle: 30 }
function game(people = 1, quarter: 0 | 180 = 0) {
  let state = 77
  const g = new Football(
    { ...spec, quarter },
    () => (state = (Math.imul(1664525, state) + 1013904223) >>> 0) / 4294967296,
  )
  for (let id = 1; id < people; id++) g.join(id)
  g.ask(0, { do: 'kickoff' })
  return g
}
/** The next huddle, with this side on offense, on a down of our choosing. */
function huddle(g: Football, offense: number, down = 1, toGo = 10) {
  const s = g.field
  s.phase = 'dead'
  s.result = 'Tackle'
  s.ended = false
  s.gain = 0
  s.offense = offense
  s.spot = s.next = 40
  s.line = 40 + toGo
  s.down = down - 1
  s.left = 0
  g.step(0.01)
  assert.equal(s.phase, 'huddle')
  assert.deepEqual([s.offense, s.down], [offense, down])
}
function run(g: Football, id: number, play?: number, flip = false) {
  const { snap } = g.field
  if (play !== undefined) assert.equal(g.ask(id, { do: 'call', play, snap, flip }), '')
  for (const p of g.field.seats) if (p.owner >= 0 && !p.ready) g.ask(p.owner, { do: 'lock', snap })
  assert.equal(g.field.phase, 'set')
}
const page = (s: Field, i: number) => openPage(s, i, 0)

test('the huddle opens on the play its captain called last, and on its page', () => {
  const g = game(2),
    s = g.field
  huddle(g, 0)
  run(g, 0, 13, true)
  const wing = s.wing[0]
  for (const [down, toGo] of [
    [2, 2],
    [3, 14],
    [1, 10],
  ]) {
    huddle(g, 0, down, toGo)
    assert.deepEqual([s.calls[0], page(s, 0), s.wing[0]], [13, 3, wing])
    // Ready repeats it.
    run(g, 0)
    assert.equal(s.calls[0], 13)
  }
})
test('each side remembers its offense and its defense apart, through changes of possession', () => {
  const g = game(2),
    s = g.field
  huddle(g, 0)
  g.ask(0, { do: 'call', play: 22, snap: s.snap })
  run(g, 1, 6)
  huddle(g, 1)
  g.ask(0, { do: 'call', play: 17, snap: s.snap })
  run(g, 1, 9)
  const guest = new Football(spec)
  for (let n = 0; n < 3; n++) {
    huddle(g, 0, 3, 12)
    assert.deepEqual([...s.calls], [22, 6])
    assert.deepEqual([page(s, 0), page(s, 2)], [5, 1])
    assert.ok(accept(guest, 1, board(g, 1)))
    assert.equal(guest.field.calls[1], 6)
    huddle(g, 1, 3, 1)
    assert.deepEqual([...s.calls], [17, 9])
    assert.ok(accept(guest, 1, board(g, 1)))
    assert.equal(guest.field.calls[1], 9)
  }
})
test('a play picked in a huddle that ended without a snap is remembered too', () => {
  const g = game(1, 180),
    s = g.field
  newSeries(s, 0, 40)
  assert.equal(g.ask(0, { do: 'call', play: 11, snap: s.snap }), '')
  s.clock.time = 0.01
  s.clock.running = true
  g.step(0.1)
  assert.equal(s.result, 'End of quarter')
  g.step(3)
  assert.deepEqual([s.phase, s.calls[0]], ['huddle', 11])
})
test('a side the computer captains still calls by the down', () => {
  const g = game(1),
    s = g.field,
    short = new Set<number>(),
    long = new Set<number>()
  for (let n = 0; n < 40; n++) {
    huddle(g, 1, 3, 1)
    short.add(s.calls[1])
    run(g, 0, 3)
    huddle(g, 1, 3, 15)
    long.add(s.calls[1])
    run(g, 0)
  }
  assert.ok(short.size > 4 && long.size > 4)
  assert.ok([...long].every(play => play >= 5 && play < 16))
  assert.ok([...short].some(play => play >= 16))
})
test('the first drive opens on its simple play, and a new game forgets the last one', () => {
  const g = game(2)
  assert.deepEqual([...g.field.calls], [0, 0])
  assert.deepEqual([...g.field.wing], [1, 1])
  run(g, 0, 14)
  g.field.phase = 'over'
  g.ask(0, { do: 'kickoff' })
  assert.deepEqual([...g.field.calls], [0, 0])
})
test('a teammate comes back to the page of assignments they used last', () => {
  const g = game(3),
    s = g.field
  huddle(g, 0)
  const mate = s.seats.findIndex(p => p.owner === 2)
  assert.equal(mate, 1)
  assert.equal(openPage(s, mate, 1), 1)
  s.seats[mate].change = 2
  assert.equal(openPage(s, mate, 1), 0)
})
