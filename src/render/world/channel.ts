import * as THREE from 'three'
import { REACH_RING, type Quest, type Ring } from '../../core/people.ts'
import type { Roof } from '../../core/calm.ts'
import { waterHeight } from '../../core/water.ts'
import type { Assets } from '../assets.ts'

const N = 96,
  radial = Array.from(
    { length: N },
    (_, i) => new THREE.Vector2(Math.cos((i * Math.PI * 2) / N), Math.sin((i * Math.PI * 2) / N)),
  )
const amber = new THREE.Color(0xff9f05).multiplyScalar(1.35)
const mint = new THREE.Color(0x24ffb4).multiplyScalar(1.95)
const gold = new THREE.Color(0xffd82c).multiplyScalar(1.45)
const dark = new THREE.Color(0x345470)

/** A shallow curtain all the way around the target. Each column is based on
 * the live sea height at its foot, including on the far side of a wave. */
function hoop() {
  const shape = new THREE.BufferGeometry()
  const position = new THREE.BufferAttribute(new Float32Array(N * 4 * 3), 3).setUsage(THREE.DynamicDrawUsage)
  const tint = new THREE.BufferAttribute(new Float32Array(N * 4 * 4), 4)
  const cells: number[] = []
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < 3; i++) {
      const a = j * 4 + i,
        b = ((j + 1) % N) * 4 + i
      cells.push(a, b, a + 1, a + 1, b, b + 1)
    }
    const a = j * 4,
      bright = j % 8 <= 1
    tint.setXYZW(a, 1, 0.86, 0.49, 0.05)
    tint.setXYZW(a + 1, 1, 1.33, 1.1, 1)
    tint.setXYZW(a + 2, 1, 0.87, 1, bright ? 1 : 0.88)
    tint.setXYZW(a + 3, 1, 1, 1, 0)
  }
  shape.setAttribute('position', position)
  shape.setAttribute('color', tint)
  shape.setIndex(cells)
  const mesh = new THREE.Mesh(
    shape,
    new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      side: THREE.DoubleSide,
      forceSinglePass: true,
      fog: false,
      depthWrite: false,
      toneMapped: false,
    }),
  )
  mesh.renderOrder = 4
  mesh.frustumCulled = false
  return mesh
}
function halo() {
  const size = 64,
    bytes = new Uint8Array(size * size * 4)
  for (let k = 0; k < size * size; k++) {
    const d = Math.hypot((k % size) - 31.5, Math.floor(k / size) - 31.5) / 32
    bytes.set([255, 255, 255, 255 * Math.max(0, 1 - d) ** 3], k * 4)
  }
  const t = new THREE.DataTexture(bytes, size, size)
  t.magFilter = THREE.LinearFilter
  t.needsUpdate = true
  return t
}

// A raised five-point star. The darker rolled edge is visible against the sky
// and the pale facets stay bright when the marker faces away from the sun.
function pilotStar() {
  const points: number[] = [],
    tints: number[] = []
  const color = new THREE.Color()
  const point = (n: number, scale: number, z: number, paint: number) => {
    const a = (n * Math.PI) / 5
    const r = scale * (n % 2 ? 0.54 : 1)
    points.push(Math.sin(a) * r, Math.cos(a) * r, z)
    color.setHex(paint)
    tints.push(color.r, color.g, color.b)
  }
  for (let i = 0; i < 10; i++) {
    const j = i + 1
    const light = i < 2 || i >= 7
    const face = light ? (i % 2 ? 0xffef76 : 0xffdf27) : i % 2 ? 0xffb407 : 0xffcd14
    point(i, 0, 0.44, 0xffffb4)
    point(i, 0.84, 0.16, face)
    point(j, 0.84, 0.16, face)
    const edge = light ? 0xd27004 : 0xa64b05
    point(i, 0.84, 0.16, light ? 0xffc70c : 0xf48504)
    point(i, 1.05, 0.02, edge)
    point(j, 1.05, 0.02, edge)
    point(j, 1.05, 0.02, edge)
    point(j, 0.84, 0.16, 0xffb900)
    point(i, 0.84, 0.16, light ? 0xffc70c : 0xf48504)
    point(i, 1.05, 0.02, edge)
    point(j, 1.05, 0.02, edge)
    point(j, 1.03, -0.2, 0x873608)
    point(j, 1.03, -0.2, 0x873608)
    point(i, 1.03, -0.2, 0x873608)
    point(i, 1.05, 0.02, edge)
  }
  const geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.Float32BufferAttribute(points, 3))
  geo.setAttribute('color', new THREE.Float32BufferAttribute(tints, 3))
  return new THREE.Mesh(
    geo,
    new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false, fog: false, side: THREE.DoubleSide }),
  )
}

class Beacon {
  private readonly hull = new THREE.Group()
  private readonly lens = new THREE.MeshBasicMaterial({ toneMapped: false })
  private readonly flash: THREE.Sprite
  private readonly ring = hoop()
  private readonly bar = new THREE.Group()
  private lit?: boolean
  private since = -10
  private readonly marker = pilotStar()
  private readonly roofs: readonly Roof[]

