// Offline only. Bake the player's original Snapyard Blender sections into
// a portable, texture-free rigid palette. All runtime data stays local.
import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import { body, boot } from '../sim/figure.mjs'
import { MeshoptSimplifier } from 'three/examples/jsm/libs/meshopt_simplifier.module.js'
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js'
import { gzipSync } from 'node:zlib'
await Promise.all([MeshoptDecoder.ready, MeshoptSimplifier.ready])
const base = resolve(process.argv[2] || process.env.SNAP || '..', 'public/assets')
const sections = [],
  bytes = []
let far = 0,
  verts = 0,
  tris = 0
function file(src, select) {
  const source = readFileSync(resolve(base, src + '.glb'))
  const n = source.readUInt32LE(12)
  const g = JSON.parse(source.subarray(20, 20 + n))
  const bin = source.subarray(28 + n)
  const caches = new Map()
  function accessor(id) {
    const a = g.accessors[id]
    const v = g.bufferViews[a.bufferView]
    if (!caches.has(v)) {
      const e = v.extensions.EXT_meshopt_compression
      const data = new Uint8Array(e.count * e.byteStride)
      MeshoptDecoder.decodeGltfBuffer(
        data,
        e.count,
        e.byteStride,
        bin.subarray(e.byteOffset || 0, (e.byteOffset || 0) + e.byteLength),
        e.mode,
        e.filter,
      )
      caches.set(v, { data, stride: e.byteStride })
    }
    const { data, stride } = caches.get(v)
    const b = new DataView(data.buffer)
    const x = {
      5120: [1, 'getInt8'],
      5121: [1, 'getUint8'],
      5123: [2, 'getUint16'],
      5125: [4, 'getUint32'],
      5126: [4, 'getFloat32'],
    }[a.componentType]
    const read = (i, c = 0) => b[x[1]]((a.byteOffset || 0) + i * stride + x[0] * c, true)
    read.n = a.count
    return read
  }
  for (const node of g.nodes) {
    const label = select(node.name)
    if (!label) continue
    for (const part of g.meshes[node.mesh].primitives) {
      const tag = g.materials[part.material].name
      const pos = accessor(part.attributes.POSITION)
      const normal = accessor(part.attributes.NORMAL)
      const ao = accessor(part.attributes.COLOR_0)
      const indices = accessor(part.indices)
      const vertices = Array.from({ length: pos.n }, (_, i) => [
        pos(i, 0),
        pos(i, 1),
        pos(i, 2),
        normal(i, 0),
        normal(i, 1),
        normal(i, 2),
        ao(i),
      ])
      const faces = Array.from({ length: indices.n }, (_, i) => indices(i))
      const local = /^(arm|leg)/.test(label)
      for (const group of local ? pieces(vertices, faces) : [faces]) {
        const compact = new Map(),
          points = []
        const section = group.map(i => {
          if (!compact.has(i)) {
            compact.set(i, points.length)
            points.push([...vertices[i]])
          }
          return compact.get(i)
        })
        bind(label, tag, points, section)
      }
    }
  }
}
// A material can contain multiple solids (e.g. both sleeves and the
// shoulder pivot). Keep whole solids together on either side of a joint.
// Weld only for connectivity. Preserve split normals at machined edges.
function pieces(vertices, indices) {
  const welded = new Map(),
    groups = new Map()
  const root = vertices.map(([x, y, z], i) => {
    const key = [x, y, z].join(',')
    if (!welded.has(key)) welded.set(key, i)
    return welded.get(key)
  })
  function parent(i) {
    while (root[i] !== i) i = root[i]
    return i
  }
  for (let i = 0; i < indices.length; i += 3) {
    const a = parent(indices[i])
    root[parent(indices[i + 1])] = a
    root[parent(indices[i + 2])] = a
  }
  for (const i of indices) {
    const k = parent(i)
    if (!groups.has(k)) groups.set(k, [])
    groups.get(k).push(i)
  }
  return groups.values()
}

