import * as T from 'three'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { tire } from '../sim/fetch.mjs'

// A little vulcanized tire on a two-sided, heart-stamped freewheel.
// Two-tone staggered tread and a gold index tooth make the roll readable.
let buffer, finish
function make() {
  const rows = []
  const add = (g, col) => {
    if (g.index) g = g.toNonIndexed()
    const count = g.attributes.position.count
    const attr = new T.Float32BufferAttribute(new Float32Array(count * 3), 3)
    const c = new T.Color(col)
    for (let i = 0; i < count; i++) attr.setXYZ(i, c.r, c.g, c.b)
    g.setAttribute('color', attr)
    rows.push(g)
  }
  const ring = (r, w, h, c) => add(new T.TorusGeometry(r, w, 7, 36).rotateX(Math.PI / 2).translate(0, h, 0), c)
  const hub = (r, h, c) => add(new T.CylinderGeometry(r, r, h, 36), c)
  const brick = (x, y, z, w, h, d, turn, s, c) =>
    add(new T.BoxGeometry(w, h, d).rotateY(s).translate(x, y, z).rotateY(turn), c)
  hub(0.179, 0.094, 0x1f3340)
  hub(0.127, 0.114, 0x008f9b)
  hub(0.069, 0.126, 0x123f51)
  for (let i = 0; i < 22; i++) {
    const turn = (Math.PI * i) / 11
    for (const side of [-1, 1])
      brick(0, 0.027 * side, 0.181, 0.036, 0.047, 0.018, turn + side * 0.04, 0.14 * side, i === 0 ? 0xffb228 : 0x334956)
  }
  for (const s of [-1, 1]) {
    ring(0.15, 0.026, 0.035 * s, 0x1f2b38)
    ring(0.121, 0.0081, 0.054 * s, 0xffbc32)
    ring(0.068, 0.006, 0.057 * s, 0x69eada)
    for (let k = 0; k < 6; k++) brick(0, 0.058 * s, 0.093, 0.021, 0.01, 0.035, (k * Math.PI) / 3, 0.19, 0x76eece)
    for (const [z, row] of ['01010', '11111', '11111', '01110', '00100'].entries())
      for (const [j, f] of [...row].entries())
        if (f === '1')
          brick(
            (j - 2) * 0.018,
            0.064 * s,
            (z - 2) * 0.018,
            0.0182,
            0.009,
            0.0182,
            0,
            0,
            z === 1 && j === 1 ? 0xffdecb : 0xff3953,
          )
  }
  buffer = mergeGeometries(rows)
  finish = new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.65, metalness: 0.16 })
  for (const g of rows) g.dispose()
}
export class Freewheel {
  constructor(parent) {
    this.parent = parent
  }
  sync(w) {
    if (!w) {
      if (this.mesh) this.mesh.visible = false
      return
    }
    if (!this.mesh) {
      if (!buffer) make()
      this.mesh = new T.Mesh(buffer, finish)
      this.mesh.castShadow = this.mesh.receiveShadow = true
      this.mesh.scale.setScalar(tire.radius / 0.192)
      this.parent.add(this.mesh)
    }
    this.mesh.visible = true
    this.mesh.position.copy(w.p)
    this.mesh.quaternion.copy(w.q)
  }
  dispose() {
    this.mesh?.removeFromParent()
  }
}
