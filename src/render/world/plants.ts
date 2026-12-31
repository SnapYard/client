import * as THREE from 'three'
import { BUILDINGS, plantVariant, SCENERY } from '../../core/scenery.ts'
import { GRID, HALF, TILE, type Terrain } from '../../core/terrain.ts'
import type { Assets } from '../assets.ts'

const CELL_N = 16,
  CELL_SIZE = (GRID * TILE) / CELL_N

interface Placed {
  id: number
  matrix: THREE.Matrix4
  at: THREE.Vector3
  farSq: number
  shadowFarSq: number
  radius: number
  cy: number
  mainGeo0: number
  mainGeo1: number
  shGeo0: number
  shGeo1: number
  shGeo2: number
  /** Which of the island's buildings it is, if it is one, and whether it is in pieces and so not drawn here. */
  building?: number
  gone?: boolean
}
/** A plant, a rock or a building, before anything is made for it. */
interface Standing {
  key: string
  x: number
  y: number
  z: number
  yaw: number
  far: number
  shadowFar: number
  tint: number
  building?: number
}
interface Cell {
  items: Placed[]
  sphere: THREE.Sphere
  shadowSphere: THREE.Sphere
}

class ShadowBatch {
  readonly mesh: THREE.BatchedMesh
  readonly cap: number
  private allocated = 0
  private used = 0
  private prev = 0
  constructor(mesh: THREE.BatchedMesh, cap: number) {
    this.mesh = mesh
    this.cap = cap
  }
  begin() {
    this.used = 0
  }
  push(geoId: number, matrix: THREE.Matrix4) {
    if (this.used >= this.cap) return
    const id = this.used++
    if (id >= this.allocated) {
      this.mesh.addInstance(geoId)
      this.allocated++
    } else {
      this.mesh.setGeometryIdAt(id, geoId)
      this.mesh.setVisibleAt(id, true)
    }
    this.mesh.setMatrixAt(id, matrix)
  }
  commit() {
    for (let i = this.used; i < this.prev; i++) this.mesh.setVisibleAt(i, false)
    this.prev = this.used
    this.mesh.visible = this.used > 0
  }
}

/** How far the camera turns before the plants are picked again, as a cosine, and how far that sweeps past something for each meter it is away. */
export const TURN = 0.985
const SWEEP = Math.acos(TURN)

const _padSphere = new THREE.Sphere()
const _Y = new THREE.Vector3(0, 1, 0)
const NOWHERE = new THREE.Matrix4().makeScale(0, 0, 0)

/** Every plant, rock and building of an island, the buildings last. */
function standing(terrain: Terrain) {
  const raw: Standing[] = []
  for (const s of terrain.scenery) {
    raw.push({
      key: `${s.kind}${plantVariant(s.tint)}`,
      building: s.building,
      x: s.x,
      y: s.y,
      z: s.z,
      yaw: s.yaw,
      far: SCENERY[s.kind].far,
      shadowFar: SCENERY[s.kind].shadow,
      tint: s.tint,
    })
  }
  terrain.buildings.forEach((b, building) =>
    raw.push({
      building,
      key: `${b.kind}0`,
      x: b.x,
      y: b.y,
      z: b.z,
      yaw: (b.turn * Math.PI) / 2,
      far: 2000,
      shadowFar: 162,
      tint: BUILDINGS[b.kind].tint,
    }),
  )
  return raw
}

/** Every plant, rock and building: which are drawn, how finely, and which throw a shadow. */
export class Plants {
  private readonly placed: Placed[] = []
  private readonly cells: Cell[] = []
  private mainBatch!: THREE.BatchedMesh
  private mainVis!: Uint8Array
  private mainLod!: Uint8Array
  private activeMain: number[] = []
  private mainMark!: Uint8Array
  private shadowBatches: ShadowBatch[] = []
  private readonly lamps: { mesh: THREE.InstancedMesh; i: number; building: number; matrix: THREE.Matrix4 }[] = []
  private readonly allSceneryMeshes: THREE.Object3D[] = []

