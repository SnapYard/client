// What is said beside the gate map: which body to take for the spark, and how to leave once the island is awake.
import test from 'node:test'
import assert from 'node:assert/strict'
import { scout, smallBody, wayHome } from '../client/signposts.mjs'
import { creature, run } from './builders.mjs'

const tiny = creature({ legs: 4 }),
  other = creature({ legs: 2, tail: 1 }),
  flyer = creature({ legs: 4, scale: 2, wing: 5.8, seat: 1 }),
  hauler = creature({ legs: 4, scale: 1, weight: 1, tail: 1 })
/** An adventure with these bodies on its shelf, the newest last, and `first` the one that fetched the key. */
const book = (saved, first) => ({
  bodies: Object.entries(saved).map(([name, design], i) => ({ id: String(i), name, design })),
  identity: { forms: first ? { 0: first } : {} },
})

test('A body too big for the spark’s way is told which saved one to take', () => {
  const b = book({ 'Tiny Scout': tiny, 'Winged Flyer': flyer, Later: other }, tiny)
  assert.match(smallBody(b, flyer), /Open Build, then My bodies, and choose Tiny Scout\.$/)
  assert.match(smallBody(b, hauler), /choose Tiny Scout\.$/)
  assert.equal(smallBody(b, tiny), '')
  // It goes by what they called it, and follows when they change that.
  b.bodies[0].name = 'Nibbles'
  assert.match(smallBody(b, hauler), /choose Nibbles\.$/)
})
test('Only a body that can fetch the spark is named', () => {
  const blind = creature({ legs: 4, eye: false }),
    jawless = creature({ legs: 4, jaw: false })
  assert.equal(scout(book({ blind, jawless, flyer, hauler })), undefined)
  assert.equal(scout(book({ flyer, other, tiny }, blind)).name, 'other')
  assert.match(smallBody(book({ flyer }), flyer), /Build a small body, such as a tiny scout\.$/)
})
test('What is recommended fetches the spark, and what is warned of does not', () => {
  for (const d of [tiny, other]) {
    assert.equal(smallBody(book({ d }), d), '')
    assert.equal(run(4, d).ok, true)
  }
  for (const d of [flyer, hauler]) assert.equal(run(4, d).ok, false)
})
test('The way home names what there is to press', () => {
  assert.match(wayHome(false), /^Press Esc for the map, then Back to the pier/)
  assert.match(wayHome(true), /^Tap the map at the top left, then Back to the pier/)
  for (const touch of [true, false]) assert.match(wayHome(touch, true), /Leave visit/)
  assert.ok(!/Esc/.test(wayHome(true) + wayHome(true, true)))
})
