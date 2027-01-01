// End-to-end instruction in the actual expedition. No fixed-brain fixture.
import test from 'node:test'
import assert from 'node:assert/strict'
import { Expedition } from '../sim/expedition.mjs'
import {
  advice,
  bonus,
  demonstrate,
  lessonAt,
  readExamples,
  scenes,
  socketLesson,
  teachExample,
} from '../sim/examples.mjs'
import { freshPersonality, feel, shape } from '../sim/personality.mjs'
import { crossing, plan } from '../sim/paths.mjs'
import { readStory } from '../sim/recollection.mjs'
import { lastUpdate } from '../client/mind-map.mjs'
import { inspectWeights } from '../sim/lesson-trace.mjs'
import { creature, R } from './builders.mjs'

const who = { name: 'Pip', seed: 103 }
const make = () => ({ who, personality: freshPersonality(who.seed), story: { lessons: [], events: [] } })
const learn = (profile, i, id) => ({ who, ...teachExample(profile, i, id) })
const task = { type: 'intent', mode: 'task' }
const glider = creature({ scale: 2, wing: 1.9 })

function start(t, progress, design, saved = make(), charged = false) {
  const world = new Expedition(R, () => {}, { progress, charged })
  t.after(() => world.close())
  world.register(0, { ...saved, ...who, design })
  const m = world.members.get(0)
  const act = (op, id = 0) => assert.equal(world.action(id, op), '', op.type)
  const until = (condition, seconds = 40) => {
    for (let i = 0; i < 120 * seconds; i++) {
      if (condition()) return
      world.step()
    }
    assert.fail('Stopped at ' + world.t.toFixed(2) + ' s. ' + (m.brain.reason || m.brain.phase))
  }
  const choose = (pick, player = world.members.get(0)) =>
    act({ type: 'example', ...player.brain.prompt, pick }, player.id)
  const redo = () => act({ type: 'rethink', epoch: world.epoch, rev: m.personality.rev })
  return { world, m, act, choose, until, redo, profile: world.profiles.get(0) }
}
test('Each lesson starts with a real instruction and shows the habit separately', () => {
  const book = [...scenes, socketLesson]
  for (const s of book) {
    assert.match(s.question, /\?$/)
    assert.ok(s.options.length === 2 || s.options.length === 3)
    assert.equal(new Set(s.options.map(ex => ex.id)).size, s.options.length)
    for (const ex of s.options) {
      const line = advice(ex, 'Fern')
      assert.match(line, /^(Tell|Show|Help|Encourage|Ask) Fern /)
      assert.doesNotMatch(line, /\b(Bold|Friendly|Curious|Focused|Independent)\b/)
      assert.ok(bonus(ex).length > 1)
    }
  }
  assert.equal(advice(lessonAt(0, 'cautious'), 'Pip'), 'Tell Pip to be very careful around the gears')
  assert.equal(bonus(lessonAt(0, 'cautious')), 'Careful')
  assert.equal(advice(lessonAt(0, 'curious'), 'Pip'), 'Tell Pip to check out the surroundings')
  assert.equal(advice(lessonAt(2, 'friendly'), 'Pip'), 'Help Pip talk to the keeper')
  assert.equal(bonus(lessonAt(2, 'friendly')), 'Friendly')
})
test('The server accepts only the current encounter. Duplicate taps, past questions and old training controls are inert', t => {
  const { world: w, act, choose, until, profile } = start(t, 0, creature())
  let m = w.members.get(0)
  const first = m.personality
  const reject = op => assert.notEqual(w.action(0, op), '')
  for (const type of ['teach', 'shape', 'reconsider', 'retry', 'example', 'rethink'])
    reject({ type, rev: 0, trait: 1, mask: 5, goal: 1, pick: 'curious' })
  act(task)
  until(() => m.brain.prompt)
  const q = { ...m.brain.prompt, type: 'example', pick: 'curious' }
  const when = w.t
  until(() => w.t > when + 6)
  assert.ok(m.brain.prompt && !m.brain.reason && !w.cleared)
  for (const patch of [
    { level: 4 },
    { id: q.id + 1 },
    { epoch: q.epoch - 1 },
    { rev: 12 },
    { pick: 'friendly' },
    { pick: '__proto__' },
  ])
    reject({ ...q, ...patch })
  assert.deepEqual(m.personality, first)
  act({ type: 'jack' })
  reject(q)
  act({ type: 'fit', design: creature() })
  m = w.members.get(0)
  act(task)
  until(() => m.brain.prompt)
  reject(q)
  const now = { ...m.brain.prompt, type: 'example', pick: 'cautious' }
  choose('cautious')
  reject(now)
  assert.equal(m.personality.count, 1)
  assert.deepEqual(profile.examples.rows, [{ level: 0, pick: 'cautious' }])
  until(() => m.brain.path)
  assert.equal(m.brain.path, 'patience')
  const info = lastUpdate({ ...who, ...profile })
  const { from, live, wires, trained } = inspectWeights(m.personality, info.scene, info)
  assert.ok(trained && from.values[0] > live.values[0])
  assert.ok(wires.some(v => v.change && v.gradient))
  assert.equal(wires.length, 66)
})
test('A fall costs no progress. A repeat adds nothing. New advice replaces one example at the meadow checkpoint.', t => {
  const before = learn(learn(make(), 0, 'bold'), 1, 'bold')
  const { world: w, m, profile, until, choose, redo, act } = start(t, 2, glider, before)
  act(task)
  until(() => m.brain.consider)
  assert.equal(m.brain.consider.path, 'clock')
  act({ type: 'advise', ...m.brain.consider })
  assert.ok(m.brain.prompt)
  choose('bold')
  until(() => m.brain.cross?.phase === 'lesson')
  assert.equal(m.brain.cross.miss, 'early')
  const fall = m.personality
  const previous = w.t
  redo()
  until(() => m.brain.prompt, 2)
  assert.ok(m.landed && w.t - previous < 1.1)
  assert.deepEqual(m.personality, fall)
  choose('bold')
  until(() => m.brain.cross?.phase === 'lesson')
  assert.deepEqual(m.personality, fall)
  redo()
  until(() => m.brain.prompt, 2)
  choose('friendly')
  const expected = learn(before, 2, 'friendly')
  assert.deepEqual(profile.examples, expected.examples)
  assert.deepEqual(profile.story.lessons, expected.story.lessons)
  assert.deepEqual(m.personality, { ...expected.personality, rev: 4 })
  assert.equal(m.personality.count, 3)
  until(() => w.span?.latched)
  assert.ok(w.span.call != null)
  until(() => w.cleared)
  assert.equal(w.progress, 3)
  assert.notEqual(w.action(0, { type: 'rethink', epoch: w.epoch, rev: 4 }), '')
})
test('Gliders land independently. Four companions can all stop to ask, then cooperate on the same bridge.', t => {
  const { world: w, act, until, choose } = start(t, 2, glider)
  for (let id = 1; id < 4; id++) w.register(id, { name: 'S' + id, seed: 103 + id, design: glider })
  const players = [...w.members.values()]
  for (const m of players) {
    until(() => w.t >= 0.42 + m.id * 0.32)
    act(task, m.id)
  }
  until(() => players.every(m => m.brain.prompt), 16)
  const t0 = w.t
  until(() => w.t > t0 + 3)
  for (const m of players) {
    assert.ok(m.pet.onFloor && m.landed && m.brain.prompt)
    assert.equal(m.personality.count, 0)
    choose('friendly', m)
  }
  until(() => w.span?.latched)
  assert.ok(w.span.helper != null && w.span.call == null)
  assert.ok(players.every(m => m.personality.count === 1))
  until(() => w.cleared)
})
test('A redo after charging keeps the spark and only replaces the vault lesson', t => {
  const old = learn(make(), 4, 'focused')
  const {
    world: w,
    m,
    profile,
    until,
    choose,
    redo,
    act,
  } = start(t, 4, creature({ scale: 2, legs: 4, wing: 5.8, coil: true }), old, true)
  redo()
  until(() => m.brain.prompt)
  assert.ok(w.charged && m.brain.prompt.socket)
  assert.notEqual(w.action(0, { type: 'example', ...m.brain.prompt, pick: 'friendly' }), '')
  choose('rings')
  assert.equal(profile.examples.rows.length, 1)
  assert.equal(profile.examples.rows[0].pick, 'rings')
  assert.equal(m.personality.count, 1)
  assert.equal(w.charged, true)
  act(task)
  until(() => {
    if (w.locks?.phase === 'ready')
      act({ type: 'path', side: w.locks.miss ? 2 : 1, turn: w.locks.turn, epoch: w.epoch })
    return w.waking != null || m.brain.reason
  }, 60)
  assert.ok(w.waking != null, m.brain.reason)
})
test('Replacing an example retains older Hearts and the other levels. Unknown saved examples are ignored.', () => {
  const old = make()
  old.personality = shape(old.personality, 18, 2, 1, who.seed).next
  old.story = readStory({}, old.personality)
  const s = learn(learn(old, 0, 'cautious'), 1, 'bold')
  const re = learn(s, 0, 'curious')
  assert.deepEqual(re.personality, { ...learn(learn(old, 1, 'bold'), 0, 'curious').personality, rev: 4 })
  assert.equal(re.personality.count, 3)
  const raw = structuredClone(re.examples)
  raw.rows.push(null, { level: 0, pick: 'bold' }, { level: '2', pick: 'friendly' }, { level: 2, pick: 'bogus' })
  assert.deepEqual(readExamples(raw, re.personality, who.seed), re.examples)
  assert.deepEqual(readExamples(raw, old.personality, who.seed), { rows: [] })
})

