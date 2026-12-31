import * as THREE from 'three'
import { carried, swayOf, type Rig } from '../../core/puzzles/rig.ts'

const COLUMNS = 32,
  /** How far the light reaches over the floor, in meters, and how wide a gap under the foot lets all of it through. */
  REACH = 3.2,
  FULL = 0.28,
  /** Once the thing has gone this far up the room behind lights the floor by itself. */
  OPEN = 1.6
const smooth = (k: number) => (k <= 0 ? 0 : k >= 1 ? 1 : k * k * (3 - 2 * k)),
  _p = new THREE.Vector3()

/**
 * Light from behind something that a hoist raises: a bright line under its foot as wide as the gap there, and what falls from it on the
 * floor in front. A thing that strains lets a strip through, and one that tips a wedge, which says which end is up. It is nothing while the
 * foot is down.
 */
export class Spill {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>
  private readonly rig: Rig
  private readonly color: THREE.Color
  constructor(rig: Rig, color: string) {
    this.rig = rig
    this.color = new THREE.Color(color)
    // Of each column two points stand in the gap and three lie on the floor, dimmer and dimmer.
    const points = (COLUMNS + 1) * 5,
      index: number[] = []
    for (let i = 0; i < COLUMNS; i++)
      for (const r of [0, 2, 3]) {
        const a = i * 5 + r,
          b = a + 5
        index.push(a, b, a + 1, a + 1, b, b + 1)
      }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(points * 3), 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(points * 3), 3))
    g.setIndex(index)
    const look = { vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide } as const
    this.mesh = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ ...look, blending: THREE.AdditiveBlending }))
    this.mesh.frustumCulled = false
    this.mesh.visible = false
    this.mesh.layers.set(4)
  }
  update(time: number) {
    const { rig, mesh, color } = this,
      { door, lever, right, out, half, aside } = rig
    if (!door) return
    const { rise, tilt } = swayOf(rig, time),
      up = carried(rig),
      left = 1 - smooth(up / OPEN),
      most = rise + up + Math.abs(tilt) * half - rig.sunk
    mesh.visible = left > 0 && most > 0.004
    if (!mesh.visible) return
    const { position, color: paint } = mesh.geometry.attributes,
      floor = lever.y + 0.035,
      wide = half * 0.975,
      back = -door.size[2] / 2 - 0.1
    for (let i = 0; i <= COLUMNS; i++) {
      const x = wide * ((2 * i) / COLUMNS - 1),
        gap = Math.max(0, up + rise - rig.sunk + tilt * (x - aside)),
        light = left * smooth(gap / FULL)
      for (const [n, z, y, k] of [
        [0, back, 0, 1.5],
        [1, back, gap + 0.06, 1.5],
        [2, back, 0, 0.75],
        [3, back + REACH * 0.35, 0, 0.32],
        [4, back + REACH, 0, 0],
      ]) {
        _p.set(door.x, floor + y, door.z)
          .addScaledVector(right, x)
          .addScaledVector(out, z)
        position.setXYZ(i * 5 + n, _p.x, _p.y, _p.z)
        const b = k * light
        paint.setXYZ(i * 5 + n, color.r * b, color.g * b, color.b * b)
      }
    }
    position.needsUpdate = paint.needsUpdate = true
  }
}
