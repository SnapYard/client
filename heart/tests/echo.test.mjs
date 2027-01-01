import test from 'node:test'
import assert from 'node:assert/strict'
import { R, creature } from './builders.mjs'
import { FixedHeart as Expedition, preset } from './fixed-heart.mjs'
import { dt } from '../sim/course.mjs'
import { dwell } from '../sim/field-school.mjs'
import { echoSample } from '../sim/echo.mjs'
import { wheelZ, plate, padRadius } from '../sim/pier.mjs'
import { wait, follow, dodge } from '../sim/brain.mjs'
import { point } from '../sim/parts.mjs'
import { limits } from '../sim/trials.mjs'

function setup(t, progress = 1) {
  const events = []
  const world = new Expedition(R, e => events.push(e), { progress, charged: progress === 4 })
  t.after(() => world.close())
  return { world, events }
}
function member(n, body, scout, seed = 2742) {
  return { design: body, scout, seed, name: 'Scout ' + n }
}
function trail(t, legs = 4) {
  const { world } = setup(t)
  world.register(0, member(0, creature({ legs })))
  send(world, 0, 'echo')
  advance(world, 0.5)
  return world
}
function send(world, id, type, rest = {}) {
  assert.equal(world.action(id, { type, ...rest }), '', type)
}
function advance(world, seconds) {
  for (let k = 0; k < Math.round(seconds / dt); k++) world.step()
}
function until(world, condition, seconds = 12) {
  for (let k = 0; k < seconds / dt; k++) {
    if (condition()) return
    world.step()
  }
  assert.fail(
    'No progress: ' +
      [...world.members.values()].map(m => [m.id, m.brain.phase, m.brain.reason, m.lane?.lit].join('/')).join(', '),
  )
}
test('Only the host of an unlocked course can take a side trip. A jack in use blocks departures.', t => {
  const { world } = setup(t, 0)
  world.register(0, member(0, creature()))
  assert.match(world.action(0, { type: 'echo' }), /Drain Gate/)
  const w = trail(t)
  w.register(1, member(1, creature()))
  assert.match(w.action(1, { type: 'resume' }), /host/)
  assert.match(w.action(0, { type: 'visit', stage: 0 }), /Return/)
  assert.match(w.action(0, { type: 'next' }), /Return/)
  send(w, 1, 'jack')
  assert.match(w.action(1, { type: 'guide' }), /jack/)
  assert.match(w.action(0, { type: 'resume' }), /jack/)
  assert.ok(w.action(1, { type: 'fit', design: creature({ scale: 1 }) }))
  send(w, 1, 'cancel')
  send(w, 0, 'resume')
  assert.equal(w.stage, 1)
  assert.match(w.action(1, { type: 'echo' }), /host/)
  send(w, 1, 'jack')
  assert.match(w.action(0, { type: 'echo' }), /jack/)
  assert.equal(w.pier, null)
})

test('A saved flyer stays parked, and a builder without a saved scout starts with their Heart alone', t => {
  const { world: w } = setup(t, 4)
  const flyer = creature({ scale: 2, legs: 4, wing: 6, coil: true })
  w.register(0, member(0, flyer))
  send(w, 0, 'echo')
  advance(w, 0.5)
  const m = w.members.get(0)
  assert.equal(w.profiles.get(0).design.cells.length, 1)
  assert.match(m.brain.reason, /leg/)
  assert.ok(w.action(0, { type: 'guide' }))
  send(w, 0, 'jack')
  send(w, 0, 'fit', { design: creature({ eye: false }) })
  advance(w, 0.2)
  assert.match(w.members.get(0).brain.reason, /Eye/)
  w.input(0, { z: -1 })
  advance(w, 3)
  assert.equal(w.members.get(0).lane.lit, 0)
  assert.equal(w.profiles.get(0).inStep, false)
  send(w, 0, 'resume')
  assert.equal(w.charged, true)
  assert.deepEqual(w.profiles.get(0).design, flyer)
})

test('A second read of the same signals after Recall is a new sighting. Old training messages do nothing.', t => {
  const w = trail(t)
  function decision() {
    send(w, 0, 'guide')
    until(w, () => w.members.get(0).brain.encounter?.where === 'pace')
    return w.members.get(0).brain.encounter
  }
  const c = decision()
  advance(w, 0.15)
  assert.equal(w.members.get(0).lane.charge, 0)
  send(w, 0, 'recall')
  const again = decision()
  assert.notEqual(again.id, c.id)
  assert.equal(again.mask, c.mask)
  assert.ok(w.action(0, { type: 'teach', encounter: c.id, mask: c.mask, rev: c.rev, target: wait }))
  assert.ok(w.action(0, { type: 'retry', id: c.id, rev: c.rev }))
  assert.equal(w.members.get(0).personality.count, 0)
  assert.equal(w.members.get(0).brain.encounter, again)
})

