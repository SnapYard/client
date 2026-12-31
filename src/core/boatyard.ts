import { Vector3 } from 'three'
import { BuildWorld, type Link } from './build.ts'
import { def } from './catalog.ts'
import { DESTINATIONS, type PieceSpec } from './destination.ts'
import { Plan, type KitBuild } from './kit.ts'
import { rating } from './rating.ts'
import { alignKit } from './showroom.ts'
import type { Sim } from './sim.ts'
import { placer } from './starter.ts'
import { slip, type Pier } from './terrain/offshore.ts'
import { withinPier } from './terrain/sites.ts'
import type { Terrain } from './terrain.ts'
import type { Machine } from './vehicle.ts'
import { PLATE, STUD } from './units.ts'
import { WATER_LEVEL } from './water.ts'

/** `launch` and `raft` are the yard's own. A boat whose plans were found goes by `destination/find`. */
export type Boat = string
/** One to sail, and its bare floats to build on: a catamaran on a normal jack, with a clear space between the floats. */
const RAFT: PieceSpec[] = [
  ['jack', 'Yellow', 0, 0, 0],
  ['boat-deck', 'White', 0, 9, 0],
  ['pontoon-2x14', 'Teal', -3, 4, 0],
  ['pontoon-2x14', 'Teal', 3, 4, 0],
  ['seat', 'Navy', 0, 10, 0],
  ['outboard', 'Navy', 0, 10, 6],
  ['rudder', 'Black', -1.5, 10, 6],
  ['rudder', 'Black', 1.5, 10, 6],
]
const YARD: Record<string, PieceSpec[]> = {
  raft: RAFT,
  launch: [
    ...RAFT,
    ['boat-bow', 'Orange', 0, 10, -5.5],
    ['boat-screen', 'Teal', 0, 10, -3],
    ['boat-rail', 'Orange', -3.5, 10, -1],
    ['lamp-head', 'White', -2.5, 10, -1.5],
    ['lamp-tail', 'Black', -3.5, 10, 6.5, 4],
    ['brick-1x4', 'Teal', -2.5, 10, 1, 2],
    ['boat-rail', 'Orange', 3.5, 10, -1],
    ['lamp-head', 'White', 2.5, 10, -1.5],
    ['lamp-tail', 'Black', 3.5, 10, 6.5, 4],
    ['brick-1x4', 'Teal', 2.5, 10, 1, 2],
    ['boat-arch', 'White', 0, 10, 3],
    ['plate-2x4', 'Orange', 0, 26, 3],
  ],
}
/** No boat from the yard, and no build that can be found, has more pieces than this. */
export const BOAT_PIECES = Math.max(
  YARD.launch.length,
  ...DESTINATIONS.flatMap(d => (d.finds ?? []).map(f => f.build?.pieces.length ?? 0)),
)
const kits = new Map<Boat, KitBuild>()

/** Stands a list of pieces up the way a player would. Each needs something to hold on to. */
export function assemble(sim: Pick<Sim, 'build' | 'terrain'>, pieces: PieceSpec[], x = 0, z = 0, y?: number) {
  const put = placer(sim, x, z, y)
  return pieces.map(([id, color, sx, py, sz, turn, channel, up]) => {
    const part = put(id, color, sx, py, sz, turn)
    if (up !== undefined) part.up = up
    if (channel) sim.build.setChannel(part, channel)
    return part
  })
}
/** The name of a build that was found, as a boat. */
export const foundBoat = (place: string, find: string): Boat => `${place}/${find}`
function piecesOf(s: Pick<Sim, 'terrain'>, boat: Boat) {
  if (Object.hasOwn(YARD, boat)) return YARD[boat]
  const [place, find] = boat.split('/')
  return s.terrain.offshore.find(o => o.spec.id === place)?.spec.finds?.find(f => f.id === find)?.build?.pieces
}

/** Keep a plan, never a second simulation or a private, unsaveable vehicle. */
export function boatKit(s: Pick<Sim, 'build' | 'terrain'>, boat: Boat) {
  let kit = kits.get(boat)
  if (kit) return kit
  const pieces = typeof boat === 'string' ? piecesOf(s, boat) : undefined
  if (!pieces) return undefined
  const { rapier } = s.build,
    world = new rapier.World({ x: 0, y: 0, z: 0 })
  try {
    const build = new BuildWorld(rapier, world, s.terrain)
    const parts = assemble({ build, terrain: s.terrain }, pieces)
    kit = build.pack((parts.find(p => p.def.seat) ?? parts.at(-1)!).links[0])!
    kits.set(boat, kit)
    return kit
  } finally {
    world.free()
  }
}

export function pierAt(piers: Pier[], pos: { x: number; y: number; z: number }) {
  if (pos.y > -1.8 && pos.y < 4)
    for (const p of piers) {
      const x = (pos.x - p.x) * p.out
      if (x > -17.5 && x < 6.8 && Math.abs(pos.z - p.z) < 2.55) return p
    }
  return undefined
}

/** How far from the mark of a berth something is still in it, and how far above or below the water. */
const REACH = 5.56,
  DEEP = 3.54
/** Whether this is in a berth of one of these piers: on the water beside it, where whatever comes off a jack is launched. */
export function inSlip(piers: Pier[], at: { x: number; y: number; z: number }) {
  const near = (p: Pier, port: boolean) => Math.hypot(at.x - slip(p, port).x, at.z - slip(p, port).z) < REACH
  return Math.abs(at.y) <= DEEP && piers.some(p => !withinPier(p, at.x, at.z) && (near(p, false) || near(p, true)))
}
/**
 * Why what stands on a jack in a berth is not let into the water, or nothing. Its floats have to hold up all that it weighs,
 * by the figures on the shelf. The water holds up every other piece too, but each at its middle alone, which steadies
 * nothing: a bare deck lies awash, and the push of a motor under it throws it over. What lifts itself is no boat.
 */
