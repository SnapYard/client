// What swimming sounds like: soft water for each hand, and never the same stroke twice.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { TIDES } from '../src/audio/tide-cuts.ts'
import { nextStroke, STROKES } from '../src/audio/tides.ts'

test('each hand has three strokes in the water, and none follows itself', () => {
  assert.equal(STROKES.length, 2)
  const all = STROKES.flat()
  assert.equal(new Set(all).size, 6, 'six different recordings')
  for (const name of all) {
    const [, seconds] = TIDES[name]
    assert.ok(seconds > 0.5 && seconds < 1, `${name} is a stroke long`)
  }
  for (const last of [0, 1, 2])
    for (const chance of [0, 0.3, 0.5, 0.99]) {
      const next = nextStroke(last, () => chance)
      assert.ok(next !== last && [0, 1, 2].includes(next))
    }
  // Over many strokes each of the three is heard about as often as the others.
  let seed = 7,
    at = 0
  const heard = [0, 0, 0]
  for (let i = 0; i < 300; i++) heard[(at = nextStroke(at, () => (seed = (seed * 48271) % 2147483647) / 2147483647))]++
  assert.ok(Math.min(...heard) > 70, String(heard))
  assert.ok(TIDES.plunge[1] > 1 && TIDES.plunge[1] < 2.2)
})
