// Doors as they are drawn: what shows where one stood fills up as it goes, each door by itself.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import type { Door } from '../src/core/terrain/doors.ts'
import type { Assets } from '../src/render/assets.ts'
import { Doors } from '../src/render/world/doors.ts'

const door = (key: string, x: number, open: number): Door => ({
  key: `mill/${key}`,
  model: 'gate',
  x,
  y: 2,
  z: 0,
  turn: 0.4,
  size: [2, 3, 0.4],
  sinks: 3,
  seconds: 4,
  sound: '',
  room: [6, 6],
  opens: `mill/${key}`,
  open,
})

for (const [kind, shape] of [
  ['with an index', new THREE.PlaneGeometry(2, 3, 1, 10)],
  ['without one', new THREE.PlaneGeometry(2, 3, 1, 10).toNonIndexed()],
] as const)
  test(`two doors of one model open each by itself, and share its points: a shape ${kind}`, () => {
    const scene = new THREE.Scene(),
      nature = new THREE.MeshBasicMaterial(),
      scenery = new Map([
        ['gate', [{ geometry: new THREE.BoxGeometry(2, 3, 0.4), material: 'plastic' }]],
        ['gateOpen', [{ geometry: shape, material: 'plastic' }]],
      ]),
      list = [door('east', 0, 0.5), door('west', 9, 0)],
      doors = new Doors(scene, { scenery } as unknown as Assets, list, nature, nature, nature),
      after = scene.children.filter(o => o instanceof THREE.Mesh),
      eye = new THREE.Vector3(4, 3, 8),
      all = (shape.index ?? shape.attributes.position).count,
      shown = () => {
        doors.update(eye)
        return after.map(m => (m.visible ? m.geometry.drawRange.count : 0))
      }
    assert.equal(all, 60)
    assert.deepEqual(
      after.map(m => m.position.x),
      [0, 9],
    )
    assert.deepEqual(shown(), [30, 0])
    list[1].open = 0.1
    assert.deepEqual(shown(), [30, 6])
    list[0].open = 1
    assert.deepEqual(shown(), [60, 6])
    assert.equal(shape.drawRange.count, Infinity, 'the model itself is left as it was')

    const [a, b] = after.map(m => m.geometry as THREE.BufferGeometry)
    assert.notEqual(a, b)
    for (const g of [a, b]) {
      assert.deepEqual(Object.keys(g.attributes), Object.keys(shape.attributes))
      for (const [name, points] of Object.entries(shape.attributes)) assert.equal(g.attributes[name], points)
      assert.equal(g.index, shape.index)
      // Both are left out of the picture by what the whole model takes up, wherever it is.
      assert.ok(g.boundingSphere!.radius > 1.8 && g.boundingSphere!.radius < 1.9)
      assert.deepEqual(g.boundingBox!.max.toArray(), [1, 1.5, 0])
    }
  })
