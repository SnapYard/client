import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { Box3, type Mesh } from 'three'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { STUD } from '../src/core/units.ts'

/** A step that shows as one from far away, in meters. */
const STEP = 0.01

test('the dark frame of a lamp stands back from its housing, which keeps the size of the piece', async () => {
  for (const id of ['lamp-head', 'lamp-tail']) {
    const bytes = readFileSync(new URL(`../public/assets/parts/${id}.glb`, import.meta.url)),
      { scene } = await new GLTFLoader()
        .setMeshoptDecoder(MeshoptDecoder)
        .parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length) as ArrayBuffer, '')
    scene.updateMatrixWorld(true)
    for (const model of scene.children) {
      const box = (material: string) => {
          const out = new Box3()
          model.traverse(o => {
            const mesh = o as Mesh
            if (mesh.isMesh && (mesh.material as { name: string }).name === material) out.expandByObject(mesh, true)
          })
          return out
        },
        housing = box('plastic'),
        frame = box('dark'),
        name = (model.userData.name as string | undefined) ?? model.name
      assert.ok(housing.max.x > STUD / 2 - 0.002 && housing.max.x <= STUD / 2, `${name}: ${housing.max.x} to a side`)
      assert.ok(
        frame.max.x < housing.max.x - STEP && frame.min.x > housing.min.x + STEP,
        `${name}: the frame reaches from ${frame.min.x} to ${frame.max.x}, in a housing of ${housing.max.x}`,
      )
      assert.ok(frame.min.y > housing.min.y + STEP, `${name}: the frame goes down to ${frame.min.y}`)
    }
  }
})