test('All 72 orderings of advice on a first trip agree with the routes learned by a fresh Heart', () => {
  const expected = [
    ['weave', 'patience', 'release'],
    ['scramble', 'switchback'],
    ['clock', 'brake', 'duet'],
    ['direct', 'thermal'],
    ['duct', 'vent'],
    ['ascend', 'spiral'],
  ]
  for (const seed of [9, 103, 271, 21799, 0xffffffff]) {
    let trips = 0
    function advance(level, net) {
      const entries = level === 5 ? socketLesson.options : scenes[level].options
      for (const [i, ex] of entries.entries()) {
        const next = demonstrate(net, ex, seed)
        const outcome = level === 2 ? crossing(next).route : plan(next, ex.site).path
        assert.equal(outcome, expected[level][i], seed + ' ' + ex.action)
        const score = n => feel(n, ex.mask).values[ex.trait]
        assert.ok((score(next) - score(net)) * (ex.goal ? 1 : -1) >= 0)
        assert.equal(next.count, net.count + 1)
        if (level < 4) advance(level + 1, next)
        else if (level === 4) trips++
      }
      if (level === 4) advance(5, net) // a redo replaces the vault slot
    }
    advance(0, freshPersonality(seed))
    assert.equal(trips, 72)
  }
})

const hauler = creature({ scale: 1, legs: 4, tail: 1, weight: 1 })
for (const [lesson, expected] of [
  ['bold', 'scramble'],
  ['cautious', 'switchback'],
]) {
  test(
    'Same hauler, different advice at the gears. ' + lesson + ' leads to ' + expected + ' without a second lesson',
    t => {
      const saved = learn(make(), 0, lesson)
      const { world, m, act, until, profile } = start(t, 1, hauler, saved)
      act(task)
      until(() => m.brain.consider || m.brain.prompt)
      const idea = m.brain.consider
      assert.ok(idea)
      assert.equal(idea.source, 'drain')
      assert.equal(idea.path, expected)
      assert.equal(
        idea.score,
        idea.goal ? feel(saved.personality, idea.mask).values[0] : 1 - feel(saved.personality, idea.mask).values[0],
      )
      assert.equal(idea.mask, 9)
      const ask = { type: 'advise', ...idea }
      for (const patch of [{ epoch: idea.epoch + 1 }, { id: idea.id + 1 }, { rev: idea.rev + 1 }, { level: 0 }]) {
        assert.notEqual(world.action(0, { ...ask, ...patch }), '')
      }
      assert.equal(world.sample().players[0].mind.consider.source, 'drain')
      until(() => m.brain.path)
      assert.equal(m.brain.path, expected)
      assert.equal(m.idea.transfer.source, 'drain')
      assert.equal(m.idea.transfer.score, idea.score)
      assert.notEqual(world.action(0, ask), '')
      assert.equal(world.sample().players[0].mind.tried, true)
      until(() => world.cleared)
      assert.deepEqual(m.personality, saved.personality)
      assert.deepEqual(profile.examples, saved.examples)
    },
  )
}
test('A hesitant Pip still asks. An unsolicited lesson can override a confident plan at the same spot', t => {
  const uncertain = start(t, 1, hauler, learn(make(), 0, 'curious'))
  uncertain.act(task)
  uncertain.until(() => uncertain.m.brain.prompt || uncertain.m.brain.consider)
  assert.ok(uncertain.m.brain.prompt)
  assert.equal(uncertain.m.personality.count, 1)
  const { m, world, act, until, choose, profile } = start(t, 1, hauler, learn(make(), 0, 'bold'))
  act(task)
  until(() => m.brain.consider)
  const idea = m.brain.consider
  const point = m.pet.rb.translation()
  const op = { type: 'advise', ...idea }
  act(op)
  assert.ok(m.brain.prompt)
  assert.equal(m.brain.consider, null)
  assert.notEqual(world.action(0, op), '')
  assert.notEqual(world.action(0, { type: 'example', ...idea, pick: 'cautious' }), '')
  assert.equal(m.personality.count, 1)
  assert.deepEqual(m.pet.rb.translation(), point)
  choose('cautious')
  assert.equal(world.sample().players[0].mind.received.changed, true)
  const stamp = world.t
  until(() => m.brain.path)
  assert.ok(world.t - stamp > 2.5)
  assert.equal(m.brain.path, 'switchback')
  assert.deepEqual(profile.examples.rows, [
    { level: 0, pick: 'bold' },
    { level: 1, pick: 'cautious' },
  ])
  until(() => world.cleared)
})
test('If a confident uncoached attempt fails, Give advice reopens the meadow checkpoint', t => {
  const before = learn(learn(make(), 0, 'bold'), 1, 'bold')
  const { m, world, act, until, choose, profile, redo } = start(t, 2, glider, before)
  act(task)
  until(() => m.brain.consider)
  assert.equal(m.brain.consider.path, 'clock')
  until(() => m.brain.cross?.phase === 'lesson')
  assert.equal(m.brain.cross.miss, 'early')
  assert.deepEqual(m.personality, before.personality)
  assert.equal(profile.examples.rows.length, 2)
  redo()
  until(() => m.brain.prompt, 2)
  assert.ok(m.landed)
  choose('friendly')
  until(() => world.cleared)
  assert.equal(m.personality.count, 3)
  assert.equal(profile.examples.rows[2].pick, 'friendly')
})
for (const [from, pick, progress, design, route] of [
  [0, 'curious', 2, glider, 'brake'],
  [2, 'curious', 3, creature({ scale: 2, legs: 4, wing: 5.8 }), 'thermal'],
  [2, 'friendly', 4, creature({ scale: 1, legs: 4, n: 2.25 }), 'vent'],
]) {
  test('A prior ' + pick + ' lesson transfers to ' + route + ' in a different body', t => {
    const old = learn(make(), from, pick)
    // Who was told to be friendly at the bridge asked the keeper there.
    if (route === 'vent') old.story = { ...old.story, events: ['keeper'] }
    const { m, world, act, until } = start(t, progress, design, old)
    act(task)
    until(() => m.brain.consider || m.brain.prompt)
    assert.ok(m.brain.consider, 'Pip stopped for a second lesson')
    assert.equal(m.brain.consider.source, lessonAt(from, pick).site)
    assert.equal(m.brain.consider?.path, route)
    until(() => m.brain.path || m.brain.cross?.path)
    assert.equal(m.brain.path || m.brain.cross?.path, route)
    until(() => world.cleared || world.charged)
    assert.deepEqual(old.personality, m.personality)
  })
}

