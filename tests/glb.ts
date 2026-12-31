import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js'

// What can be known about a model without Blender: that it is built the way ours are, holds nothing else, and cannot stop the game.
// Whether it looks as its recipe says can only be seen, or known by building it again: docs/maintaining.md.

interface Packed {
  byteOffset?: number
  byteLength: number
  byteStride: number
  count: number
  mode: string
  filter?: string
}
interface Gltf {
  asset: { generator?: string }
  extensionsRequired?: string[]
  nodes: { name: string; mesh: number }[]
  meshes: { primitives: { attributes: Record<string, number>; indices?: number }[] }[]
  accessors: {
    bufferView: number
    count: number
    type: string
    componentType: number
    min?: number[]
    max?: number[]
  }[]
  bufferViews: { extensions: { EXT_meshopt_compression: Packed } }[]
}

/** Every name that our models use for something, wherever it stands. An address, a picture, a script or a remark would be another. */
const WORDS = new Set(
  `asset generator version scene scenes name nodes mesh translation materials doubleSided pbrMetallicRoughness baseColorFactor
  metallicFactor roughnessFactor meshes primitives attributes indices material mode POSITION NORMAL COLOR_0 TEXCOORD_0 _WHENCE
  _WHITHER accessors bufferView componentType count max min type normalized bufferViews buffer byteOffset byteLength byteStride
  target extensions EXT_meshopt_compression filter buffers fallback extensionsUsed extensionsRequired`.split(/\s+/),
)
/** What Blender 5.3.1 writes into a model. With another version the same recipe gives other bytes. */
const MAKER = 'Khronos glTF Blender I/O v5.3.43'
const SIZES: Record<number, number> = { 5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4 },
  COMPONENTS: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 },
  /** What it may take in memory once it is unpacked. A few bytes can be packed so that they become gigabytes. */
  MOST = 2 ** 27

function strange(v: unknown, out = new Set<string>()): Set<string> {
  if (Array.isArray(v)) for (const x of v) strange(x, out)
  else if (v && typeof v === 'object')
    for (const [k, x] of Object.entries(v)) {
      if (!WORDS.has(k)) out.add(k.slice(0, 40))
      strange(x, out)
    }
  else if (typeof v === 'string' && !/^[\w .,/#@:~+-]{0,80}$/.test(v)) out.add(v.slice(0, 40))
  else if (typeof v === 'number' && !Number.isFinite(v)) out.add(String(v))
  return out
}

/** What is wrong with a model file, or nothing. `heaviest` is how many points it may have. */
export async function faults(glb: Buffer, heaviest = Infinity): Promise<string[]> {
  if (glb.length < 28 || glb.toString('latin1', 0, 4) !== 'glTF' || glb.readUInt32LE(4) !== 2) return ['is no model']
  const long = glb.readUInt32LE(12),
    at = 20 + long
  if (glb.readUInt32LE(8) !== glb.length || glb.toString('latin1', 16, 20) !== 'JSON' || at + 8 > glb.length)
    return ['is cut short, or longer than it says']
  if (glb.readUInt32LE(at) !== glb.length - at - 8 || glb.toString('latin1', at + 4, at + 8) !== 'BIN\0')
    return ['has more in it than a model']
  let g: Gltf
  try {
    g = JSON.parse(glb.toString('utf8', 20, at)) as Gltf
  } catch {
    return ['cannot be read']
  }
  if (g.asset?.generator !== MAKER)
    return [`was not built with Blender 5.3.1: it says ${String(g.asset?.generator).slice(0, 60)}`]
  const odd = strange(g)
  if (odd.size) return [`says things that no model of ours says: ${[...odd].slice(0, 5).join(', ')}`]
  try {
    return await inside(g, glb.subarray(at + 8), heaviest)
  } catch (e) {
    return [`cannot be unpacked: ${(e as Error).message}`]
  }
}

async function inside(g: Gltf, bytes: Buffer, heaviest: number) {
  const views = g.bufferViews.map(v => v.extensions.EXT_meshopt_compression),
    whole = views.reduce((n, v) => n + v.count * v.byteStride, 0),
    out: string[] = []
  if (!(whole <= MOST)) return ['is too big once it is unpacked']
  // Its parts lie side by side, each on a multiple of four. Anything between them is read by nobody.
  let end = 0
  for (const v of [...views].sort((a, b) => (a.byteOffset ?? 0) - (b.byteOffset ?? 0))) {
    const from = v.byteOffset ?? 0
    if (from < end || from - end > 3 || bytes.subarray(end, from).some(b => b)) out.push('has bytes that nobody reads')
    end = from + v.byteLength
  }
  if (end > bytes.length || bytes.length - end > 3 || bytes.subarray(end).some(b => b))
    out.push('has bytes that nobody reads at its end')
  if (out.length) return [...new Set(out)]

  await MeshoptDecoder.ready
  const open = (i: number) => {
      const a = g.accessors[i],
        v = views[a.bufferView],
        parts = COMPONENTS[a.type],
        each = SIZES[a.componentType] * parts
      if (a.count !== v.count || !(each <= v.byteStride)) throw new Error('a list is not as long as it says')
      const to = new Uint8Array(v.count * v.byteStride)
      MeshoptDecoder.decodeGltfBuffer(
        to,
        v.count,
        v.byteStride,
        bytes.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength),
        v.mode,
        v.filter,
      )
      return { a, parts, step: v.byteStride, data: new DataView(to.buffer) }
    },
    names = g.nodes.map(n => n.name)
  let points = 0
  if (new Set(names).size !== names.length) out.push('has two things of one name')
  for (const p of g.meshes.flatMap(m => m.primitives)) {
    const { a, step, data } = open(p.attributes.POSITION)
    points += a.count
    if (a.componentType !== 5126 || a.type !== 'VEC3') throw new Error('its points are kept another way')
    for (let i = 0; i < a.count; i++)
      for (let c = 0; c < 3; c++) {
        const x = data.getFloat32(i * step + c * 4, true)
        // It says how far it reaches, and what is out of sight goes by that. Packing moves a point by less than a millimeter or so.
        if (!(x >= a.min![c] - 0.01 && x <= a.max![c] + 0.01))
          throw new Error('a point lies outside what it says it fills')
      }
    for (const [name, i] of Object.entries(p.attributes))
      if (name !== 'POSITION' && open(i).a.count !== a.count) throw new Error(`${name} is not there for every point`)
    if (p.indices === undefined) continue
    const corners = open(p.indices)
    if (corners.a.count % 3 || ![5123, 5125].includes(corners.a.componentType))
      throw new Error('its triangles do not add up')
    for (let i = 0; i < corners.a.count; i++) {
      const k =
        corners.a.componentType === 5123
          ? corners.data.getUint16(i * corners.step, true)
          : corners.data.getUint32(i * corners.step, true)
      if (k >= a.count) throw new Error('a triangle has a corner that is not there')
    }
  }
  if (points > heaviest) out.push(`has ${points} points, and ${heaviest} is the most for one of its kind`)
  return out
}
