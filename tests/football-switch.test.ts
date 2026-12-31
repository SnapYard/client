import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Football } from '../src/core/football.ts'
import { control, assigned, slot, base, qb, side, team, COUNT } from '../src/core/football/field.ts'
import { accept, board } from '../src/net/football.ts'
const spec = { drives: 2, huddle: 30 }
function match(count = 4) {
  const g = new Football(spec, () => 0.327)
  for (let id = 1; id < count; id++) g.join(id)
  g.ask(0, { do: 'kickoff' })
  const { snap } = g.field
  for (let id = 0; id < count; id++) g.ask(id, { do: 'lock', snap })
  return g
}
test('a defensive switch keeps assignments in place during the play and starts the next snap on that defender', () => {
  const g = match(),
    s = g.field,
    t = 1 - s.offense,
    { snap } = s
  const who = slot(s, 1),
    role = assigned(s, who)
  const swap = (id: number) => g.ask(id, { do: 'switch', snap })
  assert.equal(t, side(who))
  const guest = new Football(spec)
  for (let j = 0; j < 45; j++) {
    if (j === 15) for (let n = 0; n < 240; n++) g.step(1 / 120)
    const id = j % 2 === 0 ? 1 : 3,
      i = slot(s, id),
      mate = control(s, i ^ 1),
      old = control(s, i)
    assert.equal(swap(id), '')
    assert.notEqual(control(s, i), old)
    assert.equal(team(control(s, i)), t)
    assert.equal(control(s, i ^ 1), mate)
    assert.notEqual(control(s, i), mate)
    assert.ok(accept(guest, id, board(g, id)))
    assert.equal(control(guest.field, i), control(s, i))
  }
  const starters = [1, 3].map(id => s.seats[slot(s, id)].focus)
  assert.equal(assigned(s, who), role)
  assert.equal(control(s, 0), qb(s))
  swap(0)
  assert.equal(control(s, 0), qb(s))
  for (let j = 0; j < 4800 && s.phase !== 'huddle' && s.phase !== 'over'; j++) g.step(1 / 120)
  assert.equal(s.phase, 'huddle')
  assert.equal(s.seats[who].focus, -1)
  for (const [j, id] of [1, 3].entries()) {
    const i = slot(s, id)
    assert.equal(s.seats[i].defend, starters[j])
    assert.equal(s.seats[i].focus, -1)
    assert.ok(accept(guest, id, board(g, id)))
    assert.equal(guest.field.seats[i].defend, starters[j])
  }
  if (t !== s.offense) assert.equal(control(s, who), base(t) + starters[0])
})
test('a single press selects a free defender by the pass and rapid presses cycle', () => {
  const g = match(2),
    s = g.field,
    { snap } = s
  for (let j = 0; j < 265; j++) g.step(1 / 120)
  const i = slot(s, 1),
    mark = base(side(i)) + 10
  g.ask(0, { do: 'pass', snap, target: 4 })
  assert.ok(s.flight)
  Object.assign(s.players[mark], s.flight.to, { move: 'idle' })
  const swap = () => g.ask(1, { do: 'switch', snap })
  swap()
  assert.equal(control(s, i), mark)
  const set = new Set([mark])
  for (let j = 0; j < 8; j++) {
    swap()
    set.add(control(s, i))
  }
  assert.equal(set.size, 9)
  const now = control(s, i)
  g.ask(1, { do: 'switch', snap: snap - 1 })
  assert.equal(control(s, i), now)
  assert.ok([...set].every(n => n >= base(1 - s.offense) && n < COUNT))
})
test('joining during a snap cannot take away a recently selected defender', () => {
  const g = match(3),
    s = g.field
  const i = slot(s, 1)
  for (let j = 0; j < 2; j++) g.ask(1, { do: 'switch', snap: s.snap })
  const n = control(s, i)
  g.join(3)
  assert.equal(n, control(s, i))
  assert.notEqual(control(s, i ^ 1), n)
})

