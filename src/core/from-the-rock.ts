import { Quaternion, Vector3 } from 'three'
import type { Link, Part, SaveData } from './build.ts'
import { summit } from './cliff-faces.ts'
import { spotOf, type Spot } from './build/shapes.ts'
import { beforeSummitGate, dock, landingSpot, quay, rocks, summitGate, type Rock, type Sanctuary } from './sanctuary.ts'
import { shallows } from './shallows.ts'
import type { Sim } from './sim.ts'
import { STUD } from './units.ts'

// Worlds are saved from when there was only sea where the mountain of Green Isle stands now. What was left there would start inside solid
// rock, which throws a boat to pieces and holds a player fast. So whatever is in the rock when a world is loaded is set down in open
// water beside the pier, whole and as it was. That is done once: a world that has been put up with the mountain in it says so (`RISEN`),
// and what a player does there from then on is never moved. The same is done beside the turtle that comes to rest behind the mountain
// when the adventure is over, each time that it comes: there is only sea while it is not there. The gate on top is younger than the
// mountain: what stood in its place is set down on the paving in front of it, whenever a world is loaded that has something in there.

/** Meters into the rock from which something is inside it, and not only leaning on it. */
const DEEP = 0.1
/** How near to each other two builds are, in meters, to be taken along together: a load on a deck, or one build on top of another. */
const ALONG = 0.3
/** Meters of water between what is set down and anything else, and how far the sea in front of the pier stays free. */
const APART = 3,
  FRONT = 8
/** How high over a deck somebody can stand on it. */
const ABOARD = 2.5
const LEVEL = new Quaternion(),
  AXIS = new Vector3(0, 0, 1),
  /** No piece reaches further from its own place, in meters. */
  REACH = 30

interface Box {
  min: Vector3
  max: Vector3
}
const meets = (a: Box, b: Box, gap = 0) =>
  (['x', 'y', 'z'] as const).every(k => a.min[k] < b.max[k] + gap && b.min[k] < a.max[k] + gap)
/** One that is tipped lies in a box as large as it needs either way. */
function boxOf({ x, y, z, w, h, d, tip = 0 }: Rock): Box {
  const [c, s] = [Math.abs(Math.cos(tip)), Math.abs(Math.sin(tip))],
    half = new Vector3((w * c + h * s) / 2, (w * s + h * c) / 2, d / 2)
  return { min: new Vector3(x, y, z).sub(half), max: new Vector3(x, y, z).add(half) }
}
const around = (boxes: Iterable<Box>): Box => {
  const all = { min: new Vector3(Infinity, Infinity, Infinity), max: new Vector3(-Infinity, -Infinity, -Infinity) }
  for (const b of boxes) {
    all.min.min(b.min)
    all.max.max(b.max)
  }
  return all
}

/** What is solid, as it is asked about here: every stone with its shape and its box, and the box of them all. */
function solid({ build: { rapier } }: Sim, list: Rock[]) {
  const stones = list.map(rock => {
    const { w, h, d, tip = 0, round: r = 0 } = rock
    return {
      rock,
      shape: r ? new rapier.RoundCuboid(w / 2 - r, h / 2 - r, d / 2 - r, r) : new rapier.Cuboid(w / 2, h / 2, d / 2),
      turn: new Quaternion().setFromAxisAngle(AXIS, tip),
      box: boxOf(rock),
    }
  })
  return { stones, box: around(stones.map(s => s.box)) }
}
type Solid = ReturnType<typeof solid>

/** Whether somebody whose feet are at `p` would be held fast in it. */
function holds(sim: Sim, m: Solid, p: Vector3) {
  const { Capsule } = sim.build.rapier,
    // The middle of a figure, a little slimmer than it is.
    middle = { x: p.x, y: p.y + 0.9, z: p.z },
    body = new Capsule(0.5, 0.25),
    self: Box = { min: new Vector3(p.x - 0.3, p.y, p.z - 0.3), max: new Vector3(p.x + 0.3, p.y + 1.8, p.z + 0.3) }
  return (
    meets(m.box, self) &&
    m.stones.some(
      ({ rock, shape, turn, box }) => meets(box, self) && shape.intersectsShape(rock, turn, body, middle, LEVEL),
    )
  )
}

/** Where somebody starts who was saved at `p`: there, or on the pier if the mountain stands there now. */
export function ashoreFrom(sim: Sim, p: Vector3): Vector3 {
  const site = sim.terrain.island.sanctuary
  if (!site || dock(site, p).onDeck) return p
  if (!holds(sim, solid(sim, rocks(site)), p)) return p
  const g = summitGate(site),
    top = Math.abs(p.x - g.x) < 8 && Math.abs(p.y - g.y) < 2 && Math.abs(p.z - g.z) < 4,
    { x, y, z } = top ? beforeSummitGate(site, 0) : landingSpot(site, p)
  return new Vector3(x, y, z)
}

