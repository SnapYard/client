// A label on the page belongs to something in the world, and must not show when that is behind the camera. Some devices keep their
// depth the other way around: there a point behind comes out of `project` just under 0, which a test for "over 1" lets through,
// and the label stood mirrored in the picture, opposite to what it belongs to.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PerspectiveCamera, Vector3 } from 'three'
import { ahead } from '../src/render/ahead.ts'

const camera = (reversed: boolean) => {
  const c = new PerspectiveCamera(60, 16 / 9, 0.1, 4000)
  Object.assign(c, { _reversedDepth: reversed })
  c.updateProjectionMatrix()
  c.position.set(3, 2, 5)
  c.lookAt(3, 2, -100)
  c.updateMatrixWorld(true)
  assert.equal(c.reversedDepth, reversed)
  return c
}
const seen = (c: PerspectiveCamera, forward: number) => new Vector3(3.5, 2.2, 5 - forward).project(c)

for (const reversed of [false, true])
  test(`what is before the camera is ahead and what is behind is not, with depth ${reversed ? 'reversed' : 'as usual'}`, () => {
    const c = camera(reversed)
    for (const m of [1, 8, 40, 400, 3000]) assert.ok(ahead(seen(c, m)), m + ' m before')
    for (const m of [1, 3, 40, 400]) assert.ok(!ahead(seen(c, -m)), m + ' m behind')
  })

test('with depth reversed, a point behind is within -1 and 1: only `ahead` tells it from one before', () => {
  const p = seen(camera(true), -3)
  assert.ok(p.z < 0 && p.z > -1)
  // And it is mirrored into the picture, which is where a label would have been put.
  assert.ok(Math.abs(p.x) < 1 && Math.abs(p.y) < 1)
})