test('Tab in the huddle and at the line sets the starter, even on a later drive', () => {
  const g = new Football(spec, () => 0.34)
  g.join(1)
  const role = (r: number) => g.ask(1, { do: 'role', unit: 'defend', role: r, snap: g.field.snap })
  assert.equal(role(8), '')
  g.ask(0, { do: 'kickoff' })
  const s = g.field,
    i = slot(s, 1),
    start = base(side(i))
  const swap = (snap = s.snap) => g.ask(1, { do: 'switch', snap })
  assert.equal(control(s, i), start + 8)
  swap(s.snap - 1)
  g.ask(0, { do: 'switch', snap: s.snap })
  assert.equal(control(s, 0), qb(s))
  assert.equal(control(s, i), start + 8)
  const play = s.calls[1],
    shirts = new Set<number>()
  for (let k = 0; k < 11; k++) {
    swap()
    shirts.add(control(s, i))
    assert.equal(control(s, i), start + ((9 + k) % 11))
    assert.equal(s.calls[1], play)
  }
  assert.equal(shirts.size, 11)
  assert.equal(role(1), '')
  swap()
  assert.equal(control(s, i), start + 2)
  const lock = () => {
    for (const id of [0, 1]) g.ask(id, { do: 'lock', snap: s.snap })
    assert.equal(s.phase, 'set')
  }
  lock()
  assert.equal(control(s, i), start + 2)
  swap()
  assert.equal(control(s, i), start + 3)
  g.step(1.81)
  assert.equal(control(s, i), start + 3)
  // The QB gives himself up at the line, so this is still the same defense.
  Object.assign(s.players[start + 3], s.players[qb(s)])
  g.step(1 / 120)
  assert.equal(s.hold?.lead, start + 3)
  for (let n = 0; n < 128 && String(s.phase) === 'live'; n++) g.step(1 / 120)
  assert.equal(String(s.phase), 'dead')
  g.step(12)
  assert.equal(String(s.phase), 'huddle')
  assert.equal(control(s, i), start + 3)
  lock()
  g.step(1.81)
  assert.equal(control(s, i), start + 3)
  swap()
  const last = control(s, i)
  assert.notEqual(last, start + 3)
  for (let n = 0; n < 2400 && String(s.phase) === 'live'; n++) g.step(1 / 120)
  assert.equal(String(s.phase), 'dead')
  g.step(12)
  assert.equal(s.seats[i].defend, last - start)
  if (s.offense === 0) {
    lock()
    assert.equal(control(s, i), last)
  }
})
test('pre-snap cycling skips a teammate and preserves both the locked play and their adjustment', () => {
  const g = new Football(spec, () => 0.27)
  for (let id = 1; id <= 3; id++) g.join(id)
  g.ask(0, { do: 'kickoff' })
  const s = g.field,
    i = slot(s, 1),
    other = slot(s, 3),
    snap = s.snap
  g.ask(3, { do: 'adjust', choice: 1, snap })
  g.ask(3, { do: 'lock', snap })
  const before = { ...s.seats[other] }
  const seen = new Set<number>()
  for (let j = 0; j < 10; j++) {
    g.ask(1, { do: 'switch', snap })
    seen.add(control(s, i))
    assert.notEqual(control(s, i), control(s, other))
    assert.deepEqual(s.seats[other], before)
  }
  assert.equal(seen.size, 10)
})
test('switching to chase a pick does not change the offensive player’s defensive starter', () => {
  const g = match(2),
    s = g.field
  const def = slot(s, 1),
    start = s.seats[def].defend
  const before = s.seats[0].defend
  g.step(1.81)
  s.passed = s.picked = true
  s.carrier = base(1) + 10
  assert.equal(control(s, def), s.carrier)
  g.ask(0, { do: 'switch', snap: s.snap })
  assert.ok(s.seats[0].focus >= 0)
  s.players[s.carrier].y = -0.16
  g.step(1 / 120)
  g.step(12)
  assert.equal(s.seats[def].defend, start)
  assert.equal(s.seats[0].defend, before)
})
