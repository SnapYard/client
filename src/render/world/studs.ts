import * as THREE from 'three'
import { GRID, Ground, HALF, TILE, type Terrain } from '../../core/terrain.ts'
import { RADIUS, SIDE } from '../../core/terrain/offshore.ts'
import { PLATE, STUD, STUD_HEIGHT, STUD_RADIUS } from '../../core/units.ts'

const NEAR = 20,
  PATCH = 6,
  SIZE = PATCH * TILE,
  MAX_STUDS = 12000,
  /** Patches kept, of every land together. One look around needs at most 169. */
  KEPT = 500,
  /** Tiles lower than this, in plates, are too far under water to show any. */
  DEEP = -12

interface StudPatch {
  data: Float32Array
  sphere: THREE.Sphere
}
/** A square of tiles with studs on them: the island, or a destination. The ground shader paints studs on these alone. */
interface Field {
  /** Its north-west corner in the world, in meters, and its sides in tiles and in patches. */
  x: number
  z: number
  side: number
  patches: number
  level: Int16Array
  /** Whether a tile high enough for studs has none all the same. It gets the tile, and where its corner is in the world. */
  bare: (k: number, x: number, z: number) => boolean
  /** The highest stud of each patch, and of them all. Far below everything where there are none. */
  tops: Float32Array
  top: number
  /** The key of its first patch, so that no two lands share any. */
  first: number
}
const NONE = -1e9
const _padSphere = new THREE.Sphere()

function field(x: number, z: number, side: number, level: Int16Array, first: number, bare: Field['bare']): Field {
  const patches = Math.ceil(side / PATCH),
    tops = new Float32Array(patches * patches).fill(NONE)
  let top = NONE
  for (let j = 0; j < side; j++)
    for (let i = 0; i < side; i++) {
      const k = j * side + i
      if (level[k] < DEEP || bare(k, i * TILE + x, j * TILE + z)) continue
      const p = Math.floor(j / PATCH) * patches + Math.floor(i / PATCH),
        y = level[k] * PLATE
      if (y > tops[p]) tops[p] = y
      if (y > top) top = y
    }
  return { x, z, side, patches, level, bare, tops, top, first }
}

/** Removes degenerate zero-area cap triangles emitted by LatheGeometry at radius 0. */
function cleanIndex(geo: THREE.BufferGeometry) {
  const idx = geo.index!,
    pos = geo.attributes.position,
    kept: number[] = []
  for (let i = 0; i < idx.count; i += 3) {
    const a = idx.getX(i),
      b = idx.getX(i + 1),
      c = idx.getX(i + 2)
    const abx = pos.getX(b) - pos.getX(a),
      aby = pos.getY(b) - pos.getY(a),
      abz = pos.getZ(b) - pos.getZ(a)
    const acx = pos.getX(c) - pos.getX(a),
      acy = pos.getY(c) - pos.getY(a),
      acz = pos.getZ(c) - pos.getZ(a)
    const cx = aby * acz - abz * acy,
      cy = abz * acx - abx * acz,
      cz = abx * acy - aby * acx
    if (cx * cx + cy * cy + cz * cz > 1e-12) kept.push(a, b, c)
  }
  return new THREE.Uint16BufferAttribute(kept, 1)
}

/** Real studs on the ground near the player. */
export class Studs {
  private readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry>
  private readonly studBuffer = new Float32Array(MAX_STUDS * 3)
  private readonly studAttr: THREE.InstancedBufferAttribute
  private readonly patches = new Map<number, StudPatch>()
  private readonly fields: Field[]

  constructor(scene: THREE.Scene, terrain: Terrain, studs: THREE.Material) {
    this.fields = [field(-HALF, -HALF, GRID, terrain.level, 0, k => terrain.ground[k] === Ground.Road)]
    for (const o of terrain.offshore) {
      const { first, patches } = this.fields.at(-1)!,
        rooms = terrain.rooms.filter(r => r.place === o.spec.id)
      // A floor that is not known to clear the studs may have hollows that they would show in, like the trenches of the forge.
      const low = (k: number, x: number, z: number) =>
        rooms.some(
          r =>
            r.y < o.level[k] * PLATE + STUD_HEIGHT &&
            Math.abs(x + STUD - r.x) < r.half[0] &&
            Math.abs(z + STUD - r.z) < r.half[1],
        )
      this.fields.push(field(o.x - RADIUS, o.z - RADIUS, SIDE, o.level, first + patches * patches, low))
    }
    // Real studs around the player using one reusable dynamic buffer; the shader draws the rest.
    const s = new THREE.LatheGeometry(
      [
        [STUD_RADIUS, 0],
        [STUD_RADIUS, STUD_HEIGHT - 0.011],
        [STUD_RADIUS - 0.011, STUD_HEIGHT],
        [0, STUD_HEIGHT],
      ].map(([x, y]) => new THREE.Vector2(x, y)),
      9,
    )
    const ig = new THREE.InstancedBufferGeometry()
    ig.index = cleanIndex(s)
    ig.setAttribute('position', s.attributes.position)
    ig.setAttribute('normal', s.attributes.normal)
    this.studAttr = new THREE.InstancedBufferAttribute(this.studBuffer, 3)
    this.studAttr.setUsage(THREE.DynamicDrawUsage)
    ig.setAttribute('offset', this.studAttr)
    ig.instanceCount = 0
    this.mesh = new THREE.Mesh(ig, studs)
    this.mesh.frustumCulled = false
    this.mesh.receiveShadow = true
    this.mesh.matrixAutoUpdate = false
    scene.add(this.mesh)
  }

