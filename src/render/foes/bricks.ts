import * as THREE from 'three'
import type { Fighter } from '../../core/battle.ts'
import { done } from './copies.ts'
import { RIGS } from './rigs.ts'

/** How many bricks there can be at once. */
export const BITS = 420
const _m = new THREE.Matrix4(),
  _q = new THREE.Quaternion(),
  _s = new THREE.Vector3(1, 1, 1),
  _c = new THREE.Color()
interface Bit {
  p: THREE.Vector3
  v: THREE.Vector3
  e: THREE.Euler
  w: THREE.Vector3
  life: number
  size: number
  floor: number
  color: number
}
/** The loose bricks a foe falls apart into. */
export class Bricks {
  readonly meshes: THREE.InstancedMesh[]
  private readonly bits: Bit[] = []
  constructor(meshes: THREE.InstancedMesh[]) {
    this.meshes = meshes
  }
  /** Falls apart into bricks, thrown the way it was hit. */
  burst(f: Fighter) {
    const rig = RIGS[f.foe!.id],
      n = { giant: 170, troll: 70, ogre: 45, brute: 24, runt: 6 }[f.foe!.id as string] ?? 12
    for (let i = 0; i < n; i++) {
      if (this.bits.length >= BITS) this.bits.shift()
      this.bits.push({
        p: new THREE.Vector3(
          f.pos.x + (Math.random() - 0.5) * f.radius * 1.7,
          f.pos.y + 0.15 + Math.random() * f.tall * 0.85,
          f.pos.z + (Math.random() - 0.5) * f.radius * 1.7,
        ),
        v: new THREE.Vector3(
          f.vel.x * 0.7 + (Math.random() - 0.5) * 5,
          1.5 + Math.random() * 4.5,
          f.vel.z * 0.7 + (Math.random() - 0.5) * 5,
        ),
        e: new THREE.Euler(Math.random() * 6, Math.random() * 6, Math.random() * 6),
        w: new THREE.Vector3((Math.random() - 0.5) * 16, (Math.random() - 0.5) * 16, (Math.random() - 0.5) * 16),
        life: 1.6 + Math.random() * 1.1,
        size: (rig.size * (0.75 + Math.random() * 0.6)) / 0.35,
        floor: f.pos.y + 0.05,
        color: rig.bits[i % rig.bits.length],
      })
    }
  }
  update(dt: number) {
    for (let i = this.bits.length - 1; i >= 0; i--) {
      const t = this.bits[i]
      if ((t.life -= dt) < 0) {
        this.bits.splice(i, 1)
        continue
      }
      t.v.y -= 17 * dt
      t.p.addScaledVector(t.v, dt)
      t.e.x += t.w.x * dt
      t.e.y += t.w.y * dt
      t.e.z += t.w.z * dt
      if (t.p.y < t.floor) {
        t.p.y = t.floor
        t.v.y = Math.abs(t.v.y) > 1.5 ? -t.v.y * 0.35 : 0
        t.v.x *= 0.6
        t.v.z *= 0.6
        t.w.multiplyScalar(0.5)
        if (!t.v.y) t.e.x = t.e.z = 0
      }
    }
    this.bits.forEach((t, i) => {
      _m.compose(t.p, _q.setFromEuler(t.e), _s.setScalar(t.size * Math.min(1, t.life * 3)))
      for (const o of this.meshes) {
        o.setMatrixAt(i, _m)
        o.setColorAt(i, _c.setHex(t.color))
      }
    })
    _s.setScalar(1)
    for (const o of this.meshes) done(o, this.bits.length)
  }
}
