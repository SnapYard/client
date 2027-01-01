// The familiar Snapyard figure uses one rigid bone per moving toy piece.
// Shapes and baked vertex shading come from the project's own Blender files.
import * as T from 'three'
import { layout } from './builder-shape.mjs'
import { loadScene } from './scenery.mjs'
import { seats } from './mesh.mjs'
import { pin } from './sculpt.mjs'
import { portrait } from './portrait.mjs'
let source, coming
/** Fetches the shapes. No figure can be made before, and a try that failed can be made again. */
export function loadFigure() {
  coming ??= loadScene('builder').then(
    data => {
      source = new DataView(data)
    },
    error => {
      coming = undefined
      throw error
    },
  )
  return coming
}
export const names = [
  'hips',
  'torso',
  'head',
  'eyes',
  'thighL',
  'shinL',
  'bootL',
  'thighR',
  'shinR',
  'bootR',
  'upperL',
  'lowerL',
  'handL',
  'upperR',
  'lowerR',
  'handR',
  'gaiterL',
  'gaiterR',
]
const c = new T.Color()
// The self-contained lab rig also accepts the palettes sent by older open pier tabs.
const dyes = new URLSearchParams(globalThis.location?.hash.slice(1)).get('builder')
const kit = /^([0-9a-f]{6}){10}$/i.test(dyes) ? dyes.match(/.{6}/g).map(c => parseInt(c, 16)) : []
const skins = [kit[0] ?? 0xf2b27a, 0x975332, 0xf5a067, 0xca7951]
const helmets = [kit[2] ?? 0xf9bd04, 0xdd7561, 0x78bdde, 0x7bde90]
const tones = [kit[6] ?? 0x1c3f78, 0x453964, 0x3e4b6b, 0x35596b]
const hard = new T.MeshPhongMaterial({ vertexColors: true, specular: 0x434655, shininess: 38 })
// Six sides preserve the tiny pin silhouettes on the distant figure.
const farPin = new T.CylinderGeometry(0.5, 0.5, 1, 6)
const models = []
function figure(id, low, grip) {
  const skin = skins[id],
    accent = [kit[4] ?? 0xf07008, seats[1], seats[0], seats[3]][id],
    blue = tones[id],
    hat = helmets[id],
    trim = id ? blue : (kit[5] ?? 0x1c3f78),
    boots = id ? 0x7d4833 : (kit[9] ?? 0x5e3218),
    hand = [kit[8] ?? 0x565b60, 0x3a304a, 0x4c3841, 0x2f4240][id]
  const colors = {
    skin,
    hand,
    'hand-seam': new T.Color(hand).multiplyScalar(0.53),
    shirt: accent,
    sleeve: accent,
    'sleeve-cuff': id ? 0xffe3af : accent,
    trousers: blue,
    cuffs: id ? 0x4c799e : (kit[7] ?? 0x0b57ae),
    seam: 0x122f4f,
    boots,
    'boot-welt': new T.Color(boots).multiplyScalar(1.53),
    'boot-edge': new T.Color(boots).multiplyScalar(0.54),
    dark: 0x202c3a,
    gold: 0xfdb637,
    steel: 0xa4c3d7,
    leather: 0x76402b,
    white: 0xfff5da,
    glow: 0xfff5cd,
    red: 0xe15339,
  }
  const pos = [],
    normal = [],
    ink = [],
    index = [],
    zone = [],
    weights = []
  const painted = (part, tag) => {
    if (part === 'hair') return id ? 0x45272a : (kit[1] ?? 0x5e3218)
    if (part === 'hat') return tag === 'main' ? hat : tag === 'trim' ? (kit[3] ?? 0xf2f1ec) : colors[tag]
    if (tag === 'trim' || tag === 'main') return tag === 'trim' ? trim : accent
    return colors[tag] || 0xced9e3
  }
  function add(b, x, y, z, nx, ny, nz, ao = 1, shaft = 0) {
    pos.push(x, y, z)
    normal.push(nx, ny, nz)
    ink.push(c.r * ao, c.g * ao, c.b * ao)
    // The foot stays rigid. Only the leather above the ankle flexes.
    const share = shaft ? Math.round(255 * Math.min(1, Math.max(0, (y - 0.125) / 0.113))) : 0
    zone.push(b, shaft, 0, 0)
    weights.push(255 - share, share, 0, 0)
  }
  let cursor = 0,
    first,
    end
  for (const [part, tag, bone, n, m, far] of layout) {
    // Empty hands curl loosely. The other mesh closes the same five
    // fingers around a grip. Never put one glove on top of the other.
    const held = bone === 'handL' ? grip & 1 : grip & 2
    if (!!far !== low || (part.includes('~') && part.endsWith('~closed') !== !!held)) {
      cursor += 10 * n + 2 * m
      continue
    }
    const slot = names.indexOf(bone)
    const shaft = bone.startsWith('boot') ? names.indexOf('gaiter' + bone.at(-1)) : 0
    if (slot < 0) throw new Error('Missing bone ' + bone)
    const offset = pos.length / 3
    c.set(painted(part, tag))
    for (let j = 0; j < n; j++) {
      const x = source.getInt16(cursor, true) / 25000,
        y = source.getInt16(cursor + 2, true) / 25000,
        z = source.getInt16(cursor + 4, true) / 25000
      const a = source.getInt8(cursor + 6) / 127,
        b = source.getInt8(cursor + 7) / 127,
        d = source.getInt8(cursor + 8) / 127
      const ao = source.getUint8(cursor + 9) / 255
      add(slot, x, y, z, a, b, d, 0.41 + 0.59 * Math.sqrt(ao), shaft)
      cursor += 10
    }
    if (part === 'head') {
      first = index.length
      end = first + m
    }
    for (let j = 0; j < m; j++) {
      index.push(offset + source.getUint16(cursor, true))
      cursor += 2
    }
  }
  function shape(target, g, color, x, y, z, w, h, d, ax = 0, ay = 0, az = 0) {
    const p = new T.Vector3(),
      n = p.clone(),
      q = new T.Quaternion().setFromEuler(new T.Euler(ax, ay, az, 'YXZ'))
    const base = pos.length / 3,
      attr = g.attributes
    const slot = names.indexOf(target)
    c.set(color)
    for (let j = 0; j < attr.position.count; j++) {
      p.fromBufferAttribute(attr.position, j)
      p.set(p.x * w, p.y * h, p.z * d).applyQuaternion(q)
      n.fromBufferAttribute(attr.normal, j)
      n.set(n.x / w, n.y / h, n.z / d)
        .normalize()
        .applyQuaternion(q)
      add(slot, x + p.x, y + p.y, z + p.z, n.x, n.y, n.z)
    }
    for (const i of g.index.array) index.push(base + i)
  }
  // Hinge pins between the articulated halves. The cuffs, gloves, knee
  // pads, boot shafts, clothes and hip/shoulder snaps are real C+T parts.
  const hinge = low ? farPin : pin
  for (const side of ['L', 'R']) {
    shape('shin' + side, hinge, blue, 0, 0, 0, 0.173, 0.156, 0.173, 0, 0, Math.PI / 2)
    shape('lower' + side, hinge, accent, 0, 0, 0, 0.124, 0.108, 0.124, 0, 0, Math.PI / 2)
  }
  portrait({
    pos,
    index,
    first,
    end,
    id,
    low,
    pigment: tone => c.set(tone),
    vertex: (blink, ...v) => add(names.indexOf(blink ? 'eyes' : 'head'), ...v),
  })
  const g = new T.BufferGeometry()
  const attr = (name, arr, n) => g.setAttribute(name, new T.Float32BufferAttribute(arr, n))
  attr('position', pos, 3)
  attr('normal', normal, 3)
  attr('color', ink, 3)
  g.setAttribute('skinIndex', new T.Uint8BufferAttribute(zone, 4))
  g.setAttribute('skinWeight', new T.Uint8BufferAttribute(weights, 4, true))
  g.setIndex(index)
  return g
}
export function doll(parent, id, low = false) {
  let grip = 0
  const geometry = () => (models[id + (low ? 4 : 0) + 8 * grip] ??= figure(id, low, grip))
  const obj = new T.SkinnedMesh(geometry(), hard)
  const bones = names.map(name => {
    const b = new T.Bone()
    b.name = name
    obj.add(b)
    return b
  })
  obj.bind(new T.Skeleton(bones))
  obj.frustumCulled = false
  obj.castShadow = obj.receiveShadow = true
  parent.add(obj)
  return {
    obj,
    grasp(left, right) {
      const next = (left ? 1 : 0) + (right ? 2 : 0)
      if (next === grip) return
      grip = next
      obj.geometry = geometry()
    },
    detail(flag) {
      low = !flag
      obj.geometry = geometry()
      obj.castShadow = obj.receiveShadow = flag
    },
    joints: Object.fromEntries(bones.map(b => [b.name, b])),
    dispose() {
      obj.skeleton.dispose()
      obj.removeFromParent()
    },
  }
}
