import { preset } from './fixed-heart.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { Expedition } from '../sim/expedition.mjs'
import { shape, freshPersonality } from '../sim/personality.mjs'
import { annotate, readStory, influence } from '../sim/recollection.mjs'
import { creature, R } from './builders.mjs'
import { outing } from './field-trips.mjs'

const scout = creature({ legs: 4 })
const seed = 103
const praise = (trait, rev = 0) => ({ type: 'shape', mask: 19, trait, goal: 1, rev, site: 'meadow' })
function open(t, design = scout, count = 1) {
  const w = new Expedition(R, () => {}, { progress: 4, charged: true })
  t.after(() => w.close())
  const add = id => w.register(id, { name: 'Pip' + id, seed: seed + id, design })
  for (let i = 0; i < count; i++) add(i)
  const act = (op, id = 0) => (op.type === 'shape' ? preset(w, id, op) : assert.equal(w.action(id, op), '', op.type))
  act({ type: 'yard' })
  const until = (f, limit = 6) => {
    for (let j = 0; j < limit * 120; j++) {
      if (f()) return
      w.step()
    }
    assert.ok(f(), JSON.stringify([...w.members.values()].map(m => [m.brain.phase, m.brain.reason])))
  }
  return { w, m: w.members.get(0), until, act, add }
}
test('One view, same body, three different priorities. Staying deliberately never times out as a failed route.', t => {
  const { w, m, until, act } = open(t)
  const who = () => w.profiles.get(0)
  const scene = () => m.brain.yard?.scene === 19
  until(scene)
  assert.equal(m.brain.yard.path, 'ball')
  act(praise(3))
  act({ type: 'trial' })
  until(scene)
  assert.equal(m.brain.yard.path, 'pal')
  assert.equal(m.idea.link?.tag, 'Friendly')
  until(() => who().story.events.includes('yardPal'), 29)
  act({ type: 'shape', rev: 1, reset: true })
  act(praise(2, 2))
  act({ type: 'trial' })
  until(scene)
  assert.equal(m.brain.yard.path, 'stay')
  for (let i = 0; i < 120 * 10; i++) w.step()
  assert.ok(!m.brain.reason)
  assert.equal(m.brain.yard.path, 'stay')
  assert.deepEqual(who().story.events, [])
  assert.equal(w.progress, 4)
  assert.equal(w.waking, null)
})
test('Profile, loadout, active gate and high socket survive a detour and a late-arriving friend', t => {
  const { w, act, add } = open(t)
  add(1)
  for (const type of ['resume', 'planter', 'shuffle']) assert.ok(w.action(1, { type, x: 4, z: 4 }))
  for (const type of ['next', 'echo', 'visit']) assert.ok(w.action(0, { type, stage: 0 }))
  act(praise(3), 1)
  act({ type: 'jack' }, 1)
  assert.ok(w.action(0, { type: 'resume' }))
  assert.ok(w.action(0, { type: 'shuffle' }))
  act({ type: 'fit', design: creature({ legs: 2 }), name: 'Hazel' }, 1)
  assert.equal(w.profiles.get(1).who.name, 'Hazel')
  act({ type: 'resume' })
  assert.equal(w.stage, 4)
  assert.equal(w.progress, 4)
  assert.equal(w.charged, true)
  for (const user of w.profiles.values()) assert.deepEqual(user.design, scout)
  assert.equal(w.profiles.get(0).personality.count, 0)
  assert.equal(w.profiles.get(1).personality.count, 1)
  assert.equal(w.profiles.get(1).story.lessons[0].site, 'meadow')
})
test('The host edits the real collision world. Protected squares and the 20 planter limit are authoritative.', t => {
  const { w, act } = open(t)
  const start = w.world.colliders.len()
  const bed = (x, z) => ({ type: 'planter', x, z })
  for (const xz of [
    [0, 0],
    [6, -6],
    [0, 6],
    [12, -8],
    ['1', -10],
    [NaN, 2],
    [8, Infinity],
  ])
    assert.ok(w.action(0, bed(...xz)))
  act(bed(-8.1, -2.1))
  assert.equal(w.world.colliders.len(), start + 1)
  assert.deepEqual(w.garden.beds.at(-1), [-8, -2])
  act(bed(-8, -2))
  assert.equal(w.world.colliders.len(), start)
  for (const x of [-10, -8, -6, -4, -2, 0, 2, 4, 6, 8, 10]) for (const z of [-10, -8]) w.action(0, bed(x, z))
  assert.equal(w.garden.beds.length, 20)
  assert.match(w.action(0, bed(10, -4)), /20/)
  assert.equal(w.world.colliders.len(), start + 15)
  act({ type: 'shuffle' })
  assert.equal(w.world.colliders.len(), start + 4)
})
test('A cart reversal, a cul-de-sac, a sealed layout and openings tested with real contacts', () => {
  const runs = [1, 19, 29, 32, 43, 77, 165, 182].map(i => outing(i))
  for (const r of runs) {
    assert.equal(r.arrived, r.geometric, String(r.trial))
    assert.equal(r.cart, 0)
    assert.equal(r.pots, 0)
  }
  assert.ok(runs.some(r => r.wait > 0.1))
  assert.ok(runs.some(r => r.passes > 0))
  assert.match(runs.at(-1).reason, /clear path/)
})
test('Co-op companions can choose independently and only a real delivery earns a ball memory', t => {
  const { w, until, act } = open(t, scout, 2)
  act(praise(3), 1)
  until(() => w.profiles.get(0).story.events.includes('yardBall'), 52)
  assert.equal(w.key.holder, null)
  assert.ok(!w.cleared)
  assert.ok(w.profiles.get(1).story.events.includes('yardPal'))
  assert.ok(!w.profiles.get(1).story.events.includes('yardBall'))
  assert.equal(w.profiles.get(0).personality.count, 0)
  act({ type: 'resume' })
  assert.equal(w.stage, 4)
})
test('The Play Yard only credits a preference that decided the destination', () => {
  let net = freshPersonality(seed)
  let story = readStory({}, net)
  const train = op => {
    const n = shape(net, op.mask, op.trait, op.goal, seed).next
    story = annotate(story, net, n, op)
    net = n
  }
  train(praise(0))
  assert.equal(influence(net, story, 'meadow', 19), null)
  train(praise(3, 1))
  assert.equal(influence(net, story, 'meadow', 19)?.k, 3)
})
