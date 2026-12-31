// What a player's figure is doing, as it travels: every field of a stance has a bit of its own, and arrives as it was sent.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Stance } from '../src/core/other.ts'
import { packStance, unpackStance } from '../src/net/messages.ts'

/** Always sent, with no bit of its own: the last two go with `gliding`. */
type Bare = 'p' | 'v' | 'yaw' | 'bank' | 'nose'
/** One figure for every field that has a bit. A new field of `Stance` belongs here too: the type check says so. */
const SAYS: { [K in Exclude<keyof Stance, Bare>]-?: Partial<Stance> } = {
  grounded: { grounded: true },
  swimming: { swimming: true },
  flying: { flying: true },
  gliding: { gliding: true, bank: 0.5, nose: -0.25 },
  holding: { holding: true },
  pitch: { pitch: -0.75 },
  on: { on: 31 },
  seat: { seat: 7 },
  controls: { seat: 7, controls: { throttle: 1, steer: -0.5, turn: 0.25, brake: true, boost: true, on: 1023 } },
  worm: { worm: [1, 12.5, -0.375, true, 2.25, -1] },
  push: { push: [31, 1.5, 0.25, -2.5, 0.6, -0.8] },
  bird: { bird: [2, 0.75, -1.5, true, 3.5, -0.5, 0.25, true] },
}
const FREE: Stance = { p: [1.5, 20.25, -3.125], v: [0.5, -1.25, 4], yaw: 1.5 },
  /** In a seat, where a figure is and what else it does is the vehicle's to say. */
  SEATED: Stance = { p: [0, 0, 0], v: [0, 0, 0], yaw: 0 },
  figure = (says: Partial<Stance>): Stance => ({ ...(says.seat === undefined ? FREE : SEATED), ...says })

test('everything a figure can be doing arrives as it was sent', () => {
  for (const [what, says] of Object.entries(SAYS)) {
    const s = figure(says)
    assert.deepEqual(unpackStance(packStance(s, true)), s, what)
  }
})
test('and so does any of it together', () => {
  const free = Object.values(SAYS).filter(s => s.seat === undefined)
  let bits = 0
  for (let n = 0; n < 1 << free.length; n++) {
    const s = figure(Object.assign({}, ...free.filter((_, i) => n & (1 << i)))),
      packed = packStance(s, true)
    bits |= packed[0]
    assert.deepEqual(unpackStance(packed), s, `bits ${packed[0]}`)
  }
  for (const s of [SAYS.seat, SAYS.controls]) bits |= packStance(figure(s), true)[0]
  let count = 0
  for (let b = bits; b; b &= b - 1) count++
  assert.equal(count, Object.keys(SAYS).length, 'no two of them share a bit')
  // A bit that nobody sets is no stance of ours.
  assert.equal(unpackStance([bits + 1, ...packStance(FREE).slice(1)]), null)
})