function bind(part, tag, points, faces) {
  const side = part.split('~')[0].at(-1)
  const s = side === 'R' ? 1 : -1
  let bone = part.replace('bib', '')
  let budget = 0
  if (part.startsWith('arm') || part.startsWith('hand')) {
    const a = s * body.splay,
      c = Math.cos(a),
      d = Math.sin(a)
    for (const v of points) {
      for (const k of [0, 3]) {
        const x = v[k],
          y = v[k + 1]
        v[k] = c * x + d * y
        v[k + 1] = c * y - d * x
      }
    }
    if (part.startsWith('arm')) {
      const low = Math.min(...points.map(v => v[1])) < -0.24
      bone = (low ? 'lower' : 'upper') + side
      if (low) for (const v of points) v[1] += body.elbow
      if (tag === 'sleeve') budget = low ? 38 : 48
      if (tag === 'steel') budget = 22
      if (tag === 'sleeve-cuff') budget = 18
    } else {
      // Both poses bind to one wrist after undoing the forearm splay.
      bone = 'hand' + side
      if (tag === 'hand') budget = 176
    }
  } else if (part.startsWith('leg')) {
    const ymin = Math.min(...points.map(v => v[1]))
    if (tag === 'cuffs') {
      bone = 'shin' + side
      for (const v of points) {
        v[1] += 0.2
        v[0] -= 0.01 * s
      }
      budget = 20
    } else if (tag === 'trousers' && ymin < -0.25) {
      bone = 'thigh' + side
      // Preserve the leg taper and highlights on both sides of the
      // knee. The top of the lower sleeve is inside the kneecap.
      const stretch = height =>
        points.map(([x, y, z, a, b, c, ao]) => {
          const n = 127 / Math.hypot(a, b / height, c)
          return [x - 0.01 * s, y * height, z, a * n, (b / height) * n, c * n, ao]
        })
      emit(part, tag, bone, stretch((body.thigh + 0.012) / 0.4), faces, 40)
      emit(part, tag, 'shin' + side, stretch((body.shin - 0.06) / 0.4), faces, 28)
      return
    } else if (ymin < -0.26) {
      bone = 'boot' + side
      for (const v of points) {
        v[0] -= s * (boot.center - body.hip)
        v[1] += body.hipHeight
        v[2] += boot.back
      }
      budget =
        tag === 'dark'
          ? 64
          : tag === 'boots'
            ? 60
            : tag === 'boot-edge'
              ? 20
              : tag === 'boot-welt' && ymin < -0.5
                ? 24
                : 0
    } else {
      bone = 'thigh' + side // hip snap
    }
  } else if (part === 'neck') {
    // The new collar is exported in torso space, just like render/dress.ts.
    bone = 'torso'
  } else if (part === 'head') {
    const width = Math.max(...points.map(v => v[0])),
      height = Math.max(...points.map(v => v[1]))
    assert.ok(Math.abs(width - 0.234) < 0.004 && Math.abs(height - 0.405) < 0.003, 'Expected the Snapyard C+T figure')
    budget = 204
  } else if (part === 'hat' || part === 'ears' || part === 'hair') {
    bone = 'head'
    if (part === 'ears') budget = 48
    if (part === 'hair') budget = 132
    if (part === 'hat') budget = { main: 166, dark: 178, trim: 64, glow: 20 }[tag] || 0
  } else if (part === 'torso' && tag === 'shirt') budget = 112
  else if (part === 'hips' && tag === 'trousers') budget = 56
  else if (part === 'hips' && tag === 'boots') budget = 24
  else if (part === 'bibtorso' && tag === 'trim') budget = 94
  else if (part === 'bibtorso' && tag === 'main') budget = 18
  emit(part, tag, bone, points, faces, budget)
}

