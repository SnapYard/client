import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { Mesh, SkinnedMesh, Vector3 } from 'three'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { Terrain } from '../src/core/terrain.ts'
import { humpback, WHALE } from '../src/core/terrain/sites.ts'
import { whaleRig } from '../src/render/world/humpback.ts'

test('the humpback swims in its heading and repeats the same crossing for every observer', () => {
  const way = new Terrain('island').crossing!
  for (let i = 0; i < 200; i++) {
    const t = i / 10,
      a = humpback(...way, t),
      b = humpback(...way, t + 0.001),
      next = humpback(...way, t + WHALE.period)
    const dx = b.x - a.x,
      dz = b.z - a.z
    assert.ok(Math.hypot(a.x - next.x, a.z - next.z) < 0.0001)
    assert.ok((-dx * Math.sin(a.yaw) - dz * Math.cos(a.yaw)) / Math.hypot(dx, dz) > 0.9999)
  }
})

test('the actual whale comes clear, enters nose first on the splash, then sinks with both flukes up', async () => {
  const data = readFileSync(new URL('../public/assets/voyage.glb', import.meta.url))
  const { scene } = await new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer, '')
  const whale = scene.getObjectByName('whale'),
    fin = scene.getObjectByName('whale-fin')
  assert.ok(whale instanceof Mesh && fin instanceof Mesh)
  const { root, move } = whaleRig(whale.geometry, fin.geometry, whale.material)
  const body = root.children.find(part => part instanceof SkinnedMesh)
  assert.ok(body)
  const pos = body.geometry.getAttribute('position'),
    point = new Vector3()
  const height = (time: number) => {
    move(time, 0, 0, 0, 0)
    let low = Infinity,
      high = -Infinity,
      head = Infinity,
      back = -Infinity,
      left = -Infinity,
      right = -Infinity
    for (let i = 0; i < pos.count; i++) {
      const z = pos.getZ(i),
        x = pos.getX(i)
      const y = body.getVertexPosition(i, point).applyMatrix4(body.matrixWorld).y
      low = Math.min(low, y)
      high = Math.max(high, y)
      if (z < -6) head = Math.min(head, y)
      if (z < 6) back = Math.max(back, y)
      if (z > 7 && x < -3) left = Math.max(left, y)
      if (z > 7 && x > 3) right = Math.max(right, y)
    }
    return { low, high, head, back, left, right }
  }
  for (let t = 0; t < 9; t += 0.25) {
    const { left, right } = height(t)
    assert.ok(Math.max(left, right) < 0, 'no detached tip alongside the swimming whale')
  }
  assert.ok(height(12.3).low > 0)
  assert.ok(height(WHALE.entry - 0.1).head > 0 && height(WHALE.entry + 0.1).head < 0)
  const tail = height(15.6)
  assert.ok(tail.back < 0 && Math.min(tail.left, tail.right) > 1, 'only the flukes should remain above water')
  let last = Infinity
  for (let t = 13.5; t < 20; t += 0.125) {
    const { high } = height(t)
    assert.ok(high < last, 'no second surfacing after the dive')
    last = high
  }
  assert.ok(last < -1, 'fully submerged before the model is hidden')
})