test('Build keeps a missed crossing and ignores obsolete answers. Only a new geometry needs to glide again.', t => {
  const before = learn(learn(make(), 0, 'bold'), 1, 'bold')
  const { world, act, until, redo, profile } = start(t, 2, glider, before)
  const current = () => world.members.get(0)
  act(task)
  until(() => current().brain.cross?.phase === 'lesson')
  const oldId = current().brain.cross.id
  const saved = structuredClone(profile.personality)
  act({ type: 'jack' })
  act({ type: 'cancel' })
  assert.equal(current().brain.cross?.miss, 'early')
  assert.ok(current().landed && current().tried === world.epoch)
  assert.notEqual(current().brain.cross.id, oldId)
  assert.notEqual(world.action(0, { type: 'attempt', id: oldId, rev: saved.rev }), '')
  redo()
  until(() => current().brain.prompt, 2)
  const oldQuestion = { type: 'example', ...current().brain.prompt, pick: 'friendly' }
  act({ type: 'jack' })
  act({ type: 'fit', name: 'Pip', design: { ...glider, cells: [...glider.cells].reverse() } })
  assert.ok(current().landed && current().tried === world.epoch)
  assert.equal(current().brain.mode, 'stay')
  for (let i = 0; i < 140; i++) world.step()
  assert.ok(current().pet.onFloor && current().pet.rb.translation().z < -80)
  assert.equal(current().brain.prompt, undefined)
  assert.notEqual(world.action(0, oldQuestion), '')
  const since = world.t
  redo()
  until(() => current().brain.prompt, 2)
  assert.ok(world.t - since < 1.2)
  assert.notEqual(world.action(0, oldQuestion), '')
  act({ type: 'jack' })
  act({ type: 'fit', design: creature({ scale: 2, wing: 1.8 }) })
  assert.ok(!current().landed && !current().brain.cross)
  assert.ok(current().pet.rb.translation().z > -74)
  assert.deepEqual(profile.personality, saved)
  assert.deepEqual(profile.examples.rows, before.examples.rows)
  assert.notEqual(world.action(0, oldQuestion), '')
})

test('Repairing short legs clears the physical stop, retains advice, and wins without a second question', t => {
  const opts = { scale: 1, legs: 4, weight: 1, tail: 1 }
  const active = creature({ ...opts, n: 2.15 })
  const { world, m, act, until, choose, profile } = start(t, 1, active)
  act(task)
  until(() => m.brain.prompt)
  choose('bold')
  until(() => m.brain.reason)
  const problem = m.brain.reason
  assert.match(problem, /steps/)
  const saved = structuredClone(profile.personality)
  act({ type: 'jack' })
  act({ type: 'cancel' })
  assert.equal(m.brain.reason, problem)
  assert.ok(!m.brain.prompt)
  act({ type: 'jack' })
  act({ type: 'fit', design: creature(opts) })
  const restored = world.members.get(0)
  assert.ok(!restored.brain.reason)
  act(task)
  until(() => world.cleared || restored.brain.reason || restored.brain.prompt)
  assert.ok(world.cleared)
  assert.deepEqual(profile.personality, saved)
  assert.deepEqual(profile.examples.rows, [{ level: 1, pick: 'bold' }])
})
