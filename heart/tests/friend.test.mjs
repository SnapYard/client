// The keeper's gate in the vault: a companion who asked the keeper for help at the bridge has a friend there, who opens it.
import test from 'node:test'
import assert from 'node:assert/strict'
import { creature, R } from './builders.mjs'
import { validMoment } from '../client/checked.mjs'
import { Expedition } from '../sim/expedition.mjs'
import { friendGate, gateDown, help, helperPose, plate } from '../sim/friend-gate.mjs'
import { Island } from '../sim/island.mjs'
import { guide } from '../sim/paths.mjs'
import { Following, Telling } from '../sim/stream.mjs'

const friends = { lessons: [], events: ['keeper'] }
const scout = creature({ legs: 2 })
/** Too tall for the spark's way, and not for the keeper's. */
const tall = creature({ scale: 1, legs: 4, n: 2.25 })

/** Sends Pip for the spark and answers its question. `each` sees every step. */
function fetchSpark(w, pick, each = () => {}) {
  assert.equal(w.action(0, { type: 'intent', mode: 'task' }), '')
  for (let t = 0; t < 120; t += 1 / 120) {
    const { brain: b } = w.members.get(0)
    if (w.charged) return 'won'
    if (b.reason) return b.reason
    if (b.prompt) assert.equal(w.action(0, { ...b.prompt, type: 'example', pick }), '')
    w.step()
    each()
  }
}
function vault(story, design, tell = () => {}) {
  const w = new Expedition(R, tell, { progress: 4 })
  w.register(0, { name: 'P', seed: 123, design, story })
  return w
}
/** How far the gate has gone down in the physics world. */
const sunk = w =>
  Math.round(1e4 * (friendGate.y - w.course.moving.find(m => m.b === friendGate).rb.translation().y)) / 1e4

test('The gate is shut from the start, a friend opens it, and only then Pip goes the taller way', () => {
  const told = [],
    thoughts = new Set(),
    w = vault(friends, tall, e => told.push(e.type))
  try {
    w.step()
    assert.equal(sunk(w), 0)
    let took
    const end = fetchSpark(w, 'friendly', () => {
      const { brain, pet, idea } = w.members.get(0)
      took ??= brain.path
      const open = w.friendAsked != null && w.t - w.friendAsked >= help.open
      if (!open) assert.ok(pet.rb.translation().z > friendGate.z + friendGate.d / 2, 'Pip waits for the gate')
      if (idea) thoughts.add(idea.line)
    })
    assert.equal(end, 'won')
    assert.equal(took, 'vent')
    assert.ok(Math.abs(sunk(w) - friendGate.drop) < 0.01, 'the gate is down')
    for (const sound of ['keeper', 'bolt']) assert.ok(told.includes(sound), sound)
    for (const line of ['They’re opening it for me!', 'Thanks, friend!']) assert.ok(thoughts.has(line), line)
  } finally {
    w.close()
  }
})

test('Without the memory Pip sees the gate shut, thinks why, and takes the spark’s way in the same attempt', () => {
  for (const story of [undefined, { lessons: [], events: ['partner', 'bridgeBrake', 'ran'] }])
    for (const [design, words] of [
      [scout, /^won$/],
      [tall, /Try .*\. Or ask the keeper for help at the bridge first/],
    ]) {
      const w = vault(story, design),
        thoughts = []
      try {
        let nearest = Infinity,
          took
        const end = fetchSpark(w, 'friendly', () => {
          const { brain, pet, idea } = w.members.get(0),
            p = pet.rb.translation()
          if (brain.path) took = brain.path
          if (brain.path === 'vent') nearest = Math.min(nearest, Math.hypot(p.x - friendGate.x, p.z - friendGate.z))
          if (idea && thoughts.at(-1) !== idea.line) thoughts.push(idea.line)
        })
        assert.match(end, words)
        assert.ok(nearest < 1.7, 'Pip went up to the gate: ' + nearest)
        assert.equal(took, 'duct')
        const why = thoughts.indexOf('Shut! They only open it for a friend.')
        assert.ok(why >= 0)
        assert.equal(thoughts[why + 1], 'I should ask for their help at the bridge first.')
        assert.equal(thoughts[why + 2], 'I’ll follow that glint.')
        assert.equal(w.friendAsked, null)
        assert.equal(sunk(w), 0)
      } finally {
        w.close()
      }
    }
})

