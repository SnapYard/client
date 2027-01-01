import * as T from 'three'
import { xyz } from '../sim/parts.mjs'
export const block = new T.BoxGeometry(1, 1, 1)
export const round = new T.CylinderGeometry(0.5, 0.5, 1, 16)
export const lambert = new T.MeshLambertMaterial({ color: 0xffffff })
export const flat = new T.MeshBasicMaterial({ color: 0xffffff })
export const ghost = new T.MeshBasicMaterial({
  color: 0xffffff,
  transparent: true,
  depthWrite: false,
  opacity: 0.19,
})
const ob = new T.Object3D(),
  color = new T.Color()
const vertical = new T.Vector3(0, 1, 0),
  v = new T.Vector3()
export class Batch {
  constructor(parent, count, geometry = block, material = lambert, dynamic = false) {
    const mesh = (this.mesh = new T.InstancedMesh(geometry, material, count))
    if (dynamic) {
      mesh.frustumCulled = false
      mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    }
    parent.add(mesh)
    this.n = 0
    this.cap = count
  }
  add(x, y, z, w, h, d, c, q) {
    if (!Number.isFinite(x + y + z + w + h + d + (q ? q.x + q.y + q.z + q.w : 0)))
      throw Error('Non-finite rendering transform')
    if (this.n >= this.cap) throw Error('Increase batch size for ' + this.mesh.name)
    ob.position.set(x, y, z)
    ob.scale.set(w, h, d)
    if (q) ob.quaternion.set(q.x, q.y, q.z, q.w)
    else ob.quaternion.identity()
    ob.updateMatrix()
    this.mesh.setMatrixAt(this.n, ob.matrix)
    this.mesh.setColorAt(this.n, color.set(c))
    this.n++
  }
  bar(a, b, w, d, c) {
    v.set(b.x - a.x, b.y - a.y, b.z - a.z)
    const length = v.length()
    if (length < 0.0001) return
    ob.quaternion.setFromUnitVectors(vertical, v.normalize())
    this.add((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2, w, length, d, c, ob.quaternion)
  }
  finish() {
    const m = this.mesh
    m.count = this.n
    m.instanceMatrix.needsUpdate = true
    if (m.instanceColor) m.instanceColor.needsUpdate = true
    this.n = 0
  }
  dispose() {
    this.mesh.removeFromParent()
    this.mesh.dispose()
  }
}
export function pose(group, position, q) {
  group.position.copy(position)
  group.quaternion.copy(q)
}
export function release(group) {
  const dynamic = []
  group.traverse(o => {
    if (o.userData.cleanup) o.userData.cleanup()
    if (o.isInstancedMesh || o.isReflector) dynamic.push(o)
  })
  for (const m of dynamic) {
    if (m.isReflector) m.geometry.dispose()
    m.dispose()
  }
  group.removeFromParent()
  group.clear()
}
export const seats = [0x18889a, 0xa66cbd, 0xe69d40, 0x64a071]
export function vector(p) {
  return new T.Vector3(p.x, p.y, p.z)
}
export const sub = (a, b) => xyz(a.x - b.x, a.y - b.y, a.z - b.z)
export const add = (a, b) => xyz(a.x + b.x, a.y + b.y, a.z + b.z)
