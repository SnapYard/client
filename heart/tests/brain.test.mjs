import test from 'node:test'
import assert from 'node:assert/strict'
import { notice, wait, dodge, follow, fetchIt, fly } from '../sim/brain.mjs'
import { freshPersonality, shape, outlook } from '../sim/personality.mjs'
import { creature, R, run } from './builders.mjs'
import { habit, reflex } from '../sim/habits.mjs'
import { Expedition } from '../sim/expedition.mjs'
import { archive, storeArchive } from '../client/archive.mjs'
const seed = 103
test('An old action brain cannot block an errand. Action updates and resets are rejected locally and for guests.', t => {
  const w = new Expedition(R, () => {})
  t.after(() => w.close())
  for (const id of [0, 1]) {
    w.register(id, {
      name: 'Pip',
      seed: seed + id,
      design: creature({ legs: 4 }),
      neural: { v: 2, count: 99, rev: 100, params: Array(83).fill(30000), memory: [] },
    })
    for (const op of [
      { type: 'teach', rev: 0, mask: 1, target: wait },
      { type: 'teach', rev: 100, reset: true },
      { type: 'retry', id: 0, rev: 100 },
    ])
      assert.match(w.action(id, op), /personality/)
    assert.equal(w.members.get(id).personality.rev, 0)
  }
  assert.equal('brains' in w.describe(), false)
  assert.equal(w.action(1, { type: 'intent', mode: 'task' }), '')
  for (let i = 0; i < 4800 && !w.cleared; i++) {
    w.step()
    const q = w.members.get(1).brain.prompt
    if (q) assert.equal(w.action(1, { type: 'example', ...q, pick: 'curious' }), '')
  }
  assert.ok(w.cleared)
  assert.equal(w.deliveredBy, 1)
})
test('Old saves keep progress, learned habits and named bodies but discard the obsolete classifier', () => {
  const personality = shape(freshPersonality(seed), 5, 1, 1, seed).next
  let data = JSON.stringify({
    identity: { name: 'Pip', seed },
    personality,
    progress: 2,
    active: creature(),
    bodies: [{ name: 'Mouse', id: '1', design: creature() }],
    neural: { rev: 6 },
  })
  const store = { getItem: key => (key === 'snapyard.lost-heart.1' ? data : null), setItem: (_, v) => (data = v) }
  const book = archive(store)
  assert.ok(!('neural' in book.identity))
  assert.ok(storeArchive(store, book))
  const saved = JSON.parse(data)
  assert.ok(!('neural' in saved))
  assert.deepEqual(saved.personality, personality)
  assert.equal(saved.progress, 2)
  assert.equal(saved.bodies[0].name, 'Mouse')
})
test('Reflexes respect a hazard in every simultaneous set of sights, and flight needs lift', () => {
  for (const bit of [0, 1, 2, 3])
    for (const goal of [0, 1]) {
      const n = shape(freshPersonality(seed), 12, bit, goal, seed).next
      for (let mask = 0; mask < 64; mask++) {
        const mood = outlook(n, mask)
        if (mask & 12) assert.equal(reflex(mood, { lift: 0 }), dodge)
        if (mask & 4) assert.equal(reflex(mood, { lift: 2 }), dodge)
      }
    }
  const high = shape(freshPersonality(seed), 8, 0, 1, seed).next
  assert.equal(reflex(outlook(high, 8), { lift: 1.5 }), fly)
  assert.equal(reflex(outlook(high, 32)), follow)
  assert.equal(reflex(outlook(high, 1)), fetchIt)
})
test('Training curiosity never repairs a missing jaw or eye', () => {
  for (const field of ['jaw', 'eye'])
    for (const i of [0, 1]) {
      const r = run(0, creature({ [field]: false }), {
        personality: shape(freshPersonality(seed), 5, 1, i, seed).next,
      })
      assert.equal(r.ok, false)
    }
})
test('Archive keeps the brain on the Heart across body changes, stale tabs and resets', () => {
  let data
  const store = {
    getItem(key) {
      return key === 'snapyard.lost-heart.1' ? data : null
    },
    setItem(k, v) {
      data = v
    },
  }
  const b = archive(store)
  Object.assign(b.identity, { name: 'Pip', seed, personality: freshPersonality(seed), design: creature() })
  b.progress = 3
  b.bodies.push({ id: 'mouse', name: 'Mouse', design: creature() })
  assert.ok(storeArchive(store, b))
  const stale = archive(store)
  b.identity.personality = shape(b.identity.personality, 1, 3, 1, seed).next
  b.identity.design = creature({ legs: 4, scale: 1 })
  assert.ok(storeArchive(store, b))
  // An older tab may contribute a newly earned reward, but it cannot
  // roll back training or replace the newer body on the main jack.
  stale.identity.inStep = true
  assert.ok(storeArchive(store, stale))
  assert.deepEqual(archive(store).identity.personality, b.identity.personality)
  assert.deepEqual(archive(store).identity.design, b.identity.design)
  const reset = archive(store)
  reset.identity.personality = freshPersonality(seed, 2)
  assert.ok(storeArchive(store, reset))
  assert.ok(storeArchive(store, b))
  const after = archive(store)
  assert.equal(after.identity.inStep, true)
  assert.deepEqual(after.identity.personality, reset.identity.personality)
  assert.equal(after.bodies.length, 1)
  assert.equal(after.bodies[0].name, 'Mouse')
  assert.equal(after.progress, 3)
})