  constructor(
    scene: THREE.Scene,
    assets: Assets,
    nature: THREE.Material,
    glare: THREE.DataTexture,
    roofs: readonly Roof[],
  ) {
    this.roofs = roofs
    for (const piece of assets.scenery.get('channelLight') ?? []) {
      const lamp = piece.material === 'glow'
      const part = new THREE.Mesh(piece.geometry, lamp ? this.lens : nature)
      part.castShadow = part.receiveShadow = !lamp
      part.layers.set(4)
      this.hull.add(part)
    }
    this.flash = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glare,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      }),
    )
    this.flash.renderOrder = 5
    this.flash.position.y = 2.43
    this.hull.add(this.flash)

    // A revolving pair of translucent beams takes over from the ring.
    const beam = new THREE.CylinderGeometry(1.14, 0.19, 9, 12, 1, true)
    beam.translate(0, 4.5, 0)
    const vertex = beam.getAttribute('position')
    const tints = new THREE.BufferAttribute(new Float32Array(vertex.count * 4), 4)
    for (let i = 0; i < vertex.count; i++) tints.setXYZW(i, 0.48, 1, 0.76, 0.32 * (1 - vertex.getY(i) / 9))
    beam.setAttribute('color', tints)
    const material = new THREE.MeshBasicMaterial({
      transparent: true,
      vertexColors: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      forceSinglePass: true,
    })
    for (const side of [-1, 1]) {
      const light = new THREE.Mesh(beam, material)
      light.rotation.z = side * 1.54
      this.bar.add(light)
    }
    this.bar.position.y = 2.4
    this.hull.add(this.bar)

    const face = new THREE.MeshBasicMaterial({ color: 0xffb610, toneMapped: false, fog: false })
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.42, 5), face)
    tip.position.y = -1.31
    tip.rotation.z = Math.PI
    this.marker.add(tip)
    scene.add(this.hull, this.ring, this.marker)
  }

  update(l: Ring, t: number, eye: THREE.Vector3, active: boolean) {
    if (this.lit !== l.lit) {
      this.since = this.lit === false ? t : -10
      this.lit = l.lit
    }
    const { x, z } = l
    this.hull.visible = Math.hypot(eye.x - x, eye.z - z) < 210
    const ripple = Math.min(1, Math.max(0, (t - this.since) / 1.1))
    this.ring.visible = this.hull.visible && ((active && !l.lit) || ripple < 1)
    this.marker.visible = this.hull.visible && ((active && !l.lit) || ripple < 0.46)
    if (!this.hull.visible) return
    const bx = x + l.dx * (REACH_RING + 1.68),
      bz = z + l.dz * (REACH_RING + 1.68)
    this.hull.position.set(bx, waterHeight(bx, bz, t, this.roofs), bz)
    this.hull.rotation.set(0.085 * Math.sin(t + bx), 0, 0.068 * Math.cos(t * 1.3))
    this.lens.color.copy(l.lit ? mint : active ? amber : dark)
    this.bar.visible = l.lit
    this.bar.rotation.y = t * 1.13
    this.flash.visible = active || l.lit
    this.flash.scale.setScalar(4 + 1.12 * Math.sin(3 * t + x) + (1 - ripple) * 10)
    this.flash.material.color.copy(this.lens.color)
    if (!this.ring.visible) return
    const pop = l.lit ? Math.min(1, ripple / 0.46) : 0
    const size = Math.min(1.62, Math.max(0.88, Math.hypot(eye.x - x, eye.z - z) / 33))
    this.marker.scale.setScalar(size * (1 - pop * pop))
    this.marker.position.set(
      x,
      waterHeight(x, z, t, this.roofs) + 2.45 + 0.65 * size + 0.24 * Math.sin(t * 2.7) + pop * 1.9,
      z,
    )
    this.marker.rotation.y = Math.atan2(eye.x - x, eye.z - z) + Math.sin(t * 2) * 0.46
    this.marker.rotation.z = 0.06 * Math.sin(t * 2.25) + pop * 1.22
    this.ring.material.color.copy(l.lit ? mint : amber).lerp(gold, l.lit ? 0 : 0.3 + 0.12 * Math.sin(t * 3))
    this.ring.material.opacity = l.lit ? 1 - ripple : 1
    const a = this.ring.geometry.getAttribute('position')
    for (let j = 0; j < N; j++) {
      const radius = REACH_RING + (l.lit ? ripple * 2 : 0)
      const d = radial[j],
        u = x + d.x * radius,
        v = z + d.y * radius,
        h = waterHeight(u, v, t, this.roofs)
      const i = j * 4
      a.setXYZ(i, u - d.x * 0.75, h + 0.05, v - d.y * 0.75)
      a.setXYZ(i + 1, u - d.x * 0.31, h + 0.08, v - d.y * 0.31)
      a.setXYZ(i + 2, u, h + 0.21, v)
      a.setXYZ(i + 3, u, h + (j % 8 <= 1 ? 1.26 : 0.63) + 0.13 * Math.cos(t * 3 - (j * Math.PI) / 12), v)
    }
    a.needsUpdate = true
  }
}

/** A buoy and a gold ring for every ring of every quest. All are made at the start, the quests are told later. */
export class ChannelLights {
  private lights: Beacon[] = []
  quests: Quest[] = []
  constructor(scene: THREE.Scene, assets: Assets, nature: THREE.Material, rings: number, roofs: readonly Roof[]) {
    const sprite = halo()
    for (let i = 0; i < rings; i++) this.lights.push(new Beacon(scene, assets, nature, sprite, roofs))
  }
  update(t: number, eye: THREE.Vector3) {
    let n = 0
    for (const quest of this.quests) {
      const active = quest.state === 'helping'
      for (const ring of quest.rings) this.lights[n++]?.update(ring, t, eye, active)
    }
  }
}
