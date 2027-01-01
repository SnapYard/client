import test from 'node:test'
import assert from 'node:assert/strict'
import { Island } from '../sim/island.mjs'
import { sharedVisit, validVisit } from '../client/manifest.mjs'
import { R, creature } from './builders.mjs'
import { signature } from '../sim/parts.mjs'
import { starter } from '../sim/trials.mjs'
import { blend } from '../sim/view.mjs'
import { heart } from './lock-view.mjs'
import { returnLift } from '../sim/return-lift.mjs'
const start = (save = {}) => {
  const w = new Island(R, () => {}, save)
  w.register(0, { ...save.identity, design: save.active || starter(), personality: save.personality })
  for (let id = 1; id <= 3; id++) w.register(id, { name: 'Other', design: creature(), progress: 5 })
  return w
}
const ok = (w, id, type, props = {}) => assert.equal(w.action(id, { type, ...props }), '')
const denied = (w, id, type, props = {}) => assert.ok(w.action(id, { type, ...props }), type)
test('One owner and three independent visitors across all areas. A point never orders Pip.', () => {
  const w = start({ progress: 5 })
  try {
    for (const stage of [0, 1, 2, 3, 4, 5]) {
      ok(w, 0, 'visit', { stage })
      assert.equal(w.members.size, 1)
      assert.equal(w.profiles.size, 1)
      assert.equal(w.sample().players.length, 1)
      assert.deepEqual(w.describe().visitors, [1, 2, 3])
      const origin = w.sample().visitors[0].walker.p
      const still = w.sample().players[0].walker.p
      const mode = w.members.get(0).brain.mode
      const who = w.profiles.get(0).who
      for (const op of [
        'fit',
        'voice',
        'jack',
        'visit',
        'ride',
        'path',
        'example',
        'advise',
        'rethink',
        'cancel',
        'intent',
        'whistle',
        'yard',
        'echo',
        'next',
        'order',
        'reset',
      ])
        denied(w, 1, op, { stage: 1, design: creature(), name: 'Other' })
      denied(w, 1, 'point', { x: NaN, y: 0, z: 0 })
      denied(w, 1, 'point', { x: 50, y: 0, z: 0 })
      ok(w, 1, 'point', origin)
      assert.equal(w.members.get(0).brain.mode, mode)
      assert.deepEqual(w.profiles.get(0).who, who)
      w.input(1, { x: 1 })
      for (let i = 0; i < 60; i++) w.step()
      const a = w.sample()
      w.step()
      const b = w.sample()
      const view = blend(a, b, 0.55)
      const v = view.visitors[0]
      assert.ok(v.walker.p.x > origin.x + 1)
      assert.ok(v.walker.p.x > a.visitors[0].walker.p.x && v.walker.p.x < b.visitors[0].walker.p.x)
      assert.ok(v.marker)
      assert.equal(v.pet, undefined)
      assert.ok(Math.abs(view.players[0].walker.p.x - still.x) < 0.15)
      w.input(1, {})
      for (let i = 0; i < 450; i++) w.step()
      assert.ok(!w.sample().visitors[0].marker)
    }
    for (const op of ['echo', 'yard']) {
      ok(w, 0, op)
      assert.equal(w.members.size, 1)
      for (let j = 0; j < 60; j++) w.step()
      assert.equal(w.sample().visitors.length, 3)
      if (op === 'echo') {
        for (const v of w.sample().visitors) {
          assert.ok(v.walker.p.z > 1 && v.walker.p.z < 2.4)
          assert.ok(v.walker.p.x > -3.3 && v.walker.p.x < -0.4)
        }
      }
      ok(w, 0, 'resume')
    }
  } finally {
    w.close()
  }
})
test('Single writer, shared Undo, validation, take back, dropped connection and no stale edit after rejoining', () => {
  const w = start()
  try {
    ok(w, 0, 'jack')
    const rev = () => ({ ticket: w.bench.ticket })
    const red = creature({ legs: 1 })
    const base = rev()
    denied(w, 1, 'draft', { ...rev(), design: red })
    denied(w, 1, 'passTools', { ...rev(), to: 1 })
    ok(w, 0, 'passTools', { ...rev(), to: 1 })
    const before = rev()
    denied(w, 1, 'draft', { ...rev(), design: creature({ scale: 2, wing: 7 }) })
    denied(w, 1, 'draft', { ...rev(), design: {} })
    denied(w, 0, 'draft', { ...rev(), design: red })
    denied(w, 0, 'fit', rev())
    denied(w, 1, 'fit', { ...rev(), name: 'Other' })
    denied(w, 2, 'draft', { ...rev(), design: red })
    ok(w, 1, 'draft', { ...rev(), design: red })
    denied(w, 1, 'draft', { ...before, design: starter() })
    assert.equal(signature(w.bench.design), signature(red))
    ok(w, 0, 'passTools', { ...rev(), to: 0 })
    denied(w, 1, 'undoDraft', rev())
    ok(w, 0, 'undoDraft', rev())
    assert.equal(w.bench.design.cells.length, 1)
    ok(w, 0, 'passTools', { ...rev(), to: 1 })
    ok(w, 1, 'draft', { ...rev(), design: red })
    const left = rev()
    w.remove(1)
    assert.equal(w.bench.editor, 0)
    w.register(1, {})
    ok(w, 0, 'passTools', { ...rev(), to: 1 })
    denied(w, 1, 'draft', { ...left, design: starter() })
    ok(w, 1, 'returnTools', rev())
    denied(w, 0, 'fit', base)
    ok(w, 0, 'fit', { ...rev(), name: 'Pip', design: starter() })
    assert.equal(w.bench, null)
    assert.equal(signature(w.members.get(0).pet.design), signature(red))
    ok(w, 0, 'jack')
    ok(w, 0, 'draft', { ...rev(), design: starter() })
    ok(w, 0, 'cancel')
    assert.equal(signature(w.members.get(0).pet.design), signature(red))
  } finally {
    w.close()
  }
})
test('The owner alone chooses. Everyone arrives on the same moving deck and only Pip calls.', () => {
  const record = heart(true, true)
  record.fork = 2
  const w = start(record)
  try {
    const pick = { epoch: w.epoch, turn: w.locks.turn, side: 2 }
    denied(w, 2, 'path', pick)
    ok(w, 0, 'path', pick)
    for (let i = 0; i < 3600 && w.stage === 4; i++) w.step()
    assert.equal(w.stage, 5)
    assert.ok(w.arrival)
    assert.equal(w.members.size, 1)
    w.remove(1)
    w.register(1)
    while (w.t < returnLift.arrive) {
      w.input(2, { x: 1 })
      w.step()
    }
    assert.ok(w.titan.time > 0)
    for (const v of w.sample().visitors) {
      assert.ok(Math.abs(v.walker.p.x - w.home(v.id).player.x) < 0.05)
      assert.ok(Math.abs(v.walker.p.y) < 0.04)
    }
  } finally {
    w.close()
  }
})

