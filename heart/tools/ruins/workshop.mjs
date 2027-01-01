// Offline set construction. Lengths are meters. A front elevation faces +Z.
// All the detail of a room is welded into a few spatial batches before it ships.
import * as T from 'three'
import { writeFileSync, readFileSync, mkdirSync, renameSync, existsSync, statSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import { gzipSync } from 'node:zlib'
import { resolve } from 'node:path'
import { cpus } from 'node:os'

export const stone = 0,
  metal = 1,
  tile = 2,
  light = 3,
  leaf = 4,
  slate = 5,
  wood = 6,
  linen = 7,
  glass = 8
export const pi = Math.PI,
  turn = 2 * pi,
  sides = [-1, 1],
  rad = pi / 180
const { sin, cos, min, max, round } = Math
const o = new T.Vector3(),
  a = new T.Vector3(),
  b = new T.Vector3(),
  n = new T.Vector3()
const axes = [
  [0, 1, 2],
  [1, 2, 0],
  [2, 0, 1],
]
export function tint(c, k) {
  const f = v => max(0, min(255, round((v & 255) * k)))
  return (f(c >> 16) << 16) | (f(c >> 8) << 8) | f(c)
}
export function random(seed = 42) {
  let x = seed | 0
  return () => {
    x = (Math.imul(x, 1664525) + 1013904223) | 0
    return (x >>> 0) / 4294967296
  }
}
export class SetBuilder {
  constructor(name, conf = {}) {
    this.name = name
    this.matrix = new T.Matrix4()
    this.norm = new T.Matrix3()
    this.verts = []
    this.tris = []
    this.chunk = null
    this.chunks = []
    this.cfg = {
      sun: [-0.54, 0.74, 0.42],
      sky: [0.43, 0.59, 0.8],
      bounce: [0.61, 0.48, 0.39],
      key: [1.42, 1.19, 0.84],
      fill: [0.085, 0.11, 0.14],
      ...conf,
    }
    this.random = random(99)
    this.lamps = []
    this.marks = []
    this.planes = []
    this.bakeMask = 0
    this.group('hall')
  }
  group(name, opt = {}) {
    this.chunk = { name, first: this.tris.length, pos: this.verts.length / 10, count: 0, ...opt }
    this.chunks.push(this.chunk)
    this.bakeMask = opt.movable ? 1 : opt.noCast ? 2 : 0
  }
  place(x, y, z, ry, fn, rx = 0, rz = 0, scale = 1) {
    const old = this.matrix
    const s = Array.isArray(scale) ? new T.Vector3(...scale) : new T.Vector3(scale, scale, scale)
    this.matrix = old
      .clone()
      .multiply(
        new T.Matrix4().compose(
          new T.Vector3(x, y, z),
          new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz, 'YXZ')),
          s,
        ),
      )
    this.norm.getNormalMatrix(this.matrix)
    fn(this)
    this.matrix = old
    this.norm.getNormalMatrix(old)
  }
  point(x, y, z) {
    return o.set(x, y, z).applyMatrix4(this.matrix).toArray()
  }
  lamp(x, y, z, r, col, power = 1) {
    const c = new T.Color(col)
    this.lamps.push([...this.point(x, y, z), r, c.r * power, c.g * power, c.b * power])
  }
  mark(name, x, y, z, ...args) {
    const pos = this.point(x, y, z)
    if (name === 'cascade' && (!(pos[1] > args[1]) || !(args[0] > 0)))
      throw Error('Check the waterline of the cascade at ' + pos)
    this.marks.push([name, ...pos, ...args])
  }
  plane(x, y, z, w, d, s = 16) {
    this.planes.push([x, y, z, w, d, round(w * s), round(d * s)])
    return this.planes.length << 4
  }
  vertex(p, N, c, m) {
    o.fromArray(p).applyMatrix4(this.matrix)
    n.fromArray(N).applyMatrix3(this.norm).normalize()
    if (!Number.isFinite(o.x + o.y + o.z + n.x + n.y + n.z + c + m))
      throw Error('Invalid geometry ' + this.chunk.name + ' ' + p + ' ' + N + ' ' + c + ' ' + m)
    this.verts.push(o.x, o.y, o.z, n.x, n.y, n.z, c, m, this.bakeMask, 0)
    return this.verts.length / 10 - 1
  }
  tri(i, j, k) {
    this.tris.push(i, j, k)
    this.chunk.count += 3
  }
  face(pts, c, m = stone, N = null) {
    const start = this.verts.length / 10
    if (!N) {
      a.fromArray(pts[1]).sub(b.fromArray(pts[0]))
      b.fromArray(pts[2]).sub(o.fromArray(pts[0]))
      N = a.cross(b).normalize().toArray()
    }
    for (const p of pts) this.vertex(p, N, c, m)
    for (let j = 2; j < pts.length; j++) this.tri(start, start + j - 1, start + j)
  }
  quad(A, B, C, D, c, m = stone, res = 0, N = null) {
    if (!res) return this.face([A, B, C, D], c, m, N)
    const u = a.fromArray(B).sub(b.fromArray(A)),
      v = b.fromArray(D).sub(o.fromArray(A))
    const nx = max(1, Math.ceil(u.length() * res)),
      ny = max(1, Math.ceil(v.length() * res))
    if (!N) N = n.crossVectors(u, v).normalize().toArray()

    for (let j = 0; j <= ny; j++)
      for (let i = 0; i <= nx; i++) {
        const s = i / nx,
          t = j / ny,
          p = []
        for (let l = 0; l < 3; l++) p.push((A[l] * (1 - s) + B[l] * s) * (1 - t) + (D[l] * (1 - s) + C[l] * s) * t)
        const k = this.vertex(p, N, c, m)
        if (j && i) {
          this.tri(k - nx - 2, k - nx - 1, k)
          this.tri(k - nx - 2, k, k - 1)
        }
      }
  }
  // A single chamfer, with level of detail independent flat faces. A bit in mask
  // removes a buried face. Order is -X, +X, -Y, +Y, -Z, +Z.
  box(x, y, z, w, h, d, c, m = stone, r = 0, res = 0, mask = 0) {
    if (!Number.isInteger(m) || !Number.isInteger(c) || Math.max(w, h, d) > 1800 || Math.min(w, h, d) <= 0)
      throw Error('Invalid box ' + [x, y, z, w, h, d, c, m])
    const ctr = [x, y, z],
      R = [w * 0.5, h * 0.5, d * 0.5]
    r = min(r, min(...R) * 0.94)
    const pt = (i, side, j, u, k, v) => {
      const p = [...ctr]
      p[i] += side * R[i]
      p[j] += u * (R[j] - r)
      p[k] += v * (R[k] - r)
      return p
    }
    for (const [i, j, k] of axes) {
      for (const s of sides) {
        if (mask & (1 << (i * 2 + (s > 0 ? 1 : 0)))) continue
        this.quad(pt(i, s, j, -1, k, -s), pt(i, s, j, 1, k, -s), pt(i, s, j, 1, k, s), pt(i, s, j, -1, k, s), c, m, res)
      }
      if (r > 0)
        for (const s of sides)
          for (const t of sides) {
            const f = s * t
            this.quad(
              pt(i, s, j, t, k, -f),
              pt(j, t, k, -f, i, s),
              pt(j, t, k, f, i, s),
              pt(i, s, j, t, k, f),
              c,
              m,
              min(res, 0.75),
            )
          }
    }
    if (r > 0)
      for (const i of sides)
        for (const j of sides)
          for (const k of sides) {
            const P = pt(0, i, 1, j, 2, k),
              Q = pt(1, j, 2, k, 0, i),
              R0 = pt(2, k, 0, i, 1, j)
            this.face(i * j * k > 0 ? [P, Q, R0] : [P, R0, Q], c, m)
          }
  }
  // Ring profile [height,radius,color,finish]. Can taper through any number of collars.
  lathe(x, y, z, profile, count = 16, offset = 0, ell = 1, capped = true) {
    const p = (j, i) => [
      x + profile[j][1] * cos((turn * i) / count + offset),
      y + profile[j][0],
      z + ell * profile[j][1] * sin((turn * i) / count + offset),
    ]
    const n = profile.length - 1
    for (let j = 0; j < n; j++) {
      const [, r, c, m] = profile[j]
      for (let i = 0; i < count; i++) {
        const quad = [p(j, i), p(j + 1, i), p(j + 1, i + 1), p(j, i + 1)]
        if (profile[j + 1][1] < 0.0001) quad.splice(2, 1)
        if (r < 0.0001) quad.splice(3, 1)
        this.face(quad, c, m)
      }
    }
    if (capped)
      for (const j of [0, n])
        if (profile[j][1] > 0.0001) {
          const row = profile[min(j, n - 1)]
          this.face(
            Array.from({ length: count }, (_, i) => p(j, j === 0 ? i : -i)),
            row[2],
            row[3],
          )
        }
  }
  cyl(x, y, z, r, h, c, m = stone, count = 16, top = r, ell = 1) {
    this.lathe(
      x,
      y,
      z,
      [
        [-h / 2, r, c, m],
        [h / 2, top],
      ],
      count,
      pi / count,
      ell,
    )
  }
  // Convex relief. The face is at z, body goes into the panel.
  relief(x, y, z, pts, d, c, m = stone, bev = 0) {
    let area = 0
    for (let i = 0; i < pts.length; i++) {
      const p = pts[i],
        q = pts[(i + 1) % pts.length]
      area += p[0] * q[1] - q[0] * p[1]
    }
    if (area < 0) pts = [...pts].reverse()
    const front = pts.map(([u, v]) => [u + x, v + y, z])
    const back = pts.map(([u, v]) => [u + x, v + y, z - d])
    if (bev > 0) {
      const mx = pts.reduce((s, p) => s + p[0], 0) / pts.length,
        my = pts.reduce((s, p) => s + p[1], 0) / pts.length
      const inset = pts.map(([u, v]) => [
        x + u * (1 - bev) + mx * bev,
        y + v * (1 - bev) + my * bev,
        z + min(d * 0.45, 0.05),
      ])
      this.face(inset, c, m)
      for (let i = 0; i < pts.length; i++) {
        const j = (i + 1) % pts.length
        this.face([front[i], front[j], inset[j], inset[i]], c, m)
      }
    } else this.face(front, c, m)
    if (d > 0) {
      for (let i = 0; i < pts.length; i++) {
        const j = (i + 1) % pts.length
        this.face([front[j], front[i], back[i], back[j]], c, m)
      }
      this.face(back.reverse(), c, m)
    }
  }
  // An annular molding in an elevation. Square-section joints stay crisp even up close.
  arc(x, y, z, r0, r1, depth, c, m = metal, count = 32, from = 0, to = turn, bevel = 0) {
    const b = min(bevel, (r1 - r0) * 0.45, depth * 0.46)
    const path =
      b > 0
        ? [
            [r0, -depth],
            [r0, -b],
            [r0 + b, 0],
            [r1 - b, 0],
            [r1, -b],
            [r1, -depth],
          ]
        : [
            [r0, -depth],
            [r0, 0],
            [r1, 0],
            [r1, -depth],
          ]
    const pts = (i, j) => {
      const a = from + ((to - from) * i) / count,
        [r, d] = path[j]
      return [x + r * cos(a), y + r * sin(a), z + d]
    }
    for (let j = 0; j < path.length; j++) {
      const k = (j + 1) % path.length
      for (let i = 0; i < count; i++) this.face([pts(i, j), pts(i, k), pts(i + 1, k), pts(i + 1, j)], c, m)
    }
    if (to - from < turn - 1e-4) {
      this.face(
        path.map((_, i) => pts(0, i)),
        c,
        m,
      )
      this.face(path.map((_, i) => pts(count, i)).reverse(), c, m)
    }
  }
  disc(x, y, z, r, d, c, m = stone, count = 20) {
    this.place(x, y, z, 0, () => this.cyl(0, -d / 2, 0, r, d, c, m, count), pi / 2)
  }
  beam(A, B, w, d, c, m = stone, r = 0) {
    const v = new T.Vector3().fromArray(B).sub(new T.Vector3().fromArray(A))
    const ang = new T.Euler().setFromQuaternion(
      new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), v.clone().normalize()),
      'YXZ',
    )
    this.place(
      (A[0] + B[0]) / 2,
      (A[1] + B[1]) / 2,
      (A[2] + B[2]) / 2,
      ang.y,
      () => this.box(0, 0, 0, w, v.length(), d, c, m, r),
      ang.x,
      ang.z,
    )
  }
}
const folder = '.runtime/bake/'
function compile() {
  mkdirSync(folder, { recursive: true })
  mkdirSync('art', { recursive: true })
  const bin = folder + 'baker',
    src = 'tools/ruins/baker.cpp'
  if (!existsSync(bin) || statSync(src).mtimeMs > statSync(bin).mtimeMs) {
    execFileSync('clang++', ['-O3', '-ffast-math', '-std=c++17', src, '-o', bin + '-' + process.pid], {
      stdio: 'inherit',
    })
    renameSync(bin + '-' + process.pid, bin)
  }
  return resolve(bin)
}
function interleave(builder, light) {
  const { verts: V, tris: F, planes } = builder
  const count = V.length / 10,
    packed = Buffer.alloc(count * 20)
  // Quantize to the local chunk origin before compression. Lights are sqrt encoded.
  for (const part of builder.chunks) {
    const lo = [Infinity, Infinity, Infinity],
      hi = [-Infinity, -Infinity, -Infinity]
    const end = builder.chunks[builder.chunks.indexOf(part) + 1]?.pos ?? count
    for (let j = part.pos; j < end; j++)
      for (let k = 0; k < 3; k++) {
        lo[k] = min(lo[k], V[j * 10 + k])
        hi[k] = max(hi[k], V[j * 10 + k])
      }
    if (end <= part.pos) continue
    const origin = (part.origin = lo.map((a, i) => round((hi[i] + a) * 0.5)))
    const grid = (part.grid = min(
      2000,
      Math.floor(32760 / max(0.1, ...hi.map((x, i) => max(x - origin[i], origin[i] - lo[i])))),
    ))
    if (grid < 10) throw Error('Oversized part in ' + part.name)
    for (let j = part.pos; j < end; j++) {
      const off = j * 20,
        b = j * 10
      for (let k = 0; k < 3; k++) {
        packed.writeInt16LE(round((V[b + k] - origin[k]) * grid), off + 2 * k)
        packed.writeInt8(max(-127, min(127, round(127 * V[b + 3 + k]))), off + 6 + k)
        packed[off + 10 + k] = (V[b + 6] >> (16 - k * 8)) & 255
        packed[off + 13 + k] = light[j * 4 + k]
      }
      packed[off + 9] = V[b + 7]
      packed[off + 16] = light[j * 4 + 3]
    }
    part.length = end - part.pos
  }
  // Static interleaves pack best when nearby attributes are together on disk.
  const cols = Buffer.alloc(count * 17)
  for (let i = 0; i < count; i++) for (let j = 0; j < 17; j++) cols[j * count + i] = packed[i * 20 + j]
  let prev = 0
  const offsets = []
  for (const index of F) {
    const dx = index - prev
    let u = ((dx << 1) ^ (dx >> 31)) >>> 0
    while (u >= 128) {
      offsets.push(128 | (u & 127))
      u >>>= 7
    }
    offsets.push(u)
    prev = index
  }
  const header = {
    version: 3,
    chunks: builder.chunks.filter(c => c.count),
    planes,
    marks: builder.marks,
    config: builder.cfg,
    vertices: count,
    indices: F.length,
    bytes: offsets.length,
  }
  const json = Buffer.from(JSON.stringify(header)),
    size = Buffer.alloc(4)
  size.writeUInt32LE(json.length)
  return Buffer.concat([size, json, cols, Buffer.from(offsets), light.subarray(count * 4)])
}
export function bake(builder) {
  const bin = compile()
  const { verts, tris, lamps, planes, cfg, name } = builder
  const a = new Float32Array([
    ...cfg.sun,
    ...cfg.sky,
    ...cfg.bounce,
    ...cfg.key,
    ...cfg.fill,
    ...lamps.flat(),
    ...planes.flat(),
  ])
  const head = new Uint32Array([verts.length / 10, tris.length / 3, lamps.length, planes.length])
  const file = folder + name
  const chunks = [head, a, new Float32Array(verts), new Uint32Array(tris)]
  writeFileSync(file + '.geo', Buffer.concat(chunks.map(d => Buffer.from(d.buffer))))
  const quality = Number(process.env.SAMPLES || 18)
  execFileSync(bin, [file, String(quality), String(process.env.WORKERS || Math.min(8, cpus().length || 6))], {
    stdio: 'inherit',
  })
  const bytes = interleave(builder, readFileSync(file + '.light'))
  const data = gzipSync(bytes, { level: 6 })
  writeFileSync(file + '.binz', data)
  renameSync(file + '.binz', 'art/' + name + '.binz')
  console.log(
    name,
    head[0],
    'vertices',
    head[1],
    'triangles',
    builder.chunks.length,
    'groups',
    lamps.length,
    'lamps',
    round(data.length / 1024),
    'KiB',
  )
}