test('A real pad holds only while both are stationary. Stepping away breaks the streak, never a banked pair.', t => {
  const w = trail(t),
    m = w.members.get(0),
    d = m.lane
  send(w, 0, 'guide')
  until(w, () => {
    return d.charge > dwell * 0.45
  })
  assert.ok(d.owner && d.pet)
  w.input(0, { x: -0.8 })
  const gold = plate(0, 0, true)
  until(w, () => Math.abs(m.walker.body.translation().x - gold.x) > padRadius + 0.07, 1.2)
  assert.equal(d.charge, 0)
  assert.equal(d.lit, 0)
  w.input(0, {})
  advance(w, 0.4)
  assert.equal(d.owner, false)
  send(w, 0, 'guide')
  until(w, () => d.charge > 0)
  advance(w, dwell * 0.8)
  assert.equal(d.lit, 0)
  until(w, () => d.lit === 1)
  send(w, 0, 'recall')
  assert.equal(w.members.get(0).lane.lit, 1)
  assert.equal(echoSample(w.members.get(0)).pace, 32)
  send(w, 0, 'restart')
  assert.equal(w.members.get(0).lane.lit, 0)
  assert.equal(w.members.get(0).personality.count, 0)
})

test('Four lanes, four different gaits. Only a completed pair releases its own shutter. The same Heart comes home.', t => {
  const { world: w, events } = setup(t, 4)
  const designs = Array.from({ length: 4 }, (_, n) => creature({ scale: 1, legs: n + 1 }))
  for (let id = 0; id < 4; id++) {
    assert.equal(limits(designs[id], 4), '')
    w.register(id, member(id, designs[id], creature({ legs: id + 1 }), 2742 + id))
    // Two seats already here when the host leaves. Two arrive partway.
    if (id === 1) send(w, 0, 'echo')
  }
  advance(w, 0.5)
  const completed = [],
    singles = [[], [], [], []],
    next = [0, 0, 0, 0]
  let snapshots = 0
  until(
    w,
    () => {
      for (const [id, m] of w.members) {
        assert.equal(m.brain.reason, '')
        if (w.t < 0.6 + id * 0.65) continue
        if (m.lane.lit === 3) {
          if (completed[id] === undefined) completed[id] = w.t
          continue
        }
        if (next[id] === m.lane.lit) {
          // Human input held against the barrier for two builds, tap-to-walk for two.
          if (id % 2 === 0) w.input(id, { z: -1 })
          else send(w, id, 'guide')
          next[id]++
        }
        const c = m.brain.encounter
        if (c && singles[id].at(-1)?.id !== c.id) singles[id].push(c)
        if (m.lane.lit === 0) assert.equal(m.lane.open[0], 0)
        if (w.members.get(3).lane.lit === 0 && m.lane.open[0] > 0.2) snapshots++
      }
      return completed.filter(Boolean).length === 4
    },
    40,
  )
  assert.ok(snapshots > 0)
  assert.ok(completed[0] > completed[3], 'a one-legged hop should take longer even with an early start')
  for (const [id, m] of w.members) {
    assert.equal(w.profiles.get(id).inStep, true)
    const samples = singles[id]
    assert.ok(samples.some(c => c.where === 'wheel' && !c.stopped && c.choice === dodge))
    assert.ok(samples.filter(c => c.where === 'pace' && !c.stopped).length === 3)
    assert.ok(samples.some(c => c.where === 'rest' && c.choice === wait))
    assert.ok(samples.filter(c => c.where === 'pace').every(c => c.choice === follow))
    const pace = samples.filter(s => s.where === 'pace')
    assert.ok(samples.some(s => s.where === 'rest' && s.mask === 64))
    assert.equal(pace[1].mask, 96)
    assert.equal(m.lane.pace, pace.at(-1).mask & 34)
    assert.equal(events.filter(e => e.type === 'pair' && e.id === id).length, 3)
  }
  const memory = w.describe().personalities
  send(w, 0, 'resume')
  assert.equal(w.stage, 4)
  assert.equal(w.charged, true)
  assert.deepEqual(w.describe().personalities, memory)
  assert.deepEqual(
    w.describe().people.map(p => p.design),
    designs,
  )
  assert.ok(w.describe().people.every(p => p.inStep))
})

