import * as THREE from 'three'
import type { Assets } from '../assets.ts'
import { type MaterialSet, isTinted, TINTS, WHITE, HEAD, FIELD } from '../parts/finishes.ts'
import { colorIndex } from '../../core/catalog.ts'
import { fitPose, type Fit } from '../../core/engineering/rig.ts'
import type { Site } from '../../core/engineering/sites.ts'
import { enamel as metal } from './lamps.ts'
import { flameMaterial, orderOf } from '../fire.ts'

export function group(root: THREE.Object3D, x = 0, y = 0, z = 0, yaw = 0) {
  const o = new THREE.Group()
  o.position.set(x, y, z)
  o.rotation.y = yaw
  root.add(o)
  return o
}
/** Named joints select Blender castings. Unnamed joints are only pivots. */
export function casting(parent: THREE.Group, name: string, x = 0, y = 0, z = 0) {
  const o = group(parent, x, y, z)
  o.name = name
  return o
}
export function site(root: THREE.Object3D, p: Site) {
  return group(root, p.x, p.y, p.z, p.yaw)
}
export class Foundry {
  readonly mats: Record<string, THREE.Material> = {
    flame: flameMaterial(),
    bakedEnamel: metal('bakedEnamel', 0.04, 0.412),
    worksPane: Object.assign(
      new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.21, depthWrite: false }),
      { name: 'worksPane' },
    ),
    worksUniform: Object.assign(new THREE.MeshBasicMaterial({ vertexColors: true }), { name: 'worksUniform' }),
    sandstone: Object.assign(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.87 }), {
      name: 'sandstone',
    }),
    brushed: metal('brushed', 0.44, 0.262),
    smokeGlass: metal('smokeGlass', 0.37, 0.15),
    bulbs: Object.assign(
      new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color().setScalar(3.73) }),
      { name: 'bulbs' },
    ),
    type: Object.assign(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.32, emissive: 0x503114 }), {
      name: 'type',
    }),
  }
  private a: Assets
  private parts: MaterialSet
  constructor(a: Assets, mats: MaterialSet) {
    this.a = a
    this.parts = mats
  }
  castings(what: string) {
    const pieces = this.a.scenery.get('works' + what)
    if (!pieces) throw Error('Missing workshop model ' + what)
    const far = this.a.scenery.get('works' + what + '@1')
    return pieces.map(({ geometry, material }) => {
      const smaller = far?.find(p => p.material === material)?.geometry
      // Letters are their own casting. Keep lamps visible at every distance.
      return {
        geometry,
        mat: this.mats[material],
        distant: smaller ?? (material === 'type' && what !== 'Finish' && what !== 'Start' ? null : geometry),
      }
    })
  }
  place(parent: THREE.Object3D, what: string, x = 0, y = 0, z = 0, yaw = 0, scale = 1) {
    const o = group(parent, x, y, z, yaw)
    o.name = what
    o.scale.setScalar(scale)
    const pieces = this.a.scenery.get('works' + what)
    if (!pieces) throw Error('Missing workshop model ' + what)
    for (const p of pieces) {
      const m = this.mats[p.material]
      if (!m) throw Error('Unknown enamel ' + p.material)
      const mesh = new THREE.Mesh(p.geometry, m)
      mesh.castShadow = mesh.receiveShadow = p.material !== 'bulbs' && p.material !== 'flame'
      mesh.renderOrder = orderOf(m)
      o.add(mesh)
    }
    return o
  }
  part(parent: THREE.Object3D, fit: Fit, link = 0) {
    const { x, y, z, yaw } = fitPose(fit),
      o = group(parent, x, y, z, yaw)
    const [id, c] = fit
    for (const p of this.a.parts.get(id + '#' + link + '@0')!) {
      const mat = this.parts[p.material]
      const key = p.material
      const tint = isTinted(key) ? TINTS[colorIndex(c)] : key === 'glow' ? HEAD : key === 'field' ? FIELD : WHITE
      const bit = new THREE.InstancedMesh(p.geometry, mat, 1)
      bit.setColorAt(0, tint)
      bit.castShadow = bit.receiveShadow = true
      bit.renderOrder = orderOf(mat)
      o.add(bit)
    }
    return o
  }
}