  constructor(scene: THREE.Scene, terrain: Terrain, assets: Assets, nature: THREE.Material, glow: THREE.Material) {
    const shadowMat = new THREE.MeshBasicMaterial({ name: 'nature-shadow' })

    const raw = standing(terrain)
    this.light(scene, assets, glow, raw)

    // Collect unique scenery variant keys and sum vertex/index counts for BatchedMesh buffers.
    const keys = [...new Set(raw.map(r => r.key))]
    let mainVerts = 0,
      mainIdx = 0,
      shVerts = 0,
      shIdx = 0
    const mainPiece = (key: string, lod: number) =>
      (assets.scenery.get(`${key}@${lod}`) ?? []).find(p => p.material !== 'glow')!
    for (const key of keys) {
      const g0 = mainPiece(key, 0).geometry,
        g1 = mainPiece(key, 1).geometry
      mainVerts += g0.attributes.position.count + g1.attributes.position.count
      mainIdx += (g0.index?.count ?? g0.attributes.position.count) + (g1.index?.count ?? g1.attributes.position.count)
      shVerts += g1.attributes.position.count
      shIdx += g1.index?.count ?? g1.attributes.position.count
    }

    // Main-pass scenery: ONE single BatchedMesh for all 25 variants (1 draw call total!).
    const mainBatch = new THREE.BatchedMesh(raw.length, mainVerts, mainIdx, nature)
    mainBatch.perObjectFrustumCulled = false
    mainBatch.sortObjects = false
    mainBatch.frustumCulled = false
    mainBatch.castShadow = false
    mainBatch.receiveShadow = true
    mainBatch.layers.set(0)
    scene.add(mainBatch)
    this.mainBatch = mainBatch
    this.allSceneryMeshes.push(mainBatch)

    // Three distance-banded shadow-only BatchedMeshes using LOD1 geometry (layers 1, 2, 3 -> 1..3 draw calls total!).
    const caps = [256, 512, 1024]
    const shMeshes: THREE.BatchedMesh[] = caps.map((cap, i) => {
      const bm = new THREE.BatchedMesh(cap, shVerts, shIdx, shadowMat)
      bm.perObjectFrustumCulled = true
      bm.sortObjects = false
      bm.frustumCulled = false
      bm.castShadow = true
      bm.receiveShadow = false
      bm.layers.set(i + 1)
      bm.visible = false
      scene.add(bm)
      this.allSceneryMeshes.push(bm)
      return bm
    })

    const keyGeo = new Map<
      string,
      { m0: number; m1: number; s0: number; s1: number; s2: number; r: number; cy: number }
    >()
    for (const key of keys) {
      const g0 = mainPiece(key, 0).geometry,
        g1 = mainPiece(key, 1).geometry
      if (!g1.boundingSphere) g1.computeBoundingSphere()
      const bs = g1.boundingSphere!
      keyGeo.set(key, {
        m0: mainBatch.addGeometry(g0),
        m1: mainBatch.addGeometry(g1),
        s0: shMeshes[0].addGeometry(g1),
        s1: shMeshes[1].addGeometry(g1),
        s2: shMeshes[2].addGeometry(g1),
        r: bs.radius,
        cy: bs.center.y,
      })
    }
    this.shadowBatches = shMeshes.map((bm, i) => new ShadowBatch(bm, caps[i]))

    // Register all permanent instances once in mainBatch and bucket them into 16x16 spatial cells.
    this.mainVis = new Uint8Array(raw.length)
    this.mainLod = new Uint8Array(raw.length).fill(1)
    this.mainMark = new Uint8Array(raw.length)
    const grid = new Map<number, Placed[]>()
    const q = new THREE.Quaternion(),
      one = new THREE.Vector3(1, 1, 1),
      col = new THREE.Color()
    for (let i = 0; i < raw.length; i++) {
      const r = raw[i],
        g = keyGeo.get(r.key)!
      const at = new THREE.Vector3(r.x, r.y, r.z)
      q.setFromAxisAngle(_Y, r.yaw)
      const matrix = new THREE.Matrix4().compose(at, q, one)
      col.setScalar(0.86 + r.tint * 0.26)
      const id = mainBatch.addInstance(g.m1)
      mainBatch.setMatrixAt(id, matrix)
      mainBatch.setColorAt(id, col)
      mainBatch.setVisibleAt(id, false)
      const item: Placed = {
        building: r.building,
        id,
        matrix,
        at,
        farSq: r.far * r.far,
        shadowFarSq: r.shadowFar * r.shadowFar,
        radius: g.r,
        cy: g.cy,
        mainGeo0: g.m0,
        mainGeo1: g.m1,
        shGeo0: g.s0,
        shGeo1: g.s1,
        shGeo2: g.s2,
      }
      this.placed.push(item)
      const ci = Math.min(CELL_N - 1, Math.max(0, Math.floor((r.x + HALF) / CELL_SIZE)))
      const cj = Math.min(CELL_N - 1, Math.max(0, Math.floor((r.z + HALF) / CELL_SIZE)))
      const ck = cj * CELL_N + ci
      const list = grid.get(ck)
      if (list) list.push(item)
      else grid.set(ck, [item])
    }

    this.enclose(grid, assets)
  }
  /** Lamps and lit windows are drawn on their own, one call per kind of building, with no shadow. */
  private light(scene: THREE.Scene, assets: Assets, glow: THREE.Material, raw: Standing[]) {
    for (const key of new Set(raw.filter(r => r.far === 2000).map(r => r.key))) {
      const lit = (assets.scenery.get(`${key}@1`) ?? []).find(p => p.material === 'glow'),
        at = raw.filter(r => r.key === key)
      if (!lit) continue
      const lamps = new THREE.InstancedMesh(lit.geometry, glow, at.length)
      lamps.castShadow = lamps.receiveShadow = false
      lamps.frustumCulled = false
      scene.add(lamps)
      at.forEach((r, i) => {
        const matrix = new THREE.Matrix4().makeRotationY(r.yaw).setPosition(r.x, r.y, r.z)
        lamps.setMatrixAt(i, matrix)
        this.lamps.push({ mesh: lamps, i, building: r.building!, matrix })
      })
    }
  }
  /** Puts a sphere around what is in each cell, and another around where its shadows fall. */
  private enclose(grid: Map<number, Placed[]>, assets: Assets) {
    const shadowReach = 14 / Math.max(0.25, assets.sun.y)
    const sx = -assets.sun.x * shadowReach * 0.5,
      sy = -assets.sun.y * shadowReach * 0.5,
      sz = -assets.sun.z * shadowReach * 0.5
    for (const items of grid.values()) {
      let minX = Infinity,
        minY = Infinity,
        minZ = Infinity,
        maxX = -Infinity,
        maxY = -Infinity,
        maxZ = -Infinity,
        maxR = 0
      for (const p of items) {
        const x = p.at.x,
          y = p.at.y + p.cy,
          z = p.at.z
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
        if (z < minZ) minZ = z
        if (z > maxZ) maxZ = z
        if (p.radius > maxR) maxR = p.radius
      }
      const cx = (minX + maxX) * 0.5,
        cy = (minY + maxY) * 0.5,
        cz = (minZ + maxZ) * 0.5
      const rad = Math.sqrt((maxX - cx) ** 2 + (maxY - cy) ** 2 + (maxZ - cz) ** 2) + maxR
      const sphere = new THREE.Sphere(new THREE.Vector3(cx, cy, cz), rad)
      const shadowSphere = new THREE.Sphere(new THREE.Vector3(cx + sx, cy + sy, cz + sz), rad + shadowReach * 0.55)
      this.cells.push({ items, sphere, shadowSphere })
    }
  }

