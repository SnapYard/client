// The bridge that rises out of Sky Canyon once Pip has flown across. Whoever
// walks over it walks: no hops, no boots in the deck, no hang at an edge.
import test from 'node:test'
import assert from 'node:assert/strict'
import R from '../../tests/physics.ts'
import { Island } from '../sim/island.mjs'
import { bridgeTop, shutters } from '../sim/grounds.mjs'
import { dt } from '../sim/course.mjs'
import { creature } from './builders.mjs'

const near = { z: -62, y: 4.8 },
  far = { z: -112, y: 9.6 }
function canyon(up = 1) {
  const w = new Island(R, () => {}, { progress: 3 })
  w.register(0, { name: 'Pip', seed: 5, design: creature({ legs: 4, scale: 1 }) })
  w.cleared = true
  w.progress = 4
  w.opened[2] = up
  return w
}
/** Walk until `there`, and say what the figure did on its way. The first steps, where it is put down, do not count. */
function cross(w, from, input, there) {
  const m = w.members.get(0)
  m.walker.body.setTranslation({ x: from.x ?? 0, y: from.y + 0.9, z: from.z }, true)
  for (let i = 0; i < 60; i++) w.step()
  const seen = { hops: 0, sunk: 0, slid: 0, jolt: 0, reached: false }
  let last
  for (let i = 0; i < 40 / dt && !seen.reached; i++) {
    m.input = { x: 0, z: 0, yaw: 0, up: false, down: false, ...input }
    w.step()
    const { p, jump, feet } = w.sample().players[0].walker
    const on = m.walker.feet.map(f => !f.from)
    if (m.walker.flying || jump > 0.05) seen.hops++
    for (const [k, f] of feet.entries()) {
      const deck = m.walker.height(f.x, p.y + 0.4, f.z, 3)
      if (deck != null) seen.sunk = Math.max(seen.sunk, deck - (f.y - 0.044))
      if (last?.on[k] && on[k]) seen.slid = Math.max(seen.slid, Math.hypot(f.x - last.feet[k].x, f.z - last.feet[k].z))
    }
    const rise = last ? p.y - last.p.y : 0
    if (last) seen.jolt = Math.max(seen.jolt, Math.abs(rise - last.rise))
    last = { p: { ...p }, feet: feet.map(f => ({ ...f })), on, rise }
    seen.reached = there(p)
  }
  return seen
}
for (const [pace, k] of [
  ['running', 1],
  ['walking', 0.5],
])
  for (const [way, from, z, there] of [
    ['up', near, -k, p => p.z < -111],
    ['down', far, k, p => p.z > -63],
  ])
    test(`A figure ${pace} ${way} the canyon's bridge keeps its feet on it`, () => {
      const w = canyon()
      try {
        const seen = cross(w, from, { z, x: 0.06 * k }, there)
        assert.ok(seen.reached)
        assert.equal(seen.hops, 0)
        assert.ok(seen.sunk < 0.03, `a boot ${seen.sunk} m in the deck`)
        assert.ok(seen.slid < 0.01, `a planted boot slid ${seen.slid} m`)
        assert.ok(seen.jolt < 0.01, `a jolt of ${seen.jolt} m`)
      } finally {
        w.close()
      }
    })
test('The bridge meets both ledges and has no step in it', () => {
  const w = canyon()
  try {
    w.course.sync(w.opened, true)
    w.step()
    const { walker } = w.members.get(0)
    for (let z = -65.5; z > -109.5; z -= 0.004) {
      const deck = walker.height(0.3, bridgeTop(z) + 1, z, 3)
      assert.ok(Math.abs(deck - bridgeTop(z)) < 0.012, `${deck} m at ${z}`)
    }
  } finally {
    w.close()
  }
})
test('Somebody can stand still on the slope and jump on it', () => {
  const w = canyon()
  try {
    const m = w.members.get(0)
    m.walker.body.setTranslation({ x: 0, y: bridgeTop(-88) + 0.9, z: -88 }, true)
    for (let i = 0; i < 120; i++) w.step()
    const at = { ...m.walker.body.translation() }
    for (let i = 0; i < 600; i++) w.step()
    const rest = m.walker.body.translation()
    assert.ok(Math.hypot(rest.x - at.x, rest.y - at.y, rest.z - at.z) < 0.02)
    let top = rest.y
    m.input = { ...m.input, up: true }
    for (let i = 0; i < 240; i++) {
      w.step()
      top = Math.max(top, m.walker.body.translation().y)
    }
    assert.ok(top - at.y > 0.8, `only ${top - at.y} m high`)
    assert.ok(Math.abs(m.walker.body.translation().y - at.y) < 0.03)
  } finally {
    w.close()
  }
})
test('Nobody is tossed about by the bridge as it comes up, and everybody can cross once it has', () => {
  for (const [from, z, there] of [
    [near, -1, p => p.z < -111],
    [far, 1, p => p.z > -63],
  ]) {
    const w = canyon(0)
    try {
      const seen = cross(w, from, { z }, p => {
        assert.ok(p.y > bridgeTop(p.z) - 0.2, `fell to ${p.y} at ${p.z}`)
        return there(p)
      })
      assert.ok(seen.reached)
      assert.equal(seen.hops, 0)
    } finally {
      w.close()
    }
  }
  assert.equal(shutters().filter(b => b.type === 'drawbridge').length, 24)
})
