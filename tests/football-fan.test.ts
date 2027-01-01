import assert from 'node:assert/strict'
import { test } from 'node:test'
import { DEAD, WAYS, middle, pick } from '../src/ui/football/fan.ts'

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

test('the numbers go round in order: 1, 2 and 3 in front, 4 behind on the right and 5 behind on the left', () => {
  assert.deepEqual(
    WAYS.map(a => slide(a)),
    [1, 2, 3, 4, 5],
  )
  assert.deepEqual([pick(-57, -18), pick(0, -60), pick(57, -18), pick(35, 48), pick(-35, 48)], [1, 2, 3, 4, 5])
  assert.equal(slide(162, 900), 1, 'however far it goes')
})

test('each number ends where the next one begins', () => {
  for (const [edge, before, after] of [
    [54, 3, 2],
    [126, 2, 1],
    [198, 1, 5],
    [270, 5, 4],
    [342, 4, 3],
  ])
    assert.deepEqual([slide(edge - 0.1), slide(edge + 0.1)], [before, after], `at ${edge}`)
  assert.equal(pick(0, 60), 4, 'straight down')
})

test('the fan opens beside the finger: every number whole on the screen, clear of the finger and of a notch', () => {
  for (const [w, h] of [
    [320, 568],
    [430, 932],
    [568, 320],
    [932, 430],
  ])
    for (const [side, bottom] of [
      [0, 0],
      [w > h ? 47 : 0, 34],
    ])
      for (const [dx, dy] of [
        // In the corner, and where the button is.
        ...[-35, 0, 35].flatMap(x => [-35, 0, 35].map(y => [x, y])),
        ...[-46, -11, 24].flatMap(x => [-102, -67, -32].map(y => [x, y])),
      ]) {
        const finger = { x: w - side - 50 + dx, y: h - bottom - 45 + dy },
          free = { left: side, top: 0, right: w - side, bottom: h - bottom, stick: side + 112 },
          { x, y } = middle(finger, 1, free),
          where = `${w} by ${h}, ${side} ${bottom}, ${dx} ${dy}`
        for (const way of WAYS) {
          const a = (way * Math.PI) / 180,
            [u, v] = [x + 76 * Math.cos(a), y - 76 * Math.sin(a)]
          assert.ok(u - 20 >= free.left + 9.9 && u + 20 <= free.right - 9.9, `${way} across, ${where}`)
          assert.ok(v - 20 >= 9.9 && v + 20 <= free.bottom - 9.9, `${way} down, ${where}`)
          assert.ok(Math.hypot(u - finger.x, v - finger.y) >= 49.9, `${way} is under the finger, ${where}`)
        }
      }
})
