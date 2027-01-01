// The contributor tool must select the right world and measure what happened in it.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Vector3 } from 'three'
import { planFor } from '../scripts/playtest.ts'
import { flights, reportFlights, rimGap } from '../scripts/playtest/flight.ts'
import { RING } from '../src/core/course.ts'
import { islandOf } from '../src/core/island.ts'

const green = islandOf('island')!
test('a playtest selects the requested island, its activities and only the requested scenes', () => {
  const p = planFor(['island', green.id, '--view'])
  assert.equal(p.fly, green)
  assert.ok(p.tests.includes('tests/lap.test.ts'))
  assert.deepEqual(p.scenes, ['islandVisit'])
  assert.deepEqual(p.env, { ISLAND: green.id })
  const desert = planFor(['island', 'desert'])
  assert.equal(desert.fly, undefined)
  assert.ok(desert.tests.includes('tests/course.test.ts'))
  assert.deepEqual(desert.scenes, [])
  assert.ok(!planFor(['island', 'four-forts']).tests.includes('tests/lap.test.ts'))
  assert.throws(() => planFor(['flight', 'desert']))
  assert.throws(() => planFor(['island', 'missing-island-id']))
})

test('a contributor can check a specific addition alongside the examples', () => {
  const plan = planFor(['vehicle', '--test', 'engine', '--scene', 'seat', '--plan'])
  assert.ok(plan.dry)
  assert.ok(plan.tests.includes('tests/engine.test.ts') && plan.tests.includes('tests/vehicle.test.ts'))
  assert.deepEqual(plan.scenes, ['seat'])
  assert.deepEqual(planFor(['piece', 'brick-2x4', '--view']).env, { PIECE: 'brick-2x4' })
  assert.deepEqual(planFor(['destination', 'volcano-island']).env, { DESTINATION: 'volcano-island' })
  assert.deepEqual(planFor(['custom', '--test', 'engine']).tests, ['tests/engine.test.ts'])
  for (const args of [
    ['custom'],
    ['piece'],
    ['piece', 'nonsense-piece'],
    ['vehicle', '--test', '../package'],
    ['custom', '--scene', 'postcards'],
    ['custom', '--scene', '--help'],
  ])
    assert.throws(() => planFor(args))
})

test('the rim can hit a slope between the edge and the center, and must also clear water', () => {
  const gate = { at: new Vector3(0, 20, 0), yaw: 0, way: new Vector3(0, 0, 1) }
  const slope = { heightAt: (x: number) => (Math.abs(x - RING / 2) < 0.1 ? 12 : 0) }
  assert.ok(rimGap(slope, gate) < 0)
  gate.way.set(1, 0, 0)
  assert.equal(rimGap(slope, gate), 20 - RING)
  gate.at.y = RING - 1
  assert.equal(rimGap({ heightAt: () => -5 }, gate), -1)
})

test('the pilot uses the real finish and reports a miss even with clear terrain', () => {
  const [course] = flights(green)
  assert.ok(course.gaps.every(g => g > 0))
  const [slow, fast] = course.birds[0]
  assert.equal(slow.finishes, 12)
  assert.equal(fast.finishes, 12)
  assert.ok(fast.fastest! < slow.fastest!)
  const impossible = structuredClone(green)
  // The eagle cannot reach this height. All rings are nevertheless above the land.
  impossible.courses![0].gates[2][1] = 300
  const [high] = flights(impossible)
  assert.ok(high.gaps.every(g => g > 0))
  for (const trial of high.birds[0]) {
    assert.equal(trial.finishes, 0)
    assert.equal(
      [...trial.misses.values()].reduce((a, b) => a + b, 0),
      trial.attempts,
    )
  }
  assert.equal(
    reportFlights(impossible, () => {}),
    false,
  )
})
