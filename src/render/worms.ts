import * as THREE from 'three'
import { CALL } from '../core/lookout.ts'
import type { Sim } from '../core/sim.ts'
import { CRUISE, GIRTH, girthAt, PITCH, SEGMENTS } from '../core/worm-body.ts'
import { WORMS, type Worm } from '../core/worms.ts'
import type { Assets } from './assets.ts'
import { Breach } from './breach.ts'
import type { Effects } from './effects.ts'
import { plastic } from './shaders.ts'

const _a = new THREE.Vector3(),
  _b = new THREE.Vector3(),
  _at = new THREE.Vector3(),
  _m = new THREE.Matrix4(),
  _q = new THREE.Quaternion(),
  _s = new THREE.Vector3(),
  _hinge = new THREE.Matrix4(),
  _up = new THREE.Vector3(0, 1, 0),
  _projScreen = new THREE.Matrix4(),
  _frustum = new THREE.Frustum(),
  _sphere = new THREE.Sphere()
const MOUNDS = 9
type Kind = 'head' | 'jaw' | 'body' | 'tail' | 'mound'
const KINDS: readonly [Kind, string, number][] = [
  ['head', 'worm-head', WORMS],
  ['jaw', 'worm-jaw', WORMS],
  ['body', 'worm-body', WORMS * SEGMENTS],
  ['tail', 'worm-tail', WORMS],
  ['mound', 'mound', WORMS * MOUNDS],
]
/** A segment's place and turn, facing along the body with -z ahead. */
export function wormFrame(w: Worm, s: number, size: number, out: THREE.Matrix4) {
  w.at(s, _at)
  w.at(s + 2.4, _a)
  w.at(s - 2.4, _b)
  if (_a.distanceToSquared(_b) < 0.01) _a.y += 0.1
  out.lookAt(_b, _a, _up)
  _q.setFromRotationMatrix(out)
  return out.compose(_at, _q, _s.setScalar(size))
}

class ShadowBand {
  readonly mesh: THREE.BatchedMesh
  private allocated = 0
  private used = 0
  private prev = 0
  private readonly cap: number
  constructor(mesh: THREE.BatchedMesh, cap: number) {
    this.mesh = mesh
    this.cap = cap
  }
  begin() {
    this.used = 0
  }
  push(geoId: number, matrix: THREE.Matrix4) {
    if (this.used >= this.cap) return
    const id = this.used++
    if (id >= this.allocated) {
      this.mesh.addInstance(geoId)
      this.allocated++
    } else {
      this.mesh.setGeometryIdAt(id, geoId)
      this.mesh.setVisibleAt(id, true)
    }
    this.mesh.setMatrixAt(id, matrix)
  }
  commit() {
    for (let i = this.used; i < this.prev; i++) this.mesh.setVisibleAt(i, false)
    this.prev = this.used
    this.mesh.visible = this.used > 0
  }
}

/** Draws whatever part of each worm is out of the sand, the ridge it raises when shallow, and the sand it throws. */
export class WormRenderer {
  readonly materials: THREE.Material[]
  private readonly sets: Record<Kind, THREE.InstancedMesh[]>
  private readonly shadowBands: ShadowBand[]
  private readonly shGeo: Record<Kind, number[]>
  private readonly breach?: Breach
  private readonly wasUp: boolean[] = []
  private readonly sand = new THREE.Color(0xe0b67c).multiplyScalar(1.5)
  private readonly sim: Sim
  /** How far around the teeth of each are. */
  private readonly teeth = new Float32Array(WORMS)

