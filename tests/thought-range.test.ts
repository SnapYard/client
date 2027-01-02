// Pip's thought bubble is words of one size on the page. Without a limit it showed above a Pip who was a speck on another shore.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { THOUGHT, legible } from '../src/core/thought-range.ts'

test('a thought is plain beside Pip, fades with the meters, and is gone from far off', () => {
  for (const near of [0, 3, 12, THOUGHT.clear]) assert.equal(legible(near), 1)
  const half = legible((THOUGHT.clear + THOUGHT.gone) / 2)
  assert.ok(Math.abs(half - 0.5) < 1e-9)
  for (const far of [THOUGHT.gone, 46, 50, 400, 5000, Infinity]) assert.equal(legible(far), 0)
})

test('it never grows plainer again with more meters', () => {
  let last = 1
  for (let m = 0; m <= 60; m += 0.5) {
    const now = legible(m)
    assert.ok(now <= last && now >= 0 && now <= 1)
    last = now
  }
})
