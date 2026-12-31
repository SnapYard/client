import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Clock } from '../src/core/track.ts'

/** Two minutes of messages on a line where each is up to `uneven` seconds late, in order. `stall` is a hiccup of this computer every ten seconds. */
function listen(rate: number, uneven: number, stall = 0) {
  const c = new Clock(),
    due: [number, number][] = []
  let seed = 7,
    last = 0
  for (let n = 0; n < rate * 120; n++) {
    seed = (seed * 16807) % 2147483647
    last = Math.max(last, n / rate + 0.04 + (seed / 2147483647) * uneven)
    due.push([last, n / rate])
  }
  let newest = 0,
    frozen = 0,
    frames = 0,
    delay = 0
  for (let at = 0, n = 0; at < 119; n++) {
    const dt = stall && n % 600 === 599 ? stall : 1 / 60,
      was = c.now
    at += dt
    while (due.length && due[0][0] <= at) c.hear((newest = due.shift()![1]))
    c.step(dt)
    if (at < 5) continue
    assert.ok(c.now >= was, 'time never runs back')
    frames++
    delay += c.delay
    if (c.now > newest) frozen++
  }
  return { frozen: frozen / frames, delay: delay / frames }
}
test('others keep moving on an uneven line', () => {
  for (const rate of [15, 30]) for (const ms of [0, 20, 40, 60, 100]) assert.ok(listen(rate, ms / 1000).frozen < 0.001)
})
test('on a good line nobody is shown later than need be', () => {
  assert.ok(listen(30, 0.01).delay < 0.081)
  assert.ok(listen(15, 0.01).delay < 0.11)
})
test('a hiccup of this computer is not held against the line', () => {
  const { delay, frozen } = listen(15, 0.01, 0.25)
  assert.ok(delay < 0.12 && frozen < 0.005, `${delay} ${frozen}`)
})
