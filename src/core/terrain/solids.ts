import type RAPIER_NS from '@dimforge/rapier3d-compat'
import { BUILDINGS, plantVariant, SCENERY, type BuildingSpec, type Plant } from '../scenery.ts'
import type { Terrain } from '../terrain.ts'
import { footAt, type Door } from './doors.ts'
import { siteBlocks, siteReach, type Site } from './sites.ts'
import { RADIUS, SIDE, type Offshore } from './offshore.ts'
import { CELL, SAND_CHUNK } from './sand.ts'
import { CHUNK, CHUNK_SIZE, CHUNKS, FLOOR, HALF, type Scenery } from './grid.ts'
import { SEABED } from '../edge.ts'
import { PLATE, STUD } from '../units.ts'
import { crowns } from './bushes.ts'

const NEAR = 8,
  /** Chunks along one side of a destination, and in all of it. */
  ROW = SIDE / CHUNK,
  EACH = ROW * ROW,
  /** The side of a chunk of open sand, in meters. */
  SAND_SIZE = SAND_CHUNK * CELL

/** The three small rock models in blender/scenery.py, in rows of six studs, each digit a height in plates. */
export const rocks = [
  '000000 022220 024420 022220 002220 000000',
  '000000 022220 022220 024420 022220 000000',
  '002200 022220 224422 222220 022220 002200',
].map(rows => Uint8Array.from(rows.replaceAll(' ', ''), Number))

/** What the physics feels of the ground, the road, the buildings and the plants. */
export class Solids {
  private readonly terrain: Terrain
  private colliders = new Map<number, { group: RAPIER_NS.Collider[]; used: number }>()
  private readonly sites = new Map<number, Site[]>()
  private readonly piers = new Set<Site>()
  /** Landmarks wider than the ground under their centers: each is there whole before anything reaches its edge. */
  private readonly wide: { site: Site; reach: number }[] = []
  /** Doors by the chunk they stand in, and those that are there now. */
  private readonly doors = new Map<number, Door[]>()
  private readonly slabs = new Map<Door, RAPIER_NS.Collider>()
  private readonly bushes = new Map<number, number[]>()
  /** Small rocks keep their cheap distant shape until something gets close. The handle stays the same. */
  private readonly stones = new Map<number, { at: Scenery; body: RAPIER_NS.Collider; shape: RAPIER_NS.Shape }[]>()
  private leaves: RAPIER_NS.ColliderDesc[] = []
  private clock = 0
  private rapier?: typeof RAPIER_NS
  private physics?: RAPIER_NS.World

  constructor(terrain: Terrain) {
    this.terrain = terrain
  }

