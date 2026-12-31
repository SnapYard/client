import * as THREE from 'three'
import type { Box, Plan } from '../../core/engineering/layout.ts'
import type { Foundry } from './foundry.ts'
import { orderOf } from '../fire.ts'

const blockers =
  /^(Start|Finish|Station|Title|Guide|Bench|Spruce|Pylon|Summit|Valley|Yoke|Garden|Fence|Pennant|Floodlight|Stand|Anchor|Freight|Inlet|Gauge|Lock|Crane|Dispatch|Berth|Coaster|Tower|LoadLine|Landing|Butte|Bank|Canyon|Tires|Lodge|Hut|Pier|Light|Board|Box)/
const ray = new THREE.Ray()
const cross = new THREE.Vector3()
const bounds = new THREE.Box3()

/** Cut foreground scenery only when it obscures the work. Group all finishes of the same prop together. */
function blocked(eye: THREE.Vector3, aim: THREE.Vector3, box: THREE.Box3) {
  if (box.containsPoint(eye)) return true
  ray.origin.copy(eye)
  ray.direction.subVectors(aim, eye).normalize()
  return !!ray.intersectBox(box, cross) && eye.distanceToSquared(cross) < eye.distanceToSquared(aim) - 1
}
// The hierarchies of moving machines are separate from the scene. Their matrices
// can change every frame without uploading all of the island's static transforms.
function solidBounds([x, y, z, w, h, d]: Box, transform: THREE.Matrix4) {
  return new THREE.Box3()
    .setFromCenterAndSize(new THREE.Vector3(x, y, z), new THREE.Vector3(w, h, d))
    .applyMatrix4(transform)
    .expandByScalar(0.25)
}
type Prop = { sections?: Box[]; model: string; matrix: THREE.Matrix4; range: number; joint?: THREE.Object3D }
function planOf(source: Plan[] | THREE.Group) {
  const props: Prop[] = []
  if (!Array.isArray(source)) {
    source.updateMatrixWorld()
    source.traverse(joint => {
      if (joint.name) props.push({ model: joint.name, matrix: joint.matrixWorld, range: 380, joint })
    })
  } else {
    const o = new THREE.Object3D()
    for (const plan of source)
      for (const { at, size, sections, model, pitch, roll = 0, range } of plan.items) {
        if (!model) continue
        o.position.set(at.x, at.y, at.z)
        o.rotation.set(pitch, at.yaw, roll, 'YXZ')
        o.scale.fromArray(size)
        o.updateMatrix()
        props.push({ model, sections, matrix: o.matrix.clone(), range })
      }
  }
  return props
}

type Instance = {
  joint?: THREE.Object3D
  mask?: THREE.Box3[]
  geometry: THREE.BufferGeometry
  distant: THREE.BufferGeometry | null
  matrix: THREE.Matrix4
  range: number
}
type Draw = {
  joint?: THREE.Object3D
  mask?: THREE.Box3[]
  id: number
  batch: THREE.BatchedMesh
  x: number
  z: number
  sight: number
  near: number
  far: number
  detail: boolean
  on: boolean
}

/**
 * One GPU batch per finish across the courses. Unlike one huge
 * instanced group of streetlamps, a batch can cull individual lamps on the
 * far shore in each camera and shadow cascade. Reuse each packed mesh once.
 */
export class Buildings {
  private landscape = new THREE.Group()
  private placed: Draw[] = []
  constructor(source: Plan[] | THREE.Group, k: Foundry, scene: THREE.Scene) {
    const library = new Map<string, ReturnType<Foundry['castings']>>()
    const batches = new Map<THREE.Material, Instance[]>()
    for (const { model, matrix, range, joint, sections } of planOf(source)) {
      let part = library.get(model)
      if (!part) {
        part = k.castings(model)
        library.set(model, part)
      }
      const hull = !sections && (joint || blockers.test(model)) ? new THREE.Box3() : undefined
      const mask = sections?.map(part => solidBounds(part, matrix)) ?? (hull ? [hull] : undefined)
      for (const { mat, geometry, distant } of part) {
        if (hull) {
          if (!geometry.boundingBox) geometry.computeBoundingBox()
          hull.union(geometry.boundingBox!)
        }
        if (!batches.has(mat)) batches.set(mat, [])
        batches.get(mat)!.push({ geometry, distant, matrix, range, mask, joint })
      }
      if (!joint) hull?.applyMatrix4(matrix).expandByScalar(0.47)
    }
    for (const [mat, list] of batches) {
      const unique = new Map<THREE.BufferGeometry, number>()
      let vert = 0,
        idx = 0
      for (const { geometry, distant } of list)
        for (const g of [geometry, distant])
          if (g && !unique.has(g)) {
            vert += g.attributes.position.count
            idx += g.index!.count
            unique.set(g, 0)
          }
      const batch = new THREE.BatchedMesh(list.length, vert, idx, mat)
      batch.sortObjects = false
      batch.renderOrder = orderOf(mat)
      batch.receiveShadow =
        mat !== k.mats.bulbs && mat !== k.mats.flame && mat !== k.mats.worksPane && mat !== k.mats.worksUniform
      batch.castShadow = batch.receiveShadow && mat !== k.mats.type
      // The last cascade omits smaller structures at low quality, like the trees.
      batch.layers.set(4)
      batch.layers.enable(3)
      batch.frustumCulled = false
      for (const g of unique.keys()) unique.set(g, batch.addGeometry(g))
      for (const { geometry, distant, matrix, range, mask, joint } of list) {
        const near = unique.get(geometry)!,
          far = distant ? unique.get(distant)! : -1
        const id = batch.addInstance(near)
        batch.setMatrixAt(id, matrix)
        const [x, , z] = matrix.elements.slice(12)
        this.placed.push({ batch, id, x, z, mask, joint, sight: range * range, near, far, detail: true, on: true })
      }
      this.landscape.add(batch)
    }
    scene.add(this.landscape)
  }
  see(eye: THREE.Vector3, visible: boolean, aim: THREE.Vector3 | null) {
    this.landscape.visible = visible
    if (!visible) return
    for (const p of this.placed) {
      if (p.joint) {
        p.x = p.joint.matrixWorld.elements[12]
        p.z = p.joint.matrixWorld.elements[14]
      }
      const d = (eye.x - p.x) ** 2 + (eye.z - p.z) ** 2
      // A little overlap prevents a fitting flashing between models near the boundary.
      const detail = d < (p.detail ? 68 : 61) ** 2
      if (p.detail !== detail) {
        p.detail = detail
        if (p.far >= 0 && p.near !== p.far) p.batch.setGeometryIdAt(p.id, detail ? p.near : p.far)
      }
      let on = d < p.sight && (detail || p.far >= 0) && (!p.joint || p.joint.visible)
      if (on && aim && p.mask && d < 55 * 55) {
        for (const part of p.mask) {
          const mask = p.joint ? bounds.copy(part).applyMatrix4(p.joint.matrixWorld) : part
          if (blocked(eye, aim, mask)) {
            on = false
            break
          }
        }
      }
      if (on && p.joint) p.batch.setMatrixAt(p.id, p.joint.matrixWorld)
      if (on !== p.on) p.batch.setVisibleAt(p.id, (p.on = on))
    }
  }
}
