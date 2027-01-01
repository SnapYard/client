import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { creature, R } from './builders.mjs'
import { Animal } from '../client/animal.mjs'
import { Island } from '../sim/island.mjs'
import { returnLift, toLift, atLookout, visitorLookout, cradleZ } from '../sim/return-lift.mjs'
import { point } from '../sim/parts.mjs'

/** Two bricks more to each side before the wings begin. */
const broad = creature({ scale: 2, legs: 4 })
for (const s of [-1, 1]) {
  for (const x of [2, 3, 4]) broad.cells.push(point(s * x, 0, 0))
  broad.cells.push(point(s * 5, 0, 0, 'wing', 7))
}
const bodies = {
  'no wings': creature({ legs: 2 }),
  'short wings': creature({ scale: 2, legs: 4, wing: 1.9 }),
  'the usual wings': creature({ scale: 2, legs: 4, wing: 5.8, coil: true }),
  'the longest wings': creature({ scale: 2, legs: 4, wing: 7 }),
  'the longest wings on a broad body': broad,
}
const m = new T.Matrix4(),
  inverse = new T.Matrix4(),
  size = new T.Vector3(),
  v = new T.Vector3()
/** From the axis of a person to the nearest piece of Pip that is drawn. */
function room(model, p) {
  let least = Infinity
  for (const batch of model.group.children) {
    if (!batch.isInstancedMesh) continue
    for (let n = 0; n < batch.count; n++) {
      batch.getMatrixAt(n, m)
      m.premultiply(batch.matrixWorld)
      size.setFromMatrixScale(m)
      inverse.copy(m).invert()
      for (let h = 0.1; h < 1.85; h += 0.15) {
        v.set(p.x, p.y + h, p.z).applyMatrix4(inverse)
        const gap = a => Math.max(0, Math.abs(v[a]) - 0.5) * size[a]
        least = Math.min(least, Math.hypot(gap('x'), gap('y'), gap('z')))
      }
    }
  }
  return least
}
for (const [name, design] of Object.entries(bodies))
  test(`Nobody stands in Pip while the big Heart wakes, with ${name}`, () => {
    const w = new Island(R, () => {}, { progress: 4, charged: true, fork: 2 })
    w.register(0, { name: 'Pip', seed: 5, design })
    for (const id of [1, 2, 3]) w.register(id)
    const scene = new T.Group()
    let model,
      epoch,
      seen = 0
    for (let i = 0; i < 120 * 75 && !(w.titan && w.t > returnLift.wide); i++) {
      w.step()
      const q = w.locks
      if (q?.phase === 'ready' && w.t - q.at > 0.5)
        w.action(0, { type: 'path', side: q.miss ? 2 : 1, epoch: w.epoch, turn: q.turn })
      if ((w.waking === null && !w.titan) || i % 12) continue
      const s = w.sample(),
        pip = s.players[0]
      if (epoch !== w.epoch) {
        epoch = w.epoch
        model = new Animal(scene, w.describe().people[0])
      }
      model.sync(pip.pet, s.t, w.titan ? 'titan' : 'complex')
      scene.updateMatrixWorld(true)
      for (const o of [pip, ...s.visitors]) {
        const d = room(model, o.walker.p)
        assert.ok(
          d > 0.45,
          `${d.toFixed(2)} m from guest ${o.id}, ${w.titan ? 'above' : 'below'} at ${s.t.toFixed(1)} s`,
        )
      }
      seen++
    }
    assert.ok(w.titan && seen > 100)
    w.close()
  })

test('Everyone keeps their place beside Pip when the chamber becomes the lookout', () => {
  for (const design of Object.values(bodies))
    for (const id of [0, 1, 2, 3]) {
      const below = toLift(id, design),
        { body, player } = id ? visitorLookout(id, design) : atLookout(0, design)
      assert.ok(Math.abs(below.x - (player.x - body.x)) < 1e-9)
      assert.ok(Math.abs(below.z - cradleZ - (player.z - body.z)) < 1e-9)
    }
})
