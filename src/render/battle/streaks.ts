import * as THREE from 'three'
import type { Battle, Fighter } from '../../core/battle.ts'
import { PLUNGE } from '../../core/heroes.ts'
import type { Figure } from '../figure.ts'
import { ICE, RED } from './colors.ts'

/** The color of each hero's. */
const TRAILS: Record<string, THREE.Color> = {
  rogue: new THREE.Color(0xd8ffe0),
  berserker: new THREE.Color(0xffd29a),
  ranger: new THREE.Color(0xe6f3ff),
  wizard: ICE,
  raider: new THREE.Color(0xfff2cf),
}

/** The streaks that blades leave in the air. */
export class Streaks {
  private readonly battle: Battle
  private readonly arcs: {
    mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>
    born: number
    lasts: number
  }[] = []

  constructor(battle: Battle, scene: THREE.Scene) {
    this.battle = battle
    // The track of a blade: a slice of a ring, fading toward where it began.
    for (let i = 0; i < 8; i++) {
      const g = new THREE.RingGeometry(0.45, 1, 28, 1, -0.2, Math.PI + 0.4).rotateX(-Math.PI / 2),
        m = new THREE.ShaderMaterial({
          name: 'slash',
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
          blending: THREE.AdditiveBlending,
          uniforms: { uC: { value: new THREE.Color() }, uK: { value: 1 }, uS: { value: 1 } },
          vertexShader:
            'varying vec3 vP; void main() { vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
          fragmentShader:
            'uniform vec3 uC; uniform float uK, uS; varying vec3 vP; void main() { float r = length(vP.xz), a = atan(-vP.z, vP.x * uS) / 3.1416, on = smoothstep(uK - 0.75, uK, a) * step(a, uK); float e = smoothstep(0.45, 0.95, r) * smoothstep(1.0, 0.96, r); gl_FragColor = vec4(uC, on * e * 0.75 * smoothstep(1.7, 1.0, uK)); }',
        })
      const mesh = new THREE.Mesh(g, m)
      mesh.visible = false
      mesh.renderOrder = 6
      mesh.frustumCulled = false
      scene.add(mesh)
      this.arcs.push({ mesh, born: -9, lasts: 0.17 })
    }
  }
  /** Begins the one of the blow that somebody strikes now. */
  slash(f: Fighter) {
    const d = f.deed
    if (!d?.blow) return
    const a = this.arcs.reduce((p, q) => (q.born < p.born ? q : p)),
      u = a.mesh.material.uniforms,
      heavy = !!d.blow.heavy,
      s = d.n! % 2 ? -1 : 1
    const lasts = Math.max(0.17, d.blow.wind * 0.6),
      quick = this.battle.on(f, 'rage') ? 1.6 : 1
    a.lasts = lasts
    a.born = this.battle.time + Math.max(0, Math.min(d.blow.wind * 0.8, d.blow.wind - lasts * 0.5) - d.t) / quick
    u.uC.value.copy(this.battle.on(f, 'rage') ? RED : TRAILS[f.hero!.id])
    u.uS.value = s
    a.mesh.userData.who = f
    a.mesh.userData.tilt = heavy || (f.hero!.id === 'raider' && d.n! >= 2) ? 1.35 : s * 0.28
    a.mesh.scale.setScalar(d.blow.reach * (d.n === PLUNGE ? 1.12 : 0.92))
  }
  update(figureOf: (f: Fighter) => Figure) {
    const t = this.battle.time
    for (const { mesh, born, lasts } of this.arcs) {
      const p = (t - born) / lasts
      mesh.visible = p > 0 && p < 1.7
      if (!mesh.visible) continue
      const f = mesh.userData.who as Fighter
      mesh.position.copy(figureOf(f).root.position).y += 1.02
      mesh.rotation.set(0, f.yaw, mesh.userData.tilt, 'YXZ')
      mesh.material.uniforms.uK.value = p
    }
  }
  warm(on: boolean) {
    for (const a of this.arcs) {
      a.mesh.visible = on
      if (on) a.mesh.position.set(0, -500, 0)
    }
  }
}
