import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { Box3, Vector3, type Mesh } from 'three'
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

// Two colors in one plane change places as the camera moves. The jump ramp is made of boxes, so this looks at their flat sides.

/** Nearer than this, two faces are in one plane, in meters. */
const STEP = 0.005
interface Face {
  axis: number
  way: number
  at: number
  box: Box3
  hue: Vector3
  dark: boolean
}
test('no two colors of the jump ramp lie in one plane', async () => {
  const bytes = readFileSync(new URL('../public/assets/works.glb', import.meta.url)),
    { scene } = await new GLTFLoader()
      .setMeshoptDecoder(MeshoptDecoder)
      .parseAsync(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length) as ArrayBuffer, ''),
    ramp = scene.children.find(o => ((o.userData.name as string | undefined) ?? o.name) === 'worksTrestleJump')!,
    faces: Face[] = []
  scene.updateMatrixWorld(true)
  ramp.traverse(o => {
    const { geometry, isMesh, matrixWorld } = o as Mesh
    if (!isMesh) return
    const { position, color } = geometry.attributes,
      index = geometry.index!
    for (let n = 0; n < index.count; n += 3) {
      const ids = [0, 1, 2].map(k => index.getX(n + k)),
        [a, b, c] = ids.map(i => new Vector3().fromBufferAttribute(position, i).applyMatrix4(matrixWorld)),
        normal = b.clone().sub(a).cross(c.clone().sub(a)).normalize(),
        axis = [0, 1, 2].find(k => Math.abs(normal.getComponent(k)) > 0.9999)
      if (axis === undefined) continue
      // The shade is baked into the color, so the lightest corner tells the most about what is under it.
      const [hue] = ids
        .map(i => new Vector3().fromBufferAttribute(color, i))
        .sort((p, q) => q.lengthSq() - p.lengthSq())
      faces.push({
        axis,
        way: Math.sign(normal.getComponent(axis)),
        at: a.getComponent(axis),
        // Without its rim, so that faces side by side do not count.
        box: new Box3().setFromPoints([a, b, c]).expandByScalar(-0.01),
        dark: hue.length() < 0.1,
        hue: hue.normalize(),
      })
    }
  })
  assert.ok(faces.length > 100, 'the ramp has flat sides')
  const both: string[] = []
  for (const [n, p] of faces.entries())
    for (const q of faces.slice(n + 1)) {
      // What faces the ground there is on it.
      if (p.axis !== q.axis || p.way !== q.way || Math.abs(p.at - q.at) > STEP || (p.axis === 1 && p.way < 0)) continue
      // The hue of a dark color is lost in its rounding.
      if ((p.dark && q.dark) || p.hue.distanceTo(q.hue) < 0.1) continue
      const flat = [0, 1, 2].filter(k => k !== p.axis)
      if (
        flat.every(
          k =>
            Math.min(p.box.max.getComponent(k), q.box.max.getComponent(k)) >
            Math.max(p.box.min.getComponent(k), q.box.min.getComponent(k)),
        )
      )
        both.push(`${'xyz'[p.axis]} ${p.at.toFixed(3)}: ${p.hue.toArray().join()} and ${q.hue.toArray().join()}`)
    }
  assert.deepEqual(both, [])
})
