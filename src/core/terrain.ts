import { NO_ROOFS, roofsOf, type Roof } from './calm.ts'
import type RAPIER_NS from '@dimforge/rapier3d-compat'
import { destinationsOf, type Destination } from './destination.ts'
import { HOME, isDry, islandOf, leadsOut, type Island } from './island.ts'
import { landOf, Rules, type Land, type Tile } from './land.ts'
import { bushPlan } from './terrain/bushes.ts'
import { coarseShadowGeometry, regionGeometry } from './terrain/geometry.ts'
import {
  CHUNK,
  cx,
  FLOOR,
  footOf,
  GRID,
  Ground,
  TILE,
  tileIndex,
  YARD_HALF,
  HALF,
  type Building,
  type RoadPoint,
  type Scenery,
  type Yard,
} from './terrain/grid.ts'
import { lay, raise, scatter } from './terrain/lay.ts'
import { FAR, Sand } from './terrain/sand.ts'
import { coastSites, type Site, type Trail } from './terrain/sites.ts'
import { Offshore, pierOf, RADIUS, type Landing, type Pier } from './terrain/offshore.ts'
import { doorsOf, holds, type Door } from './terrain/doors.ts'
import { hallRoom } from './engineering/sites.ts'
import { havensOf, type Haven } from './terrain/havens.ts'
import { roomsOf, type Room } from './terrain/rooms.ts'
import { formerly, puzzleKey } from './puzzles.ts'
import { Road } from './terrain/road.ts'
import { piecesOf } from './blueprints.ts'
import { offshoreOf } from './terrain/shore.ts'
import { Solids } from './terrain/solids.ts'
import { PLATE, STUD } from './units.ts'
import { WATER_LEVEL } from './water.ts'

export { CHUNK, CHUNK_SIZE, CHUNKS, GRID, Ground, HALF, ROAD_HALF, TILE, YARD_HALF } from './terrain/grid.ts'
export { FAR } from './terrain/sand.ts'
export type { Trail } from './terrain/sites.ts'
export { footOf } from './terrain/grid.ts'
export type { Building, RoadPoint, Scenery, Yard } from './terrain/grid.ts'

export class Terrain {
  readonly level = new Int16Array(GRID * GRID)
  readonly ground = new Uint8Array(GRID * GRID)
  readonly road: RoadPoint[]
  readonly roadLength: number
  readonly scenery: Scenery[] = []
  readonly buildings: Building[] = []
  readonly bushes = new Map<number, Scenery>()
  /** These buildings or bushes have been replaced by their individual pieces. */
  opened: ReadonlySet<number> = new Set()
  /** The puzzles that have been solved, by their keys. */
  solved: ReadonlySet<string> = new Set()
  /** Those of them that were solved while this world was going, for whoever says so. Not those that were solved before it was loaded. */
  readonly fresh = new Set<string>()
  /** Goes up whenever `opened` or `solved` changes. */
  marks = 0
  /** What the puzzles open. */
  readonly doors: readonly Door[]
  /** The rooms that a boat can sail into. */
  readonly havens: readonly Haven[]
  /** Where it is indoors. */
  readonly rooms: readonly Room[]
  /** Those of them that have the sea in them, where it lies still. */
  readonly roofs: readonly Roof[]
  /** Tiles of deep, loose sand, where the worms can go. */
  readonly soft = new Uint8Array(GRID * GRID)
  /** The same sand in the strip by the edge of the map, on a world that goes on past it. Only a ridden worm goes there. */
  readonly verge: Uint8Array | null
  readonly island: Island
  /** With no sea around it. */
  readonly dry: boolean
  /** On a dry world, how far from the middle you can go each way, in meters. */
  readonly far: number
  /** The open sand between the island and its destinations, on a dry world that has some. Nobody can build there. */
  readonly sand: Sand | null
  /** Where worms lie up, on a dry world, and the straight way to each over the sand. */
  readonly landings: Landing[]
  readonly trails: Trail[]
  /** Destinations out at sea or in the sand, and every pier, the island's own first. */
  readonly offshore: Offshore[]
  readonly piers: Pier[]
  /** The straight ways over open water from the island's pier. Somewhere behind the island has none: sail round. */
  readonly routes: [Pier, Pier][]
  /** The first of them. The whale keeps to it. */
  readonly crossing: [Pier, Pier] | null
  /** What stands along the coasts. */
  readonly coast: Site[]
  /** Level places laid out for building. */
  readonly yards: Yard[]
  private readonly land: Land
  private readonly solids = new Solids(this)
  /** The tiled land itself, including its steps, at home and at every destination. */
  readonly tiles = new Set<number>()
  /** The colliders of the open sand. Only the figures' legs ask: to a body it is no tile. */
  readonly dunes = new Set<number>()
  /** The stepped sides of intact bushes and small rocks. They stay solid, but a walker can step onto them. */
  readonly mounds = new Set<number>()
  /** Colliders that are not the bare ground. */
  readonly solid = new Set<number>()
  /** Those of them that nothing may be put on: they will not stay. */
  readonly sealed = new Set<number>()
  /** The found ships that lie in their berths, by the keys of their finds. `Berths` says when. */
  berthed: ReadonlySet<string> = new Set()
  /** A local body of water above sea level, such as a working canal lock. */
  pool?: { x: number; z: number; radius: number; level: number }
  /** Which building a collider belongs to. */
  readonly walls = new Map<number, number>()
  private readonly way: Road

