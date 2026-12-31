import * as THREE from 'three'
import type { Sim } from '../core/sim.ts'
import type { Assets } from './assets.ts'
import { plastic } from './shaders.ts'

/** Where each piece hangs from the one before. They must match blender/eagle.py. */
const SHOULDER = new THREE.Vector3(1.15, 0.75, -0.7),
  ELBOW = 6.2,
  TAIL = new THREE.Vector3(0, 0.35, 4.6),
  NECK = new THREE.Vector3(0, 0.55, -3.3)
const PIECES = ['body', 'head', 'arm', 'hand', 'tail'] as const
const _p = new THREE.Vector3(),
  _q = new THREE.Quaternion(),
  _s = new THREE.Vector3(),
  _root = new THREE.Matrix4(),
  _m = new THREE.Matrix4(),
  _j = new THREE.Matrix4(),
  _e = new THREE.Euler(),
  _projScreen = new THREE.Matrix4(),
  _frustum = new THREE.Frustum(),
  _sphere = new THREE.Sphere(),
  FLIP = new THREE.Matrix4().makeScale(-1, 1, 1)

/** Draws the eagles: a body, a head that looks where it is going, a tail that steers, and wings in two halves. */
export class EagleRenderer {
  readonly materials: THREE.Material[]
  private readonly main: THREE.BatchedMesh | null = null
  private readonly shadow: THREE.BatchedMesh | null = null
  /** Per-eagle instance ids for each piece slot. */
  private readonly sets = {} as Record<(typeof PIECES)[number], number[][]>
  private readonly sim: Sim
  private readonly head: number[] = []
  private last = 0
  private readonly slotsPerEagle: number = 0

