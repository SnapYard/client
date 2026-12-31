import * as THREE from 'three'
import { RADIUS, SIDE, shade, type Offshore } from '../../core/terrain/offshore.ts'
import type { Sand } from '../../core/terrain/sand.ts'
import { PLATE } from '../../core/units.ts'

/** What the ground and the sea are told about one destination. The sea and the studs under the camera are told
 * about whichever is nearest, so these are slots whose values change. */
export interface Shore {
  color: { value: THREE.Texture }
  height: { value: THREE.Texture }
  /** Its middle, and one over its width. */
  uv: { value: THREE.Vector3 }
  /** Where lava runs down from, measured from its middle. */
  peak: { value: THREE.Vector2 }
  time: { value: number }
}
export const nearest = (lands: Offshore[], eye: { x: number; z: number }) =>
  lands.reduce((best, o, n) => {
    const far = (o: Offshore) => Math.hypot(eye.x - o.x, eye.z - o.z)
    return far(o) < far(lands[best]) ? n : best
  }, 0)

/** Alpha carries how hot each kind of ground glows. */
export function offshore(v: Offshore, time: { value: number }): Shore {
  const rgb = new Uint8Array(SIDE * SIDE * 4),
    elevation = new Uint16Array(SIDE * SIDE)
  for (let k = 0; k < v.level.length; k++) {
    const n = v.color[k],
      c = v.palette[n],
      f = shade(k % SIDE, Math.floor(k / SIDE))
    for (let j = 0; j < 3; j++) rgb[4 * k + j] = Math.min(255, ((c >> ((2 - j) * 8)) & 255) * f)
    rgb[4 * k + 3] = Math.round(255 * (1 - v.glow[n]))
    elevation[k] = THREE.DataUtils.toHalfFloat(v.level[k] * PLATE)
  }
  const color = new THREE.DataTexture(rgb, SIDE, SIDE)
  color.colorSpace = THREE.SRGBColorSpace
  // The shade of the tiles evens out far off. Not where any glow: the glow would spread.
  if (!v.glow.some(Boolean)) {
    color.minFilter = THREE.LinearMipmapLinearFilter
    color.generateMipmaps = true
    color.anisotropy = 8
  }
  color.needsUpdate = true
  const height = new THREE.DataTexture(elevation, SIDE, SIDE, THREE.RedFormat, THREE.HalfFloatType)
  height.minFilter = height.magFilter = THREE.LinearFilter
  height.needsUpdate = true
  const top = v.peaks[0]
  return {
    color: { value: color },
    height: { value: height },
    uv: { value: new THREE.Vector3(v.x, v.z, 0.5 / RADIUS) },
    peak: { value: top ? new THREE.Vector2(top.x - v.x, top.z - v.z) : new THREE.Vector2() },
    time,
  }
}

/** The same coastline and lava markings on a lighter mesh, for far off. In sand it meets that at its edges. */
function silhouette(v: Offshore, material: THREE.Material, sand: Sand | null) {
  const n = SIDE / 4
  const proxy = new THREE.PlaneGeometry(RADIUS * 2, RADIUS * 2, n, n).rotateX(-Math.PI / 2).translate(v.x, 0, v.z)
  const p = proxy.getAttribute('position')
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i),
      rim = Math.max(Math.abs(x - v.x), Math.abs(z - v.z)) > RADIUS - 0.1
    p.setY(i, sand && rim ? sand.height(x, z) : Math.max(-4, v.height(x, z)))
  }
  proxy.computeVertexNormals()
  proxy.computeBoundingSphere()
  const mesh = new THREE.Mesh(proxy, material)
  mesh.layers.set(4)
  mesh.receiveShadow = true
  mesh.matrixAutoUpdate = false
  return mesh
}

export function drawOffshore(scene: THREE.Scene, v: Offshore, ground: THREE.Material, sand: Sand | null) {
  const detailed = new THREE.Group(),
    far = silhouette(v, ground, sand)
  const size = SIDE / 5
  for (let j = 0; j < SIDE; j += size)
    for (let i = 0; i < SIDE; i += size) {
      const g = v.region(i, j, size, -26)
      if (g.top < -3.6) continue
      const geo = new THREE.BufferGeometry()
      geo.setAttribute('position', new THREE.BufferAttribute(g.positions, 3))
      geo.setAttribute('normal', new THREE.BufferAttribute(g.normals, 3, true))
      geo.setIndex(new THREE.BufferAttribute(g.vertexCount <= 65535 ? new Uint16Array(g.indices) : g.indices, 1))
      geo.computeBoundingSphere()
      const mesh = new THREE.Mesh(geo, ground)
      mesh.castShadow = g.hasShadowRiser
      mesh.receiveShadow = true
      mesh.layers.set(4)
      mesh.matrixAutoUpdate = false
      detailed.add(mesh)
    }
  const shadow = new THREE.Mesh(far.geometry, new THREE.MeshBasicMaterial({ name: 'cliff-shadow' }))
  shadow.layers.set(5)
  shadow.matrixAutoUpdate = false
  shadow.castShadow = true
  scene.add(detailed, far, shadow)
  return (eye: THREE.Vector3) => {
    const d = Math.hypot(eye.x - v.x, eye.z - v.z)
    detailed.visible = d < (detailed.visible ? 318 : 308)
    far.visible = !detailed.visible
  }
}
