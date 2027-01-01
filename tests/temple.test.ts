import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Temple, TEMPLE_RULES } from '../src/net/temple.ts'
import { hosting, visiting, startOf } from './ends.ts'

function party() {
  const h = hosting()
  const gate = (h.host.side.temple = new Temple({ host: h.host, guest: null }))
  function invite(name: string) {
    const who = h.call()
    h.greet(who, name, { heart: TEMPLE_RULES })
    who.say({ k: 'ready' })
    return { ...who, send: (data: object, turn = gate.turn) => who.say({ k: 'temple', turn, data }) }
  }
  return { ...h, gate, invite }
}

test('the Green Isle host asks older pages to reload before anyone sets sail', () => {
  const h = party()
  h.greet(h.call(), 'Bo')
  assert.ok(h.last('no'))
  assert.equal(h.host.guests.size, 0)
  h.invite('Bo')
  assert.equal(h.last('start')?.turn, 0)
})

test('a visitor can point and edit a draft only under their own number, never teach, wake, pass tools or enter alone', () => {
  const h = party(),
    v = h.invite('Bo')
  v.say({ k: 'gate', turn: 1 })
  assert.equal(h.gate.inside, false)
  h.gate.cross(true)
  assert.equal(h.last('gate')?.turn, 1)
  const seen: unknown[] = []
  h.gate.port().attach(m => seen.push(m))
  const point = { kind: 'act', epoch: 4, action: { type: 'point', x: 1, z: 2 } }
  v.send(point)
  v.send({ kind: 'hello', id: 0 })
  for (const type of ['fit', 'lesson', 'train', 'passTools', 'cancel', 'advance', 'reset', 'jack']) {
    v.send({ kind: 'act', id: 0, epoch: 4, action: { type } })
  }
  v.send({ ...point, id: 0 })
  const draft = { kind: 'act', epoch: 4, action: { type: 'undoDraft', ticket: 3 } }
  v.send({ ...draft, id: 2 })
  assert.deepEqual(seen, [
    { kind: 'hello', id: 1 },
    { ...point, id: 1 },
    { ...draft, id: 1 },
  ])
  v.wire.closed()
  assert.deepEqual(seen.at(-1), { kind: 'left', id: 1 })
  const next = h.invite('Em')
  next.send({ kind: 'hello' })
  const n = seen.length
  v.send(point)
  assert.equal(seen.length, n)
})

test('a late visitor joins this crossing and a closed scene cannot send to the next one', () => {
  const h = party()
  h.gate.cross(true)
  const member = h.invite('Bo')
  assert.equal(h.last('start')?.turn, 1)
  member.send({ kind: 'hello' })
  const seen: unknown[] = []
  const old = h.gate.port()
  old.attach(m => seen.push(m))
  assert.deepEqual(seen.slice(), [{ kind: 'hello', id: 1 }])
  h.gate.cross(false)
  member.wire.gap()
  assert.equal(h.last('start')?.turn, 2)
  h.gate.cross(true)
  h.lately()
  h.gate.port().attach(m => seen.push(m))
  old.detach()
  old.send({ kind: 'frame', sample: {} })
  member.send({ kind: 'hello' }, 1)
  assert.equal(h.last('temple'), undefined)
  assert.equal(seen.length, 1)
  member.send({ kind: 'hello' })
  assert.equal(seen.length, 2)
})

test('a fresh world description recovers a missed crossing, a quiet visit and a missed return', async () => {
  const g = visiting(),
    gate = (g.net.side.temple = new Temple({ host: null, guest: g.net }))
  const start = startOf()
  await g.enter({ ...start, turn: 0 })
  gate.cross(true)
  assert.equal(gate.inside, false)
  g.tell({ ...start, turn: 1 })
  assert.equal(gate.inside, true)
  const seen: unknown[] = [],
    p = gate.port()
  p.attach(m => seen.push(m))
  assert.deepEqual(g.said.at(-1)?.m, { k: 'temple', turn: 1, data: { kind: 'hello' } })
  g.said.length = 0
  g.tell({ ...start, turn: 1 })
  assert.deepEqual(seen, [{ kind: 'rejoining' }])
  assert.ok(g.said.some(({ m }) => !Array.isArray(m) && m.k === 'temple'))
  g.tell({ k: 'temple', turn: 1, data: { kind: 'frame' } })
  assert.equal(seen.length, 2)
  g.tell({ ...start, turn: 2 })
  g.tell({ k: 'gate', turn: 1 })
  g.tell({ k: 'gate', turn: -1 })
  assert.equal(gate.inside, false)
  g.said.length = 0
  p.send({ kind: 'hello' })
  assert.equal(g.said.length, 0)
})

test('only a shared, active host crossing can be stepped by the background clock', () => {
  const h = party()
  const v = h.invite('Cam')
  const steps: number[] = []
  const old = h.gate.port()
  h.gate.cross(true)
  old.attach(
    () => {},
    () => assert.fail('stale scene'),
  )
  const room = h.gate.port()
  room.attach(
    () => {},
    dt => steps.push(dt),
  )
  h.gate.unseen(0.01)
  v.send({ kind: 'hello' })
  v.send({ kind: 'unseen', dt: 900 })
  h.gate.unseen(0.02)
  const next = h.gate.port()
  next.attach(
    () => {},
    dt => steps.push(dt * 10),
  )
  room.detach()
  h.gate.unseen(0.03)
  v.wire.closed()
  h.gate.unseen(0.04)
  h.gate.cross(false)
  h.gate.unseen(0.05)
  assert.deepEqual(steps, [0.02, 0.3])
})

test('whoever builds as fast as the page allows can stay, and whoever only makes noise is sent away', () => {
  /** Seconds until the visitor is gone, or nothing if they are still there after two minutes. */
  const stays = (edits: number, type = 'draft') => {
    const h = party(),
      v = h.invite('Bo')
    h.gate.cross(true)
    h.gate.port().attach(() => {})
    v.send({ kind: 'hello' })
    let due = 0
    for (let n = 0; n < 120 * 30; n++) {
      h.beat(1)
      if (n % 5) v.send({ kind: 'input', epoch: 4, controls: {} })
      if (n % 42 === 0) v.send({ kind: 'ping', t: n })
      for (due += edits / 30; due >= 1; due--) v.send({ kind: 'act', epoch: 4, action: { type, ticket: n } })
      if (!h.host.guests.has(1)) return n / 30
    }
    return
  }
  assert.equal(stays(10), undefined)
  for (const type of ['draft', 'undoDraft', 'returnTools']) {
    const gone = stays(29, type)
    assert.ok(gone && gone < 12, `${type}: ${gone}`)
  }
})
