import assert from 'node:assert/strict'
import { test } from 'node:test'
import { COLORS } from '../src/core/catalog.ts'
import { search } from '../src/core/search.ts'

const top = (q: string) => search(q).parts[0]?.id
test('search understands sizes, colors, order and typos', () => {
  for (const [q, id] of [
    ['2x4', 'brick-2x4'],
    ['4x2 plate', 'plate-2x4'],
    ['plate 2 4', 'plate-2x4'],
    ['slope 33 3x4', 'slope33-3x4'],
    ['yellow slope 45 2x2', 'slope45-2x2'],
    ['4 by 12 plate', 'plate-4x12'],
    ['red 2x4', 'brick-2x4'],
    ['jack', 'jack'],
    ['v8', 'engine-v8'],
    ['monster', 'wheel-monster'],
    ['stering axle', 'axle-steer'],
    ['pl 6x12', 'plate-6x12'],
    ['seat', 'seat'],
    ['windshield', 'windscreen-2x4'],
    ['tire', 'wheel-small'],
    ['slik', 'wheel-slick'],
    ['headl', 'lamp-head'],
    ['rocket', 'thruster'],
    ['stairs', 'stairs-4x2'],
    ['staircase 4x4', 'stairs-4x4'],
    ['spiral', 'stairs-spiral'],
    ['handrail', 'stairs-rail-4x4'],
    ['landing', 'landing-4x4'],
  ] as const)
    assert.equal(top(q), id, q)
  assert.equal(COLORS[search('light grey plate').color!].name, 'Light Gray')
  assert.equal(COLORS[search('clear blue window').color!].name, 'Clear Blue')
  assert.equal(search('zzzzq').parts.length, 0)
  const t = performance.now()
  for (let i = 0; i < 200; i++) search('suspension steer axle 2x4')
  const ms = (performance.now() - t) / 200
  console.log(`  ${ms.toFixed(2)} ms per search`)
  assert.ok(ms < 30, `${ms.toFixed(1)} ms per search`) // loose, for a busy computer
})

test('players can find paired and single suspension on the Wheels shelf', () => {
  const parts = search('suspension').parts
  assert.deepEqual(parts.map(p => p.id).sort(), [
    'axle-single',
    'axle-single-steer',
    'axle-sprung',
    'axle-sprung-steer',
  ])
  assert.ok(parts.every(p => p.category === 'Wheels'))
  assert.equal(top('front suspension'), 'axle-sprung-steer')
  assert.equal(top('rear shocks'), 'axle-sprung')
  assert.equal(top('individual suspension axle'), 'axle-single')
  assert.equal(top('single-wheel steering'), 'axle-single-steer')
  assert.equal(top('independent rear mount'), 'axle-single')
  assert.deepEqual(
    search('suspension 2x2', 'Wheels').parts.map(p => p.id),
    ['axle-single', 'axle-single-steer'],
  )
})
