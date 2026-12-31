import * as THREE from 'three'
import type { Battle, Fighter, Zone } from '../../core/battle.ts'
import type { Figure } from '../figure.ts'

type Bubble = THREE.Mesh<THREE.SphereGeometry, THREE.ShaderMaterial>

/** The dome that covers a piece of ground, and a shield for each hero, that goes about with them. */
export class Shields {
  private readonly battle: Battle
  private readonly dome: Bubble
  private readonly worn: Bubble[]

  constructor(battle: Battle, scene: THREE.Scene) {
    this.battle = battle
    this.dome = new THREE.Mesh(
      new THREE.SphereGeometry(1, 40, 20, 0, 6.2832, 0, Math.PI * 0.55),
      new THREE.ShaderMaterial({
        name: 'dome',
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: { uT: { value: 0 }, uA: { value: 1 } },
        vertexShader:
          'varying vec3 vN, vV, vP; void main() { vP = position; vec4 v = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-v.xyz); gl_Position = projectionMatrix * v; }',
        fragmentShader:
          'uniform float uT, uA; varying vec3 vN, vV, vP; void main() { float rim = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.2); vec2 g = vec2(atan(vP.x, vP.z) * 7.0, vP.y * 11.0); g.x += mod(floor(g.y), 2.0) * 0.5; vec2 e = abs(fract(g) - 0.5); float line = smoothstep(0.42, 0.5, max(e.x, e.y)); float band = 0.5 + 0.5 * sin(vP.y * 9.0 - uT * 3.0); gl_FragColor = vec4(vec3(0.25, 0.75, 1.0), (rim * 0.75 + line * 0.16 * band + 0.035) * uA); }',
      }),
    )
    this.dome.visible = false
    this.dome.renderOrder = 6
    scene.add(this.dome)
    this.worn = battle.heroes.map(() => {
      const o = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 24), this.dome.material.clone())
      o.visible = false
      o.renderOrder = 6
      scene.add(o)
      return o
    })
  }
  update(figureOf: (f: Fighter) => Figure) {
    const { battle: b } = this,
      t = b.time
    this.dome.visible = false
    this.worn.forEach((o, n) => {
      const w = b.heroes[n]
      o.visible = b.on(w, 'shield') && !w.down
      if (!o.visible) return
      const age = t - w.raised,
        left = w.until.shield - t,
        k = 1 - Math.exp(-age * 16),
        u = o.material.uniforms
      o.position.copy(figureOf(w).root.position).y += 1
      o.scale.set(1.15 * k, 1.45 * k, 1.15 * k)
      u.uT.value = t
      u.uA.value =
        (left < Math.min(0.8, w.hero!.shield!.time * 0.4) ? 0.55 + Math.sin(t * 22) * 0.3 : 0.9) +
        Math.max(0, 0.5 - age * 2) +
        (b.on(w, 'hurt') ? 0.8 : 0)
    })
  }
  /** Puts the dome over the ground that it covers. `fade` is 1, and goes to 0 as its time runs out. */
  cover(z: Zone, fade: number) {
    const t = this.battle.time,
      age = t - z.born,
      left = z.until - t
    this.dome.visible = true
    this.dome.position.copy(z.at)
    this.dome.scale.setScalar(z.r * (1 - Math.exp(-age * 9)))
    this.dome.material.uniforms.uT.value = t
    this.dome.material.uniforms.uA.value = fade * (left < 1.5 ? 0.6 + Math.sin(t * 20) * 0.3 : 1)
  }
  get meshes() {
    return [this.dome, ...this.worn]
  }
}
