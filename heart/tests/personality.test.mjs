import test from 'node:test'
import assert from 'node:assert/strict'
import { R, creature } from './builders.mjs'
import { Expedition } from '../sim/expedition.mjs'
import { wait, fetchIt, follow } from '../sim/brain.mjs'
import {
  freshPersonality,
  readPersonality,
  shape,
  feel,
  traitGradient,
  traitLinks,
  outlook,
  recent,
} from '../sim/personality.mjs'
import { archive, storeArchive } from '../client/archive.mjs'
import { perceive } from '../sim/habits.mjs'
import { reflex } from '../sim/habits.mjs'
const seed = 103,
  fresh = () => freshPersonality(seed)
const advance = (w, n) => {
  for (let i = 0; i < n; i++) w.step()
}
const set = (net, mask, trait, goal) => shape(net, mask, trait, goal, seed).next

test('Personality gradients agree with finite differences for every hidden and output weight, including biases', () => {
  const net = set(fresh(), 35, 1, 1)
  const { params } = net
  assert.equal(params.length, 76)
  assert.equal(traitLinks(net).length, 66)
  for (const [mask, k, goal] of [
    [35, 1, 0],
    [recent | 63, 3, 1],
    [2, 0, 1],
    [0, 2, 0],
  ]) {
    const g = traitGradient(net, feel(net, mask), k, goal)
    for (let i = 0; i < params.length; i++) {
      const trial = step => {
        const n = structuredClone(net)
        n.params[i] += step
        const p = feel(n, mask).values[k]
        return -Math.log(goal ? p : 1 - p)
      }
      const actual = (trial(1) - trial(-1)) * 5000
      assert.ok(Math.abs(g[i] - actual) < 1e-6, 'parameter ' + i)
    }
  }
})
test('A moving builder and a key can compete. A single preference transfers to unseen signals and can then be narrowed', () => {
  for (let i = 0; i < 90; i++) {
    const start = freshPersonality(i)
    const first = shape(start, 35, 1, 1, i).next
    const second = shape(first, 3, 1, 0, i).next
    assert.equal(outlook(first, 3).attention, 'prize')
    assert.equal(outlook(second, 3).attention, 'owner')
    assert.equal(outlook(second, 35).attention, 'prize')
    assert.equal(reflex(outlook(second, 35)), fetchIt)
    assert.equal(reflex(outlook(second, 3)), follow)
    assert.equal(outlook(start, 35).mask, 35)
    for (let x = 0; x < 64; x++) {
      const m = outlook(second, x).mask
      assert.equal(m & ~x, 0)
      assert.equal(m & 12, x & 12)
    }
    // No memory lookup is needed to make any of these predictions.
    assert.deepEqual(outlook({ ...second, memory: [] }, 3), outlook(second, 3))
  }
})
test('A previously startled pet can respond differently to identical current sights, and courage can coexist with shyness', () => {
  const net = set(set(set(fresh(), 7, 0, 1), recent | 7, 0, 0), 7, 3, 0)
  assert.equal(outlook(net, 7).linger, 0)
  assert.ok(outlook(net, 7 | recent).linger > 0.34)
  assert.ok(feel(net, 7).values[3] < 0.39)
  assert.ok(feel(net, 7).values[0] > 0.61)
  const changed = set(net, 7, 0, 0)
  assert.ok(outlook(changed, 7).linger > 0.34)
  assert.equal(changed.memory.filter(([m, t]) => m === 7 && t === 0).length, 1)
})
test('Same body in actual Roam. The curious scout sets off for gold, the attached one stays with you', () => {
  const scout = k => {
    const w = new Expedition(R, () => {})
    try {
      w.register(0, { seed, design: creature(), personality: set(fresh(), 35, k, 1) })
      const m = w.members.get(0)
      assert.equal(perceive(w, m).mask, 3)
      assert.equal(w.action(0, { type: 'intent', mode: 'roam' }), '')
      advance(w, 333)
      return { mode: m.brain.mode, z: m.pet.rb.translation().z }
    } finally {
      w.close()
    }
  }
  const a = scout(1),
    b = scout(2)
  assert.equal(a.mode, 'task')
  assert.equal(b.mode, 'roam')
  assert.ok(b.z - a.z > 1)
})
test('Friendly and shy scouts see the same companion and treasure, then maintain different distances', () => {
  const encounter = goal => {
    const w = new Expedition(R, () => {})
    try {
      w.register(0, { seed, design: creature(), personality: set(fresh(), 19, 3, goal) })
      w.register(1, { seed: 101, design: creature() })
      w.action(1, { type: 'intent', mode: 'stay' })
      const m = w.members.get(0),
        other = w.members.get(1)
      const p = m.pet.rb.translation()
      other.pet.rb.setTranslation({ x: p.x - 0.93, y: p.y, z: p.z - 1.85 }, true)
      w.action(0, { type: 'intent', mode: 'roam' })
      advance(w, 326)
      assert.equal(m.brain.decision.mood.scene, 19)
      const a = m.pet.rb.translation(),
        b = other.pet.rb.translation()
      return Math.hypot(b.x - a.x, b.z - a.z)
    } finally {
      w.close()
    }
  }
  const friendly = encounter(1),
    shy = encounter(0)
  assert.ok(friendly > 0.25 && shy - friendly > 0.75)
})
test('Hauler notices a nearby builder and lifts a reachable core without needing an action lesson', () => {
  for (const k of [1, 2]) {
    const w = new Expedition(R, () => {}, { progress: 1 })
    try {
      w.register(0, {
        seed,
        design: creature({ scale: 1, legs: 4, weight: 1, tail: 1 }),
        personality: set(fresh(), 3, k, 1),
      })
      const m = w.members.get(0)
      m.walker.body.setTranslation({ x: 2.4, y: 0.87, z: -21.62 }, true)
      w.action(0, { type: 'intent', mode: 'task' })
      for (let i = 0; i < 530 && !m.brain.encounter; i++) w.step()
      const c = m.brain.encounter
      assert.equal(c.scene, 3)
      assert.equal(c.attention, k === 2 ? 'owner' : 'prize')
      assert.equal(c.choice, fetchIt)
      assert.ok(!c.stopped)
      for (let i = 0; i < 530 && w.key.holder == null; i++) w.step()
      assert.equal(w.key.holder, 0)
      assert.equal(m.personality.count, 1)
    } finally {
      w.close()
    }
  }
})
test('Personality belongs to one Heart. Invalid and stale lessons are refused, a refit keeps habits, arbitrary resets are refused', () => {
  const w = new Expedition(R, () => {})
  try {
    for (let id = 0; id < 2; id++) w.register(id, { seed, design: creature() })
    const op = { type: 'shape', mask: 35, trait: 1, goal: 1, rev: 0 }
    for (const bad of [
      { mask: 64 },
      { mask: -1 },
      { mask: '5' },
      { trait: 4 },
      { trait: NaN },
      { goal: true },
      { goal: 2 },
      { rev: 1 },
    ])
      assert.ok(w.action(0, { ...op, ...bad }))
    assert.ok(w.action(1, op))
    assert.equal(w.action(1, { type: 'intent', mode: 'task' }), '')
    const guest = w.members.get(1)
    for (let i = 0; i < 1800 && !guest.brain.prompt; i++) w.step()
    const answer = { type: 'example', ...guest.brain.prompt, pick: 'curious' }
    assert.equal(w.action(1, answer), '')
    assert.ok(w.action(1, answer))
    const net = set(fresh(), 5, 1, 1)
    assert.deepEqual(w.describe().personalities, { 0: fresh(), 1: net })
    w.action(1, { type: 'jack' })
    assert.equal(w.action(1, { type: 'fit', design: creature({ legs: 1 }), name: 'Dot' }), '')
    assert.deepEqual(w.members.get(1).personality, net)
    assert.match(w.action(1, { type: 'teach', rev: 0, mask: 3, target: wait }), /personality/)
    assert.deepEqual(w.members.get(1).personality, net)
    assert.ok(w.action(1, { type: 'shape', rev: 1, reset: true }))
    assert.deepEqual(w.members.get(1).personality, net)
    assert.equal('neural' in w.members.get(1), false)
  } finally {
    w.close()
  }
})
test('A broken preference field only resets that network, and stale tabs cannot resurrect the old weights', () => {
  let state
  const storage = { getItem: key => (key === 'snapyard.lost-heart.1' ? state : null), setItem: (_, v) => (state = v) }
  const book = archive(storage)
  storeArchive(storage, book)
  const stale = archive(storage)
  const net = set(freshPersonality(book.identity.seed), 35, 1, 1)
  book.identity.personality = net
  storeArchive(storage, book)
  for (let i = 0; i < 3; i++) storeArchive(storage, stale)
  assert.deepEqual(archive(storage).identity.personality, net)
  const old = JSON.parse(state)
  old.personality.memory = [[256, 4, 1]]
  state = JSON.stringify(old)
  assert.deepEqual(archive(storage).identity.personality, freshPersonality(book.identity.seed))
  assert.equal('neural' in archive(storage).identity, false)
  assert.deepEqual(readPersonality({ ...net, params: [5] }, seed), fresh())
})
