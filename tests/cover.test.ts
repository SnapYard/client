import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { boxOf, Cover } from '../src/render/cover.ts'

const at = (x: number, y: number, z: number) => new THREE.Matrix4().makeTranslation(x, y, z),
  still = new THREE.Matrix4(),
  /** Looks along -z from ten meters off. */
  camera = () => {
    const c = new THREE.PerspectiveCamera(58, 16 / 9, 0.08, 4000)
    c.position.z = 10
    return c
  },
  figure = new THREE.BoxGeometry(0.8, 1.7, 0.4),
  plate = new THREE.Box3(new THREE.Vector3(-2, -0.1, -0.5), new THREE.Vector3(2, 0.1, 0.5))

function cover() {
  const c = new Cover()
  c.from(camera())
  c.box(plate, still)
  return c
}

test('a figure covers a plate that it stands before, and not one beside it, or one that it stands behind', () => {
  const c = cover()
  assert.ok(c.shape(figure, at(0, 0, 5), 0), 'before the middle of it')
  assert.ok(c.shape(figure, at(-1, 0, 5), 0), 'before one end of it')
  assert.ok(!c.shape(figure, at(-2.4, 0, 5), 0), 'to one side')
  assert.ok(!c.shape(figure, at(0, 1.6, 5), 0), 'above it')
  assert.ok(!c.shape(figure, at(0, 0, -5), 0), 'behind it')
  assert.ok(!c.shape(figure, at(0, 0, 14), 0), 'behind the camera')
})

test('some slack makes near enough count as covered', () => {
  const c = cover(),
    beside = at(-1.75, 0, 5)
  assert.ok(!c.shape(figure, beside, 0))
  assert.ok(c.shape(figure, beside, 0.2))
})

test('a long pole counts only where it is', () => {
  const c = cover(),
    pole = new THREE.BoxGeometry(0.05, 0.05, 3)
  // Upright and to one side: a ball around all of it would reach the plate.
  const upright = new THREE.Matrix4().makeRotationX(Math.PI / 2).setPosition(-1.4, 0, 5)
  assert.ok(!c.shape(pole, upright, 0))
  assert.ok(c.shape(pole, upright.clone().setPosition(-0.5, 0, 5), 0))
})

test('the spot under the crosshair is kept clear for as far as it is off', () => {
  const c = new Cover()
  c.from(camera())
  c.middle(0.3, 10)
  assert.ok(c.shape(figure, at(0.2, 0, 5), 0))
  assert.ok(!c.shape(figure, at(1.5, 0, 5), 0))
  assert.ok(!c.shape(figure, at(0, 0, -3), 0), 'what is beyond the spot is not in the way')
})

test('a ghost is measured in its own space, wherever it stands', () => {
  const group = new THREE.Group(),
    slat = new THREE.Group(),
    boxes = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial(), 2)
  boxes.setMatrixAt(0, at(0, 0, 0))
  boxes.setMatrixAt(1, at(3, 0, 0))
  slat.position.y = 2
  slat.add(new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1)))
  group.add(boxes, slat)
  group.position.set(50, 6, -9)
  group.rotation.y = 1
  const box = boxOf(group, new THREE.Box3()),
    round = (v: THREE.Vector3) => v.toArray().map(n => Math.round(n * 1000) / 1000)
  assert.deepEqual(round(box.min), [-0.5, -0.5, -0.5])
  assert.deepEqual(round(box.max), [3.5, 2.5, 0.5])
})