  /** Which island chunk a pile belongs to. */
  private chunk(s: Scenery) {
    return Math.floor((s.z + HALF) / CHUNK_SIZE) * CHUNKS + Math.floor((s.x + HALF) / CHUNK_SIZE)
  }
  /** Only buildings that stand whole are felt; the pieces of the rest have colliders of their own. */
  open(which: ReadonlySet<number>) {
    if (!this.physics) return
    for (const [handle, n] of this.terrain.walls) {
      const c = this.physics.getCollider(handle),
        enabled = !which.has(n)
      if (c.isEnabled() !== enabled) c.setEnabled(enabled)
    }
  }
  attach(rapier: typeof RAPIER_NS, world: RAPIER_NS.World) {
    this.rapier = rapier
    this.physics = world
    for (const s of this.terrain.coast) {
      if (s.key === 'jetty') {
        this.piers.add(s)
        continue
      }
      if (s.key === 'buoyRed' || s.key === 'buoyGreen' || s.key === 'ginger' || s.key === 'taxi') continue
      const shore = this.terrain.landAt(s.x, s.z)
      if (!shore && !this.terrain.sand) continue
      const reach = siteReach(s)
      if (reach > NEAR) {
        this.wide.push({ site: s, reach })
        continue
      }
      const key = shore ? this.within(shore, s) : this.sandKey(Math.floor(s.x / SAND_SIZE), Math.floor(s.z / SAND_SIZE))
      const list = this.sites.get(key)
      if (list) list.push(s)
      else this.sites.set(key, [s])
    }
    for (const d of this.terrain.doors) {
      const shore = this.terrain.landAt(d.x, d.z)
      if (!shore) continue
      const key = this.within(shore, d)
      this.doors.set(key, [...(this.doors.get(key) ?? []), d])
    }
    const road = this.terrain.roadGeometry()
    if (this.terrain.road.length)
      world.createCollider(
        rapier.ColliderDesc.trimesh(
          road.positions,
          road.indices,
          rapier.TriMeshFlags.FIX_INTERNAL_EDGES_TWO_SIDED,
        ).setFriction(1),
      )
    world.createCollider(rapier.ColliderDesc.cuboid(SEABED, 1, SEABED).setTranslation(0, FLOOR * PLATE - 1, 0))
    this.terrain.buildings.forEach((b, n) => {
      const { drums = [], blocks = [] } = BUILDINGS[b.kind] as BuildingSpec,
        put = (desc: RAPIER_NS.ColliderDesc, x: number, y: number, z: number) => {
          const { handle } = world.createCollider(desc.setTranslation(b.x + x, b.y + y, b.z + z))
          this.terrain.solid.add(handle)
          this.terrain.walls.set(handle, n)
        }
      for (const [y, half, radius] of drums) put(rapier.ColliderDesc.cylinder(half, radius), 0, y, 0)
      for (const [x, y, z, hx, hy, hz] of blocks) {
        const c = Math.round(Math.cos((b.turn * Math.PI) / 2)),
          s = Math.round(Math.sin((b.turn * Math.PI) / 2)),
          side = b.turn % 2 === 1
        put(rapier.ColliderDesc.cuboid(side ? hz : hx, hy, side ? hx : hz), x * c + z * s, y, z * c - x * s)
      }
    })
    // One seamless voxel collider per pile. Individual brick faces must not
    // catch a tire as it rolls over the flat between two neighboring studs.
    const pile = (heights: Uint8Array) => {
      const cells: number[] = []
      heights.forEach((h, i) => {
        for (let y = 0; y < h; y++) cells.push((i % 6) - 3, y, Math.floor(i / 6) - 3)
      })
      return rapier.ColliderDesc.voxels(new Int32Array(cells), { x: STUD, y: PLATE, z: STUD }).setFriction(0.9)
    }
    if (this.terrain.bushes.size) {
      this.leaves = crowns.map(pile)
      for (const [n, s] of this.terrain.bushes) {
        const key = this.chunk(s)
        const list = this.bushes.get(key)
        if (list) list.push(n)
        else this.bushes.set(key, [n])
      }
    }
    this.open(this.terrain.opened)
    // Where there is no sea to stop you, the edge of the map does.
    const { far } = this.terrain
    if (this.terrain.dry)
      for (const [x, z] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ])
        this.terrain.solid.add(
          world.createCollider(
            rapier.ColliderDesc.cuboid(x ? 1 : far, 200, z ? 1 : far)
              .setTranslation(x * (far - 3), 0, z * (far - 3))
              .setFriction(0),
          ).handle,
        )
    const shapes: RAPIER_NS.Shape[] = []
    for (const s of this.terrain.scenery) {
      const t = (SCENERY[s.kind] as Plant).trunk
      if (!t) continue
      const body = world.createCollider(
        rapier.ColliderDesc.cylinder(t[1], t[0])
          .setTranslation(s.x, s.y + t[1], s.z)
          .setFriction(0.6),
      )
      this.terrain.solid.add(body.handle)
      if (s.kind === 'rock') {
        const key = this.chunk(s),
          i = plantVariant(s.tint),
          shape = (shapes[i] ??= pile(rocks[i]).shape)
        this.stones.set(key, [...(this.stones.get(key) ?? []), { at: s, body, shape }])
      }
    }
  }
  /** Give each rock its actual ledges before the first person or vehicle reaches it. */
  private detail(key: number, x: number, z: number) {
    const list = this.stones.get(key)
    if (!list) return
    for (let i = list.length - 1; i >= 0; i--) {
      const { at, body, shape } = list[i]
      if (Math.abs(at.x - x) > NEAR || Math.abs(at.z - z) > NEAR) continue
      body.setShape(shape)
      body.setRotation({ x: 0, y: Math.sin(at.yaw / 2), z: 0, w: Math.cos(at.yaw / 2) })
      body.setTranslation(at)
      this.terrain.mounds.add(body.handle)
      list.splice(i, 1)
    }
    if (!list.length) this.stones.delete(key)
  }
  /** The island's chunks are numbered first, then each destination's. */
  private first(o: Offshore) {
    return CHUNKS * CHUNKS + this.terrain.offshore.indexOf(o) * EACH
  }
  /** The chunk of a destination that something stands in. */
  private within(o: Offshore, at: { x: number; z: number }) {
    const n = (v: number) => Math.floor((v + RADIUS) / CHUNK_SIZE)
    return this.first(o) + n(at.z - o.z) * ROW + n(at.x - o.x)
  }
  /** Then the open sand's. */
  private sandKey(i: number, j: number) {
    const r = this.terrain.sand!.reach
    return CHUNKS * CHUNKS + this.terrain.offshore.length * EACH + (j + r) * 2 * r + i + r
  }
  /** Each pier spans the water outside its tiles. Load it as one piece when
   * approached. Shorter features live with the ground under their centers. */
  private coast(s: Site, group?: RAPIER_NS.Collider[]) {
    const rapier = this.rapier!,
      world = this.physics!

    const a = Math.cos(s.yaw),
      b = Math.sin(s.yaw),
      k = s.scale
    siteBlocks(s, (x, y, z, hx, hy, hz, turn = 0, tilt = 0) => {
      const half = s.yaw / 2 + (turn * Math.PI) / 360,
        up = (tilt * Math.PI) / 360
      const desc = rapier.ColliderDesc.cuboid(hx * k, hy * k, hz * k)
        .setTranslation(s.x + k * (x * a + z * b), s.y + y * k, s.z + k * (z * a - x * b))
        .setRotation({
          x: Math.sin(half) * Math.sin(up),
          y: Math.sin(half) * Math.cos(up),
          z: Math.cos(half) * Math.sin(up),
          w: Math.cos(half) * Math.cos(up),
        })
        .setFriction(0.89)
      const c = world.createCollider(desc)
      this.terrain.solid.add(c.handle)
      group?.push(c)
    })
  }

  /** A door is solid until it is all the way down. Then the ground it is level with takes over. One that rises stays solid where it hangs. */
  private slab(d: Door) {
    const [w, h, t] = d.size,
      c = this.physics!.createCollider(
        this.rapier!.ColliderDesc.cuboid(w / 2, h / 2, t / 2)
          .setRotation({ x: 0, y: Math.sin(d.turn / 2), z: 0, w: Math.cos(d.turn / 2) })
          .setFriction(0.89),
      )
    this.terrain.solid.add(c.handle)
    this.slabs.set(d, c)
    this.slide(d)
    return c
  }
  /** Puts a door where it is now. */
  slide(d: Door) {
    const c = this.slabs.get(d)
    if (!c) return
    c.setTranslation({ x: d.x, y: footAt(d) + d.size[1] / 2, z: d.z })
    c.setEnabled(!!d.rises || d.open < 1)
  }

  /** Colliders exist only near things that move. `maxNew` caps new trimesh builds per call to
   *  avoid frame spikes, but never for ground within NEAR meters: waiting for that would mean falling through it. */
  ensure(x: number, z: number, radius: number, maxNew = Infinity) {
    if (!this.physics || !this.rapier) return
    this.clock++
    for (const p of this.piers)
      if (Math.abs(x - p.x) < radius + 31 && Math.abs(z - p.z) < radius + 24) {
        this.coast(p)
        this.piers.delete(p)
      }
    this.wide.forEach(({ site, reach }, n) => {
      if (Math.hypot(x - site.x, z - site.z) > radius + reach) return
      const found = this.colliders.get(-1 - n)
      if (found) found.used = this.clock
      else {
        const group: RAPIER_NS.Collider[] = []
        this.coast(site, group)
        this.colliders.set(-1 - n, { group, used: this.clock })
      }
    })
    if (this.terrain.sand) {
      // Its lands join up, so near a border both sides are wanted.
      let left = maxNew - this.nearby(x, z, radius, maxNew)
      for (const o of this.terrain.offshore) left -= this.nearby(x - o.x, z - o.z, radius, left, o)
      this.dunes(x, z, radius, left)
      return
    }
    const v = this.terrain.offshore.find(
      o => Math.abs(x - o.x) < RADIUS + radius && Math.abs(z - o.z) < RADIUS + radius,
    )
    if (v) this.nearby(x - v.x, z - v.z, radius, maxNew, v)
    else this.nearby(x, z, radius, maxNew)
  }
  /** The open sand near here. */
  private dunes(x: number, z: number, radius: number, maxNew: number) {
    const sand = this.terrain.sand!,
      lo = (v: number) => Math.max(-sand.reach, Math.floor((v - radius) / SAND_SIZE)),
      hi = (v: number) => Math.min(sand.reach - 1, Math.floor((v + radius) / SAND_SIZE)),
      off = (v: number, n: number) => Math.max(n * SAND_SIZE - v, 0, v - (n + 1) * SAND_SIZE)
    let created = 0
    for (let j = lo(z); j <= hi(z); j++)
      for (let i = lo(x); i <= hi(x); i++) {
        const key = this.sandKey(i, j),
          found = this.colliders.get(key)
        if (found) {
          found.used = this.clock
          continue
        }
        if (Math.hypot(off(x, i), off(z, j)) > NEAR && created >= maxNew) continue
        const g = sand.chunk(i, j),
          group: RAPIER_NS.Collider[] = []
        if (g) {
          created++
          group.push(this.mesh(g))
          this.terrain.dunes.add(group[0].handle)
          for (const site of this.sites.get(key) ?? []) this.coast(site, group)
        }
        this.colliders.set(key, { group, used: this.clock })
      }
  }
  private mesh(g: { positions: Float32Array; indices: Uint32Array }) {
    const { ColliderDesc, TriMeshFlags } = this.rapier!
    return this.physics!.createCollider(
      ColliderDesc.trimesh(g.positions, g.indices, TriMeshFlags.FIX_INTERNAL_EDGES_TWO_SIDED).setFriction(0.9),
    )
  }
  /** Says how many chunks it made. */
  private nearby(x: number, z: number, radius: number, maxNew: number, offshore?: Offshore) {
    if (!this.physics || !this.rapier) return 0
    const half = offshore ? RADIUS : HALF,
      count = offshore ? ROW : CHUNKS,
      first = offshore ? this.first(offshore) : 0
    const lo = (v: number) => Math.max(0, Math.floor((v - radius + half) / CHUNK_SIZE)),
      hi = (v: number) => Math.min(count - 1, Math.floor((v + radius + half) / CHUNK_SIZE))
    let created = 0
    for (let j = lo(z); j <= hi(z); j++)
      for (let i = lo(x); i <= hi(x); i++) {
        const key = first + j * count + i,
          found = this.colliders.get(key)
        if (!offshore && this.stones.size) this.detail(key, x, z)
        if (found) {
          found.used = this.clock
          continue
        }
        const dx = Math.max(i * CHUNK_SIZE - half - x, 0, x - (i + 1) * CHUNK_SIZE + half),
          dz = Math.max(j * CHUNK_SIZE - half - z, 0, z - (j + 1) * CHUNK_SIZE + half)
        if (Math.hypot(dx, dz) > NEAR && created >= maxNew) continue
        created++
        const g = offshore ? offshore.region(i * CHUNK, j * CHUNK, CHUNK) : this.terrain.chunkGeometry(i, j)
        if (offshore && g.top < -6.4) {
          this.colliders.set(key, { group: [], used: this.clock })
          continue
        }
        const group = [this.mesh(g)]
        this.terrain.tiles.add(group[0].handle)
        for (const site of this.sites.get(key) ?? []) this.coast(site, group)
        for (const d of this.doors.get(key) ?? []) group.push(this.slab(d))
        // Load a bush with the chunk under its center, well before a vehicle
        // reaches its outer edge. Edits survive unloading and returning.
        for (const n of this.bushes.get(key) ?? []) {
          const s = this.terrain.bushes.get(n)!
          const shape = this.leaves[plantVariant(s.tint)]
            .setTranslation(s.x, s.y, s.z)
            .setRotation({ x: 0, y: Math.sin(s.yaw / 2), z: 0, w: Math.cos(s.yaw / 2) })
            .setEnabled(!this.terrain.opened.has(n))
          const c = this.physics.createCollider(shape)
          this.terrain.solid.add(c.handle)
          this.terrain.mounds.add(c.handle)
          this.terrain.walls.set(c.handle, n)
          group.push(c)
        }
        this.colliders.set(key, { group, used: this.clock })
      }
    return created
  }
  trim(limit = 90) {
    if (!this.physics || this.colliders.size <= limit) return
    const old = [...this.colliders].sort((a, b) => a[1].used - b[1].used).slice(0, this.colliders.size - limit)
    for (const [key, { group, used }] of old)
      if (used < this.clock - 400) {
        for (const c of group) {
          this.terrain.walls.delete(c.handle)
          this.terrain.tiles.delete(c.handle)
          this.terrain.dunes.delete(c.handle)
          this.terrain.mounds.delete(c.handle)
          this.terrain.solid.delete(c.handle)
          this.physics.removeCollider(c, false)
        }
        for (const d of this.doors.get(key) ?? []) this.slabs.delete(d)
        this.colliders.delete(key)
      }
  }
}