test('Backing up at the spinning wheel leaves the scout waiting beyond the teeth until the builder catches up.', t => {
  const w = trail(t),
    m = w.members.get(0)
  for (let i = 0; i < 2; i++) {
    send(w, 0, 'guide')
    until(w, () => {
      return m.lane.lit === i + 1
    })
  }
  send(w, 0, 'guide')
  until(w, () => {
    return m.lane.wheel && !m.brain.encounter.stopped
  })
  w.input(0, { z: 1 })
  advance(w, 1.25)
  w.input(0, {})
  until(w, () => m.pet.rb.translation().z < wheelZ - 1.75)
  for (let i = 0; i < 500; i++) {
    w.step()
    assert.ok(m.pet.rb.translation().z < wheelZ - 1.55)
  }
  assert.equal(m.lane.lit, 2)
  assert.equal(m.brain.reason, '')
  send(w, 0, 'guide')
  until(w, () => {
    return m.lane.lit === 3
  })
})

test('Disconnecting at a checkpoint cannot pass a half-finished lane to a new player', t => {
  const w = trail(t)
  w.register(1, member(1, creature({ legs: 1 })))
  const guest = w.members.get(1)
  send(w, 1, 'guide')
  until(w, () => {
    return guest.lane.lit === 1
  })
  w.remove(1)
  advance(w, 0.25)
  w.register(1, member(1, creature({ legs: 4 }), undefined, 881))
  const other = w.members.get(1)
  assert.equal(other.lane.lit, 0)
  assert.deepEqual(other.lane.open, [0, 0, 0])
  assert.equal(other.personality.count, 0)
  assert.equal(w.members.get(0).lane.lit, 0)
  assert.ok(w.describe().people.every(p => !p.inStep))
})

test('Choosing Dodge does not let a ten-stud crossbar pass through the teeth. One removed brick fixes the fit.', t => {
  const { world: w } = setup(t)
  const crossbar = creature({ legs: 1, jaw: false })
  for (let x = -4; x <= 5; x++) if (x) crossbar.cells.push(point(x, 0, 0))
  assert.equal(limits(crossbar, 0), '')
  w.register(0, member(0, crossbar))
  send(w, 0, 'echo')
  advance(w, 67 * dt)
  let index = 0,
    correct = false
  const m = w.members.get(0)
  until(
    w,
    () => {
      if (m.lane.lit === index && index < 3) {
        send(w, 0, 'guide')
        index++
      }
      if (m.brain.encounter?.where === 'wheel' && m.brain.encounter.choice === dodge) correct = true
      return Boolean(m.brain.reason) || m.lane.lit === 3
    },
    48,
  )
  assert.equal(correct, true)
  assert.match(m.brain.reason, /narrower/)
  assert.equal(m.lane.lit, 2)
  assert.equal(w.profiles.get(0).inStep, false)
  const saved = structuredClone(m.personality)
  const slim = { unit: crossbar.unit, cells: crossbar.cells.slice(0, -1) }
  send(w, 0, 'jack')
  send(w, 0, 'fit', { design: slim })
  const fitted = w.members.get(0)
  assert.equal(fitted.lane.lit, 2)
  send(w, 0, 'guide')
  until(w, () => fitted.lane.lit === 3, 24)
  assert.deepEqual(fitted.personality, saved)
  assert.equal(w.profiles.get(0).inStep, true)
})

test('Learning at a lane changes pace without teaching a move or unlocking a shutter.', t => {
  const w = trail(t),
    m = w.members.get(0)
  preset(w, 0, { mask: 32, trait: 2, goal: 0, rev: 0 })
  assert.equal(m.lane.lit, 0)
  assert.equal(m.personality.count, 1)
  send(w, 0, 'guide')
  until(w, () => m.lane.lit === 1)
  send(w, 0, 'resume')
  assert.deepEqual(w.members.get(0).personality, m.personality)
})
test('A visit after the last gate returns to the island with the full set of remembered bodies', t => {
  const forms = {
    0: creature({ legs: 2 }),
    1: creature({ scale: 1, legs: 4, weight: 1 }),
    3: creature({ scale: 2, legs: 4, wing: 6 }),
  }
  const w = new Expedition(R, () => {}, { progress: 5, forms })
  t.after(() => w.close())
  w.register(0, member(0, forms[3], forms[0]))
  advance(w, 0.2)
  assert.equal(w.sanctuary.members.size, 3)
  send(w, 0, 'echo')
  assert.equal(w.sanctuary, null)
  assert.deepEqual(w.profiles.get(0).design, forms[0])
  advance(w, 0.25)
  send(w, 0, 'resume')
  advance(w, 0.4)
  assert.equal(w.stage, 5)
  assert.equal(w.sanctuary.members.size, 3)
  assert.deepEqual(w.profiles.get(0).design, forms[3])
  assert.deepEqual(w.forms, forms)
})