  /** Draws the island's buildings whole, but for these. */
  open(which: ReadonlySet<number>) {
    for (const p of this.placed) if (p.building !== undefined) p.gone = which.has(p.building)
    for (const l of this.lamps) {
      l.mesh.setMatrixAt(l.i, which.has(l.building) ? NOWHERE : l.matrix)
      l.mesh.instanceMatrix.needsUpdate = true
    }
  }

  /** Picks what to draw from here. */
  sort(eye: THREE.Vector3, frustum: THREE.Frustum) {
    const [sb0, sb1, sb2] = this.shadowBatches
    sb0.begin()
    sb1.begin()
    sb2.begin()
    const main = this.mainBatch,
      vis = this.mainVis,
      lodArr = this.mainLod,
      mark = this.mainMark
    const nextActive: number[] = []
    let lod0Count = 0
    const ex = eye.x,
      ey = eye.y,
      ez = eye.z
    for (let c = 0; c < this.cells.length; c++) {
      const cell = this.cells[c]
      _padSphere.center.copy(cell.sphere.center)
      const dxC = cell.sphere.center.x - ex,
        dyC = cell.sphere.center.y - ey,
        dzC = cell.sphere.center.z - ez
      const away = Math.sqrt(dxC * dxC + dyC * dyC + dzC * dzC),
        nearShadow = away <= 165 + cell.sphere.radius
      // What is far off comes into view sooner as the camera turns, so its margin grows with the distance.
      _padSphere.radius = cell.sphere.radius + 8 + SWEEP * (away + cell.sphere.radius)
      const inView = frustum.intersectsSphere(_padSphere)
      let inShadow = false
      if (nearShadow) {
        _padSphere.center.copy(cell.shadowSphere.center)
        _padSphere.radius =
          cell.shadowSphere.radius + 8 + SWEEP * (cell.shadowSphere.center.distanceTo(eye) + cell.shadowSphere.radius)
        inShadow = inView || frustum.intersectsSphere(_padSphere)
      }
      if (!inView && !inShadow) continue

      const items = cell.items
      for (let i = 0; i < items.length; i++) {
        const p = items[i]
        if (p.gone) continue
        const dx = p.at.x - ex,
          dy = p.at.y - ey,
          dz = p.at.z - ez
        const dSq = dx * dx + dy * dy + dz * dz
        if (inView && dSq <= p.farSq) {
          _padSphere.center.set(p.at.x, p.at.y + p.cy, p.at.z)
          _padSphere.radius = p.radius + 6 + SWEEP * Math.sqrt(dSq)
          if (frustum.intersectsSphere(_padSphere)) {
            const wantLod = dSq < 1024 && lod0Count < 120 ? 0 : 1
            if (wantLod === 0) lod0Count++
            const id = p.id
            mark[id] = 1
            nextActive.push(id)
            if (!vis[id]) {
              vis[id] = 1
              main.setVisibleAt(id, true)
            }
            if (lodArr[id] !== wantLod) {
              lodArr[id] = wantLod
              main.setGeometryIdAt(id, wantLod === 0 ? p.mainGeo0 : p.mainGeo1)
            }
          }
        }
        if (inShadow && dSq <= p.shadowFarSq) {
          if (dSq < 900) sb0.push(p.shGeo0, p.matrix)
          else if (dSq < 4624) sb1.push(p.shGeo1, p.matrix)
          else sb2.push(p.shGeo2, p.matrix)
        }
      }
    }
    for (let i = 0; i < this.activeMain.length; i++) {
      const id = this.activeMain[i]
      if (!mark[id]) {
        vis[id] = 0
        main.setVisibleAt(id, false)
      }
    }
    for (let i = 0; i < nextActive.length; i++) mark[nextActive[i]] = 0
    this.activeMain = nextActive
    main.visible = nextActive.length > 0
    sb0.commit()
    sb1.commit()
    sb2.commit()
  }
}
