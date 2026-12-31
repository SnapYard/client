import * as T from 'three'
import type { Assets } from '../assets.ts'
import { Cheering } from './cheering.ts'

const shirts = [
  [0x056dcd, 0x1bc7fa, 0x0d449d, 0x0658be, 0x19adf2, 0x19366b, 0xedefeb, 0x0b93d3],
  [0xe3391b, 0xd71936, 0xff4c26, 0xdb2711, 0xfc6127, 0x992747, 0xffbe22, 0xfff4e2],
  [0x06344c, 0x03a1b3, 0x1399d9, 0x14669e, 0x084a8e, 0x196fb8, 0x07b391, 0xffbd21],
  [0xb92829, 0xd64122, 0xf0811c, 0xc53940, 0x0e4f67, 0xf4351b, 0xffba19, 0xf4f0eb],
].map(team => team.map(c => new T.Color(c)))

// Front and middle seats have the same twelve outfits. At distance keep six silhouettes.
const silhouettes = [0, 1, 2, 3, 4, 2, 3, 5, 2, 0, 5, 1]
const choices = [0, 2, 3, 5, 6, 8, 9, 0, 2, 3, 5, 6, 8, 9, 1, 4, 7, 10, 11]
export function generator(seed: number) {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 4294967296
}

interface Spectator {
  kind: number
  far: number
  transform: T.Matrix4
  shirt: T.Color
  details: number[]
}
const dummy = new T.Object3D()
export class Section {
  readonly bounds = new T.Box3()
  readonly seats: Spectator[] = []
  level = -1
  add(p: T.Vector3, heading: number, size: number, club: number, random: () => number) {
    const pick = (n: number) => Math.floor(n * random())
    const prev = this.seats.at(-1)?.kind
    let kind = choices[pick(choices.length)]
    if (kind === prev || (prev !== undefined && silhouettes[prev] === 1 && silhouettes[kind] === 1))
      kind = (kind + 3 + pick(6)) % 12
    dummy.position.copy(p)
    dummy.rotation.set(0, heading + random() * 0.294 - 0.147, 0)
    dummy.scale.setScalar(size)
    dummy.updateMatrix()
    this.bounds.expandByPoint(p)
    this.seats.push({
      kind,
      far: silhouettes[kind],
      transform: dummy.matrix.clone(),
      shirt: shirts[club][pick(8)],
      details: [pick(8), pick(8), club, pick(256)],
    })
  }
}

class Batch {
  readonly mesh: T.InstancedMesh
  private details: T.InstancedBufferAttribute
  constructor(root: T.Group, source: T.BufferGeometry, label: string, material: T.Material, count: number) {
    // The instance data belongs to this grandstand. Geometry is shared with the pack.
    const shape = new T.BufferGeometry()
    shape.index = source.index
    shape.attributes = { ...source.attributes }
    this.details = new T.InstancedBufferAttribute(new Uint8Array(count * 4), 4).setUsage(T.DynamicDrawUsage)
    shape.setAttribute('fan', this.details)
    const m = (this.mesh = new T.InstancedMesh(shape, material, count))
    m.name = label
    m.frustumCulled = false
    m.visible = false
    m.instanceColor = new T.InstancedBufferAttribute(new Float32Array(count * 3), 3).setUsage(T.DynamicDrawUsage)
    m.instanceMatrix.setUsage(T.DynamicDrawUsage)
    m.count = 0
    root.add(m)
  }
  put(f: Spectator) {
    const m = this.mesh,
      i = m.count++
    m.setMatrixAt(i, f.transform)
    m.setColorAt(i, f.shirt)
    this.details.set(f.details, i * 4)
  }
  show() {
    const m = this.mesh
    m.visible = m.count > 0
    if (!m.visible) return
    for (const a of [m.instanceMatrix, m.instanceColor!, this.details]) {
      a.clearUpdateRanges()
      a.addUpdateRange(0, a.itemSize * m.count)
      a.needsUpdate = true
    }
  }
}

/** Cull short runs of seats, then batch the visible ones by outfit.
 * A stationary camera costs no instance uploads, even during a stadium wave. */
export class Grandstand {
  readonly reaction = new Cheering()
  private tiers: Batch[][]
  private changes = [false, false, false]
  private eye = new T.Vector3()
  private frustum = new T.Frustum()
  private matrix = new T.Matrix4()
  private root: T.Group
  private sections: Section[]
  constructor(assets: Assets, root: T.Group, prefix: string, sections: Section[]) {
    this.root = root
    this.sections = sections.filter(s => s.seats.length)
    const sizes = Array<number>(silhouettes.length).fill(0),
      distant = Array<number>(1 + Math.max(...silhouettes)).fill(0)
    for (const block of this.sections) {
      block.bounds.expandByScalar(0.82)
      block.bounds.max.y += 0.86
      for (const f of block.seats) {
        sizes[f.kind]++
        distant[f.far]++
      }
    }
    const material = this.reaction.material()
    this.tiers = [sizes, sizes, distant].map((counts, level) =>
      counts.map((n, kind) => {
        const key = prefix + 'Fan' + level + '_' + kind
        return new Batch(root, assets.scenery.get(key)![0].geometry, key, material, n)
      }),
    )
  }
  view(camera: T.PerspectiveCamera, height: number) {
    const root = this.root
    root.updateWorldMatrix(true, false)
    camera.updateMatrixWorld()
    this.frustum.setFromProjectionMatrix(
      this.matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(root.matrixWorld),
    )
    this.eye.setFromMatrixPosition(camera.matrixWorld).applyMatrix4(this.matrix.copy(root.matrixWorld).invert())
    // A high-density monitor should sharpen a seat, without promoting a whole
    // upper deck to close-up geometry.
    const pixels = 0.5 * Math.min(height, 1152) * camera.projectionMatrix.elements[5]
    this.changes.fill(false)
    for (const row of this.sections) {
      let next = -1
      if (this.frustum.intersectsBox(row.bounds)) {
        const size = pixels / Math.max(1, row.bounds.distanceToPoint(this.eye))
        // A little hysteresis keeps a rocking replay camera from repeatedly replacing a row.
        next = size > (row.level === 0 ? 67 : 75) ? 0 : size > (row.level === 1 ? 23 : 26) ? 1 : 2
      }
      if (row.level === next) continue
      if (row.level >= 0) this.changes[row.level] = true
      if (next >= 0) this.changes[next] = true
      row.level = next
    }
    for (let i = 0; i < this.tiers.length; i++)
      if (this.changes[i]) {
        const tier = this.tiers[i]
        for (const batch of tier) batch.mesh.count = 0
        for (const row of this.sections)
          if (row.level === i) for (const f of row.seats) tier[i === 2 ? f.far : f.kind].put(f)
        for (const batch of tier) batch.show()
      }
    return this.frustum
  }
}