test('Nobody calls the keeper on the way after the spark, and a body that fits no way hears nothing about the bridge', () => {
  for (const [design, pick, words] of [
    [scout, 'focused', /^won$/],
    [creature({ legs: 4, scale: 2 }), 'friendly', /^The passage is too tight. Try the tiny frame.$/],
  ]) {
    const w = vault(pick === 'focused' ? friends : undefined, design)
    try {
      assert.match(fetchSpark(w, pick), words)
      assert.equal(w.friendAsked, null)
      assert.equal(sunk(w), 0)
    } finally {
      w.close()
    }
  }
})

test('The gate stays open for a second try, and a new visit to the vault finds it shut', () => {
  const w = vault(friends, creature({ scale: 1, legs: 4, n: 2.25, jaw: false }))
  try {
    assert.match(fetchSpark(w, 'friendly'), /jaw/i)
    const asked = w.friendAsked
    assert.ok(asked != null)
    assert.equal(w.action(0, { type: 'jack' }), '')
    assert.equal(w.action(0, { type: 'fit', design: tall }), '')
    w.step()
    assert.ok(Math.abs(sunk(w) - friendGate.drop) < 0.01)
    assert.equal(fetchSpark(w, 'friendly'), 'won')
    assert.equal(w.friendAsked, asked, 'nobody has to ask again')
  } finally {
    w.close()
  }
  const again = vault(friends, tall)
  again.step()
  assert.equal(sunk(again), 0)
  again.close()
})

test('The keeper goes to the plate and back in one unbroken walk, and stands on it while the gate opens', () => {
  assert.deepEqual(helperPose(null, 50), { ...guide })
  const at = t => helperPose(10, 10 + t)
  for (let t = 0; t < 6; t += 1 / 60) {
    const [a, b] = [at(t), at(t + 1 / 60)]
    assert.ok(Math.hypot(a.x - b.x, a.z - b.z) < 0.09, 'no jump at ' + t)
    const down = gateDown(10, 10 + t)
    if (down > 0 && down < 1) assert.ok(Math.hypot(a.x - plate.x, a.z - plate.z) < 0.01)
  }
  assert.equal(gateDown(null, 50), 0)
  assert.equal(gateDown(10, 99), 1)
  assert.ok(Math.hypot(at(help.clear).x - guide.x, at(help.clear).z - guide.z) < 0.01, 'out of the way again')
})

test('Friends are told the same, also one who comes while the gate opens, and a save from before this works', () => {
  // What a page kept before the keeper could open anything: the event in the story, and nothing else about it.
  const design = creature({ legs: 4 }),
    identity = { seed: 713, name: 'Pip' }
  const w = new Island(R, () => {}, { progress: 4, active: design, forms: { 0: design }, identity, story: friends })
  try {
    w.register(0, { ...identity, design, story: friends })
    w.register(1)
    const telling = new Telling(),
      early = new Following(validMoment),
      late = new Following(validMoment),
      heard = new Set()
    let ticks = 0
    const end = fetchSpark(w, 'friendly', () => {
      if (++ticks % 6) return
      const word = JSON.parse(JSON.stringify(telling.next(w.sample(), ticks * 8)))
      const joins = w.friendAsked != null && !late.base && gateDown(w.friendAsked, w.t) > 0.3
      if (joins) late.hear(JSON.parse(JSON.stringify(telling.scene)))
      for (const friend of late.base ? [early, late] : [early]) {
        const seen = joins && friend === late && word.kind === 'scene' ? early.base.sample : friend.hear(word)
        assert.ok(seen, 'the word makes sense')
        assert.ok(Math.abs(gateDown(seen.friendAsked, seen.t) - gateDown(w.friendAsked, w.t)) < 0.001)
        const [a, b] = [helperPose(seen.friendAsked, seen.t), helperPose(w.friendAsked, w.t)]
        assert.ok(Math.hypot(a.x - b.x, a.z - b.z) < 0.001)
        if (gateDown(seen.friendAsked, seen.t) > 0) heard.add(friend)
      }
    })
    assert.equal(end, 'won')
    assert.equal(heard.size, 2, 'both friends saw the gate open')
  } finally {
    w.close()
  }
})
