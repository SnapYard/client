import * as THREE from 'three'
import { BOULDER, RELOAD, type Siege } from '../core/siege.ts'
import type { Match, Place } from '../core/match.ts'
import { GRAVITY } from '../core/units.ts'
import type { Assets } from './assets.ts'
import { plastic } from './shaders.ts'

/** The arm's axle, and how far along the arm its cup is. They must match blender/siege.py. */
const PIVOT = 1.12,
  CUP = 1.78,
  DOTS = 16,
  REST = 0.32,
  THROWN = -1.75
const _m = new THREE.Matrix4(),
  _r = new THREE.Matrix4(),
  _p = new THREE.Vector3(),
  _q = new THREE.Quaternion(),
  _s = new THREE.Vector3(),
  _e = new THREE.Euler(0, 0, 0, 'YXZ')

/** Draws everybody's catapult, and the dots that show where yours is aimed. */
export class SiegeRenderer {
  readonly materials: THREE.Material[]
  private readonly bases: THREE.Mesh[][]
  private readonly arms: THREE.Mesh[][]
  private readonly stones: THREE.InstancedMesh[]
  private readonly dots: THREE.InstancedMesh
  private readonly match: Match
  private readonly siege: Siege
  constructor(match: Match, assets: Assets, scene: THREE.Scene) {
    this.match = match
    this.siege = match.rules as Siege
    const wood = plastic({
        name: 'catapult',
        detail: assets.plastic,
        bakedColor: true,
        roughness: 0.42,
        specular: 0.6,
      }),
      rock = plastic({ name: 'loaded', detail: assets.plastic, roughness: 0.6 })
    this.materials = [wood, rock]
    const set = (name: string) =>
      match.places.map(() =>
        (assets.scenery.get(name) ?? []).map(p => {
          const m = new THREE.Mesh(p.geometry, wood)
          m.castShadow = m.receiveShadow = true
          m.matrixAutoUpdate = false
          m.frustumCulled = false
          scene.add(m)
          return m
        }),
      )
    this.bases = set('siege-base@0')
    this.arms = set('siege-arm@0')
    this.stones = (assets.parts.get(`${BOULDER}#0@0`) ?? []).map(p => {
      const o = new THREE.InstancedMesh(p.geometry, rock, match.places.length),
        c = new THREE.Color(0x565b60)
      for (let i = 0; i < o.count; i++) o.setColorAt(i, c)
      o.castShadow = o.receiveShadow = true
      o.frustumCulled = false
      scene.add(o)
      return o
    })
    this.dots = new THREE.InstancedMesh(
      new THREE.SphereGeometry(0.1, 10, 7),
      new THREE.MeshBasicMaterial({ name: 'aim', color: 0xffffff, transparent: true, opacity: 0.85, fog: false }),
      DOTS,
    )
    this.dots.frustumCulled = false
    scene.add(this.dots)
  }
  /** `aim` is where to show the flight from, if anywhere. */
  update(time: number, aim: { place: Place; yaw: number; pitch: number; power: number } | null) {
    const { siege, match } = this
    for (const p of match.places) {
      const g = siege.guns[p.n],
        since = time - g.fired,
        up = since < 0.16 ? since / 0.16 : Math.max(0, 1 - Math.max(0, since - 0.6) / (RELOAD - 2)),
        swing = REST + (THROWN - REST) * up
      _r.compose(siege.stand(p, _p), _q.setFromEuler(_e.set(0, g.yaw, 0)), _s.setScalar(1))
      for (const m of this.bases[p.n]) m.matrix.copy(_r)
      _r.multiply(_m.makeRotationX(swing).setPosition(0, PIVOT, 0))
      for (const m of this.arms[p.n]) m.matrix.copy(_r)
      // The next stone drops into the cup once the arm is down again.
      const full = p.out === null && since > RELOAD - 1.4
      _r.multiply(_m.makeTranslation(0, 0.38, CUP))
      if (!full) _r.scale(_s.setScalar(0))
      for (const o of this.stones) {
        o.setMatrixAt(p.n, _r)
        o.instanceMatrix.needsUpdate = true
      }
    }
    this.dots.visible = !!aim
    if (!aim) return
    const v = siege.speed(aim.power),
      from = siege.mouth(aim.place, aim.yaw),
      flat = v * Math.cos(aim.pitch),
      rise = v * Math.sin(aim.pitch)
    for (let i = 0; i < DOTS; i++) {
      const t = (i + 1) * 0.072
      this.dots.setMatrixAt(
        i,
        _m
          .makeTranslation(
            from.x - Math.sin(aim.yaw) * flat * t,
            from.y + rise * t - (GRAVITY * t * t) / 2,
            from.z - Math.cos(aim.yaw) * flat * t,
          )
          .scale(_s.setScalar(1.25 - (i / DOTS) * 0.8)),
      )
    }
    this.dots.instanceMatrix.needsUpdate = true
  }
}
