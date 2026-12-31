import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { Quaternion, Vector3, type Mesh } from 'three'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { BODY } from '../src/render/body.ts'

// A glove's cuff sits in the end of the sleeve like a ball in a socket, on the real model.

const bytes = readFileSync(new URL('../public/assets/figure.glb', import.meta.url)),
  { scene } = await new GLTFLoader()
    .setMeshoptDecoder(MeshoptDecoder)
    .parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length) as ArrayBuffer, '')
/** The corners of a piece in the space of its joint, turned so that the forearm is upright, of one material or of all. */
function corners(name: string, side: number, material?: string) {
  const piece = scene.children.find(o => ((o.userData.name as string | undefined) ?? o.name) === name)!,
    upright = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -side * BODY.splay),
    out: Vector3[] = []
  piece.position.set(0, 0, 0)
  piece.updateMatrixWorld(true)
  piece.traverse(o => {
    const mesh = o as Mesh
    if (!mesh.isMesh || (material && (mesh.material as { name: string }).name !== material)) return
    const at = mesh.geometry.attributes.position
    for (let n = 0; n < at.count; n++)
      out.push(new Vector3().fromBufferAttribute(at, n).applyMatrix4(mesh.matrixWorld).applyQuaternion(upright))
  })
  assert.ok(out.length, `${name} has corners`)
  return out
}
/** The arms of the slimmest player are this much of the figure's own width. */
const SLIMMEST = 0.93
/** How far the cuff goes on below the wrist with nothing beside it: the thumb of a closed hand comes up along it. */
const CUFF = { open: 0.056, closed: 0.02 }

test('no part of a cuff comes out through the sleeve, however the wrist bends and turns', () => {
  for (const [name, side] of [
    ['L', -1],
    ['R', 1],
  ] as const) {
    const edge = corners(`arm${name}`, side, 'sleeve-cuff'),
      // Its flat sides are the nearest to the middle.
      room = Math.min(Math.max(...edge.map(p => p.x)), Math.max(...edge.map(p => p.z))) * SLIMMEST
    for (const shape of ['open', 'closed'] as const) {
      const far = Math.max(
        ...corners(`hand${name}~${shape}`, side)
          .filter(p => p.y > -CUFF[shape])
          .map(p => p.length()),
      )
      assert.ok(far <= room + 0.001, `hand${name}~${shape}: ${far} from the wrist, in a sleeve of ${room}`)
    }
  }
})
