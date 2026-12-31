import * as THREE from 'three'
import type { Battle, Zone } from '../core/battle.ts'
import { groundAt } from '../core/battle/space.ts'
import type { Assets } from './assets.ts'
import type { Effects } from './effects.ts'
import { done } from './foes/copies.ts'

/** Arrows in one volley, how many volleys may be seen at once, and how long an arrow falls and then stands in the ground. */
const MANY = 120,
  MOST = MANY * 3,
  FALL = 0.42,
  STAND = 1.5,
  HIGH = 17,
  /** Those that go up from the bow first. */
  UP = 22,
  FIRST = 0.42,
  LAST = 1.95
interface Falling {
  to: THREE.Vector3
  way: THREE.Vector3
  at: number
  down: boolean
}
interface Rain {
  born: number
  from: THREE.Vector3
  to: THREE.Vector3
  falling: Falling[]
}
const _m = new THREE.Matrix4(),
  _p = new THREE.Vector3(),
  _q = new THREE.Quaternion(),
  _s = new THREE.Vector3(),
  _v = new THREE.Vector3(),
  _z = new THREE.Vector3(0, 0, -1),
  _none = new THREE.Matrix4().makeScale(0, 0, 0)
const DUST = new THREE.Color(0xd9c79a),
  LIGHT = new THREE.Color(0xc9ff9a)

/** A ranger's volley as it is seen: a sheaf goes up from the bow, comes down as rain, and stands in the ground for a while. */
export class VolleyRenderer {
  private readonly arrows: THREE.InstancedMesh[]
  private readonly streaks: THREE.InstancedMesh
  readonly meshes: THREE.InstancedMesh[]
  private readonly rains = new Map<number, Rain>()
  private readonly battle: Battle
  constructor(battle: Battle, assets: Assets, scene: THREE.Scene, wood: THREE.Material) {
    this.battle = battle
    this.arrows = (assets.scenery.get('foe-arrow@0') ?? []).map(p => {
      const o = new THREE.InstancedMesh(p.geometry, wood, MOST)
      o.castShadow = true
      return o
    })
    this.streaks = new THREE.InstancedMesh(
      new THREE.ConeGeometry(0.06, 1, 5).rotateX(Math.PI / 2).translate(0, 0, 0.5),
      new THREE.MeshBasicMaterial({
        name: 'streak',
        color: LIGHT,
        transparent: true,
        opacity: 0.8,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
      }),
      MOST,
    )
    this.meshes = [...this.arrows, this.streaks]
    for (const o of this.meshes) {
      o.frustumCulled = false
      o.instanceMatrix.setUsage(THREE.DynamicDrawUsage)
      o.count = 0
      scene.add(o)
    }
  }
  /** Plans where each arrow of a new volley comes down. */
  private plan(z: Zone) {
    const from = z.by.pos.clone()
    from.y += 1.5
    const over = _v.set(z.at.x - from.x, 0, z.at.z - from.z)
    if (over.length() > 1) over.normalize()
    const falling = Array.from({ length: MANY }, (_, i) => {
      // Evenly over the whole round, in no order anybody can see.
      const a = i * 2.39996,
        r = Math.sqrt((((i * 23) % MANY) + 0.5) / MANY) * z.r * 0.97,
        to = new THREE.Vector3(z.at.x + Math.cos(a) * r, z.at.y, z.at.z + Math.sin(a) * r),
        way = new THREE.Vector3(over.x * 0.32, -1, over.z * 0.32)
      way.x += (Math.random() - 0.5) * 0.14
      way.z += (Math.random() - 0.5) * 0.14
      return { to, way: way.normalize(), at: FIRST + ((LAST - FIRST) * (i + Math.random())) / MANY, down: false }
    })
    this.rains.set(z.id, { born: z.born, from, to: z.at.clone(), falling })
  }
  update(dt: number, effects: Effects) {
    const { battle: b } = this,
      t = b.time
    for (const z of b.zones) if (z.kind === 'volley' && !this.rains.has(z.id)) this.plan(z)
    let n = 0,
      k = 0
    const put = (at: THREE.Vector3, way: THREE.Vector3, size: number, streak: number) => {
      if (n >= MOST) return
      _q.setFromUnitVectors(_z, way)
      _m.compose(at, _q, _s.setScalar(size))
      for (const o of this.arrows) o.setMatrixAt(n, _m)
      n++
      if (streak) this.streaks.setMatrixAt(k++, _m.compose(at, _q, _s.set(1, 1, streak)))
    }
    for (const [id, r] of this.rains) {
      const age = t - r.born
      if (age > LAST + FALL + STAND || age < 0) {
        this.rains.delete(id)
        continue
      }
      this.rising(r, age, put)
      for (const f of r.falling) {
        const p = (age - f.at) / FALL
        if (p < 0) continue
        if (p < 1) {
          put(_p.copy(f.to).addScaledVector(f.way, -HIGH * (1 - p)), f.way, 2.1, 5)
          continue
        }
        if (!f.down) {
          f.down = true
          f.to.y = groundAt(b, _p.set(f.to.x, f.to.y + 2, f.to.z)) ?? f.to.y
          if (dt)
            for (let i = 0; i < 3; i++)
              effects.mote(
                f.to,
                _v.set((Math.random() - 0.5) * 2.4, 1 + Math.random() * 1.6, (Math.random() - 0.5) * 2.4),
                DUST,
                0.2,
                0.35,
              )
        }
        // Quivers where it struck, and shrinks away at the end.
        const since = age - f.at - FALL,
          left = STAND - since
        if (left <= 0) continue
        const shake = Math.sin(since * 55) * 0.12 * Math.exp(-since * 9)
        _v.copy(f.way)
        _v.x += shake
        put(_p.copy(f.to).addScaledVector(f.way, -0.42), _v.normalize(), 1.9 * Math.min(1, left * 4), 0)
      }
    }
    for (const o of this.arrows) done(o, n)
    done(this.streaks, k)
  }
  /** The sheaf that goes up. */
  private rising(r: Rain, age: number, put: (at: THREE.Vector3, way: THREE.Vector3, size: number, s: number) => void) {
    if (age > 0.75) return
    for (let i = 0; i < UP; i++) {
      const p = age - 0.16 - (i % 6) * 0.045
      if (p < 0 || p > 0.42) continue
      _v.set(r.to.x - r.from.x, 0, r.to.z - r.from.z)
      const far = Math.max(1, _v.length())
      _v.multiplyScalar(Math.min(0.6, far / 40) / far)
      _v.y = 1
      _v.x += Math.sin(i * 2.4) * 0.13
      _v.z += Math.cos(i * 2.4) * 0.13
      _v.normalize()
      put(_p.copy(r.from).addScaledVector(_v, 0.5 + p * 46), _v, 1.9 * Math.min(1, (0.42 - p) * 8), 4)
    }
  }
  warm(on: boolean) {
    for (const o of this.meshes) {
      o.setMatrixAt(0, _none)
      o.count = on ? 1 : 0
      o.visible = on
      o.instanceMatrix.needsUpdate = true
    }
  }
}