export function overladen(s: Pick<Sim, 'build' | 'terrain'>, on: Link) {
  const parts = new Set([...s.build.mechanism(on)].map(l => l.part)),
    jack = [...parts].find(p => p.def.jack)
  if (!jack || !inSlip(s.terrain.piers, s.build.worldPose(jack.links[0]).pos)) return ''
  let floats = 0,
    mass = 0
  for (const { def: d } of parts) {
    const does = rating(d)?.does
    if (does === 'lifts' || does === 'carries') return ''
    if (does === 'floats') floats += rating(d)!.amount
    if (!d.jack) mass += d.mass
  }
  return floats < mass ? `Not enough floats: they carry ${Math.floor(floats)} of ${Math.ceil(mass)} kg` : ''
}
/** Both sides of the pier can be used at once. This also catches two launches in one physics tick. */
export function inBerth(s: Sim, p: Pier, port = false) {
  const mark = slip(p, port)
  let best: Machine | undefined,
    nearest = REACH
  for (const m of s.vehicles.machines) {
    if (!m.seat || !m.marine.length) continue
    const { pos } = s.build.worldPose(m.seat.links[0])
    if (Math.abs(pos.y) > DEEP || (pos.z - p.z) * (mark.z - p.z) <= 0) continue
    let r = Math.hypot(pos.x - mark.x, pos.z - mark.z)
    // The helm of a ship can be far from the mark that she lies over.
    for (const h of m.marine)
      if (h.def.marine === 'hull') {
        const { pos } = s.build.worldPose(h.links[0])
        r = Math.min(r, Math.hypot(pos.x - mark.x, pos.z - mark.z))
      }
    if (r < nearest) {
      nearest = r
      best = m
    }
  }
  return best
}

export function freeBerth(s: Sim, p: Pier) {
  if (!inBerth(s, p)) return false
  if (!inBerth(s, p, true)) return true
  return undefined
}

export const marineKit = (kit: KitBuild) => kit.parts.some(p => def(p.def).marine)
/** The height a boat is put down at. A small one drops in from just over the water, and a ship is set to the depth that it floats at. */
export function waterline(plan: Plan) {
  return Math.ceil((0.13 - draft(plan) - plan.drop) / PLATE) * PLATE
}
/** How deep a ship lies in the water, in meters. Nothing for a boat. */
const draft = (plan: Plan) => Math.max(0, ...plan.kit.parts.map(p => def(p.def).p?.draft ?? 0))
/** The highest ground under a build. */
function highest(land: Pick<Terrain, 'heightAt'>, { min, max }: Plan, at: Vector3) {
  let top = -Infinity
  for (let x = min.x; x < max.x + 0.7; x += 0.7)
    for (let z = min.z; z < max.z + 0.7; z += 0.7)
      top = Math.max(top, land.heightAt(at.x + Math.min(x, max.x), at.z + Math.min(z, max.z)))
  return top
}
export function restAt(s: Sim, plan: Plan, x: number, z: number) {
  const terrain = s.terrain
  if (terrain.piers.length && terrain.heightAt(x, z) < -0.45 && marineKit(plan.kit))
    return { y: waterline(plan), gap: 0 }
  return plan.rest((a, b) => terrain.heightAt(a, b), x, z)
}

/** The water that a ship keeps under its keel where it is launched, in meters. */
const UNDER = 0.25
export function mooring(p: Pier, kit: KitBuild, port = false, land?: Pick<Terrain, 'heightAt'>) {
  const spot = slip(p, port),
    plan = new Plan(kit, alignKit(kit, (-p.out * Math.PI) / 2))
  const base = new Vector3(spot.x, waterline(plan), spot.z)
  // A saved craft can be wider than the marina launch.
  const side = port ? -p.out : p.out
  const edge = side === 1 ? -plan.min.z : plan.max.z
  base.z += side * STUD * Math.max(0, Math.ceil((edge - 1.4) / STUD))
  // A ship reaches in to where a boat never does. It lies farther out, until there is water under all of it.
  const deep = draft(plan)
  if (deep && land)
    for (let n = 0; n < 24 && highest(land, plan, base) > WATER_LEVEL - deep - UNDER; n++) base.x += p.out * STUD
  return { plan, base }
}

export function launch(s: Sim, at: Vector3, boat: Boat, port = false) {
  const pier = pierAt(s.terrain.piers, at)
  if (!pier) return { why: 'Stand on the pier' }
  const kit = boatKit(s, boat)
  if (!kit || !marineKit(kit)) return { why: 'Choose a boat' }
  if (typeof port !== 'boolean' || inBerth(s, pier, port)) return { why: 'That berth is in use' }
  const { plan, base } = mooring(pier, kit, port, s.terrain)
  if (s.build.blocked(plan, base)) return { why: 'Move the boat or clear the berth first' }
  const parts = s.build.stamp(plan, base),
    // A boat that somebody found on an island may have no seat. It goes into the water all the same.
    one = parts.find(p => p.def.seat) ?? parts.find(p => !p.def.jack)
  if (boat !== 'raft' && one) s.build.release(one.links[0])
  return { why: '', parts: parts.filter(p => !p.def.jack || boat === 'raft') }
}
