import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

type Batch = { matrix: THREE.Matrix4; tint: number }[]
type Point = [number, number, number]

const _pos = new THREE.Vector3(),
  _size = new THREE.Vector3(),
  _a = new THREE.Vector3(),
  _b = new THREE.Vector3(),
  _up = new THREE.Vector3(0, 1, 0),
  _q = new THREE.Quaternion(),
  _e = new THREE.Euler(),
  _c = new THREE.Color()

/** Shared unit molds and finishes for repeated `Brickwork.build` calls. Dispose once when the whole set is gone. */
export class BrickworkKit {
  readonly lit = new THREE.MeshStandardMaterial({ roughness: 0.49, metalness: 0.08 })
  readonly bulb = new THREE.MeshBasicMaterial({ toneMapped: false })
  private readonly shapes = new Map<string, THREE.BufferGeometry>()
  geometry(shape: string) {
    let g = this.shapes.get(shape)
    if (!g) {
      g =
        shape === 'stud' || shape === 'disc'
          ? new THREE.CylinderGeometry(1, 1, 1, shape === 'disc' ? 96 : 12)
          : shape === 'brick'
            ? new RoundedBoxGeometry(1, 1, 1, 1, 0.028)
            : new THREE.BoxGeometry()
      this.shapes.set(shape, g)
    }
    return g
  }
  dispose() {
    this.lit.dispose()
    this.bulb.dispose()
    for (const g of this.shapes.values()) g.dispose()
    this.shapes.clear()
  }
}

/** Batch repeated pieces of a set together by mold. Size and paint are per instance. */
export class Brickwork {
  private readonly batches = new Map<string, Batch>()
  private put(shape: string, color: number, pos: Point, size: Point, q: THREE.Quaternion) {
    let batch = this.batches.get(shape)
    if (!batch) this.batches.set(shape, (batch = []))
    batch.push({
      matrix: new THREE.Matrix4().compose(_pos.set(pos[0], pos[1], pos[2]), q, _size.set(size[0], size[1], size[2])),
      tint: color,
    })
  }
  box(c: number, x: number, y: number, z: number, w: number, h: number, d: number, roll = 0, yaw = 0, shape = 'brick') {
    this.put(shape, c, [x, y, z], [w, h, d], _q.setFromEuler(_e.set(0, yaw, roll, 'YXZ')))
  }
  light(c: number, x: number, y: number, z: number, w: number, h: number, d: number, roll = 0, yaw = 0) {
    this.box(c, x, y, z, w, h, d, roll, yaw, 'lamp')
  }
  /** A beam between two points. */
  bar(c: number, a: Point, b: Point, w: number, d = w) {
    _a.set(a[0], a[1], a[2])
    _b.set(b[0], b[1], b[2]).sub(_a)
    const len = _b.length()
    this.put(
      'beam',
      c,
      [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2],
      [w, len, d],
      _q.setFromUnitVectors(_up, _b.normalize()),
    )
  }
  round(c: number, x: number, y: number, z: number, r: number, h: number, axis: 'x' | 'y' | 'z' = 'y', smooth = false) {
    this.put(
      smooth ? 'disc' : 'stud',
      c,
      [x, y, z],
      [r, h, r],
      _q.setFromEuler(_e.set(axis === 'z' ? Math.PI / 2 : 0, 0, axis === 'x' ? Math.PI / 2 : 0, 'XYZ')),
    )
  }
  build(parent: THREE.Object3D, cast = false, kit?: BrickworkKit) {
    const lit = kit?.lit ?? new THREE.MeshStandardMaterial({ roughness: 0.49, metalness: 0.08 })
    const bulb = kit?.bulb ?? new THREE.MeshBasicMaterial({ toneMapped: false })
    for (const [shape, batch] of this.batches) {
      const g =
        kit?.geometry(shape) ??
        (shape === 'stud' || shape === 'disc'
          ? new THREE.CylinderGeometry(1, 1, 1, shape === 'disc' ? 96 : 12)
          : shape === 'brick'
            ? new RoundedBoxGeometry(1, 1, 1, 1, 0.028)
            : new THREE.BoxGeometry())
      const m = new THREE.InstancedMesh(g, shape === 'lamp' ? bulb : lit, batch.length)
      for (let i = 0; i < batch.length; i++) {
        m.setMatrixAt(i, batch[i].matrix)
        m.setColorAt(i, _c.setHex(batch[i].tint))
      }
      m.receiveShadow = shape !== 'lamp'
      m.castShadow = cast && m.receiveShadow
      parent.add(m)
    }
    this.batches.clear()
  }
}
