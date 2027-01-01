// What a wide flyer runs into at the far side of a canyon. It reaches the
// ledge with a low corner first, and has to get its feet down from there.
import test from 'node:test'
import assert from 'node:assert/strict'
import R from '../../tests/physics.ts'
import { Island } from '../sim/island.mjs'
import { UNIT, anatomy, layoutError, point } from '../sim/parts.mjs'
import { limits, inspectFit } from '../sim/trials.mjs'
import { dt } from '../sim/course.mjs'
import { angles } from '../sim/math.mjs'

/** A long beam with wings down a column at each end, legs under the middle and a saddle over each column. */
function beam({ half = 6, drop = 3, pairs = 4, wing = 5.8, leg = 2.65, top = 'seat' } = {}) {
  const cells = [point(0, 0, 0, 'heart'), point(1, 0, 0, 'jaw')]
  for (let x = -half; x <= half; x++) cells.push(point(x, -1, 0))
  for (let y = 1; y <= 3; y++) cells.push(point(0, y, 0, 'eye'))
  for (let x = -2; x <= 2; x++) cells.push(point(x, -2, 0, 'leg', leg))
  for (const s of [-1, 1]) {
    if (top) cells.push(point(s * half, 0, 0, top))
    for (let j = 1; j <= drop; j++) cells.push(point(s * half, -1 - j, 0))
    for (let j = 0; j < pairs; j++) cells.push(point(s * (half + 1), -1 - j, 0, 'wing', wing))
  }
  return { unit: UNIT[2], cells }
}
/** Send it over, with its builder in a saddle or not, and wait for the gate to open or for Pip to say why it did not. */
function send(design, stage, ride, seed) {
  assert.equal(layoutError(design) || limits(design, stage), '')
  const w = new Island(R, () => {}, { progress: stage })
  try {
    w.register(0, { name: 'Pip', seed, design })
    for (let i = 0; i < 240; i++) w.step()
    const m = w.members.get(0)
    if (ride) assert.equal(w.action(0, { type: 'ride' }), '')
    assert.equal(w.action(0, { type: 'intent', mode: 'task' }), '')
    const here = () => (stage === 2 ? m.landed : w.cleared)
    for (let i = 0; i < 60 / dt && !here() && !m.brain.reason; i++) {
      w.step()
      const q = m.brain.prompt
      if (q && w.t - q.at > 0.5)
        w.action(0, { type: 'example', level: q.level, pick: 'bold', epoch: q.epoch, id: q.id, rev: q.rev })
    }
    const arrived = !!here()
    if (arrived) for (let i = 0; i < 1 / dt; i++) w.step()
    return { here: arrived, reason: m.brain.reason, feet: m.pet.onFloor, tilt: angles(m.pet.rb.rotation()).roll }
  } finally {
    w.close()
  }
}
test('A wide flyer with low wings sets its feet down by the latch, with its builder in a saddle at one end', () => {
  for (const [name, d] of Object.entries({
    'legs that just reach': beam(),
    'long legs': beam({ leg: 3.8 }),
    'level wings': beam({ drop: 0, pairs: 1 }),
    'a narrow beam': beam({ half: 3 }),
  }))
    for (const seed of [5, 77]) {
      const r = send(d, 3, true, seed)
      assert.ok(r.here, `${name}: ${r.reason}`)
      assert.ok(r.feet && Math.abs(r.tilt) < 0.15, `${name}: tilted ${r.tilt}`)
    }
})
test('It sets them down without a rider, and on the meadow with short wings', () => {
  for (const seed of [5, 77]) {
    const narrow = send(beam({ half: 3, leg: 3.8 }), 3, false, seed)
    assert.ok(narrow.here, narrow.reason)
    const glider = send(beam({ pairs: 2, wing: 2.2, top: null }), 2, false, seed)
    assert.ok(glider.here, glider.reason)
  }
})
test('A body whose wings hang below its feet says so, in the jack and on the way', () => {
  const d = beam({ leg: 2.4 })
  assert.equal(anatomy(d).soles.length, 0)
  const fit = inspectFit(d, 3)
  assert.match(fit.text, /wings hang below the feet.*longer legs/i)
  assert.match(send(d, 3, false, 5).reason, /wings hang below the feet.*longer legs/i)
  // Nothing but a low brick is in the way here, so it is not the wings that are to blame.
  const low = beam({ drop: 4, pairs: 1, leg: 2.4 })
  assert.match(inspectFit(low, 3).text, /belly/)
})
