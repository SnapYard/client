import * as THREE from 'three'
import type { Battle, Fighter } from '../core/battle.ts'
import { COLORS } from '../core/heroes.ts'
import type { Assets } from './assets.ts'
import type { Effects } from './effects.ts'

const W = 1.55,
  H = 0.98,
  _p = new THREE.Vector3(),
  _v = new THREE.Vector3(),
  GOLD = new THREE.Color(0xffd45a)
/** A cream cloth with a gold star and hem. */
function cloth() {
  const c = document.createElement('canvas')
  c.width = 384
  c.height = 240
  const g = c.getContext('2d')!
  g.fillStyle = '#fff8e6'
  g.fillRect(0, 0, 384, 240)
  g.strokeStyle = '#e9a90c'
  g.lineWidth = 22
  g.strokeRect(11, 11, 362, 218)
  g.fillStyle = '#e9a90c'
  g.beginPath()
  for (let i = 0; i < 10; i++) {
    const a = (i * Math.PI) / 5,
      r = i % 2 ? 30 : 74
    g.lineTo(192 + Math.sin(a) * r, 124 - Math.cos(a) * r)
  }
  g.fill()
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.anisotropy = 8
  return t
}
/** A shaft of light that can be seen from anywhere. */
const shaft = (color: THREE.ColorRepresentation) => {
  const m = new THREE.Mesh(
    new THREE.CylinderGeometry(1, 1, 1, 28, 1, true).translate(0, 0.5, 0),
    new THREE.ShaderMaterial({
      name: 'shaft',
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: { uC: { value: new THREE.Color(color) }, uA: { value: 1 } },
      vertexShader:
        'varying float vY; varying vec3 vN, vV; void main() { vY = position.y; vec4 v = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-v.xyz); gl_Position = projectionMatrix * v; }',
      fragmentShader:
        'uniform vec3 uC; uniform float uA; varying float vY; varying vec3 vN, vV; void main() { float f = pow(abs(dot(normalize(vN), normalize(vV))), 1.5); gl_FragColor = vec4(uC, pow(1.0 - vY, 1.8) * f * 0.55 * uA); }',
    }),
  )
  m.frustumCulled = false
  m.renderOrder = 5
  return m
}

/** Draws capture the flag: the flag wherever it is, and the light that shows where to go. */
export class ContestRenderer {
  readonly materials: THREE.Material[]
  private readonly flag = new THREE.Group()
  private readonly stand = new THREE.Group()
  private readonly sheet: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>
  private readonly light = shaft(0xffc94a)
  private readonly goal: THREE.Mesh<THREE.CylinderGeometry, THREE.ShaderMaterial>
  private readonly battle: Battle
  constructor(battle: Battle, assets: Assets, scene: THREE.Scene, skin: THREE.Material) {
    this.battle = battle
    const c = battle.contest!,
      m = new THREE.MeshStandardMaterial({ name: 'flag', map: cloth(), side: THREE.DoubleSide, roughness: 0.7 })
    this.materials = [m]
    for (const [name, to] of [
      ['pole', this.flag],
      ['stand', this.stand],
    ] as const)
      for (const p of assets.scenery.get(`arena-${name}@0`) ?? []) {
        const o = new THREE.Mesh(p.geometry, skin)
        o.castShadow = o.receiveShadow = true
        to.add(o)
      }
    this.sheet = new THREE.Mesh(new THREE.PlaneGeometry(W, H, 14, 4).translate(W / 2 + 0.05, 2.18, 0), m)
    this.sheet.castShadow = true
    this.sheet.frustumCulled = false
    this.flag.add(this.sheet)
    this.stand.position.copy(c.middle)
    this.stand.scale.set(1, 0.35, 1)
    this.goal = shaft(COLORS[0].hex)
    this.goal.scale.set(1.9, 30, 1.9)
    this.light.scale.set(0.55, 34, 0.55)
    scene.add(this.flag, this.stand, this.light, this.goal)
  }
  update(dt: number, effects: Effects, rootOf: (f: Fighter) => THREE.Object3D) {
    const { battle: b, flag } = this,
      c = b.contest!,
      t = b.time,
      me = b.of(b.me),
      on = c.next <= 0
    flag.visible = on
    this.light.visible = on && c.by !== me && b.phase !== 'lobby'
    this.goal.visible = c.by === me && !!me
    if (this.goal.visible) {
      this.goal.position.copy(c.homes[me!.side])
      this.goal.material.uniforms.uA.value = 1.1 + Math.sin(t * 5) * 0.35
    }
    if (!on) return
    if (c.by) {
      const r = rootOf(c.by),
        y = r.rotation.y
      flag.position.set(r.position.x + Math.sin(y) * 0.36, r.position.y + 0.32, r.position.z + Math.cos(y) * 0.36)
      flag.rotation.set(0, y - Math.PI / 2, 0.16, 'YXZ')
    } else {
      flag.position.copy(c.pos)
      flag.position.y += c.lost ? -0.1 : 0.12
      flag.rotation.set(c.lost ? 0.35 : 0, t * 0.25, 0, 'YXZ')
    }
    this.light.position.copy(flag.position)
    this.light.material.uniforms.uA.value = 0.9 + Math.sin(t * 2.5) * 0.12
    // The cloth: still at the pole, wilder toward the end, and streaming when it is carried.
    const a = this.sheet.geometry.attributes.position,
      u = this.sheet.geometry.attributes.uv,
      fast = c.by ? 11 : 4.5,
      wide = c.by ? 0.2 : 0.13
    for (let i = 0; i < a.count; i++) {
      const k = u.getX(i),
        v = u.getY(i)
      a.setZ(i, Math.sin(k * 7 - t * fast + v * 0.8) * wide * k)
      a.setY(i, 2.18 + (v - 0.5) * H - k * k * (c.by ? 0.06 : 0.16))
    }
    a.needsUpdate = true
    this.sheet.geometry.computeVertexNormals()
    if (dt && Math.random() < (c.by ? 0.5 : 0.25))
      effects.mote(
        _p
          .copy(flag.position)
          .add(_v.set((Math.random() - 0.5) * 1.4, 0.4 + Math.random() * 2.2, (Math.random() - 0.5) * 1.4)),
        _v.set(0, 0.9, 0),
        GOLD,
        0.12,
        0.9,
      )
  }
  warm(on: boolean) {
    for (const o of [this.flag, this.light, this.goal]) o.visible = on
  }
}
