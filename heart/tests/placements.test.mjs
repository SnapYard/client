import assert from 'node:assert/strict'
import test from 'node:test'
import { creature, run } from './builders.mjs'
import { oneSided, card, flyer, more, stacked } from './shapes.mjs'
import { support } from '../sim/support.mjs'
import { anatomy } from '../sim/parts.mjs'
import { feedback, wingProfile, coilExposed, coreSupport, limits } from '../sim/trials.mjs'

test('Short offset foot can hop the drain. The same corner stilt cannot carry a tall body.', () => {
  const tiny = oneSided()
  assert.ok(run(0, tiny).ok)
  const tall = oneSided()
  tall.unit = 0.28
  tall.cells.find(b => b.kind === 'leg').n = 2.65
  assert.ok(support(anatomy(tall)).unstable)
  const failed = run(1, tall)
  assert.equal(failed.ok, false)
  assert.match(failed.reason, /foot/)
  assert.ok(!support(anatomy(creature({ scale: 1, legs: 1 }))).unstable)
})
test('A side-mounted jaw is stable until it picks up the core. A supporting foot fixes the same body.', () => {
  for (const side of [-1, 1]) {
    const jaw = card(creature({ scale: 1, legs: 1 }), 'jaw', [side, 0, 0, side > 0 ? 1 : 3])
    assert.equal(limits(jaw, 1), '')
    assert.equal(support(anatomy(jaw)).unstable, false)
    assert.equal(coreSupport(anatomy(jaw)).unstable, true)
    const result = run(1, jaw)
    assert.ok(!result.ok && result.t > 1.5)
    assert.match(result.reason, /sideways/)
    assert.match(feedback(jaw, 1), /sideways/)
    const supported = more(jaw, [side, -1, 0, 'leg', 2.65])
    assert.equal(coreSupport(anatomy(supported)).unstable, false)
    assert.ok(run(1, supported).ok)
  }
})
test('Rigid spacers do not substitute for working ankles and a reachable jaw', () => {
  const d = stacked({ scale: 1, n: 1.25, legs: 4, extra: 2, weights: 4, tail: 1 })
  const goal = run(1, d)
  assert.ok(!goal.ok)
  assert.match(goal.reason, /short|core|jaw/)
  assert.ok(run(1, stacked({ scale: 1, n: 2.65, legs: 4, extra: 0, weights: 1, tail: 1 })).ok)
})
test('A large fore-aft offset wastes lift, aligned wings on the same frame sustain flight', () => {
  const even = flyer(),
    staggered = flyer({ dz: 8 })
  const stats = wingProfile(anatomy(staggered))
  assert.match(stats.advice, /behind/)
  assert.ok(stats.lift < 0.3)
  assert.ok(!run(3, staggered).ok)
  assert.ok(run(3, even).ok)
})
test('A coil encased on all six sides cannot power the last socket', () => {
  const body = flyer({ coil: [0, 0, 1] })
  const sealed = more(body, [0, 1, 1], [0, -1, 1], [0, 0, 2])
  assert.equal(coilExposed(sealed), false)
  assert.match(feedback(sealed, 4), /buried/)
  assert.ok(!run(4, sealed, { charged: true }).ok)
  assert.equal(coilExposed(body), true)
  assert.ok(run(4, body, { charged: true }).ok)
})

test('A glide must touch down inside the gold disc. Walking onto the pad after a short landing does not count.', () => {
  const short = flyer({ L: 1, R: 1.9, scale: 0 })
  const matched = flyer({ L: 1.9, scale: 0 })
  for (const idle of [0, 1.5, 8.7]) {
    const miss = run(2, short, { idle })
    assert.equal(miss.ok, false)
    assert.match(miss.reason, /wing/)
    assert.deepEqual(miss.routes, [])
    const misses = []
    const landing = run(2, matched, {
      idle,
      observe(w, m) {
        const c = m.brain.cross
        if (c?.phase === 'lesson') misses.push(c.miss)
      },
    })
    assert.ok(landing.ok)
    assert.deepEqual(misses, ['late', 'slow'])
    assert.deepEqual(landing.routes, ['clock', 'duet'])
  }
})
test('A flyer settles the coil into range, but a tall mast cannot reach even when landed.', () => {
  const close = flyer({ scale: 2, coil: [0, 2, 0] })
  const mast = more(flyer({ coil: [0, 5, 0] }), [0, 2, 0], [0, 3, 0], [0, 4, 0])
  for (const idle of [0, 1.5, 8.7]) {
    const opts = { charged: true, idle }
    assert.ok(run(4, close, opts).ok)
    const high = run(4, mast, opts)
    assert.equal(high.ok, false)
    assert.match(high.reason, /too high/)
    assert.ok(high.t - idle < 7)
  }
})
