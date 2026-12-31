import * as THREE from 'three'

/** How many pieces there is room for at first. */
export const INIT_PARTS = 1024
const _none = new THREE.Matrix4().makeScale(0, 0, 0),
  _c = new THREE.Color()

/** Dynamic per-frame BatchedMesh pool: draws every active foe piece in one call. */
export class FoeBatch {
  readonly mesh: THREE.BatchedMesh
  private cap: number
  private allocated = 0
  private used = 0
  private prev = 0
  private readonly tinted: boolean
  constructor(
    scene: THREE.Scene,
    material: THREE.Material,
    maxVerts: number,
    maxIdx: number,
    layer: number,
    castShadow: boolean,
    receiveShadow: boolean,
    tinted: boolean,
    initialCap = INIT_PARTS,
  ) {
    this.cap = initialCap
    this.tinted = tinted
    const bm = new THREE.BatchedMesh(this.cap, Math.max(256, maxVerts), Math.max(384, maxIdx), material)
    bm.perObjectFrustumCulled = false
    bm.sortObjects = false
    bm.frustumCulled = false
    bm.castShadow = castShadow
    bm.receiveShadow = receiveShadow
    bm.layers.set(layer)
    bm.visible = false
    scene.add(bm)
    this.mesh = bm
  }
  begin() {
    this.used = 0
  }
  push(geoId: number, matrix: THREE.Matrix4, color?: THREE.Color) {
    if (this.used >= this.cap) {
      this.cap *= 2
      this.mesh.setInstanceCount(this.cap)
    }
    const id = this.used++
    if (id >= this.allocated) {
      this.mesh.addInstance(geoId)
      this.allocated++
    } else {
      this.mesh.setGeometryIdAt(id, geoId)
      this.mesh.setVisibleAt(id, true)
    }
    this.mesh.setMatrixAt(id, matrix)
    if (this.tinted && color) this.mesh.setColorAt(id, color)
  }
  commit() {
    for (let i = this.used; i < this.prev; i++) this.mesh.setVisibleAt(i, false)
    this.prev = this.used
    this.mesh.visible = this.used > 0
  }
  warm(on: boolean) {
    if (on) {
      if (!this.allocated) {
        this.mesh.addInstance(0)
        this.allocated = 1
      }
      this.mesh.setGeometryIdAt(0, 0)
      this.mesh.setMatrixAt(0, _none)
      if (this.tinted) this.mesh.setColorAt(0, _c.setHex(0xffffff))
      this.mesh.setVisibleAt(0, true)
      this.mesh.visible = true
      this.prev = Math.max(this.prev, 1)
    } else {
      for (let i = 0; i < this.prev; i++) this.mesh.setVisibleAt(i, false)
      this.prev = this.used = 0
      this.mesh.visible = false
    }
  }
}