test('Curiosity cannot see out of range and Dodge turns inward on either side of the deck', () => {
  const pos = { x: 0, y: 0, z: 0 }
  const key = { body: { translation: () => ({ x: 0, y: 0, z: 19 }) } }
  const w = { key, stage: 1, titan: false, members: new Map() }
  const m = {
    pet: { rb: { translation: () => pos }, a: { legs: [{}] } },
    walker: {
      body: {
        translation: () => ({ x: 0, y: 0, z: 1 }),
        linvel: () => ({ x: 0, y: 0, z: 0 }),
      },
    },
  }
  const request = () => {
    m.brain = { canSee: true, age: 1, free: true }
    m.personality = shape(freshPersonality(2), 1, 1, 1, 2).next
    return habit(w, m)
  }
  const seeking = request()
  assert.equal(seeking.choice, wait)
  assert.equal(seeking.mask, 2)
  assert.equal(seeking.attempt, false)
  w.titan = true
  w.key = null
  for (const x of [-34, 34]) {
    pos.x = x
    const avoiding = request()
    assert.equal(avoiding.mask, 8)
    assert.ok(Math.abs(avoiding.aim.x) < Math.abs(x))
    assert.equal(avoiding.aim.z, 0)
  }
})

test('A flyer on the awakened island waits near its owner, then resumes patrol. Its last decision expires in empty air.', () => {
  const w = new Expedition(R, () => {}, { progress: 5 })
  try {
    const design = creature({ scale: 2, legs: 4, wing: 5.8 })
    const mask = notice({ near: true })
    w.register(0, { name: 'Pip', seed, design })
    const m = w.members.get(0)
    assert.ok(m.pet.a.lift > 1.15)
    assert.equal(w.action(0, { type: 'intent', mode: 'roam' }), '')
    for (let i = 0; i < 180; i++) w.step()
    assert.equal(m.brain.decision.choice, wait)
    assert.equal(m.brain.decision.mask, mask)
    assert.ok(m.pet.onFloor)
    for (let i = 0; i < 540; i++) w.step()
    assert.equal(m.brain.phase, 'Circling')
    assert.equal(m.brain.decision, null)
    assert.ok(m.pet.rb.translation().y > 3)
    assert.equal(w.action(0, { type: 'intent', mode: 'follow' }), '')
    for (let i = 0; i < 30; i++) w.step()
    assert.equal(m.brain.mode, 'follow')
    assert.equal(m.brain.phase, 'Following')
  } finally {
    w.close()
  }
})

test('A pre-journal save keeps its learned preferences, bodies and unlocks. No action weights or fictional encounters survive.', () => {
  const mood = shape(freshPersonality(seed), 24, 3, 1, seed).next
  const scout = creature(),
    flyer = creature({ scale: 2, legs: 4, wing: 6, coil: true })
  for (const archived of [
    { v: 1, count: 2, rev: 2, params: Array(70).fill(1), memory: [[5, 3]] },
    { v: 2, count: 1, rev: 1, params: Array(83).fill(-200), memory: [[5, 3]] },
    { params: null },
  ]) {
    let data = JSON.stringify({
      identity: { name: 'Amber', seed },
      active: flyer,
      draft: scout,
      bodies: [{ id: 'first', name: 'Scout', design: scout }],
      revision: 9,
      progress: 4,
      charged: true,
      personality: mood,
      neural: archived,
      inStep: true,
    })
    const store = {
      getItem: key => (key === 'snapyard.lost-heart.1' ? data : null),
      setItem: (k, value) => {
        data = value
      },
    }
    const book = archive(store)
    assert.deepEqual(book.identity.personality, mood)
    assert.equal(book.identity.neural, undefined)
    assert.equal(book.identity.story.lessons[0].before, null)
    assert.deepEqual(book.identity.story.lessons[0].links, [])
    assert.ok(storeArchive(store, book))
    assert.equal('neural' in JSON.parse(data), false)
    const loaded = archive(store)
    assert.deepEqual(loaded.identity.personality, mood)
    assert.deepEqual(loaded.identity.design, flyer)
    assert.deepEqual(loaded.draft, scout)
    assert.deepEqual(loaded.bodies[0].design, scout)
    assert.equal(loaded.progress, 4)
    assert.ok(loaded.identity.inStep && loaded.charged)
    assert.equal(loaded.identity.seed, seed)
    assert.equal(loaded.identity.name, 'Amber')
  }
})