function emit(part, tag, bone, points, indices, budget) {
  const encode = (vs, ids, low, label = part, joint = bone) => {
    const row = Buffer.alloc(vs.length * 10 + ids.length * 2)
    for (const [i, v] of vs.entries()) {
      for (let j = 0; j < 3; j++) {
        row.writeInt16LE(Math.round(v[j] * 25000), 10 * i + 2 * j)
        row.writeInt8(Math.max(-127, Math.min(127, Math.round(v[j + 3]))), 10 * i + 6 + j)
      }
      row.writeUInt8(v[6], 10 * i + 9)
    }
    for (let i = 0; i < ids.length; i++) row.writeUInt16LE(ids[i], 10 * vs.length + 2 * i)
    sections.push([label, tag, joint, vs.length, ids.length, low])
    bytes.push(row)
    if (low) far += ids.length / 3
    else {
      verts += vs.length
      tris += ids.length / 3
    }
  }
  encode(points, indices, 0)
  // Mirror one reduction so both distant gloves keep the same knuckles.
  if (!budget || bone === 'handL') return
  // Offline reduction for long shots. Keep the same bone, skin tone,
  // hat, bib and boot silhouette. Never swap to a different kind of toy.
  const xyz = Float32Array.from(points.flatMap(p => p.slice(0, 3)))
  const [smaller] = MeshoptSimplifier.simplify(Uint32Array.from(indices), xyz, 3, 3 * budget, 0.38, [
    'Permissive',
    'Prune',
  ])
  if (smaller.length === 0) return
  const use = Array.from(new Set(smaller)),
    remap = new Map(use.map((i, j) => [i, j]))
  const reduced = use.map(i => points[i])
  const triangles = smaller.map(i => remap.get(i))
  encode(reduced, triangles, 1)
  if (bone === 'handR') {
    const mirrored = reduced.map(([x, y, z, a, b, c, ao]) => [-x, y, z, -a, b, c, ao])
    // Reflecting X reverses the winding of each triangle.
    encode(mirrored, triangles.slice().reverse(), 1, part.replace('handR', 'handL'), 'handL')
  }
}
file('figure', n => n)
file('wardrobe/helmets', n => n === 'head/hardhat@head' && 'hat')
file('wardrobe/hair', n => n === 'hair/curls~low@head' && 'hair')
file('wardrobe/outfits', n => n.includes('dungarees@') && 'bib' + n.split('@')[1])
for (const part of [
  'head',
  'neck',
  'torso',
  'armL',
  'armR',
  'handL~open',
  'handR~open',
  'handL~closed',
  'handR~closed',
  'hat',
  'bibtorso',
  'bibhips',
  'hair',
]) {
  assert.ok(
    sections.some(row => row[0] === part),
    'Missing figure section: ' + part,
  )
}
// Count the most expensive pair on screen. The open and gripped
// versions of a glove are mutually exclusive.
function visibleTriangles(low) {
  const count = part =>
    sections.reduce((n, [p, , , , m, distant]) => n + (distant === low && p === part ? m / 3 : 0), 0)
  let n = low ? far : tris
  for (const side of ['handL', 'handR']) n -= Math.min(count(side + '~open'), count(side + '~closed'))
  return n
}
tris = visibleTriangles(0)
far = visibleTriangles(1)
assert.ok(far < 2500 && far > 600, 'Check the far figure budget: ' + far)
// The sections go beside the other baked files. The module says what each one is, in the order they lie in.
const data = gzipSync(Buffer.concat(bytes), { level: 9 })
const fileText = [
  '// Generated by tools/pack-builder.mjs from Snapyard’s C+T figure and work clothes.',
  '// The parts in art/builder.binz: part, color, bone, vertices, indices, and 1 for the one seen from far away.',
  '// prettier-ignore',
  'export const layout = [',
  ...sections.map(row => '  ' + JSON.stringify(row) + ','),
  ']',
  '',
].join('\n')
const client = process.env.LOST_HEART_CLIENT
  ? resolve(process.env.LOST_HEART_CLIENT)
  : fileURLToPath(new URL('../client', import.meta.url))
writeFileSync(resolve(client, 'builder-shape.mjs'), fileText)
writeFileSync(resolve(client, '../art/builder.binz'), data)
console.log('Builder', verts, 'vertices,', tris, 'triangles,', far, 'distant triangles,', data.length, 'bytes')
