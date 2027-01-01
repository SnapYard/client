import * as T from 'three'
import { Batch } from './mesh.mjs'
import { xyz, clamp } from '../sim/parts.mjs'

// A shared bevel for every instance. A corner has three normals so that a
// highlight rolls over the edge while the six big faces stay planar.
export function bevel(radius = 0.077, smooth = 0.074) {
  const pos = [],
    norm = [],
    index = []
  const sign = (v, j) => (v & (1 << j) ? 1 : -1)
  const axes = [0, 1, 2]
  const corners = Array.from({ length: 8 }, (_, i) => i)
  const at = (i, a) => 3 * i + a
  const point = i => new T.Vector3().fromArray(pos, 3 * i)
  function tri(a, b, c) {
    const p = point(a)
    if (p.dot(point(b).sub(p).cross(point(c).sub(p))) < 0) index.push(a, c, b)
    else index.push(a, b, c)
  }
  function quad(a, b, c, d) {
    tri(a, b, c)
    tri(a, c, d)
  }
  for (const i of corners) {
    for (const a of axes) {
      const q = axes.map(k => sign(i, k) * (k === a ? 1 : smooth))
      const d = Math.hypot(...q)
      for (const k of axes) {
        pos.push(sign(i, k) * (k === a ? 0.5 : 0.5 - radius))
        norm.push(q[k] / d)
      }
    }
    tri(at(i, 0), at(i, 1), at(i, 2))
  }
  for (const a of axes) {
    const b = (a + 1) % 3,
      c = (a + 2) % 3
    for (const f of [0, 1 << a])
      quad(at(f, a), at(f | (1 << b), a), at(f | (1 << b) | (1 << c), a), at(f | (1 << c), a))
    for (const f of corners.filter(i => !(i & (1 << a))))
      quad(at(f, b), at(f, c), at(f | (1 << a), c), at(f | (1 << a), b))
  }
  const geom = new T.BufferGeometry()
  geom.setAttribute('position', new T.Float32BufferAttribute(pos, 3))
  geom.setAttribute('normal', new T.Float32BufferAttribute(norm, 3))
  geom.setIndex(index)
  return geom
}
export const mold = bevel(),
  soft = bevel(0.134, 0.113),
  edge = bevel(0.034, 0.027),
  deckTile = bevel(0.004, 0.011)
export const pin = new T.CylinderGeometry(0.5, 0.5, 1, 12)
export const plastic = new T.MeshPhongMaterial({ color: 0xffffff, specular: 0x545862, shininess: 42 })
export const porcelain = new T.MeshPhongMaterial({ color: 0xffffff, specular: 0x89959e, shininess: 36 })
export const alloy = new T.MeshPhongMaterial({ color: 0xffffff, specular: 0x6f747d, shininess: 25 })
export function parts(parent, count, geometry = mold, material = plastic) {
  const m = new Batch(parent, count, geometry, material, true)
  m.mesh.castShadow = m.mesh.receiveShadow = true
  return m
}
function penumbra() {
  const n = 48,
    data = new Uint8Array(n * n * 4)
  for (let i = 0; i < n * n; i++) {
    const x = (((i % n) + 0.5) / n) * 2 - 1,
      y = ((Math.floor(i / n) + 0.5) / n) * 2 - 1
    const g = clamp(1 - (x * x + y * y), 0, 1)
    data.set([255, 255, 255, Math.round(255 * g * g)], i * 4)
  }
  const t = new T.DataTexture(data, n, n, T.RGBAFormat)
  t.magFilter = t.minFilter = T.LinearFilter
  t.needsUpdate = true
  return t
}
const contactMaterial = new T.MeshBasicMaterial({
  transparent: true,
  depthWrite: false,
  map: penumbra(),
  opacity: 0.55,
  blending: T.NormalBlending,
  forceSinglePass: true,
})
const shadow = new T.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
export function shade(parent, count) {
  const b = new Batch(parent, count, shadow, contactMaterial, true)
  b.mesh.renderOrder = 1
  return b
}
export function bend(a, b, upper, lower, x, y, z) {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    dz = b.z - a.z
  const d = Math.max(0.0001, Math.hypot(dx, dy, dz))
  const r = clamp((d * d + upper * upper - lower * lower) / (2 * d), 0.27 * d, 0.72 * d)
  const project = (x * dx + y * dy + z * dz) / (d * d)
  const bx = x - dx * project,
    by = y - dy * project,
    bz = z - dz * project
  const h = Math.sqrt(Math.max(0, upper * upper - r * r))
  const k = h / Math.max(0.0001, Math.hypot(bx, by, bz))
  return xyz(a.x + (dx * r) / d + bx * k, a.y + (dy * r) / d + by * k, a.z + (dz * r) / d + bz * k)
}
export const along = (a, b, t) => xyz(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t, a.z + (b.z - a.z) * t)
export function mul(a, b) {
  return {
    x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y,
    y: a.w * b.y + a.y * b.w + a.z * b.x - a.x * b.z,
    z: a.w * b.z + a.z * b.w + a.x * b.y - a.y * b.x,
    w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z,
  }
}
export function addAt(batch, p, q, x, y, z, w, h, d, c, r) {
  const i = 2 * (q.y * z - q.z * y),
    j = 2 * (q.z * x - q.x * z),
    k = 2 * (q.x * y - q.y * x)
  batch.add(
    p.x + x + q.w * i + q.y * k - q.z * j,
    p.y + y + q.w * j + q.z * i - q.x * k,
    p.z + z + q.w * k + q.x * j - q.y * i,
    w,
    h,
    d,
    c,
    r ? mul(q, r) : q,
  )
}
