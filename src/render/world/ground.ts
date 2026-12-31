import * as THREE from 'three'
import { GRID, Ground, HALF, TILE, type Terrain } from '../../core/terrain.ts'
import { PLATE } from '../../core/units.ts'
import { paletteFor } from '../palette.ts'

const RCHUNKS = 16,
  RCHUNK = GRID / RCHUNKS

/** sRGB byte triples for each palette color. */
function triples(from: Record<number, number[]>) {
  const c = new THREE.Color(),
    out: Record<number, [number, number, number][]> = {}
  for (const [k, hexes] of Object.entries(from))
    out[Number(k)] = hexes.map(h => {
      c.setHex(h).convertLinearToSRGB()
      return [c.r * 255, c.g * 255, c.b * 255]
    })
  return out
}

/** The color and the height of every tile, as pictures for the shaders. */
export function maps(t: Terrain) {
  const SRGB_PALETTE = triples(paletteFor(t.island))
  const n = GRID * GRID
  const colors = new Uint8Array(n * 4)
  const heightsHalf = new Uint16Array(n)
  const ground = t.ground,
    level = t.level

  let minL = 32767,
    maxL = -32768
  for (let k = 0; k < n; k++) {
    const l = level[k]
    if (l < minL) minL = l
    if (l > maxL) maxL = l
  }
  const lut = new Uint16Array(maxL - minL + 1)
  for (let l = minL; l <= maxL; l++) lut[l - minL] = THREE.DataUtils.toHalfFloat(l * PLATE)

  for (let j = 0; j < GRID; j++) {
    const b = j >> 1,
      row = j * GRID
    const yardJ = Math.floor((j + 1) / 5)
    for (let i = 0; i < GRID; i++) {
      const k = row + i,
        g = ground[k],
        list = SRGB_PALETTE[g]
      const a = i >> 1
      let pick: number
      if (g === Ground.Yard) {
        pick = (Math.floor((i + 1) / 5) + yardJ) & 1
      } else {
        const hv = Math.sin(a * 127.1 + b * 311.7) * 43758.5453
        const h1 = hv - Math.floor(hv)
        pick = Math.floor(h1 * Math.sqrt(h1) * list.length)
      }
      const rgb = list[pick]
      let v = 1
      if (g !== Ground.Yard) {
        const hv2 = Math.sin((b + 9) * 127.1 + a * 311.7) * 43758.5453
        v = 0.96 + (hv2 - Math.floor(hv2)) * 0.08
      }
      const o = k * 4
      const r = rgb[0] * v,
        gr = rgb[1] * v,
        bl = rgb[2] * v
      colors[o] = r > 255 ? 255 : r
      colors[o + 1] = gr > 255 ? 255 : gr
      colors[o + 2] = bl > 255 ? 255 : bl
      colors[o + 3] = g === Ground.Road ? 0 : 255
      heightsHalf[k] = lut[level[k] - minL]
    }
  }
  const color = new THREE.DataTexture(colors, GRID, GRID)
  color.colorSpace = THREE.SRGBColorSpace
  color.magFilter = THREE.NearestFilter
  color.minFilter = THREE.LinearMipmapLinearFilter
  color.generateMipmaps = true
  color.anisotropy = 8
  color.needsUpdate = true
  const height = new THREE.DataTexture(heightsHalf, GRID, GRID, THREE.RedFormat, THREE.HalfFloatType)
  height.magFilter = height.minFilter = THREE.LinearFilter
  height.needsUpdate = true
  return { color, height }
}