  constructor(sim: Sim, assets: Assets, scene: THREE.Scene) {
    this.sim = sim
    if (sim.worms.lookout) this.breach = new Breach(scene)
    const hide = plastic({ name: 'worm', detail: assets.plastic, bakedColor: true, roughness: 0.36, specular: 0.8 }),
      lamp = new THREE.MeshBasicMaterial({ name: 'worm-lamp', color: new THREE.Color(0xffc24a).multiplyScalar(2.2) }),
      shadowMat = new THREE.MeshBasicMaterial({ name: 'worm-shadow' })
    this.materials = [hide, lamp]
    const make = (key: string, count: number) =>
      (assets.scenery.get(`${key}@0`) ?? []).map(p => {
        const m = new THREE.InstancedMesh(p.geometry, p.material === 'glow' ? lamp : hide, count)
        m.frustumCulled = false
        m.castShadow = false
        m.receiveShadow = true
        m.layers.set(0)
        m.count = 0
        m.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
        scene.add(m)
        return m
      })
    this.sets = {
      head: make('worm-head', WORMS),
      jaw: make('worm-jaw', WORMS),
      body: make('worm-body', WORMS * SEGMENTS),
      tail: make('worm-tail', WORMS),
      mound: make('mound', WORMS * MOUNDS),
    }

    // Distance-banded LOD1 shadow batches on CSM Layers 1, 2, 3 so distant worms skip close cascades.
    const shPieces = new Map<Kind, THREE.BufferGeometry[]>()
    const unique = new Set<THREE.BufferGeometry>()
    for (const [k, key] of KINDS) {
      const gs = (assets.scenery.get(`${key}@1`) ?? assets.scenery.get(`${key}@0`) ?? [])
        .filter(p => p.material !== 'glow')
        .map(p => p.geometry)
      shPieces.set(k, gs)
      for (const g of gs) unique.add(g)
    }
    let shVerts = 0,
      shIdx = 0
    for (const g of unique) {
      shVerts += g.attributes.position.count
      shIdx += g.index?.count ?? g.attributes.position.count
    }
    const maxInst = WORMS * (SEGMENTS + MOUNDS + 3) * 2
    const bms = [1, 2, 3].map(layer => {
      const bm = new THREE.BatchedMesh(maxInst, Math.max(256, shVerts), Math.max(384, shIdx), shadowMat)
      bm.perObjectFrustumCulled = false
      bm.sortObjects = false
      bm.frustumCulled = false
      bm.castShadow = true
      bm.receiveShadow = false
      bm.layers.set(layer)
      bm.visible = false
      scene.add(bm)
      return bm
    })
    const ids = new Map<THREE.BufferGeometry, number>()
    for (const g of unique) {
      const id = bms[0].addGeometry(g)
      bms[1].addGeometry(g)
      bms[2].addGeometry(g)
      ids.set(g, id)
    }
    this.shGeo = Object.fromEntries(KINDS.map(([k]) => [k, (shPieces.get(k) ?? []).map(g => ids.get(g)!)])) as Record<
      Kind,
      number[]
    >
    this.shadowBands = bms.map(bm => new ShadowBand(bm, maxInst))
  }
  private put(kind: Kind, n: number, m: THREE.Matrix4) {
    for (const o of this.sets[kind]) o.setMatrixAt(n, m)
  }
  private pushShadow(kind: Kind, band: number, m: THREE.Matrix4) {
    const geos = this.shGeo[kind],
      sb = this.shadowBands[band]
    for (let i = 0; i < geos.length; i++) sb.push(geos[i], m)
  }
  update(dt: number, effects: Effects, camera?: THREE.Camera) {
    const { sim } = this,
      t = sim.terrain,
      n = { head: 0, jaw: 0, body: 0, tail: 0, mound: 0 }
    for (const sb of this.shadowBands) sb.begin()
    let hasCam = false,
      cx = 0,
      cy = 0,
      cz = 0
    if (camera) {
      camera.updateMatrixWorld()
      _projScreen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      _frustum.setFromProjectionMatrix(_projScreen, camera.coordinateSystem, camera.reversedDepth)
      cx = camera.position.x
      cy = camera.position.y
      cz = camera.position.z
      hasCam = true
    }
    for (const [k, w] of sim.worms.list.entries()) {
      const s = w.s0 + (w.s - w.s0) * sim.alpha,
        // One that lies still stirs no sand and turns no teeth.
        going = Math.min(1, w.speed / CRUISE),
        stir = dt * going
      this.teeth[k] += dt * going * 0.7
      for (let i = 0; i < SEGMENTS; i++) {
        const size = girthAt(i),
          r = GIRTH * size
        w.at(s - i * PITCH, _at)
        const ground = t.heightAt(_at.x, _at.z),
          high = _at.y - ground,
          up = high + r * 1.35 > 0,
          id = k * SEGMENTS + i
        // Sand boils where the body cuts the surface, and pours off what has just come out.
        if (stir && (i || w.call !== CALL.rising) && Math.abs(high) < r && Math.random() < stir * (i ? 2.6 : 26))
          effects.sand(_b.set(_at.x, ground, _at.z), r * 1.2, i ? 3 : 4, i ? 3 : 7, this.sand)
        if (up && !this.wasUp[id] && i % 3 === 0 && dt)
          effects.sand(_b.set(_at.x, ground, _at.z), r * 1.1, 24, 9, this.sand)
        this.wasUp[id] = up
        if (!up) continue
        const dx = _at.x - cx,
          dy = _at.y - cy,
          dz = _at.z - cz,
          dSq = dx * dx + dy * dy + dz * dz
        const inView = !hasCam || _frustum.intersectsSphere(_sphere.set(_at, r * 2.2 + 4))
        const shBand = !hasCam ? 0 : dSq < 2500 ? 0 : dSq < 8100 ? 1 : dSq < 36100 ? 2 : -1
        if (!inView && shBand < 0) continue
        wormFrame(w, s - i * PITCH, size, _m)
        if (i) {
          const kind: Kind = i === SEGMENTS - 1 ? 'tail' : 'body'
          if (inView) this.put(kind, n[kind]++, _m)
          if (shBand >= 0) this.pushShadow(kind, shBand, _m)
        } else {
          if (inView) this.put('head', n.head++, _m)
          if (shBand >= 0) this.pushShadow('head', shBand, _m)
          // The inner ring of teeth turns as it feeds.
          _hinge.makeRotationZ(this.teeth[k])
          _m.multiply(_hinge)
          if (inView) this.put('jaw', n.jaw++, _m)
          if (shBand >= 0) this.pushShadow('jaw', shBand, _m)
        }
      }
      // Underground, a traveling ridge gives it away.
      for (let i = 0; i < MOUNDS; i++) {
        const back = i * 7 - (s % 7) + 3
        w.at(s - back, _at)
        if (!t.isSoft(_at.x, _at.z, true) || _at.y + GIRTH > t.heightAt(_at.x, _at.z) + 1) continue
        const swell = Math.sin(Math.PI * Math.min(1, (back + 2) / (MOUNDS * 7))) ** 0.7,
          y = t.heightAt(_at.x, _at.z)
        _at.setY(y - 0.9)
        if (stir && i < 3 && Math.random() < stir * 5) effects.sand(_b.copy(_at).setY(y + 0.8), 5, 2, 3, this.sand)
        const dx = _at.x - cx,
          dy = y - cy,
          dz = _at.z - cz,
          dSq = dx * dx + dy * dy + dz * dz
        const inView = !hasCam || _frustum.intersectsSphere(_sphere.set(_at, 14))
        const shBand = !hasCam ? 0 : dSq < 1225 ? 0 : dSq < 5625 ? 1 : dSq < 30625 ? 2 : -1
        if (!inView && shBand < 0) continue
        _m.compose(
          _at,
          _q.setFromAxisAngle(_up, ((i % 4) * Math.PI) / 2),
          _s.set(0.62 + swell * 0.5, Math.max(0.05, swell * 3.1), 0.62 + swell * 0.5),
        )
        if (inView) this.put('mound', n.mound++, _m)
        if (shBand >= 0) this.pushShadow('mound', shBand, _m)
      }
    }
    for (const sb of this.shadowBands) sb.commit()
    for (const kind of Object.keys(n) as (keyof typeof n)[])
      for (const o of this.sets[kind]) {
        o.count = n[kind]
        o.visible = n[kind] > 0
        o.instanceMatrix.needsUpdate = true
      }
    return this.breach?.update(sim, dt, effects, camera)
  }
}
