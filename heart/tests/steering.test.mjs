import test from 'node:test'
import assert from 'node:assert/strict'
import { R, creature } from './builders.mjs'
import { trip, scenes } from './rambles.mjs'
import { FixedHeart as Expedition } from './fixed-heart.mjs'
import { shape, freshPersonality } from '../sim/personality.mjs'
import { brakePad } from '../sim/paths.mjs'
import { readFan, activations, infer } from '../sim/rays.mjs'
import { weights } from '../sim/steering-weights.mjs'
import { clearance } from '../sim/steer.mjs'
import { anatomy } from '../sim/parts.mjs'

test('The motor policy turns for new geometry and a moving obstacle without a level ID', () => {
  const x = activations()
  const sample = (boxes, side = 1) => {
    const v = readFan(x[0], boxes, 0, 0, 0, -1, 3, 3, 0, 0.5, 0, side)
    const logits = infer(weights, x)
    assert.ok(logits.every(Number.isFinite))
    return { choice: logits.indexOf(Math.max(...logits)), ahead: v[8], closure: v[25] }
  }
  assert.equal(sample([]).choice, 6)
  for (const sign of [-1, 1]) {
    const b = { x: sign * 0.35, z: -1.1, u: 0.57, v: 0.26 }
    assert.ok(sign * (sample([b], sign).choice - 6) < 0)
    const moving = { ...b, x: sign * 0.68, vx: -0.35 * sign, vz: 0.09 }
    const result = sample([moving])
    assert.ok(result.closure < 0)
    assert.equal(result.ahead, 1)
  }
})
test('Body clearance grows with actual limb span, payload and brick size', () => {
  const radius = (args, load = 0) => {
    const design = creature(args)
    return clearance({ design, a: anatomy(design) }, load)
  }
  assert.ok(radius({}) < radius({ scale: 1 }))
  assert.ok(radius({ scale: 2, wing: 6 }) > radius({ scale: 2, wing: 2 }) + 1)
  assert.ok(radius({}, 0.4) > radius({}))
})
test('A curious scout can press a switch on either side despite a new pillar on the way', t => {
  const x0 = brakePad.x
  t.after(() => {
    brakePad.x = x0
  })
  for (const x of [x0, -x0])
    for (const idle of [0, 1.5, 8.7]) {
      brakePad.x = x
      const w = new Expedition(R, () => {})
      try {
        w.world.createCollider(R.ColliderDesc.cuboid(0.35, 0.68, 0.35).setTranslation(x * 0.5, 0.68, 6.785))
        const personality = shape(freshPersonality(123), 5, 1, 1, 123).next
        w.register(0, { seed: 123, design: creature({ legs: 4 }), personality })
        for (let i = 0; i < idle * 120; i++) w.step()
        const m = w.members.get(0)
        assert.equal(w.action(0, { type: 'intent', mode: 'task' }), '')
        let turned = false
        for (let i = 0; i < 120 * 40 && !w.cleared && !m.brain.reason; i++) {
          w.step()
          if (m.brain.nav?.turns && w.brake == null) turned = true
        }
        assert.ok(turned && w.cleared && w.brake != null, m.brain.reason)
        assert.deepEqual(m.personality, personality)
      } finally {
        w.close()
      }
    }
})
test('A scout handles mirrored slaloms, corners and tight doors but stops at a sealed goal', () => {
  for (const [k, rows] of Object.entries(scenes))
    for (const dir of [1, -1]) {
      const r = trip(rows, { dir })
      assert.equal(r.penetrated, false)
      assert.notEqual(r.state, 'timed out')
      const expected = k !== 'block' && k !== 'cage'
      assert.equal(r.state === 'ok', expected, JSON.stringify([k, r]))
      assert.equal(r.remaining < 0.35, expected)
      if (k === 'column') assert.ok(r.turns > 0 && r.recoveries === 0)
      if (k === 'clear') assert.equal(r.turns, 0)
    }
})
test('No eye, no magic steering', () => {
  const r = trip(scenes.column, { design: creature({ eye: false }), ceiling: 2 })
  assert.equal(r.inferences, 0)
  assert.ok(r.remaining > 7)
})