/** The ground itself, the shadow it throws far off, and the road. */
export function drawLand(scene: THREE.Scene, t: Terrain, ground: THREE.Material, road: THREE.Material) {
  // 16x16 render chunks (33.6 m) packed into two static BatchedMeshes on Layer 4 (main pass + Cascades 0-1):
  // tight per-chunk frustum culling without adding per-chunk draw calls; deep seabed below -3.64 m is flattened.
  type Chunk = ReturnType<Terrain['regionGeometry']>
  const castChunks: Chunk[] = [],
    flatChunks: Chunk[] = []
  for (let j = 0; j < RCHUNKS; j++)
    for (let i = 0; i < RCHUNKS; i++) {
      const g = t.regionGeometry(i * RCHUNK, j * RCHUNK, RCHUNK, -26)
      if (g.top < -3.6) continue
      ;(g.hasShadowRiser ? castChunks : flatChunks).push(g)
    }
  const pack = (chunks: Chunk[], castShadow: boolean) => {
    if (!chunks.length) return
    let verts = 0,
      idx = 0
    for (const g of chunks) {
      verts += g.vertexCount
      idx += g.indices.length
    }
    const bm = new THREE.BatchedMesh(chunks.length, verts, idx, ground)
    bm.perObjectFrustumCulled = true
    bm.sortObjects = false
    bm.frustumCulled = false
    bm.receiveShadow = true
    bm.castShadow = castShadow
    bm.layers.set(4)
    bm.matrixAutoUpdate = false
    for (const g of chunks) {
      const geo = new THREE.BufferGeometry()
      geo.setAttribute('position', new THREE.BufferAttribute(g.positions, 3))
      geo.setAttribute('normal', new THREE.BufferAttribute(g.normals, 3, true))
      geo.setIndex(new THREE.BufferAttribute(g.indices, 1))
      geo.computeBoundingSphere()
      bm.addInstance(bm.addGeometry(geo))
      geo.dispose()
    }
    scene.add(bm)
  }
  pack(castChunks, true)
  pack(flatChunks, false)

  // Coarse 1-draw-call island shadow proxy on Layer 5 (Cascade 2: 51m-150m).
  const cg = t.coarseShadowGeometry(4),
    cgeo = new THREE.BufferGeometry()
  cgeo.setAttribute('position', new THREE.BufferAttribute(cg.positions, 3))
  cgeo.setIndex(new THREE.BufferAttribute(cg.indices, 1))
  cgeo.computeBoundingSphere()
  const coarseMesh = new THREE.Mesh(cgeo, new THREE.MeshBasicMaterial({ name: 'ground-shadow' }))
  coarseMesh.castShadow = true
  coarseMesh.receiveShadow = false
  coarseMesh.layers.set(5)
  coarseMesh.matrixAutoUpdate = false
  scene.add(coarseMesh)

  const rg = t.roadGeometry(),
    geo = new THREE.BufferGeometry()
  geo.setAttribute('position', new THREE.BufferAttribute(rg.positions, 3))
  geo.setAttribute('uv', new THREE.BufferAttribute(rg.uvs, 2))
  geo.setIndex(new THREE.BufferAttribute(rg.indices, 1))
  geo.computeVertexNormals()
  const ribbon = new THREE.Mesh(geo, road)
  ribbon.receiveShadow = true
  ribbon.frustumCulled = false
  ribbon.matrixAutoUpdate = false
  scene.add(ribbon)
}

/** Past the edge of the map the land runs on to the horizon, coarser and out of reach. */
export function beyond(scene: THREE.Scene, terrain: Terrain, color: string) {
  const pos: number[] = [],
    idx: number[] = [],
    n = 200,
    rings = 34,
    edge = HALF - TILE
  for (let j = 0; j <= rings; j++)
    for (let i = 0; i < n; i++) {
      // Square rings that start exactly along the edge of the map.
      const a = (i / n) * 4,
        side = Math.floor(a),
        f = (a - side) * 2 - 1,
        d = edge + (j / rings) ** 1.7 * 1500
      const [x, z] = side === 0 ? [f * d, -d] : side === 1 ? [d, f * d] : side === 2 ? [-f * d, d] : [-d, -f * d]
      pos.push(x, terrain.raw(x, z) - (j ? 0 : 0.6), z)
      if (j < rings) {
        const p = j * n + i,
          q = j * n + ((i + 1) % n)
        idx.push(p, q, p + n, q, q + n, p + n)
      }
    }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
  g.setIndex(idx)
  g.computeVertexNormals()
  const m = new THREE.MeshStandardMaterial({
    name: 'far-dunes',
    color,
    roughness: 0.8,
    side: THREE.DoubleSide,
    normalMap: null,
  })
  const mesh = new THREE.Mesh(g, m)
  mesh.receiveShadow = true
  mesh.frustumCulled = false
  mesh.matrixAutoUpdate = false
  scene.add(mesh)
  return m
}
