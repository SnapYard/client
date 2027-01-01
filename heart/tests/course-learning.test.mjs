import assert from 'node:assert/strict'
import test from 'node:test'
import { creature, R, run, choosePath } from './builders.mjs'
import { flyer } from './shapes.mjs'
import { Expedition } from '../sim/expedition.mjs'
const seed = 103
const scout = creature()
const strong = creature({ scale: 1, legs: 4, weight: 1, tail: 1 })
const smallWings = creature({ scale: 2, wing: 1.9 })
const rider = creature({ scale: 2, legs: 4, wing: 5.8, seat: 1 })
const withCoil = creature({ scale: 2, legs: 4, wing: 5.8, coil: true })
const order = { type: 'intent', mode: 'task' }
function completeCourse(stepIn) {
  const w = new Expedition(R, () => {})
  try {
    w.register(0, { name: 'Pip', seed, design: scout })
    const doIt = op => assert.equal(w.action(0, op), '')
    const habits = [],
      plans = []
    for (const [stage, design] of [
      [0, scout],
      [1, strong],
      [2, smallWings],
      [3, rider],
      [4, scout],
      [4, withCoil],
    ]) {
      if (w.stage !== stage) doIt({ type: 'next' })
      assert.equal(w.stage, stage)
      doIt({ type: 'jack' })
      doIt({ type: 'fit', design })
      if (stage === 3) doIt({ type: 'ride' })
      const m = w.members.get(0)
      doIt(order)
      let proposed
      const before = structuredClone(m.personality)
      const stops = [],
        visited = new Set()
      let padTicks = 0
      for (let tick = 0; tick < 60 * 120; tick++) {
        w.step()
        choosePath(w)
        const c = m.brain.encounter
        if (c) visited.add(c.where)
        if (m.brain.settle > 0) padTicks++
        if (m.brain.consider && !proposed) {
          proposed = m.brain.consider.path
          if (stepIn) doIt({ type: 'advise', ...m.brain.consider })
          else plans.push(proposed)
        }
        if (m.brain.prompt) {
          const pick = ['bold', 'cautious', 'friendly', 'curious', 'focused'][stage]
          doIt({ type: 'example', ...m.brain.prompt, pick })
          habits.push(pick)
        }
        if (c?.stopped) stops.push(c.where)
        if (w.cleared || (stage === 4 && (design === scout ? w.charged : w.waking))) break
      }
      assert.deepEqual(stops, [])
      assert.ok(w.cleared || (stage === 4 && (design === scout ? w.charged : w.waking)))
      if (stage === 0) assert.deepEqual([...visited], ['gears', 'prize', 'return'])
      if (stage === 1 || (stage === 4 && design === scout)) assert.ok(padTicks >= 130)
      assert.equal(m.personality.count, habits.length)
      if (proposed && !stepIn) assert.deepEqual(m.personality, before)
    }
    return { habits, plans }
  } finally {
    w.close()
  }
}

test('The builder can still choose an example in each area without any action prompts', () => {
  const { habits } = completeCourse(true)
  assert.deepEqual(habits, ['bold', 'cautious', 'friendly', 'curious', 'focused'])
})
test('Pip can finish with two lessons and make four independent decisions without any new training', () => {
  const { habits, plans } = completeCourse(false)
  assert.deepEqual(habits, ['bold', 'curious'])
  assert.deepEqual(plans, ['scramble', 'clock', 'vent', 'spiral'])
})

test('Disconnecting with a core drops it. The other player can finish the haul.', t => {
  const w = new Expedition(R, () => {}, { progress: 1 })
  t.after(() => w.close())
  w.register(0, { name: 'Pip', seed, design: strong })
  w.register(1, { name: 'Moss', seed: 500, design: strong })
  assert.equal(w.action(1, order), '')
  for (let i = 0; i < 1800 && w.key.holder == null; i++) w.step()
  assert.equal(w.key.holder, 1)
  w.remove(1)
  assert.equal(w.key.holder, null)
  assert.equal(w.action(0, order), '')
  for (let i = 0; i < 5200 && !w.cleared; i++) {
    w.step()
    const q = w.members.get(0).brain.prompt
    if (q) assert.equal(w.action(0, { type: 'example', ...q, pick: 'bold' }), '')
  }
  assert.ok(w.cleared)
})
test('Runway takeoff keeps the same verdict across launch times on marginal wing placements', () => {
  for (const [cfg, ok] of [
    [{ L: 1.9 }, true],
    [{ L: 1.9, dz: -3, dy: 1 }, true],
    [{ L: 1.9, dz: -1, dy: 3 }, false],
    [{ L: 1.9, dz: 1, dy: 3 }, false],
    [{ L: 1, R: 1.9, scale: 2 }, true],
  ]) {
    for (const pause of [0, 0.12, 0.85, 2, 12]) {
      const trial = run(2, flyer(cfg), { idle: pause })
      assert.equal(trial.ok, ok, JSON.stringify({ cfg, pause, trial }))
    }
  }
})
