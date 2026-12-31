import * as THREE from 'three'
import type { Link } from '../../core/build.ts'
import { orderOf } from '../fire.ts'

/** One BatchedMesh per material (or shared LOD1 shadow pass), growing automatically if builds get huge. */
export class PartBatch {
  readonly mesh: THREE.BatchedMesh
  private readonly geoIds = new Map<THREE.BufferGeometry, number>()
  private cap: number
  private maxV: number
  private maxI: number
  private usedV = 0
  private usedI = 0
  private live = 0
  private readonly hasColor: boolean

  constructor(
    scene: THREE.Scene,
    material: THREE.Material,
    maxVerts: number,
    maxIdx: number,
    initialCap: number,
    layer: number,
    castShadow: boolean,
    receiveShadow: boolean,
    hasColor: boolean,
  ) {
    this.cap = initialCap
    this.maxV = Math.max(256, maxVerts)
    this.maxI = Math.max(384, maxIdx)
    this.hasColor = hasColor
    this.mesh = new THREE.BatchedMesh(initialCap, this.maxV, this.maxI, material)
    this.mesh.perObjectFrustumCulled = true
    this.mesh.sortObjects = !!material.transparent
    this.mesh.frustumCulled = false
    this.mesh.castShadow = castShadow
    this.mesh.receiveShadow = receiveShadow
    this.mesh.layers.set(layer)
    this.mesh.renderOrder = orderOf(material)
    this.mesh.visible = false
    scene.add(this.mesh)
  }

  geometryId(g: THREE.BufferGeometry): number {
    let id = this.geoIds.get(g)
    if (id === undefined) {
      const v = g.attributes.position.count,
        idx = g.index?.count ?? v
      if (this.usedV + v > this.maxV || this.usedI + idx > this.maxI) {
        while (this.usedV + v > this.maxV) this.maxV *= 2
        while (this.usedI + idx > this.maxI) this.maxI *= 2
        this.mesh.setGeometrySize(this.maxV, this.maxI)
      }
      id = this.mesh.addGeometry(g)
      this.usedV += v
      this.usedI += idx
      this.geoIds.set(g, id)
    }
    return id
  }

  add(geoId: number, matrix: THREE.Matrix4, color: THREE.Color, visible: boolean): number {
    if (this.live >= this.cap) {
      this.cap *= 2
      this.mesh.setInstanceCount(this.cap)
    }
    const id = this.mesh.addInstance(geoId)
    this.mesh.setMatrixAt(id, matrix)
    if (this.hasColor) this.mesh.setColorAt(id, color)
    this.mesh.setVisibleAt(id, visible)
    this.live++
    this.mesh.visible = true
    return id
  }

  remove(id: number) {
    this.mesh.deleteInstance(id)
    this.live--
    if (this.live <= 0) {
      this.live = 0
      this.mesh.visible = false
    }
  }
}

export interface MainSlot {
  batch: PartBatch
  id: number
  geo0: number
  geo1: number
}
/** A far model may leave out small details such as bolts. Never draw them using a different finish. */
export function setDetail(slot: MainSlot, lod: number, visible: boolean) {
  const id = lod ? slot.geo1 : slot.geo0
  if (id >= 0) slot.batch.mesh.setGeometryIdAt(slot.id, id)
  slot.batch.mesh.setVisibleAt(slot.id, visible && id >= 0)
}
export interface ShadowSlot {
  id: number
}
export interface BalloonSlots {
  envMain: MainSlot[]
  envSh: ShadowSlot[]
  ropeMain: MainSlot[]
  ropeSh: ShadowSlot[]
  shown: boolean
}
export interface MovingSlots {
  main: MainSlot[]
  shadow: ShadowSlot[]
}
export interface WheelSlots extends MovingSlots {
  turn: number
}
export interface Roller {
  amount: number
  slats: MovingSlots[]
}
export interface Entry {
  color: number
  roller: Roller | null
  suspension: MovingSlots[] | null
  link: Link
  matrix: THREE.Matrix4
  at: THREE.Vector3
  lod: number
  visible: boolean
  stamp: number
  main: MainSlot[]
  shadow: ShadowSlot[]
  balloon: BalloonSlots | null
  /** How brightly an antigravity core or a hover pad was last drawn. */
  lit: number
  /** A driver's seat has a steering wheel that turns, and a propeller has blades. */
  steering: WheelSlots | null
}
