import * as THREE from 'three'
import type { Battle } from '../../core/battle.ts'
import type { Assets } from '../assets.ts'
import type { Effects } from '../effects.ts'
import { GOLD, GREEN, ICE } from './colors.ts'

const SHOTS = 90,
  LANCES = 24,
  _m = new THREE.Matrix4(),
  _q = new THREE.Quaternion(),
  _s = new THREE.Vector3(1, 1, 1),
  _z = new THREE.Vector3(0, 0, -1),
  _v = new THREE.Vector3()

/** Whatever flies by itself: arrows, bolts and the lances of ballistas. */
export class Missiles {
  private readonly battle: Battle
  private readonly lances: THREE.InstancedMesh[]
  private readonly arrows: THREE.InstancedMesh[]
  private readonly bolts: THREE.InstancedMesh
  private readonly halos: THREE.InstancedMesh

  constructor(battle: Battle, assets: Assets, scene: THREE.Scene, wood: THREE.Material) {
    this.battle = battle
    const projectiles = (name: string, count: number) =>
      (assets.scenery.get(name + '@0') ?? []).map(p => {
        const o = new THREE.InstancedMesh(p.geometry, wood, count)
        o.castShadow = true
        o.frustumCulled = false
        o.count = 0
        scene.add(o)
        return o
      })
    this.lances = projectiles('castle-bolt', LANCES)
    this.arrows = projectiles('foe-arrow', SHOTS)
    const ball = new THREE.SphereGeometry(1, 14, 9),
      glow = (c: number, gain: number, o = 1) =>
        new THREE.InstancedMesh(
          ball,
          new THREE.MeshBasicMaterial({
            name: 'bolt',
            color: new THREE.Color(c).multiplyScalar(gain),
            transparent: o < 1,
            opacity: o,
            depthWrite: o === 1,
            blending: o < 1 ? THREE.AdditiveBlending : THREE.NormalBlending,
            fog: false,
          }),
          SHOTS,
        )
    this.bolts = glow(0xc8f6ff, 2.2)
    this.halos = glow(0x2fb8ff, 1, 0.4)
    for (const o of [this.bolts, this.halos]) {
      o.frustumCulled = false
      o.count = 0
      scene.add(o)
    }
  }
  update(dt: number, effects: Effects) {
    const { battle: b } = this,
      t = b.time
    let n = 0,
      k = 0,
      big = 0
    for (const s of b.shots) {
      if (s.kind === 'lance') {
        if (big < LANCES) {
          _m.compose(s.pos, _q.setFromUnitVectors(_z, _v.copy(s.vel).normalize()), _s.setScalar(1.25))
          for (const o of this.lances) o.setMatrixAt(big, _m)
          big++
        }
        if (dt) effects.mote(s.pos, _v.set(0, 0, 0), GOLD, 0.3, 0.2)
        continue
      }
      if (s.kind === 'bolt' || s.kind === 'hex') {
        if (k < SHOTS) {
          this.bolts.setMatrixAt(k, _m.compose(s.pos, _q.identity(), _s.setScalar(0.13)))
          this.halos.setMatrixAt(k++, _m.compose(s.pos, _q, _s.setScalar(0.3 + Math.sin(t * 30 + s.id) * 0.04)))
        }
        if (dt)
          effects.mote(s.pos, _v.set(0, 0.2, 0), s.kind === 'hex' ? GREEN : ICE, s.kind === 'hex' ? 0.4 : 0.22, 0.28)
      } else if (n < SHOTS) {
        _m.compose(
          s.pos,
          _q.setFromUnitVectors(_z, _v.copy(s.vel).normalize()),
          _s.setScalar(s.kind === 'dart' ? 1.15 : 1.35),
        )
        for (const o of this.arrows) o.setMatrixAt(n, _m)
        n++
        if (dt && s.kind === 'arrow') effects.mote(s.pos, _v.set(0, 0, 0), s.through ? GREEN : GOLD, 0.1, 0.13)
      }
    }
    _s.setScalar(1)
    for (const o of this.lances) {
      o.count = big
      o.visible = big > 0
      o.instanceMatrix.needsUpdate = true
    }
    for (const o of this.arrows) {
      o.count = n
      o.visible = n > 0
      o.instanceMatrix.needsUpdate = true
    }
    for (const o of [this.bolts, this.halos]) {
      o.count = k
      o.visible = k > 0
      o.instanceMatrix.needsUpdate = true
    }
  }
  /** For drawing one of each while loading. */
  get meshes() {
    return [...this.lances, ...this.arrows, this.bolts, this.halos]
  }
}
