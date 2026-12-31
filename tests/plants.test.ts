import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import * as THREE from 'three'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import type { Assets } from '../src/render/assets.ts'
import { WorldRenderer } from '../src/render/world.ts'

// What the island draws, without a screen: which plants and studs are switched on for a camera.
await RAPIER.init()

interface Placed {
  id: number
  at: THREE.Vector3
  cy: number
  farSq: number
}
interface Inside {
  plants: { placed: Placed[]; mainBatch: THREE.BatchedMesh }
  studs: {
    mesh: THREE.Mesh<THREE.InstancedBufferGeometry>
    studBuffer: Float32Array
    patches: Map<number, { data: Float32Array }>
  }
}
function island(id: string) {
  const plant = new THREE.SphereGeometry(1.5, 6, 4).translate(0, 1.5, 0),
    sim = new Sim(RAPIER, new Terrain(id)),
    assets = {
      baked: new Map(),
      later: new Set(),
      scenery: {
        has: () => true,
        get: (key: string) => (key.startsWith('cloud') ? [] : [{ geometry: plant, material: 'plastic' }]),
      },
      sun: new THREE.Vector3(0.4, 0.7, 0.3).normalize(),
      plastic: new THREE.Texture(),
      water: new THREE.Texture(),
    } as unknown as Assets
  const world = new WorldRenderer(sim, assets, new THREE.Scene()),
    camera = new THREE.PerspectiveCamera(58, 16 / 9, 0.08, 4200)
  camera.rotation.order = 'YXZ'
  return { sim, world, camera, inside: world as unknown as Inside }
}
/** Calls back for each place on screen. */
function onScreen(camera: THREE.PerspectiveCamera) {
  camera.updateMatrixWorld()
  const f = new THREE.Frustum().setFromProjectionMatrix(
    new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse),
  )
  return (p: THREE.Vector3) => f.containsPoint(p)
}
/** Plants with their middle on screen and near enough to be drawn, and how many of those are not. */
function plants({ inside, camera }: ReturnType<typeof island>) {
  const { placed, mainBatch } = inside.plants,
    seen = onScreen(camera),
    middle = new THREE.Vector3()
  let all = 0,
    missing = 0
  for (const p of placed) {
    if (p.at.distanceToSquared(camera.position) > p.farSq) continue
    if (!seen(middle.copy(p.at).setY(p.at.y + p.cy))) continue
    all++
    if (!mainBatch.getVisibleAt(p.id)) missing++
  }
  return { all, missing }
}

for (const id of ['island', 'desert', 'siege-isles'])
  test(id + ': no plant is missing from the edge of the screen while you turn', () => {
    const w = island(id)
    let all = 0
    for (let i = 0; i < 6; i++) {
      const x = Math.cos(i * 2.4) * i * 14,
        z = Math.sin(i * 2.4) * i * 14
      w.camera.position.set(x, w.sim.terrain.heightAt(x, z) + 2.5, z)
      for (let turn = 0; turn < 120; turn++) {
        w.camera.rotation.y = i + (turn * Math.PI) / 180
        w.world.update(0, 0, w.camera)
        const now = plants(w)
        all += now.all
        assert.equal(now.missing, 0, `${now.missing} missing after ${turn} degrees at place ${i}`)
      }
    }
    assert.ok(all > 1000)
  })

test('a wider window shows the plants at its sides at once', () => {
  const w = island('island')
  w.camera.position.set(0, w.sim.terrain.heightAt(0, 0) + 2.5, 0)
  w.camera.aspect = 1
  w.camera.updateProjectionMatrix()
  w.world.update(0, 0, w.camera)
  const before = plants(w)
  w.camera.aspect = 2.4
  w.camera.updateProjectionMatrix()
  w.world.update(0, 0, w.camera)
  const after = plants(w)
  assert.ok(after.all > before.all)
  assert.equal(after.missing, 0)
})

test('the studs at the edge of the screen are there while you turn', () => {
  const w = island('island'),
    { studs } = w.inside,
    at = new THREE.Vector3()
  w.camera.position.set(3, w.sim.terrain.heightAt(3, 3) + 1.6, 3)
  let all = 0
  for (let turn = 0; turn < 90; turn++) {
    w.camera.rotation.y = (turn * Math.PI) / 180
    w.world.update(0, 0, w.camera)
    const seen = onScreen(w.camera),
      drawn = new Set<string>(),
      buffer = studs.studBuffer
    for (let k = 0; k < studs.mesh.geometry.instanceCount * 3; k += 3) drawn.add(`${buffer[k]},${buffer[k + 2]}`)
    for (const { data } of studs.patches.values())
      for (let k = 0; k < data.length; k += 3) {
        at.fromArray(data, k)
        if (at.distanceTo(w.camera.position) > 18 || !seen(at)) continue
        all++
        assert.ok(drawn.has(`${data[k]},${data[k + 2]}`), `a stud is missing after ${turn} degrees`)
      }
  }
  assert.ok(all > 1000)
})