/** Builds that go together, and the room that they take up. */
interface Lot {
  parts: Set<Part>
  spots: Spot[]
  box: Box
}
function lotsOf(sim: Sim): Lot[] {
  const { build } = sim,
    seen = new Set<Part>(),
    lots: Lot[] = []
  for (const p of build.parts.values()) {
    if (seen.has(p)) continue
    const links: Link[] = [...build.mechanism(p.links[0])],
      parts = new Set(links.map(l => l.part))
    for (const x of parts) seen.add(x)
    const spots = links.map(l => spotOf(l.part.def, build.worldPose(l)))
    lots.push({ parts, spots, box: around(spots) })
  }
  return lots
}
const inRock = (sim: Sim, m: Solid, lot: Lot) =>
  lot.spots.some(
    s =>
      meets(m.box, s) &&
      m.stones.some(
        ({ rock, shape, turn, box }) =>
          meets(box, s) &&
          sim.build.queryShapes(s.d).some(q => {
            const at = q.pos.clone().applyQuaternion(s.quat).add(s.pos),
              hit = q.shape.contactShape(at, s.quat.clone().multiply(q.quat), shape, rock, turn, 0)
            return !!hit && hit.distance < -DEEP
          }),
      ),
  )
/** Takes along whatever lies on these builds, or against them, and what lies on that. */
function gather(lots: Lot[], first: Lot): Lot {
  const out = new Set([first])
  for (const a of out) for (const b of lots) if (!out.has(b) && meets(a.box, b.box, ALONG)) out.add(b)
  const all = [...out]
  return {
    parts: new Set(all.flatMap(l => [...l.parts])),
    spots: all.flatMap(l => l.spots),
    box: around(all.map(l => l.box)),
  }
}

type Try = { x: number; z: number; far: number }
/** The places in front of the pier for something of this size. */
function byThePier(site: Sanctuary, size: Vector3) {
  const q = quay(site),
    tries: Try[] = []
  for (let i = 0; i < 24; i++)
    for (let j = -12; j <= 12; j++) {
      const x = q.x - APART - size.x / 2 - i * (size.x / 2 + APART),
        z = q.z + j * (size.z / 2 + APART)
      // The water right in front of the boards is for whoever comes in.
      if (Math.abs(z - q.z) < FRONT + size.z / 2) continue
      tries.push({ x, z, far: Math.hypot(x - q.x, z - q.z) })
    }
  return tries
}
/** The places all around where something is. */
function nearby({ x, z }: Vector3) {
  const tries: Try[] = []
  for (let i = -30; i <= 30; i++)
    for (let j = -30; j <= 30; j++) tries.push({ x: x + i * 3, z: z + j * 3, far: Math.hypot(i, j) })
  return tries
}
/** The way, in whole studs, to the nearest of these places that is free and as deep as the sea at the pier, or nothing if none is. */
function wayOut(sim: Sim, site: Sanctuary, m: Solid, box: Box, tries: Try[], others: Box[]) {
  const q = quay(site),
    middle = box.min.clone().add(box.max).multiplyScalar(0.5)
  tries.sort((a, b) => a.far - b.far)
  const deep = sim.terrain.heightAt(q.x, q.z) + 0.05
  for (const t of tries) {
    const by = new Vector3(Math.round((t.x - middle.x) / STUD) * STUD, 0, Math.round((t.z - middle.z) / STUD) * STUD),
      there = { min: box.min.clone().add(by), max: box.max.clone().add(by) }
    if (meets(there, m.box) && m.stones.some(s => meets(there, s.box, APART))) continue
    if (others.some(o => meets(there, o, APART))) continue
    const corners = [there.min.x, there.max.x].flatMap(x => [there.min.z, t.z, there.max.z].map(z => [x, z]))
    if (corners.every(([x, z]) => sim.terrain.heightAt(x, z) <= deep)) return by
  }
  return null
}

/** The same save with some builds set down elsewhere. All else in it is as it was, and the one that is given stays untouched. */
function shifted(data: SaveData, ways: Map<number, Vector3>): SaveData {
  const how = new Map<number, { by: Vector3; grid: boolean }>()
  // One that could not be read is not up, and goes nowhere.
  const parts = data.parts.filter(p => p && ways.has(p.id) && Array.isArray(p.groups))
  for (const p of parts) for (const g of p.groups) how.set(g, { by: ways.get(p.id)!, grid: false })
  // What stands on the grid of the world moves by its pieces, as the grid itself does not. What hangs on it by a joint shares its measure.
  const fast = new Set(parts.filter(p => p.groups.some(g => data.groups[g]?.fixed)).map(p => p.id))
  for (let more = true; more;) {
    more = false
    for (const [a, , b] of data.edges)
      if (fast.has(a) !== fast.has(b) && ways.has(a) && ways.has(b)) {
        fast.add(a).add(b)
        more = true
      }
  }
  for (const p of parts) if (fast.has(p.id)) for (const g of p.groups) how.get(g)!.grid = true
  return {
    ...data,
    groups: data.groups.map((g, i) => {
      const h = how.get(i)
      if (!h) return g
      const t = new Vector3(...g.t).add(h.by)
      if (h.grid) t.sub(h.by.clone().applyQuaternion(new Quaternion(...g.r)))
      return { ...g, t: t.toArray() }
    }),
    parts: data.parts.map(p =>
      p && fast.has(p.id) ? { ...p, pos: new Vector3(...p.pos).add(ways.get(p.id)!).toArray() } : p,
    ),
  }
}