  constructor(island: Island | string = HOME, places?: Destination[]) {
    const spec = typeof island === 'string' ? islandOf(island) : island
    // An explicit empty destination list asks for the mainland alone. Keep the
    // faraway mountain and its colliders out of those isolated simulations too.
    this.island = places?.length === 0 && spec.sanctuary ? { ...spec, sanctuary: undefined } : spec
    const pier = this.island.pier
    this.land = landOf(this.island.heights)
    this.dry = isDry(this.island)
    const dunes = this.dry ? (x: number, z: number) => this.raw(x, z) : undefined
    this.offshore = leadsOut(this.island)
      ? (places ?? destinationsOf(this.island))
          .filter(d => !this.dry || d.world === this.island.id)
          .map(d => new Offshore(d, dunes))
      : []
    this.doors = doorsOf(this.offshore)
    const rooms = roomsOf(this.offshore)
    this.rooms = this.island.engineering ? [hallRoom(this.island.id), ...rooms] : rooms
    this.roofs = this.dry ? NO_ROOFS : roofsOf(rooms)
    const open = this.dry && this.offshore.length > 0
    this.far = open ? FAR : HALF
    this.sand = open
      ? new Sand(dunes!, [{ x: 0, z: 0, half: HALF }, ...this.offshore.map(o => ({ x: o.x, z: o.z, half: RADIUS }))])
      : null
    this.verge = open ? new Uint8Array(GRID * GRID) : null
    const snap = (v: number) => Math.round(v / TILE) * TILE
    this.piers = [
      ...(pier ? [pierOf({ ...pier, at: [snap(pier.at[0]), snap(pier.at[1])] }, null)] : []),
      ...this.offshore.flatMap(o => (o.pier ? [o.pier] : [])),
    ]
    const home = this.piers[0]
    this.routes = pier ? this.offshore.flatMap(o => (o.pier && this.clear(home, o.pier) ? [[home, o.pier]] : [])) : []
    this.crossing = this.routes[0] ?? null
    this.landings = this.dry ? this.offshore.flatMap(o => o.landing ?? []) : []
    const edge = (v: number) => Math.max(-HALF, Math.min(HALF, v))
    this.trails = this.landings.map(l => ({
      landing: l,
      from: { x: edge(l.mark.x), z: edge(l.mark.z) },
      to: { ...l.mark },
    }))
    this.coast = coastSites(this.piers, this.offshore, this.routes)
    for (const s of this.island.landmarks ?? [])
      this.coast.push({ key: s.kind, x: s.x, y: s.y, z: s.z, yaw: s.turn ?? 0, scale: s.scale ?? 1 })
    const { match } = this.island
    this.yards = match
      ? match.plots.map(([x, z]) => ({ x, z, half: match.half * STUD }))
      : this.island.battle?.contest || this.island.football
        ? []
        : [{ x: 0, z: 0, half: YARD_HALF }]
    this.way = new Road(this.island.road, (x, z) => this.raw(x, z))
    this.road = this.way.points
    this.roadLength = this.way.length
    const height = new Float32Array(GRID * GRID)
    for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) height[j * GRID + i] = this.raw(cx(i), cx(j))
    const dist = this.way.carve(height)
    raise(this, height, dist)
    const slope = ({ i, j }: Tile) => {
      const i0 = i > 1 ? i - 2 : 0,
        i1 = i + 2 < GRID ? i + 2 : GRID - 1,
        j0 = j > 1 ? j - 2 : 0,
        j1 = j + 2 < GRID ? j + 2 : GRID - 1
      const gx = height[j * GRID + i1] - height[j * GRID + i0],
        gz = height[j1 * GRID + i] - height[j0 * GRID + i]
      return Math.sqrt(gx * gx + gz * gz) / (4 * TILE)
    }
    const rules = new Rules(this.land, slope)
    lay(this, height, dist, rules)
    scatter(this, dist, rules)
    this.havens = havensOf(this.offshore, this.rooms, (x, z) => this.heightAt(x, z))
  }
  /** Whether a boat can hold a straight course between two piers: no land in the way but their own shores. */
  private clear(a: Pier, b: Pier) {
    const length = Math.hypot(b.x - a.x, b.z - a.z)
    for (let d = 40; d < length - 40; d += 7) {
      const x = a.x + ((b.x - a.x) * d) / length,
        z = a.z + ((b.z - a.z) * d) / length,
        land = this.landAt(x, z)
      if ((land ? land.height(x, z) : Math.max(Math.abs(x), Math.abs(z)) < HALF ? this.raw(x, z) : -9) > -1.2)
        return false
    }
    return true
  }
  /** The destination whose square this is in, if any. */
  landAt(x: number, z: number) {
    for (const o of this.offshore) if (o.index(x, z) >= 0) return o
    return null
  }
  yardAt(x: number, z: number) {
    return this.yards.find(y => Math.abs(x - y.x) < y.half && Math.abs(z - y.z) < y.half) ?? null
  }
  /** Height of the land before the road, buildings and plates. Also answers past the edge of the map. */
  raw(x: number, z: number) {
    return this.land.height(x, z)
  }

  /** Whether a worm can go here. Only with a rider does it leave the island's square, for the open sand. */
  isSoft(x: number, z: number, ridden = false) {
    const k = tileIndex(x, z)
    if (k >= 0) return this.soft[k] === 1 || (ridden && this.verge?.[k] === 1)
    if (!ridden || !this.sand || Math.max(Math.abs(x), Math.abs(z)) > this.far - 30) return false
    const land = this.landAt(x, z)
    return land ? land.soft[land.index(x, z)] === 1 : this.land.mesa(x, z) < 0.05
  }
  /** Open sand, past the island and every destination, where nothing can be built. */
  isWild(x: number, z: number) {
    return this.sand?.open(x, z) ?? false
  }

  /** Height of the road surface here, or null when off the road. */
  roadHeight(x: number, z: number): number | null {
    return this.way.heightAt(x, z)
  }

  tileIndex(x: number, z: number) {
    return tileIndex(x, z)
  }
  /** Top of the ground (or road) at a point. */
  heightAt(x: number, z: number) {
    const k = tileIndex(x, z)
    if (k < 0) return this.landAt(x, z)?.height(x, z) ?? this.sand?.height(x, z) ?? FLOOR * PLATE
    return (this.ground[k] === Ground.Road ? this.way.heightAt(x, z) : null) ?? this.level[k] * PLATE
  }
  /** Is there a ground stud whose top-of-plate is at exactly this point? */
  hasStud(x: number, y: number, z: number) {
    const k = tileIndex(x, z)
    if (k < 0 ? !this.landAt(x, z) : this.ground[k] === Ground.Road) return false
    const fx = x / STUD - 0.5,
      fz = z / STUD - 0.5
    return (
      Math.abs(this.heightAt(x, z) - y) < 0.02 &&
      Math.abs(fx - Math.round(fx)) < 0.06 &&
      Math.abs(fz - Math.round(fz)) < 0.06
    )
  }

  /** Merged quads for one physics chunk; skips unused normals and reuses scratch buffers. */
  chunkGeometry(cx: number, cz: number) {
    return regionGeometry(this.level, cx * CHUNK, cz * CHUNK, CHUNK, -32768, false)
  }

  /** Merged quads for a square region of `size x size` tiles starting at (i0, j0).
   *  Optional `minLevel` flattens deep underwater seabed for rendering without affecting physics. */
  regionGeometry(i0: number, j0: number, size: number, minLevel = -32768) {
    return regionGeometry(this.level, i0, j0, size, minLevel)
  }
  /** Low-poly island heightfield proxy for distant shadow cascades (1 draw call). */
  coarseShadowGeometry(step = 4) {
    return coarseShadowGeometry(this.level, step)
  }
  /** The road ribbon: across runs 0..1, along is in meters. */
  roadGeometry() {
    return this.way.geometry()
  }

  // ---------------------------------------------------------------- physics
  attach(rapier: typeof RAPIER_NS, world: RAPIER_NS.World) {
    this.solids.attach(rapier, world)
  }
  /** A fresh pose so callers can move between local and world space. */
  plan(n: number) {
    if (!Number.isInteger(n)) return null
    const s = this.bushes.get(n)
    if (s) return { ...footOf(s), pieces: bushPlan(this, s) }
    const b = this.buildings[n],
      pieces = b && piecesOf(b.kind)
    return pieces ? { ...footOf(b), pieces } : null
  }
  /** Says which buildings are in pieces. All the rest stand whole. */
  open(which: Iterable<number>) {
    this.opened = new Set(
      [...which].filter(n => {
        if (!Number.isInteger(n)) return false
        const b = this.buildings[n]
        return this.bushes.has(n) || !!(b && piecesOf(b.kind))
      }),
    )
    this.marks++
    this.solids.open(this.opened)
  }
  /** Says which puzzles are solved. `moveDoors` then opens their doors and shuts the others, unless it is `now`: then they are there at once, but for those `ajar`, which are open and have still to shut. */
  solve(which: Iterable<string>, now = false, ajar: readonly string[] = []) {
    const known = new Set(this.offshore.flatMap(o => (o.spec.puzzles ?? []).map(p => puzzleKey(o.spec, p.id)))),
      // A puzzle that has taken the place of another is solved for whoever had solved that one.
      since = new Map(
        this.offshore.flatMap(o =>
          (o.spec.puzzles ?? []).flatMap(p =>
            formerly(p).map((old): [string, string] => [puzzleKey(o.spec, old), puzzleKey(o.spec, p.id)]),
          ),
        ),
      ),
      solved = new Set([...which].map(k => since.get(k) ?? k).filter(k => known.has(k)))
    for (const k of solved) if (!now && !this.solved.has(k)) this.fresh.add(k)
    for (const k of this.fresh) if (now || !solved.has(k)) this.fresh.delete(k)
    if (solved.size !== this.solved.size || [...solved].some(k => !this.solved.has(k))) {
      this.solved = solved
      this.marks++
    }
    if (now) for (const d of this.doors) this.slide(d, solved.has(d.opens) || ajar.includes(d.key) ? 1 : 0)
  }
  /** What a copy of this world has to be told about it. */
  get told() {
    return { opened: [...this.opened], solved: [...this.solved], ajar: this.ajar, berthed: [...this.berthed] }
  }
  /** Says whether a found ship lies in its berth. */
  moor(key: string, on: boolean) {
    if (this.berthed.has(key) === on) return
    this.berthed = new Set(on ? [...this.berthed, key] : [...this.berthed].filter(k => k !== key))
    this.marks++
  }
  /** Doors that are not shut though their puzzles are unsolved. */
  get ajar() {
    return this.doors.filter(d => d.open > 0 && !this.solved.has(d.opens)).map(d => d.key)
  }
  /** Moves the doors that are opening or shutting. None shuts on anybody: it goes down again for whoever is inside or in the way. One that is shut waits while its puzzle is one of those that `wait`. */
  moveDoors(dt: number, people: readonly { pos: { x: number; y: number; z: number } }[], wait: readonly string[] = []) {
    for (const d of this.doors) {
      const waits = !d.open && wait.includes(d.opens),
        open = (this.solved.has(d.opens) && !waits) || (d.open > 0 && people.some(p => holds(d, p.pos)))
      this.slide(d, Math.max(0, Math.min(1, d.open + (open ? dt : -dt) / d.seconds)))
    }
  }
  private slide(d: Door, open: number) {
    if (open === d.open) return
    d.open = open
    this.solids.slide(d)
  }
  private shore?: (x: number, z: number) => number
  /**
   * Meters out to sea from the nearest coast, the island's own or a destination's: less than nothing on land, by how far
   * inland. A destination's coast is taken for the ring that its beach lies on.
   */
  offshoreAt(x: number, z: number) {
    this.shore ??= offshoreOf((a, b) => this.heightAt(a, b) < WATER_LEVEL, HALF)
    return Math.min(
      this.shore(x, z),
      ...this.offshore.map(o => Math.hypot(x - o.x, z - o.z) - (o.spec.land.coast.radius - 22)),
    )
  }
  /** Makes the ground near here solid; `Solids` says what `maxNew` does. */
  ensure(x: number, z: number, radius: number, maxNew = Infinity) {
    this.solids.ensure(x, z, radius, maxNew)
  }
  trim(limit = 90) {
    this.solids.trim(limit)
  }
}
