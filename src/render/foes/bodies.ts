import * as THREE from 'three'
import { FOE_IDS, type FoeId } from '../../core/horde.ts'
import type { Assets } from '../assets.ts'
import { outline } from '../outline.ts'
import { FoeBatch, INIT_PARTS } from './batch.ts'
import { PIECES, RIGS, type Piece } from './rigs.ts'

/** How one foe is drawn this frame. */
export interface Drawn {
  id: FoeId
  /** 0 close by, 1 with fewer details from afar. */
  lod: 0 | 1
  /** Whether it is before the camera, and the batch for its shadow, if it has one. */
  seen: boolean
  shadow: FoeBatch | null
  /** Picked: it gets a bright edge. */
  picked: boolean
  /** Its shield has been broken. */
  bare: boolean
  color: THREE.Color
}

/** The pieces that foes are made of: every model of each kind in one main BatchedMesh, and its shadow in one of two for the distance. */
export class Bodies {
  private readonly main: FoeBatch
  /** The edge around whoever is picked. */
  private readonly rim: FoeBatch
  private readonly shadowNear: FoeBatch
  private readonly shadowFar: FoeBatch
  /** Geometry ids per LOD, foe kind and piece. */
  private readonly sets: Record<FoeId, Record<Piece, number[]>>[]
  private readonly shSets: Record<FoeId, Record<Piece, number[]>>
  /** The arm of a brute whose shield has been broken. */
  private readonly bare: number[][]
  private readonly shBare: number[]

  constructor(assets: Assets, scene: THREE.Scene, skin: THREE.Material) {
    const shadowMat = new THREE.MeshBasicMaterial({ name: 'foe-shadow' })
    const uniqueMain = new Set<THREE.BufferGeometry>(),
      uniqueSh = new Set<THREE.BufferGeometry>()
    const collect = (key: string, into: Set<THREE.BufferGeometry>) => {
      for (const x of assets.scenery.get(key) ?? []) into.add(x.geometry)
    }
    for (const id of FOE_IDS)
      for (const p of PIECES) {
        const use = RIGS[id].use[p]
        if (!use) continue
        collect(`foe-${use}@0`, uniqueMain)
        collect(`foe-${use}@1`, uniqueMain)
        collect(`foe-${use}@1`, uniqueSh)
      }
    collect('foe-brute-bare@0', uniqueMain)
    collect('foe-brute-bare@1', uniqueMain)
    collect('foe-brute-bare@1', uniqueSh)

    const sum = (gs: Set<THREE.BufferGeometry>) => {
      let v = 0,
        idx = 0
      for (const g of gs) {
        v += g.attributes.position.count
        idx += g.index?.count ?? g.attributes.position.count
      }
      return [v, idx] as const
    }
    const [mV, mI] = sum(uniqueMain),
      [sV, sI] = sum(uniqueSh)
    this.main = new FoeBatch(scene, skin, mV, mI, 0, false, true, true, INIT_PARTS)
    this.rim = new FoeBatch(scene, outline(), mV, mI, 0, false, false, false, 24)
    // Layer 1 renders in all 3 CSM cascades (<22m); Layer 2 skips Cascade 0 (22m..155m).
    this.shadowNear = new FoeBatch(scene, shadowMat, sV, sI, 1, true, false, false, 384)
    this.shadowFar = new FoeBatch(scene, shadowMat, sV, sI, 2, true, false, false, INIT_PARTS)

    const mainId = new Map<THREE.BufferGeometry, number>(),
      shId = new Map<THREE.BufferGeometry, number>()
    for (const g of uniqueMain) {
      mainId.set(g, this.main.mesh.addGeometry(g))
      this.rim.mesh.addGeometry(g) // the same numbers, as they come in the same order
    }
    for (const g of uniqueSh) {
      const id = this.shadowNear.mesh.addGeometry(g)
      this.shadowFar.mesh.addGeometry(g)
      shId.set(g, id)
    }
    const ids = (key: string, table: Map<THREE.BufferGeometry, number>) =>
      (assets.scenery.get(key) ?? []).map(x => table.get(x.geometry)!)

    this.sets = [0, 1].map(
      lod =>
        Object.fromEntries(
          FOE_IDS.map(id => [
            id,
            Object.fromEntries(
              PIECES.map(p => [p, RIGS[id].use[p] ? ids(`foe-${RIGS[id].use[p]}@${lod}`, mainId) : []]),
            ),
          ]),
        ) as Bodies['sets'][number],
    )
    this.shSets = Object.fromEntries(
      FOE_IDS.map(id => [
        id,
        Object.fromEntries(PIECES.map(p => [p, RIGS[id].use[p] ? ids(`foe-${RIGS[id].use[p]}@1`, shId) : []])),
      ]),
    ) as Bodies['shSets']
    this.bare = [0, 1].map(lod => ids(`foe-brute-bare@${lod}`, mainId))
    this.shBare = ids('foe-brute-bare@1', shId)
  }
  private get batches() {
    return [this.main, this.rim, this.shadowNear, this.shadowFar]
  }
  begin() {
    for (const b of this.batches) b.begin()
  }
  /** The batch for the shadow of somebody this far away. Beyond them all there is none. */
  shadowAt(dist: number) {
    return dist < 22 ? this.shadowNear : dist < 155 ? this.shadowFar : null
  }
  put(p: Piece, at: THREE.Matrix4, { id, lod, seen, shadow, picked, bare, color }: Drawn) {
    const gone = bare && p === 'armL'
    if (seen) {
      const mainGeos = gone ? this.bare[lod] : this.sets[lod][id][p]
      for (let i = 0; i < mainGeos.length; i++) {
        this.main.push(mainGeos[i], at, color)
        if (picked) this.rim.push(mainGeos[i], at)
      }
    }
    if (shadow) {
      const shGeos = gone ? this.shBare : this.shSets[id][p]
      for (let i = 0; i < shGeos.length; i++) shadow.push(shGeos[i], at)
    }
  }
  commit() {
    for (const b of this.batches) b.commit()
  }
  warm(on: boolean) {
    for (const b of this.batches) b.warm(on)
  }
}
