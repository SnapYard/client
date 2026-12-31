import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DEAD, WAYS, pick } from '../src/ui/football/fan.ts'

/** A slide in this direction, in degrees: 0 is right and 90 is up. */
const slide = (degrees: number, far = 60, dead?: number) => {
  const a = (degrees * Math.PI) / 180
  return pick(Math.cos(a) * far, -Math.sin(a) * far, dead)
}

test('a finger that hardly moves is a tap, whichever way it moves', () => {
  assert.equal(pick(0, 0), 0)
  for (let a = 0; a < 360; a += 15) {
    assert.equal(slide(a, DEAD - 0.01), 0)
    assert.notEqual(slide(a, DEAD + 0.01), 0)
  }
  assert.equal(slide(90, 35, 40), 0, 'a tablet has a wider one')
})

test('three numbers go from left to right in front, and 1 and 5 are behind', () => {
  assert.deepEqual(
    WAYS.map(a => slide(a)),
    [1, 2, 3, 4, 5],
  )
  assert.deepEqual([pick(-35, 48), pick(-57, -18), pick(0, -60), pick(57, -18), pick(35, 48)], [1, 2, 3, 4, 5])
  assert.equal(slide(162, 900), 2, 'however far it goes')
})

test('each number ends where the next one begins', () => {
  for (const [edge, before, after] of [
    [54, 4, 3],
    [126, 3, 2],
    [198, 2, 1],
    [270, 1, 5],
    [342, 5, 4],
  ])
    assert.deepEqual([slide(edge - 0.1), slide(edge + 0.1)], [before, after], `at ${edge}`)
  assert.equal(pick(0, 60), 1, 'straight down')
})
