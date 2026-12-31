import * as THREE from 'three'
import { HALF, type Terrain } from '../../core/terrain.ts'
import { RADIUS } from '../../core/terrain/offshore.ts'
import { CELL, FAR, SAND_CHUNK, type Sand } from '../../core/terrain/sand.ts'
import { Ground } from '../../core/terrain/grid.ts'
import { paletteFor } from '../palette.ts'
import { patch, WORLD_VERTEX } from '../shaders.ts'

const SIZE = CELL * SAND_CHUNK,
  /** Every so many nodes for the sand that is always there. Finer chunks take its place near the camera. */
  FARTHEST = 4,
  /** How much is made in one frame at most, once the first of it is there. */
  PER_FRAME = 5,
  /** How far a chunk may fall behind before it is dropped, in meters. */
  SLACK = 24
/** Finer sand, and how near the camera it has to be. At step 1 it is exactly what wheels and feet stand on. */
const TIERS = [
  { step: 1, within: 170, room: [545, 1920], slots: 90 },
  { step: 2, within: 380, room: [209, 768], slots: 330 },
] as const

/** Smooth sand in the island's own colors, with ripples across the wind and no studs: nothing can be built on it. */
export function sandMaterial(t: Terrain, detail: THREE.Texture) {
  const m = new THREE.MeshStandardMaterial({ name: 'sand', roughness: 0.6 }),
    [a, b, c] = paletteFor(t.island)[Ground.Sand].map(h => new THREE.Color(h)),
    // The shares in which the island's tiles have these colors, so that it looks the same from afar.
    mean = a
      .clone()
      .multiplyScalar(0.48)
      .add((b ?? a).clone().multiplyScalar(0.28))
      .add((c ?? a).clone().multiplyScalar(0.24)),
    [wx, wz] = t.island.heights.dunes?.wind ?? [1, 0],
    wind = new THREE.Vector2(wx, wz).normalize(),
    lands = [new THREE.Vector3(0, 0, HALF), ...t.offshore.map(o => new THREE.Vector3(o.x, o.z, RADIUS))]
  return patch(m, 'open-sand', s => {
    Object.assign(s.uniforms, {
      uDetail: { value: detail },
      uSand: { value: mean },
      uWind: { value: wind },
      uLands: { value: lands },
    })
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWorld; varying vec3 vWorldN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n vWorldN = normal;')
      .replace('#include <project_vertex>', `#include <project_vertex>\n${WORLD_VERTEX}`)
    s.fragmentShader = s.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform sampler2D uDetail; uniform vec3 uSand; uniform vec2 uWind; varying vec3 vWorld; varying vec3 vWorldN; vec3 gBend; float gAo;
        uniform vec3 uLands[${lands.length}]; float gSteps;
        float speck(vec2 p) {
          vec3 q = fract(vec3(p.xyx) * 0.1031);
          q += dot(q, q.yzx + 33.33);
          return fract((q.x + q.y) * q.z);
        }
        float lump(vec2 p) {
          vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(speck(i), speck(i + vec2(1.0, 0.0)), f.x), mix(speck(i + vec2(0.0, 1.0)), speck(i + 1.0), f.x), f.y) - 0.5;
        }`,
      )
      .replace(
        '#include <color_fragment>',
        `
        vec3 wn = normalize(vWorldN);
        float away = length(vViewPosition), broad = lump(vWorld.xz * 0.021), patchy = lump(vWorld.xz * 0.13 + broad * 3.0);
        diffuseColor.rgb = uSand * (1.0 + 0.09 * broad + 0.06 * patchy * smoothstep(260.0, 60.0, away));
        // Loose sand that has just slid down is a little deeper in color.
        diffuseColor.rgb *= mix(vec3(1.0), vec3(0.95, 0.9, 0.84), smoothstep(0.035, 0.12, 1.0 - wn.y));
        // The wind leaves ripples on the gentle side of every dune, and none where the sand slides.
        vec2 across = vec2(-uWind.y, uWind.x);
        float along = dot(vWorld.xz, uWind) * 1.7 + 1.5 * lump(vec2(dot(vWorld.xz, across) * 0.33, dot(vWorld.xz, uWind) * 0.12)) + 0.5 * patchy;
        float wide = fwidth(along), wave = fract(along), rib = wave < 0.68 ? wave / 0.68 : (1.0 - wave) / 0.32;
        float show = smoothstep(0.42, 0.1, wide) * smoothstep(0.075, 0.03, 1.0 - wn.y) * (0.72 + patchy);
        float lean = wave < 0.68 ? -0.09 : 0.2;
        lean *= smoothstep(0.0, 0.1, wave) * smoothstep(1.0, 0.94, wave) * smoothstep(0.0, 0.07, abs(wave - 0.68));
        gBend = vec3(uWind.x, 0.0, uWind.y) * lean * show;
        gAo = 0.93 - 0.11 * show * (1.0 - rib);
        // Next to an island the light falls as it does on the island's steps, or a slope in shade would end in a hard line.
        float border = 1e5;
        for (int i = 0; i < ${lands.length}; i++) {
          vec2 off = abs(vWorld.xz - uLands[i].xy) - uLands[i].z;
          border = min(border, length(max(off, 0.0)));
        }
        gSteps = 1.0;
        if (border < 60.0) {
          vec3 sun = inverseTransformDirection(directionalLights[0].direction, viewMatrix), eye = normalize(cameraPosition - vWorld);
          vec2 rise = wn.xz / wn.y, side = max(rise * eye.xz, 0.0), lit = max(sign(rise) * sun.xz, 0.0);
          float top = max(eye.y, 0.01), steps = (top * sun.y + dot(side, lit)) / (top + side.x + side.y);
          gAo *= mix((top + 0.75 * (side.x + side.y)) / (top + side.x + side.y), 1.0, smoothstep(0.0, 60.0, border));
          gSteps = mix(clamp(steps / max(dot(wn, sun), 0.05), 0.15, 1.25), 1.0, smoothstep(0.0, 60.0, border));
        }`,
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `
        vec3 grain = texture2D(uDetail, vWorld.xz * 0.31).xyz - 0.5, dust = texture2D(uDetail, vWorld.xz * 1.9).xyz - 0.5;
        float roughnessFactor = clamp(roughness + grain.z * 0.2, 0.3, 1.0);`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `
        normal = normalize(normal + mat3(viewMatrix) * (gBend + vec3(grain.x + dust.x, 0.0, grain.y + dust.y) * 0.16 * smoothstep(40.0, 4.0, away)));`,
      )
      .replace(
        '#include <aomap_fragment>',
        'reflectedLight.indirectDiffuse *= gAo; reflectedLight.indirectSpecular *= gAo * 0.8; reflectedLight.directDiffuse *= gSteps * mix(0.35, 1.0, gAo); reflectedLight.directSpecular *= gAo;',
      )
  }) as THREE.MeshStandardMaterial
}

/** Which way the sand faces, from the full detail whatever the mesh has, so that shading never changes with distance. */
function normals(positions: Float32Array, height: (x: number, z: number) => number, reach: (n: number) => number) {
  const out = new Float32Array(positions.length)
  for (let k = 0; k < out.length; k += 3) {
    const x = positions[k],
      z = positions[k + 2],
      e = reach(k / 3),
      dx = height(x - e, z) - height(x + e, z),
      dz = height(x, z - e) - height(x, z + e),
      l = Math.hypot(dx, 2 * e, dz)
    out[k] = dx / l
    out[k + 1] = (2 * e) / l
    out[k + 2] = dz / l
  }
  return out
}
function shape(positions: Float32Array, normal: Float32Array, index: Uint32Array) {
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.BufferAttribute(positions, 3))
  g.setAttribute('normal', new THREE.BufferAttribute(normal, 3))
  g.setIndex(new THREE.BufferAttribute(index, 1))
  g.computeBoundingSphere()
  return g
}
function batch(scene: THREE.Scene, material: THREE.Material, chunks: number, vertices: number, indices: number) {
  const mesh = new THREE.BatchedMesh(chunks, vertices, indices, material)
  mesh.sortObjects = false
  mesh.frustumCulled = false
  mesh.receiveShadow = true
  mesh.matrixAutoUpdate = false
  mesh.layers.set(4)
  scene.add(mesh)
  return mesh
}

/** One size of finer chunk: a fixed number of places in one mesh, used again and again. */
class Tier {
  readonly step: number
  readonly within: number
  readonly mesh: THREE.BatchedMesh
  /** The place of each chunk that is drawn, by its key. */
  readonly drawn = new Map<number, number>()
  private readonly free: number[] = []
  private readonly room: readonly [number, number]
  private made = 0
  private readonly slots: number
  constructor(scene: THREE.Scene, material: THREE.Material, t: (typeof TIERS)[number]) {
    this.step = t.step
    this.within = t.within
    this.room = t.room
    this.slots = t.slots
    this.mesh = batch(scene, material, t.slots, t.slots * t.room[0], t.slots * t.room[1])
  }
  get full() {
    return !this.free.length && this.made >= this.slots
  }
  put(key: number, g: THREE.BufferGeometry) {
    let n = this.free.pop()
    if (n === undefined) {
      n = this.mesh.addInstance(this.mesh.addGeometry(g, ...this.room))
      this.made++
    } else {
      this.mesh.setGeometryAt(n, g)
      this.mesh.setVisibleAt(n, true)
    }
    this.drawn.set(key, n)
  }
  drop(key: number) {
    const n = this.drawn.get(key)
    if (n === undefined) return
    this.mesh.setVisibleAt(n, false)
    this.drawn.delete(key)
    this.free.push(n)
  }
}

interface Chunk {
  /** Its place in the coarse mesh, its number each way, and its middle. */
  n: number
  i: number
  j: number
  x: number
  z: number
  /** Cut by the edge of a destination, so it has its full detail already. */
  whole: boolean
  /** The finer mesh that draws it now, if one does. */
  at: Tier | null
}
/**
 * The open sand of a dry world. All of it is always there, coarsely, so that there is never a hole in it; near the
 * camera finer chunks are made a few at a time and take the place of the coarse ones.
 */
export class OpenSand {
  private readonly sand: Sand
  private readonly base: THREE.BatchedMesh
  private readonly chunks = new Map<number, Chunk>()
  private readonly tiers: Tier[]
  private readonly eye = new THREE.Vector3(1e9, 0, 0)
  private waiting = true
  private begun = false

  constructor(scene: THREE.Scene, t: Terrain, material: THREE.Material) {
    const sand = (this.sand = t.sand!),
      all: { key: number; i: number; j: number; g: THREE.BufferGeometry; whole: boolean }[] = []
    let vertices = 0,
      indices = 0
    for (let j = -sand.reach; j < sand.reach; j++)
      for (let i = -sand.reach; i < sand.reach; i++) {
        const made = this.make(i, j, FARTHEST)
        if (!made) continue
        vertices += made.g.attributes.position.count
        indices += made.g.index!.count
        all.push({ key: this.key(i, j), i, j, ...made })
      }
    this.base = batch(scene, material, all.length, vertices, indices)
    for (const { key, i, j, g, whole } of all) {
      const n = this.base.addInstance(this.base.addGeometry(g))
      this.chunks.set(key, { n, i, j, x: (i + 0.5) * SIZE, z: (j + 0.5) * SIZE, whole, at: null })
    }
    this.tiers = TIERS.map(tier => new Tier(scene, material, tier))
    horizon(scene, t, material)
  }
  private key(i: number, j: number) {
    return (j + this.sand.reach) * this.sand.reach * 2 + i + this.sand.reach
  }
  private make(i: number, j: number, step: number) {
    const m = this.sand.chunk(i, j, step, true)
    if (!m) return null
    const n = normals(
      m.positions,
      (x, z) => this.sand.height(x, z),
      () => CELL,
    )
    return { g: shape(m.positions, n, m.indices), whole: m.top !== (SAND_CHUNK / step) ** 2 * 6 }
  }
  /** Meters over the ground from the eye to the nearest side of a chunk, and up to the eye. */
  private away(c: { x: number; z: number }) {
    const { x, y, z } = this.eye
    return Math.hypot(
      Math.max(0, Math.abs(c.x - x) - SIZE / 2),
      Math.max(0, Math.abs(c.z - z) - SIZE / 2),
      Math.max(0, y - 20),
    )
  }
  update(eye: THREE.Vector3) {
    if (!this.waiting && eye.distanceToSquared(this.eye) < 9) return
    this.eye.copy(eye)
    const wanted: { c: Chunk; key: number; tier: Tier; off: number }[] = []
    for (const [key, c] of this.chunks) {
      if (c.whole) continue
      const off = this.away(c),
        tier = this.tiers.find(t => off < t.within + (c.at === t ? SLACK : 0)) ?? null
      if (tier === c.at) continue
      // What is there now stays until the new one is made.
      if (tier) wanted.push({ c, key, tier, off })
      else this.show(c, key, null)
    }
    wanted.sort((a, b) => a.off - b.off)
    let left = this.begun ? PER_FRAME : Infinity
    for (const { c, key, tier } of wanted) {
      if (left-- <= 0) break
      if (tier.full) continue
      const { g } = this.make(c.i, c.j, tier.step)!
      tier.put(key, g)
      g.dispose()
      this.show(c, key, tier)
    }
    this.begun = true
    this.waiting = wanted.length > PER_FRAME
  }
  /** Draws a chunk in one of its forms: finer, or as it always is. */
  private show(c: Chunk, key: number, tier: Tier | null) {
    c.at?.drop(key)
    c.at = tier
    this.base.setVisibleAt(c.n, !tier)
  }
}

/** Past the edge of the world the dunes run on to the horizon, coarser and out of reach. */
function horizon(scene: THREE.Scene, t: Terrain, material: THREE.Material) {
  const side = Math.round((2 * FAR) / (CELL * FARTHEST)),
    n = side * 4,
    rings = 20,
    out = (j: number) => FAR + (j / rings) ** 1.6 * 1500,
    positions = new Float32Array((rings + 2) * n * 3),
    index = new Uint32Array((rings + 1) * n * 6)
  let k = 0,
    q = 0
  // The first ring hangs down from the second, which has the same points as the edge of the sand.
  for (let j = -1; j <= rings; j++)
    for (let i = 0; i < n; i++) {
      const d = out(Math.max(0, j)),
        f = ((i % side) / side) * 2 - 1
      const [x, z] = [
        [f * d, -d],
        [d, f * d],
        [-f * d, d],
        [-d, -f * d],
      ][Math.floor(i / side)]
      positions[k++] = x
      positions[k++] = t.raw(x, z) - (j < 0 ? 6 : 0)
      positions[k++] = z
      if (j === rings) continue
      const p = (j + 1) * n + i,
        next = (j + 1) * n + ((i + 1) % n)
      for (const v of [p, next, p + n, next, next + n, p + n]) index[q++] = v
    }
  const normal = normals(
    positions,
    (x, z) => t.raw(x, z),
    v => {
      const j = Math.max(1, Math.floor(v / n) - 1)
      return Math.max(CELL, (out(j) - out(j - 1)) / 3)
    },
  )
  const mesh = new THREE.Mesh(shape(positions, normal, index), material)
  mesh.receiveShadow = true
  mesh.frustumCulled = false
  mesh.matrixAutoUpdate = false
  scene.add(mesh)
}