  /** Gathers those within reach and in view. */
  update(camera: THREE.Vector3, frustum: THREE.Frustum, forward?: THREE.Vector3) {
    let offset = 0
    for (const f of this.fields) offset = this.gather(f, offset, camera, frustum, forward)
    const count = offset / 3
    this.mesh.geometry.instanceCount = count
    this.mesh.visible = count > 0
    if (count > 0) {
      this.studAttr.clearUpdateRanges()
      this.studAttr.addUpdateRange(0, offset)
      this.studAttr.needsUpdate = true
    }
    if (this.patches.size > KEPT) {
      let drop = 128
      for (const k of this.patches.keys()) {
        this.patches.delete(k)
        if (--drop <= 0) break
      }
    }
  }

  /** Adds those of one land after the `offset` numbers that are in the buffer, and gives how many there are then. */
  private gather(
    f: Field,
    offset: number,
    camera: THREE.Vector3,
    frustum: THREE.Frustum,
    forward: THREE.Vector3 | undefined,
  ) {
    const cx = camera.x,
      cy = camera.y,
      cz = camera.z
    if (cy > f.top + NEAR + 0.6) return offset
    const { patches } = f
    const ci = Math.floor((cx - f.x) / SIZE),
      cj = Math.floor((cz - f.z) / SIZE)
    const n = Math.ceil((NEAR + SIZE) / SIZE)
    const maxDistSq = (NEAR + 0.5) * (NEAR + 0.5)
    const hasDir = !!forward,
      fx = forward?.x ?? 0,
      fy = forward?.y ?? 0,
      fz = forward?.z ?? 0
    const jLo = Math.max(0, cj - n),
      jHi = Math.min(patches - 1, cj + n)
    const iLo = Math.max(0, ci - n),
      iHi = Math.min(patches - 1, ci + n)
    for (let j = jLo; j <= jHi; j++) {
      const row = j * patches
      for (let i = iLo; i <= iHi; i++) {
        // Skip patches far below a flying camera before allocating stud arrays.
        if (cy - f.tops[row + i] > NEAR + 0.6) continue
        const patch = this.patchStuds(f, i, j)
        const data = patch.data
        if (!data.length) continue
        const sp = patch.sphere
        const pdx = sp.center.x - cx,
          pdy = sp.center.y - cy,
          pdz = sp.center.z - cz
        const reach = NEAR + sp.radius
        const dSq = pdx * pdx + pdy * pdy + pdz * pdz
        if (dSq > reach * reach) continue
        _padSphere.center.copy(sp.center)
        _padSphere.radius = sp.radius + 1.5
        if (!frustum.intersectsSphere(_padSphere)) continue
        const ahead = !hasDir || pdx * fx + pdy * fy + pdz * fz > sp.radius + 0.4
        const fullInside = ahead && dSq <= (NEAR - sp.radius) * (NEAR - sp.radius)
        if (fullInside) {
          if (offset + data.length <= this.studBuffer.length) {
            this.studBuffer.set(data, offset)
            offset += data.length
          }
        } else {
          for (let k = 0; k < data.length; k += 3) {
            const dx = data[k] - cx,
              dy = data[k + 1] - cy,
              dz = data[k + 2] - cz
            if (hasDir && dx * fx + dy * fy + dz * fz < -0.35) continue
            if (dx * dx + dy * dy + dz * dz <= maxDistSq && offset + 3 <= this.studBuffer.length) {
              this.studBuffer[offset] = data[k]
              this.studBuffer[offset + 1] = data[k + 1]
              this.studBuffer[offset + 2] = data[k + 2]
              offset += 3
            }
          }
        }
      }
    }
    return offset
  }

  private patchStuds(f: Field, i: number, j: number): StudPatch {
    const key = f.first + j * f.patches + i,
      hit = this.patches.get(key)
    if (hit) return hit
    const out: number[] = []
    let minY = Infinity,
      maxY = -Infinity
    for (let tj = j * PATCH; tj < Math.min(f.side, (j + 1) * PATCH); tj++)
      for (let ti = i * PATCH; ti < Math.min(f.side, (i + 1) * PATCH); ti++) {
        const k = tj * f.side + ti
        const x = ti * TILE + f.x,
          z = tj * TILE + f.z,
          y = f.level[k] * PLATE
        if (f.level[k] < DEEP || f.bare(k, x, z)) continue
        if (y < minY) minY = y
        if (y > maxY) maxY = y
        out.push(
          x + 0.5 * STUD,
          y,
          z + 0.5 * STUD,
          x + 0.5 * STUD,
          y,
          z + 1.5 * STUD,
          x + 1.5 * STUD,
          y,
          z + 0.5 * STUD,
          x + 1.5 * STUD,
          y,
          z + 1.5 * STUD,
        )
      }
    const cx = (i + 0.5) * SIZE + f.x,
      cz = (j + 0.5) * SIZE + f.z
    const cy = out.length ? (minY + maxY) * 0.5 : 0
    const hy = out.length ? (maxY - minY) * 0.5 : 0
    const rad = Math.sqrt((SIZE * 0.5) ** 2 * 2 + hy * hy) + STUD
    const made: StudPatch = {
      data: new Float32Array(out),
      sphere: new THREE.Sphere(new THREE.Vector3(cx, cy, cz), rad),
    }
    this.patches.set(key, made)
    return made
  }
}
