import assert from 'node:assert/strict'
import { test } from 'node:test'
import * as THREE from 'three'
import { enliven, isCloth, things } from '../src/render/alive.ts'

const sheet = (w: number, h: number, x: number, y: number, z = 0) =>
    new THREE.PlaneGeometry(w, h, 6, 6).translate(x, y, z),
  piece = (material: string, geometry: THREE.BufferGeometry) => ({ material, geometry }),
  /** How far each point may move, by where it is. */
  free = (g: THREE.BufferGeometry, axis: 0 | 1) => {
    const { position, color } = g.attributes
    return Array.from({ length: position.count }, (_, i) => [position.getComponent(i, axis), color.getW(i)]).sort(
      (a, b) => a[0] - b[0],
    )
  }

test('cloth hangs from its top, and its border goes with it', () => {
  const cloth = sheet(1, 3, 0, 1.5),
    border = sheet(1, 0.2, 0, 0.1, 0.01),
    pieces = [piece('cloth', cloth), piece('cloth-spring', border), piece('plastic', new THREE.BoxGeometry())]
  enliven(pieces, false)
  const all = free(cloth, 1)
  assert.equal(all.at(-1)![1], 0)
  assert.ok(all[0][1] > 0.8 && all[0][1] <= 1)
  assert.ok(Math.abs(free(border, 1)[0][1] - all[0][1]) < 0.01)
  assert.equal(pieces[2].geometry.attributes.color, undefined)
})

test('a flag is held at the end by its pole, whichever side that is', () => {
  for (const side of [1, -1]) {
    const flag = sheet(2, 0.5, side * 1.2, 3)
    enliven([piece('flag', flag), piece('metal', new THREE.CylinderGeometry(0.05, 0.05, 4))], false)
    const all = free(flag, 0)
    if (side < 0) all.reverse()
    assert.equal(all[0][1], 0)
    assert.ok(all.at(-1)![1] > 0.4)
  }
})

test('each fire gets a window and a halo, and sparks only near by', () => {
  const tongue = (x: number, r = 0.2) => new THREE.ConeGeometry(r, 1, 6).toNonIndexed().translate(x, 0.5, 0),
    two = () => {
      // Two tongues that stand together are one fire.
      const all = [tongue(0), tongue(0.3), tongue(5)],
        g = new THREE.BufferGeometry(),
        points = all.flatMap(a => [...a.attributes.position.array])
      g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
      return g
    },
    made = (far: boolean) => {
      const p = piece('flame', two())
      enliven([p], far)
      return p.geometry
    },
    kinds = (g: THREE.BufferGeometry) =>
      Array.from({ length: g.attributes.flame.count / 4 }, (_, i) => g.attributes.flame.getW(i * 4))
  assert.equal(things(two(), 0.06).length, 2)
  assert.deepEqual(kinds(made(true)), [1, 0, 1, 0])
  assert.ok(kinds(made(false)).filter(k => k === 2).length > 2 * 5)
  const near = made(false),
    { flame } = near.attributes
  assert.ok([...(flame.array as Float32Array)].every(Number.isFinite))
  assert.ok(Math.abs(flame.getX(0) - 0.335) < 0.03 && Math.abs(flame.getY(0) - 1) < 1e-5)
  // Whoever asks how big the mesh is hears how big the model was.
  near.computeBoundingBox()
  const { min, max } = near.boundingBox!
  assert.ok(Math.abs(min.y) < 1e-5 && Math.abs(max.y - 1) < 1e-5 && min.x < -0.15 && max.x > 5.15)
})

test('a fire down in a pipe is a fire like any other, with a halo of its own', () => {
  const p = piece('flame-deep', new THREE.ConeGeometry(0.3, 1, 6).toNonIndexed())
  enliven([p], true)
  assert.equal(p.material, 'flame')
  assert.deepEqual(
    [0, 4].map(i => p.geometry.attributes.flame.getW(i)),
    [1.25, 0.25],
  )
})

test('names of cloth', () => {
  for (const name of ['cloth', 'flag', 'cloth-spring']) assert.ok(isCloth(name))
  for (const name of ['plastic', 'clothes', 'flame']) assert.ok(!isCloth(name))
})

test('a flag knows which way it flies from its pole', () => {
  for (const way of [1, -1]) {
    const cloth = piece('flag', new THREE.PlaneGeometry(3, 1, 6, 1).translate(way * 1.6, 9, 0)),
      pole = piece('plastic', new THREE.BoxGeometry(0.2, 10, 0.2).translate(0, 5, 0))
    enliven([cloth, pole], false)
    assert.deepEqual(cloth.geometry.userData.flies.toArray(), [way, 0, 0])
    const { position, color } = cloth.geometry.attributes
    for (let i = 0; i < position.count; i++) assert.equal(color.getW(i) === 0, Math.abs(position.getX(i)) < 0.11)
  }
})
