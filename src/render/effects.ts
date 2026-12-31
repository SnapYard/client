import * as THREE from 'three'
import { type Roof } from '../core/calm.ts'
import { waterHeight } from '../core/water.ts'
import { Ripples } from './ripples.ts'

interface P {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  life: number
  max: number
  size: number
  grow: number
  r: number
  g: number
  b: number
  a: number
  fall: number
  /** The speed of what it came from, which nothing slows. */
  along?: { x: number; y: number; z: number }
}
const MAX = 1500
/** How many of something to throw out this frame, for `n` in a sixtieth of a second, whatever the frame rate. */
export const some = (n: number, dt: number) => Math.floor(n * 60 * Math.min(dt, 0.05) + Math.random())

/** Dust, spray and sparks in one draw call. */
export class Effects {
  private readonly list: P[] = []
  private readonly geometry = new THREE.BufferGeometry()
  private readonly pos = new THREE.BufferAttribute(new Float32Array(MAX * 3), 3)
  private readonly color = new THREE.BufferAttribute(new Float32Array(MAX * 4), 4)
  private readonly size = new THREE.BufferAttribute(new Float32Array(MAX), 1)
  private readonly uniforms = { uScale: { value: 1 } }
  private readonly points: THREE.Points
  private head = 0
  /** Made at the start, unseen, so that its shader is ready before the first swim. */
  private readonly rings: Ripples
  /** The terrain's: the water lies still under them. */
  private readonly roofs: readonly Roof[]
  constructor(scene: THREE.Scene, roofs: readonly Roof[]) {
    this.roofs = roofs
    this.rings = new Ripples(scene)
    this.pos.setUsage(THREE.DynamicDrawUsage)
    this.color.setUsage(THREE.DynamicDrawUsage)
    this.size.setUsage(THREE.DynamicDrawUsage)
    this.geometry.setAttribute('position', this.pos)
    this.geometry.setAttribute('tint', this.color)
    this.geometry.setAttribute('size', this.size)
    this.points = new THREE.Points(
      this.geometry,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: this.uniforms,
        vertexShader:
          'attribute vec4 tint; attribute float size; uniform float uScale; varying vec4 vTint; void main() { vTint = tint; vec4 v = modelViewMatrix * vec4(position, 1.0); gl_PointSize = min(size * uScale / -v.z, 420.0); gl_Position = projectionMatrix * v; }',
        fragmentShader:
          'varying vec4 vTint; void main() { vec2 p = gl_PointCoord * 2.0 - 1.0; float r = dot(p, p); if (r > 1.0) discard; float light = 0.82 - p.y * 0.2; gl_FragColor = vec4(vTint.rgb * light, vTint.a * pow(1.0 - r, 1.4)); }',
      }),
    )
    this.points.frustumCulled = false
    this.points.renderOrder = 5
    this.points.visible = false
    scene.add(this.points)
  }
  private add(p: P) {
    if (this.list.length >= MAX) {
      this.list[this.head] = p
      this.head = (this.head + 1) % MAX
    } else this.list.push(p)
  }
  puff(at: THREE.Vector3, n: number, spread: number, color: THREE.Color, size = 0.35, up = 0.8) {
    for (let i = 0, most = Math.min(n, MAX); i < most; i++) {
      const a = Math.random() * 6.283,
        s = spread * (0.4 + Math.random() * 0.6)
      this.add({
        x: at.x + Math.cos(a) * 0.15,
        y: at.y + 0.05,
        z: at.z + Math.sin(a) * 0.15,
        vx: Math.cos(a) * s,
        vy: up * Math.random(),
        vz: Math.sin(a) * s,
        life: 0,
        max: 0.5 + Math.random() * 0.7,
        size: size * (0.6 + Math.random() * 0.8),
        grow: size * 2,
        r: color.r,
        g: color.g,
        b: color.b,
        a: 0.24,
        fall: 0,
      })
    }
  }
  /** A burst of loose sand from a patch `wide` meters across. */
  sand(at: THREE.Vector3, wide: number, n: number, up: number, c: THREE.Color) {
    for (let i = 0, most = Math.min(n, MAX); i < most; i++) {
      const a = Math.random() * 6.283,
        r = wide * Math.sqrt(Math.random()),
        l = 0.75 + Math.random() * 0.35,
        out = up * 0.35
      this.add({
        x: at.x + Math.cos(a) * r,
        y: at.y,
        z: at.z + Math.sin(a) * r,
        vx: Math.cos(a) * out,
        vy: up * (0.35 + Math.random() * 0.65),
        vz: Math.sin(a) * out,
        life: 0,
        max: 1.2 + Math.random() * 1.5,
        size: 1.4 + Math.random() * 2.2,
        grow: 1.8,
        r: c.r * l,
        g: c.g * l,
        b: c.b * l,
        a: 0.72,
        fall: 9,
      })
    }
  }
  /** A jet of sunlit sand. Heavy grains give the cloud its shape, fine dust hangs longer. */
  plume(at: THREE.Vector3, vx: number, vz: number, up: number, width: number, count: number) {
    for (let i = 0; i < count; i++) {
      const heavy = i % 5 !== 0,
        size = width * (0.47 + Math.random() * 0.75),
        k = 0.45 + 0.7 * Math.random(),
        bright = 0.79 + 0.42 * Math.random()
      this.add({
        x: at.x + vx * 0.13 + (Math.random() - 0.5) * width,
        y: at.y + 0.18,
        z: at.z + vz * 0.13 + (Math.random() - 0.5) * width,
        vx: vx * k,
        vy: up * k,
        vz: vz * k,
        life: 0,
        max: (heavy ? 1.1 : 1.9) + 0.83 * Math.random(),
        size,
        grow: size * (heavy ? 0.6 : 1.35),
        r: 1.12 * bright,
        g: 0.69 * bright,
        b: 0.29 * bright,
        a: heavy ? 0.82 : 0.29,
        fall: heavy ? 12 : 0,
      })
    }
  }
  /** Bright flecks fly with the hide. Otherwise the worm outruns its own sparks in one frame. */
  strike(at: THREE.Vector3, velocity: THREE.Vector3) {
    const along = velocity.clone().multiplyScalar(0.95)
    for (let i = 0; i < 21; i++) {
      const a = i * 2.4,
        speed = 1.8 + Math.random() * 4,
        glint = i < 15
      this.add({
        x: at.x,
        y: at.y + 0.12,
        z: at.z,
        vx: speed * Math.sin(a),
        vz: speed * Math.cos(a),
        vy: 1.9 + 6.2 * Math.random(),
        life: 0,
        max: glint ? 0.16 + 0.14 * Math.random() : 0.35,
        size: glint ? 0.075 + Math.random() * 0.075 : 0.42,
        grow: glint ? -0.18 : 1.9,
        r: glint ? 2.4 : 1.25,
        g: glint ? 1.48 : 0.9,
        b: glint ? 0.5 : 0.46,
        a: glint ? 1 : 0.45,
        fall: 19,
        along,
      })
    }
  }
  splash(at: THREE.Vector3, t: number, kind: 'hand' | 'ripple' | 'plunge' | 'kick' | 'scull') {
    const { x, z } = at,
      big = kind === 'plunge'
    if (kind === 'kick') return this.froth(x, z, t)
    const { rings } = this
    rings.add(x, z, t, big ? 1.52 : kind === 'hand' ? 0.46 : kind === 'scull' ? 0.3 : 0.78)
    if (kind === 'ripple' || kind === 'scull') return
    if (big) rings.add(x, z, t, 0.96)
    const y = waterHeight(x, z, t, this.roofs)
    for (let i = 0; i < (big ? 43 : 10); ++i) {
      const a = i * 2.4,
        d = big ? 0.28 : 0.06
      const speed = (big ? 2.3 : 1.4) * (0.3 + 0.7 * Math.random())
      this.add({
        x: x + d * Math.sin(a),
        y: y + 0.03,
        z: z + d * Math.cos(a),
        vx: speed * Math.sin(a),
        vy: (big ? 4.5 : 2.1) * (0.3 + 0.7 * Math.random()),
        vz: speed * Math.cos(a),
        life: 0,
        max: big ? 0.71 : 0.39,
        size: (big ? 0.12 : 0.08) * (0.58 + Math.random()),
        grow: -0.1,
        r: 0.62,
        g: 1.04,
        b: 1.1,
        a: 0.94,
        fall: 12,
      })
    }
  }

  /** The little that a foot throws up behind a swimmer. */
  private froth(x: number, z: number, t: number) {
    const y = waterHeight(x, z, t, this.roofs)
    for (let i = 0; i < 9; ++i)
      this.add({
        x: x + 0.38 * (Math.random() - 0.5),
        y: y + 0.05,
        z: z + 0.38 * (Math.random() - 0.5),
        vx: 0.7 * (Math.random() - 0.5),
        vy: 0.7 + 1 * Math.random(),
        vz: 0.7 * (Math.random() - 0.5),
        life: 0,
        max: 0.34,
        size: 0.02 + 0.03 * Math.random(),
        grow: 0.1,
        r: 0.62,
        g: 1.04,
        b: 1.1,
        a: 0.42,
        fall: 9,
      })
  }

  /** One glowing speck. */
  mote(at: THREE.Vector3, v: THREE.Vector3, c: THREE.Color, size: number, life: number) {
    this.add({
      x: at.x,
      y: at.y,
      z: at.z,
      vx: v.x,
      vy: v.y,
      vz: v.z,
      life: 0,
      max: life * (0.7 + Math.random() * 0.6),
      size: size * (0.7 + Math.random() * 0.6),
      grow: -size * 0.6,
      r: c.r * 2,
      g: c.g * 2,
      b: c.b * 2,
      a: 0.85,
      fall: 0,
    })
  }
  sparks(at: THREE.Vector3, n: number, dir?: THREE.Vector3) {
    for (let i = 0, most = Math.min(n, MAX); i < most; i++)
      this.add({
        x: at.x,
        y: at.y,
        z: at.z,
        vx: (Math.random() - 0.5) * 5 + (dir?.x ?? 0),
        vy: Math.random() * 4 + (dir?.y ?? 0),
        vz: (Math.random() - 0.5) * 5 + (dir?.z ?? 0),
        life: 0,
        max: 0.25 + Math.random() * 0.35,
        size: 0.045,
        grow: 0,
        r: 5,
        g: 2.6,
        b: 0.7,
        a: 1,
        fall: 11,
      })
  }
  /** A tongue of fire: a small hot heart in a wider orange one. It goes along with whatever burns, so that speed does not tear it up. */
  flame(at: THREE.Vector3, dir: THREE.Vector3, scale = 1, along?: { x: number; y: number; z: number }) {
    for (let i = 0; i < 4; i++) {
      const hot = i % 2 === 0,
        on = Math.random() * 0.15,
        loose = hot ? 0.4 : 1
      this.add({
        x: at.x + dir.x * on,
        y: at.y + dir.y * on,
        z: at.z + dir.z * on,
        vx: dir.x * 9 + (Math.random() - 0.5) * loose,
        vy: dir.y * 9 + (Math.random() - 0.5) * loose,
        vz: dir.z * 9 + (Math.random() - 0.5) * loose,
        life: 0,
        max: (hot ? 0.1 + Math.random() * 0.1 : 0.16 + Math.random() * 0.16) * scale,
        size: (hot ? 0.27 : 0.42) * scale,
        grow: hot ? -0.7 : -1,
        r: hot ? 5.5 : 2.6,
        g: hot ? 3.2 + Math.random() : 0.62 + Math.random() * 0.35,
        b: hot ? 1.1 : 0.05,
        a: hot ? 0.85 : 0.5,
        fall: 0,
        along,
      })
    }
  }
  /** Temporarily draws one invisible off-camera point so the WebGL shader compiles during boot, not mid-drive. */
  prewarm(on: boolean) {
    if (on) {
      this.pos.setXYZ(0, 0, -999, 0)
      this.color.setXYZW(0, 0, 0, 0, 0)
      this.size.setX(0, 1)
      this.pos.needsUpdate = this.color.needsUpdate = this.size.needsUpdate = true
      this.geometry.setDrawRange(0, 1)
      this.points.visible = true
    } else {
      this.geometry.setDrawRange(0, 0)
      this.points.visible = false
    }
  }
  update(dt: number, height: number, fov: number, time: number) {
    this.rings.update(time, this.roofs)
    const list = this.list
    if (!list.length) {
      this.points.visible = false
      return
    }
    this.uniforms.uScale.value = height / Math.tan((fov * Math.PI) / 360)
    const dragAir = Math.exp(-2.4 * dt),
      dragSpark = Math.exp(-0.5 * dt)
    let n = 0
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i]
      p.life += dt
      if (p.life >= p.max) {
        const last = list.length - 1
        if (i !== last) list[i] = list[last]
        list.pop()
        continue
      }
      const drag = p.fall ? dragSpark : dragAir
      p.vx *= drag
      p.vz *= drag
      p.vy = p.vy * drag - p.fall * dt
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.z += p.vz * dt
      if (p.along) {
        p.x += p.along.x * dt
        p.y += p.along.y * dt
        p.z += p.along.z * dt
      }
      this.pos.setXYZ(n, p.x, p.y, p.z)
      this.color.setXYZW(n, p.r, p.g, p.b, p.a * (1 - p.life / p.max))
      this.size.setX(n, Math.max(0.01, p.size + p.grow * p.life))
      n++
    }
    this.geometry.setDrawRange(0, n)
    this.points.visible = n > 0
    if (n > 0) {
      this.pos.clearUpdateRanges()
      this.pos.addUpdateRange(0, n * 3)
      this.pos.needsUpdate = true
      this.color.clearUpdateRanges()
      this.color.addUpdateRange(0, n * 4)
      this.color.needsUpdate = true
      this.size.clearUpdateRanges()
      this.size.addUpdateRange(0, n)
      this.size.needsUpdate = true
    }
  }
}