test('visitors see the owner and earned echoes on the walking deck without receiving the saved brain', () => {
  const forms = {
    0: creature(),
    1: creature({ legs: 4, weight: 1, tail: 1, scale: 1 }),
    3: creature({ legs: 4, wing: 5.6, scale: 2 }),
  }
  const world = start({ progress: 5, forms, active: forms[3] })
  try {
    const local = world.describe()
    assert.ok(local.personalities[0])
    const scene = JSON.parse(JSON.stringify(sharedVisit(local)))
    assert.deepEqual(
      scene.people.map(p => p.id),
      [0, 4, 5, 6],
    )
    for (const key of ['personalities', 'examples', 'stories']) assert.ok(!(key in scene))
    for (const id of [1, 2, 3]) assert.ok(validVisit(scene, id))
    assert.ok(!validVisit({ ...scene, room: 'complex', stage: 1 }, 1))
    assert.ok(!validVisit({ ...scene, visitors: [1, 1] }, 1))
    assert.ok(!validVisit({ ...scene, visitors: [2] }, 1))
    assert.ok(!validVisit({ ...scene, people: [...scene.people.slice(0, 2), scene.people[1]] }, 1))
    scene.people[1].id = 1
    assert.ok(!validVisit(scene, 1))
    ok(world, 0, 'visit', { stage: 0 })
    const gate = world.describe()
    assert.equal(gate.people.length, 1)
    assert.ok(validVisit(gate, 1))
    assert.ok(!validVisit({ ...gate, people: [...gate.people, ...local.people.slice(1)] }, 1))
  } finally {
    world.close()
  }
})

test('However much a friend does with the tools, the owner takes back their own draft with Undo', () => {
  const w = start()
  try {
    const rev = () => ({ ticket: w.bench.ticket })
    const own = creature({ legs: 2 }),
      others = [creature({ legs: 1 }), creature({ legs: 1, eye: false })]
    ok(w, 0, 'jack')
    ok(w, 0, 'draft', { ...rev(), design: own })
    const spoil = n => {
      for (let i = 0; i < n; i++) ok(w, 1, 'draft', { ...rev(), design: others[i % 2] })
    }
    const home = () => {
      let presses = 0
      for (; signature(w.bench.design) !== signature(own); presses++) ok(w, 0, 'undoDraft', rev())
      return presses
    }
    for (const n of [1, 5, 150, 451]) {
      ok(w, 0, 'passTools', { ...rev(), to: 1 })
      denied(w, 1, 'undoDraft', rev())
      assert.equal(w.bench.undo, false, 'a friend cannot take back what the owner did')
      spoil(n)
      if (n === 5) ok(w, 1, 'returnTools', rev())
      else if (n === 150) w.remove(1)
      else ok(w, 0, 'passTools', { ...rev(), to: 0 })
      assert.equal(home(), Math.min(n, 20))
      if (n === 150) w.register(1)
      assert.equal(w.bench.undo, true, 'the owner’s own steps are still there')
    }
    ok(w, 0, 'undoDraft', rev())
    assert.equal(w.bench.design.cells.length, 1)
  } finally {
    w.close()
  }
})

test('After the page has been closed one Undo leads from a friend’s work to the owner’s draft', () => {
  const w = start()
  try {
    const [own, theirs] = [creature({ legs: 2 }), creature({ legs: 1 })]
    ok(w, 0, 'jack', { design: theirs, own })
    assert.equal(signature(w.bench.design), signature(theirs))
    assert.equal(w.bench.undo, true)
    ok(w, 0, 'undoDraft', { ticket: w.bench.ticket })
    assert.equal(signature(w.bench.design), signature(own))
    ok(w, 0, 'cancel')
    ok(w, 0, 'jack', { design: theirs, own: { cells: [null] } })
    assert.equal(w.bench.undo, false)
  } finally {
    w.close()
  }
})