  constructor(sim: Sim, assets: Assets, scene: THREE.Scene) {
    this.sim = sim
    const feather = plastic({
      name: 'eagle',
      detail: assets.plastic,
      bakedColor: true,
      roughness: 0.38,
      specular: 0.7,
    })
    this.materials = [feather]
    if (!sim.eagles.list.length) return
    // The left wing is the right one in a mirror, which turns its faces inside out, so it has geometry of its own.
    const mirrored = (g: THREE.BufferGeometry) => {
      const o = g.clone().applyMatrix4(FLIP),
        i = o.index!
      for (let k = 0; k < i.count; k += 3) {
        const a = i.getX(k)
        i.setX(k, i.getX(k + 1))
        i.setX(k + 1, a)
      }
      return o
    }
    const pieceGeos = {} as Record<(typeof PIECES)[number], THREE.BufferGeometry[][]>
    const allGeos: THREE.BufferGeometry[] = []
    let verts = 0,
      idx = 0,
      slots = 0
    for (const k of PIECES) {
      const own = (assets.scenery.get(`eagle-${k}@0`) ?? []).map(p => p.geometry),
        sides = k === 'arm' || k === 'hand' ? [own, own.map(mirrored)] : [own]
      pieceGeos[k] = sides
      for (const gs of sides)
        for (const g of gs) {
          allGeos.push(g)
          verts += g.attributes.position.count
          idx += g.index?.count ?? g.attributes.position.count
          slots++
        }
    }
    this.slotsPerEagle = slots
    const count = sim.eagles.list.length * slots
    const shadowMat = new THREE.MeshBasicMaterial({ name: 'eagle-shadow' })
    const makeBatch = (mat: THREE.Material, castShadow: boolean, receiveShadow: boolean, layer: number) => {
      const bm = new THREE.BatchedMesh(Math.max(1, count), Math.max(256, verts), Math.max(384, idx), mat)
      bm.perObjectFrustumCulled = false
      bm.sortObjects = false
      bm.frustumCulled = false
      bm.castShadow = castShadow
      bm.receiveShadow = receiveShadow
      bm.layers.set(layer)
      bm.visible = false
      scene.add(bm)
      return bm
    }
    this.main = makeBatch(feather, false, true, 0)
    this.shadow = makeBatch(shadowMat, true, false, 1)
    const geoId = new Map<THREE.BufferGeometry, number>()
    for (const g of allGeos) {
      const id = this.main.addGeometry(g)
      this.shadow.addGeometry(g)
      geoId.set(g, id)
    }
    for (const k of PIECES) {
      this.sets[k] = sim.eagles.list.flatMap(() =>
        pieceGeos[k].map(gs =>
          gs.map(g => {
            const id = geoId.get(g)!
            const inst = this.main!.addInstance(id)
            this.shadow!.addInstance(id)
            return inst
          }),
        ),
      )
    }
  }
  private put(k: (typeof PIECES)[number], n: number, m: THREE.Matrix4, showMain: boolean, showSh: boolean) {
    const main = this.main!,
      shadow = this.shadow!
    for (const id of this.sets[k][n]) {
      if (showMain) main.setMatrixAt(id, m)
      if (showSh) shadow.setMatrixAt(id, m)
    }
  }
  update(camera?: THREE.Camera) {
    const { sim, main, shadow } = this
    if (!main || !shadow) return
    const easing = 1 - Math.exp(-7.7 * Math.max(0, sim.time - this.last))
    this.last = sim.time
    let hasCam = false
    if (camera) {
      camera.updateMatrixWorld()
      _projScreen.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
      _frustum.setFromProjectionMatrix(_projScreen, camera.coordinateSystem, camera.reversedDepth)
      hasCam = true
    }
    let anyMain = false,
      anySh = false,
      minShDist = Infinity
    for (const [n, e] of sim.eagles.list.entries()) {
      _p.lerpVectors(e.pos0, e.pos, sim.alpha)
      const dist = hasCam ? camera!.position.distanceTo(_p) : 0
      const showMain = !hasCam || _frustum.intersectsSphere(_sphere.set(_p, 15))
      const showSh = !hasCam || dist < 190
      if (showMain) anyMain = true
      if (showSh) {
        anySh = true
        if (dist < minShDist) minShDist = dist
      }
      const base = n * this.slotsPerEagle
      for (let i = 0; i < this.slotsPerEagle; i++) {
        main.setVisibleAt(base + i, showMain)
        shadow.setVisibleAt(base + i, showSh)
      }
      if (!showMain && !showSh) continue
      _root.compose(_p, _q.slerpQuaternions(e.quat0, e.quat, sim.alpha), _s.setScalar(1))
      this.put('body', n, _root, showMain, showSh)
      const joint = (at: THREE.Vector3, x: number, y: number, z: number) =>
        _j.makeRotationFromEuler(_e.set(x, y, z, 'YXZ')).setPosition(at)
      this.head[n] = (this.head[n] ?? 0) + (e.bank - (this.head[n] ?? 0)) * easing
      this.put(
        'head',
        n,
        _m.multiplyMatrices(_root, joint(NECK, e.nose * 0.3, -this.head[n] * 0.45, 0)),
        showMain,
        showSh,
      )
      this.put(
        'tail',
        n,
        _m.multiplyMatrices(_root, joint(TAIL, -e.nose * 0.22 + Math.sin(e.phase) * 0.04 * e.beat, 0, e.bank * 0.5)),
        showMain,
        showSh,
      )
      // The outer half lags behind the inner, so the beat runs out along the wing. In a dive both fold back.
      const dive = Math.max(0, e.nose),
        wave = Math.sin(e.phase),
        late = Math.sin(e.phase - 1),
        up = 0.1 + wave * (0.05 + e.beat * 0.42) * (1 - dive),
        fold = dive * 0.55,
        tip = late * (0.05 + e.beat * 0.46) - 0.02 - e.beat * 0.08
      for (const side of [0, 1]) {
        const s = side ? -1 : 1,
          lift = up - s * e.bank * 0.1
        _m.multiplyMatrices(_root, joint(_p.copy(SHOULDER).setX(SHOULDER.x * s), 0, -fold * 0.55 * s, lift * s))
        this.put('arm', n * 2 + side, _m, showMain, showSh)
        _m.multiply(joint(_p.set(ELBOW * s, 0, 0), 0, -fold * 1.25 * s, tip * s))
        this.put('hand', n * 2 + side, _m, showMain, showSh)
      }
    }
    main.visible = anyMain
    shadow.visible = anySh
    if (anySh) shadow.layers.set(minShDist < 50 ? 1 : minShDist < 90 ? 2 : 3)
  }
}