const _partColor = new THREE.Color(),
  _partMat = new THREE.Matrix4(),
  _rootInv = new THREE.Matrix4(),
  partShadowMat = new THREE.MeshBasicMaterial({ name: 'works-part-shadow' })

export interface PartRig {
  sync(): void
}

/**
 * Collapses every per-piece `Foundry.part()` InstancedMesh under `root` into one BatchedMesh per finish
 * plus one shared shadow BatchedMesh (layer 1), keeping moving linkage pivots synchronized in place.
 */
export function batchParts(root: THREE.Group): PartRig | null {
  root.updateMatrixWorld(true)
  _rootInv.copy(root.matrixWorld).invert()

  type Item = {
    mesh: THREE.InstancedMesh
    local: THREE.Matrix4
    color: THREE.Color
    moving: THREE.Group | null
  }
  const items: Item[] = []
  root.traverse(o => {
    if (!(o instanceof THREE.InstancedMesh)) return
    o.getColorAt(0, _partColor)
    items.push({
      mesh: o,
      local: new THREE.Matrix4().multiplyMatrices(_rootInv, o.matrixWorld),
      color: _partColor.clone(),
      moving: o.parent?.userData.moving ? (o.parent as THREE.Group) : null,
    })
  })
  if (!items.length) return null

  const byMat = new Map<THREE.Material, Item[]>()
  const shadowItems: Item[] = []
  for (const it of items) {
    it.mesh.removeFromParent()
    it.mesh.dispose()
    const mat = it.mesh.material as THREE.Material
    let list = byMat.get(mat)
    if (!list) byMat.set(mat, (list = []))
    list.push(it)
    if (it.mesh.castShadow) shadowItems.push(it)
  }

  const movingSlots = new Map<THREE.Group, { batch: THREE.BatchedMesh; id: number }[]>()
  const track = (g: THREE.Group | null, batch: THREE.BatchedMesh, id: number) => {
    if (!g) return
    let s = movingSlots.get(g)
    if (!s) movingSlots.set(g, (s = []))
    s.push({ batch, id })
  }

  const makeBatch = (list: Item[], mat: THREE.Material, shadow: boolean) => {
    const geos = new Map<THREE.BufferGeometry, number>()
    let verts = 0,
      indices = 0
    for (const { mesh } of list) {
      const g = mesh.geometry
      if (geos.has(g)) continue
      verts += g.attributes.position.count
      indices += g.index?.count ?? g.attributes.position.count
      geos.set(g, 0)
    }
    const batch = new THREE.BatchedMesh(list.length, Math.max(1, verts), Math.max(1, indices), mat)
    batch.perObjectFrustumCulled = batch.sortObjects = false
    batch.castShadow = shadow
    batch.receiveShadow = !shadow
    batch.layers.set(shadow ? 1 : 0)
    if (!shadow) batch.renderOrder = orderOf(mat)
    for (const g of geos.keys()) geos.set(g, batch.addGeometry(g))
    for (const it of list) {
      const id = batch.addInstance(geos.get(it.mesh.geometry)!)
      batch.setMatrixAt(id, it.local)
      if (!shadow) batch.setColorAt(id, it.color)
      track(it.moving, batch, id)
    }
    batch.computeBoundingSphere()
    if (batch.boundingSphere) batch.boundingSphere.radius += 0.6
    root.add(batch)
  }

  for (const [mat, list] of byMat) makeBatch(list, mat, false)
  if (shadowItems.length) makeBatch(shadowItems, partShadowMat, true)

  const moving = [...movingSlots].map(([group, slots]) => ({
    group,
    parent: group.parent && group.parent !== root ? group.parent : null,
    slots,
  }))
  return {
    sync() {
      for (let i = 0; i < moving.length; i++) {
        const { group: g, parent, slots } = moving[i]
        g.updateMatrix()
        const m = parent ? _partMat.multiplyMatrices(parent.matrix, g.matrix) : g.matrix
        for (let k = 0; k < slots.length; k++) slots[k].batch.setMatrixAt(slots[k].id, m)
      }
    },
  }
}
