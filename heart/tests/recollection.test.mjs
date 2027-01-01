import assert from 'node:assert/strict'
import test from 'node:test'
import { creature, R } from './builders.mjs'
import { FixedHeart as Expedition, preset } from './fixed-heart.mjs'
import { freshPersonality, shape } from '../sim/personality.mjs'
import { annotate, readStory, influence } from '../sim/recollection.mjs'
import { plan } from '../sim/paths.mjs'

const seed = 103,
  flyer = creature({ scale: 2, wing: 1.9 }),
  scout = creature({ scale: 1, legs: 4, n: 2.25 })
const task = { type: 'intent', mode: 'task' }
const help = { type: 'shape', site: 'keeper', mask: 24, trait: 3, goal: 1, rev: 0 }
function play(t, stage, identity, design) {
  const w = new Expedition(R, () => {}, { progress: stage })
  t.after(() => w.close())
  w.register(0, { name: 'Pip', seed, design, ...identity })
  const m = w.members.get(0)
  const act = (op, id = 0) => (op.type === 'shape' ? preset(w, id, op) : assert.equal(w.action(id, op), ''))
  function until(f, n = 45) {
    for (let i = 0; i < n * 120; i++) {
      w.step()
      if (f()) return
    }
    assert.fail('Timed out. ' + JSON.stringify(w.sample().players[0].mind))
  }
  return { w, m, act, until }
}
function learned(t, coop) {
  const { w, m, act, until } = play(t, 2, {}, flyer)
  act(help)
  if (coop) {
    w.register(1, { name: 'Pia', seed: 492, design: flyer })
    act(help, 1)
  }
  act(task)
  if (coop) {
    until(() => w.t >= 0.77)
    act(task, 1)
  }
  until(() => m.idea?.path === 'duet')
  const { idea } = w.sample().players[0].mind
  assert.equal(idea.link.tag, 'Friendly')
  assert.equal(idea.link.transfer, false)
  assert.equal(idea.note, 'Friendly')
  until(() => w.cleared)
  const { stories, personalities } = w.describe()
  if (coop) assert.deepEqual(stories[1].events, [])
  assert.deepEqual(stories[0].events, [coop ? 'partner' : 'keeper'])
  return JSON.parse(JSON.stringify({ personality: personalities[0], story: stories[0] }))
}
test('A real keeper assist is recognized across reload and a body change. The habit alone generalizes, even without the story.', t => {
  const profile = learned(t, false)
  for (const story of [profile.story, undefined]) {
    const { m, act, until } = play(t, 4, { ...profile, story }, scout)
    act(task)
    until(() => m.idea?.path === 'vent')
    assert.equal(m.idea.note === 'I remember', !!story)
    assert.equal(m.idea.line.includes('bridge'), !!story)
    if (story) {
      assert.equal(m.idea.link.transfer, true)
      assert.equal(m.idea.link.from, 'keeper')
      assert.equal(m.idea.link.tag, 'Friendly')
    } else assert.equal(m.idea.link, null)
  }
})
test('A companion who called their co-op partner never invents a memory of the keeper', t => {
  const { m, act, until } = play(t, 4, learned(t, true), scout)
  act(task)
  until(() => m.idea?.path === 'vent')
  assert.equal(m.idea.note, 'Friendly')
  assert.equal(m.idea.link.transfer, true)
  assert.ok(!m.idea.line.includes('bridge'))
})
test('Credit follows the tendency that tipped the decision, not the latest praise. Reset and old ops are safe.', t => {
  const { m, w, act } = play(t, 2, {}, flyer)
  act(help)
  act({ ...help, trait: 0, rev: 1 })
  const story = () => w.describe().stories[0]
  assert.equal(influence(m.personality, story(), 'keeper').tag, 'Friendly')
  assert.equal(story().lessons.length, 2)
  const before = JSON.stringify(story())
  for (const op of [help, { type: 'teach', mask: 5, choice: 1 }, { type: 'retry' }]) assert.ok(w.action(0, op))
  assert.equal(JSON.stringify(story()), before)
  assert.equal(m.personality.rev, 2)
  act({ type: 'shape', reset: true, rev: 2 })
  assert.deepEqual(story(), { lessons: [], events: [] })
  assert.equal(plan(m.personality, 'passage').path, 'compare')
})
test('The journal follows the 12 real rehearsal examples, replaces reversed lessons and sanitizes imported histories', () => {
  let net = freshPersonality(seed),
    history = readStory(null, net)
  for (let i = 0; i < 32; i++) {
    const mask = i % 16,
      k = i % 4,
      y = i < 16 ? 0 : 1
    const next = shape(net, mask, k, y, seed).next
    history = annotate(history, net, next, { mask, trait: k, goal: y, site: 'practice' })
    net = next
  }
  assert.equal(history.lessons.length, 12)
  assert.deepEqual(
    history.lessons.map(({ mask, k, y }) => [mask, k, y]),
    net.memory,
  )
  const row = history.lessons.at(-1)
  const safe = readStory(
    {
      events: [null, 42, 'keeper', 'keeper', '<x>'],
      lessons: [{}, null, { ...row, before: -9, site: '__proto__', links: ['drain', 'drain', 'unknown'] }],
    },
    net,
  )
  assert.deepEqual(safe.events, ['keeper'])
  assert.equal(safe.lessons.length, 12)
  assert.equal(safe.lessons.at(-1).site, 'practice')
  assert.deepEqual(safe.lessons.at(-1).links, ['drain'])
  assert.equal(safe.lessons.at(-1).before, 0)
})
