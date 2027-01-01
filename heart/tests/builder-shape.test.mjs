import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import * as T from 'three'
import { unpack } from '../client/scenery.mjs'
import { layout } from '../client/builder-shape.mjs'

const file = new URL('../art/builder.binz', import.meta.url)

test('The baked figure has every part that its list names, and nothing after the last', async () => {
  const bytes = await unpack('builder', new Response(readFileSync(file)))
  assert.equal(layout.length, 119)
  const view = new DataView(bytes)
  let at = 0
  for (const [part, , , vertices, indices] of layout) {
    at += 10 * vertices
    for (let i = 0; i < indices; i++, at += 2) assert.ok(view.getUint16(at, true) < vertices, part)
  }
  assert.equal(at, bytes.byteLength)
  assert.equal(at, 665_222)
})

test('The figure is built from the file with all of its corners, near and far, hands open and closed', async t => {
  const asked = []
  t.mock.method(globalThis, 'fetch', async url => {
    asked.push(url.href)
    return new Response(readFileSync(url))
  })
  const { doll, loadFigure } = await import('../client/doll.mjs')
  await loadFigure()
  assert.deepEqual(asked, [file.href])
  const count = (low, grip) => {
    const d = doll(new T.Group(), 0, low)
    d.grasp(grip, grip)
    const g = d.obj.geometry
    return [g.attributes.position.count, g.index.count]
  }
  assert.deepEqual(count(false, false), [26250, 141666])
  assert.deepEqual(count(false, true), [26866, 145314])
  assert.deepEqual(count(true, false), [1784, 7461])
  assert.deepEqual(count(true, true), [1792, 7461])
})
