import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import * as T from 'three'
import { Scenery } from '../client/scenery.mjs'
import { titanPose, stepSeconds } from '../sim/titan.mjs'

// Exercise the baked pieces and their actual pivots. A hull or a screenshot
// alone can miss the collar swinging across the gold cheek during the turn.
const matrix = ({ p, q }) =>
  new T.Matrix4().makeRotationFromQuaternion(new T.Quaternion().copy(q)).setPosition(p.x, p.y, p.z)
const point = new T.Vector3()
function each(mesh, transform, visit) {
  const a = mesh.geometry.attributes.position
  for (let i = 0; i < a.count; i++) {
    point.fromBufferAttribute(a, i).applyMatrix4(transform)
    visit(Math.abs(point.x), point.y, point.z)
  }
}
test('The greeting clears the cheeks, jaw and lookout while both ends of the neck stay seated', () => {
  const data = gunzipSync(readFileSync(new URL('../art/guardian.binz', import.meta.url)))
  const art = new Scenery(new T.Group(), data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength))
  const collar = art.groups.get('throat')
  const face = [art.groups.get('brow ridge'), art.groups.get('chin')]
  try {
    for (let frame = 0; frame <= Math.ceil(60 * (8 + 2 * stepSeconds)); frame++) {
      if (frame > 480 && frame % 5) continue
      const t = frame / 60,
        rig = titanPose(t, true, true)
      const shell = matrix(rig[0]).invert(),
        head = matrix(rig[14]),
        neck = matrix(rig[13])
      const toDeck = shell.clone().multiply(head)
      let closest = -Infinity,
        scute = Infinity,
        ear = Infinity,
        base = -Infinity,
        tip = Infinity
      for (const mesh of face)
        each(mesh, toDeck, (_x, _y, z) => {
          closest = Math.max(closest, z)
        })
      each(collar, head.clone().invert().multiply(neck), (x, y, z) => {
        if (x > 13 && y > -6) scute = Math.min(scute, z)
        ear = Math.min(ear, (x - 14.5) ** 2 + (y - 0.91) ** 2 + (z - 3.48) ** 2)
        if (x < 11 && Math.abs(y) < 6 && z > 2) tip = Math.min(tip, z)
      })
      each(collar, shell.multiply(neck), (x, y, z) => {
        if (x < 32 && y > -29 && y < 22) base = Math.max(base, z)
      })
      assert.ok(closest < -62, 'head crossed the rim at ' + t)
      assert.ok(ear > 25 && scute > 7.5, 'collar reached the cheek at ' + t)
      assert.ok(tip < 9 && base > -59, 'neck left its socket at ' + t)
    }
  } finally {
    art.dispose()
  }
})
