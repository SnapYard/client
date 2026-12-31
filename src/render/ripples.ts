import * as THREE from 'three'
import type { Roof } from '../core/calm.ts'
import { waterHeight } from '../core/water.ts'

type Ring = { x: number; z: number; time: number; size: number }
const STEPS = 36,
  MAX = 36,
  POINTS = MAX * STEPS * 2
const rim = Array.from(
  { length: STEPS },
  (_, i) => new THREE.Vector2(Math.cos((i * Math.PI) / 18), Math.sin((i * Math.PI) / 18)),
)

/** Broken rings of foam. The center stays behind where a hand entered the water.
 * Both edges follow the swell so the rings don't disappear on sloping waves. */
export class Ripples {
  private marks: Ring[] = []
  private pos = new THREE.BufferAttribute(new Float32Array(POINTS * 3), 3).setUsage(THREE.DynamicDrawUsage)
  private tint = new THREE.BufferAttribute(new Float32Array(POINTS * 4), 4).setUsage(THREE.DynamicDrawUsage)
  private sheet = new THREE.BufferGeometry()
  private mesh = new THREE.Mesh(
    this.sheet,
    new THREE.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      forceSinglePass: true,
    }),
  )

  constructor(scene: THREE.Scene) {
    this.sheet.setAttribute('position', this.pos)
    this.sheet.setAttribute('color', this.tint)
    const indices = []
    for (let o = 0; o < POINTS; o += 2 * STEPS)
      for (let i = 0; i < STEPS; ++i) {
        const a = o + 2 * i,
          b = o + 2 * ((i + 1) % STEPS)
        indices.push(a, b, b + 1, a, b + 1, a + 1)
      }
    this.sheet.setIndex(indices)
    this.mesh.renderOrder = 4
    this.mesh.frustumCulled = false
    this.mesh.visible = false
    scene.add(this.mesh)
  }

  add(x: number, z: number, time: number, size: number) {
    if (this.marks.length >= MAX) this.marks.shift()
    this.marks.push({ x, z, time, size })
  }

  update(t: number, roofs: readonly Roof[]) {
    let k = 0
    for (let j = this.marks.length - 1; j >= 0; j--) {
      const m = this.marks[j]
      const age = (t - m.time) / (0.54 + 0.42 * m.size)
      if (age >= 1 || age < 0) {
        this.marks.splice(j, 1)
        continue
      }
      const width = (0.037 + 0.022 * m.size) * (1 - age * 0.7)
      const radius = m.size * (0.25 + age * (1.45 - 0.49 * age))
      for (let i = 0; i < STEPS; i++) {
        const v = rim[i]
        const fizz = Math.sin(1.22 * i + m.time * 6) + 0.44 * Math.cos(i * 0.71 + t * 3)
        const alpha = (0.58 + 0.32 * fizz) * (1 - age)
        for (let side = 0; side <= 1; side++) {
          const r = radius + width * (side + 0.47 * fizz)
          const x = m.x + r * v.x,
            z = m.z + r * v.y
          this.pos.setXYZ(k, x, waterHeight(x, z, t, roofs) + 0.037, z)
          this.tint.setXYZW(k++, 0.64, 1, 1.12, alpha)
        }
      }
    }
    this.mesh.visible = k > 0
    if (k) {
      this.sheet.setDrawRange(0, k * 3)
      for (const a of [this.pos, this.tint]) {
        a.clearUpdateRanges()
        a.addUpdateRange(0, k * a.itemSize)
        a.needsUpdate = true
      }
    }
  }
}