/**
 * For a world that has just been loaded from `data`, and has not moved yet: the save to load in its place, and where somebody has
 * gone who was on or in one of the builds. Nothing if all of it is clear of the rock.
 */
export function fromTheRock(sim: Sim, data: SaveData) {
  const site = sim.terrain.island.sanctuary
  if (!site) return null
  const m = solid(sim, rocks(site))
  return setDown(
    sim,
    () => data,
    site,
    m,
    m,
    box => byThePier(site, box.max.clone().sub(box.min)),
  )
}
/** Meters from the leaves of the gate on top to the far side of the paving, and how far to either side of them it is free. */
const PAVED = 34,
  ASIDE = 12
/**
 * The same for the gate on top, in a world that has the mountain already: what was parked where it stands now is set down on the paving.
 * Nothing is solid out there but what stands on it.
 */
export function fromTheGate(sim: Sim, data: SaveData) {
  const site = sim.terrain.island.sanctuary
  if (!site) return null
  const g = summitGate(site),
    all = rocks(site),
    gate = all.slice(summit.row),
    standing = all.filter(r => r.y + r.h / 2 > g.y + 0.1)
  return setDown(
    sim,
    () => data,
    site,
    solid(sim, gate),
    solid(sim, standing),
    ({ min, max }) => {
      const tries: Try[] = [],
        x = (min.x + max.x) / 2,
        deep = (max.z - min.z) / 2
      for (let out = 6; out + deep < PAVED; out++)
        for (let side = -ASIDE; side <= ASIDE; side += 2)
          tries.push({ x: x + side, z: g.z - out - deep, far: Math.hypot(out, side * 1.5) })
      return tries
    },
  )
}
/**
 * The same for the turtle, just before it comes to rest in this world. `me` is where we are, and then where we go if we swam there.
 */
export function fromTheShallows(sim: Sim, me: Vector3) {
  const site = sim.terrain.island.sanctuary
  if (!site) return null
  const turtle = shallows(site),
    m = solid(sim, turtle),
    all = solid(sim, [...turtle, ...rocks(site)]),
    moved = setDown(
      sim,
      () => sim.build.save(),
      site,
      m,
      all,
      box => nearby(box.min.clone().add(box.max).multiplyScalar(0.5)),
    )
  let by: Vector3 | null = null
  if (!moved && holds(sim, m, me)) {
    const self = {
      min: new Vector3(me.x - 0.5, me.y, me.z - 0.5),
      max: new Vector3(me.x + 0.5, me.y + 1.8, me.z + 0.5),
    }
    by = wayOut(
      sim,
      site,
      all,
      self,
      nearby(me),
      lotsOf(sim).map(l => l.box),
    )
  }
  return moved || by ? { moved, me: by && me.clone().add(by).setY(-0.9) } : null
}

/** What of `data` is in `m` goes to one of the places that `where` names, clear of `all`. */
function setDown(sim: Sim, data: () => SaveData, site: Sanctuary, m: Solid, all: Solid, where: (box: Box) => Try[]) {
  // Nearly always nobody has left anything out there.
  const near = (p: Part) => {
    const { pos } = sim.build.worldPose(p.links[0])
    return meets(m.box, { min: pos, max: pos }, REACH)
  }
  if (![...sim.build.parts.values()].some(near)) return null
  const lots = lotsOf(sim),
    stuck = lots.filter(l => meets(l.box, m.box) && inRock(sim, m, l))
  if (!stuck.length) return null
  const ways = new Map<number, Vector3>(),
    moved: { box: Box; by: Vector3 }[] = [],
    taken = new Set<Part>(),
    settled: Box[] = []
  for (const one of stuck) {
    if ([...one.parts].some(p => taken.has(p))) continue
    const lot = gather(lots, one)
    for (const p of lot.parts) taken.add(p)
    const others = lots.filter(l => ![...l.parts].some(p => lot.parts.has(p))).map(l => l.box),
      by = wayOut(sim, site, all, lot.box, where(lot.box), [...others, ...settled])
    if (!by) continue
    for (const p of lot.parts) ways.set(p.id, by)
    moved.push({ box: lot.box, by })
    settled.push({ min: lot.box.min.clone().add(by), max: lot.box.max.clone().add(by) })
  }
  if (!ways.size) return null
  return {
    data: shifted(data(), ways),
    along(p: Vector3) {
      const under = { min: new Vector3(p.x, p.y - ABOARD, p.z), max: p },
        on = moved.find(({ box }) => meets(under, box, ALONG))
      return on ? p.clone().add(on.by) : p
    },
  }
}
