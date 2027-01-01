import { Quaternion, Vector3 } from 'three'
import { BuildWorld } from './build.ts'
import { gathered } from './build/stamps.ts'
import { Plan, type KitBuild } from './kit.ts'
import { buildHome, HOMES, ROWS, type Home } from './pip-homes.ts'
import type { Sim } from './sim.ts'
import { placer } from './starter.ts'
import { HALF } from './terrain/grid.ts'
import { STUD } from './units.ts'
import { WATER_LEVEL } from './water.ts'

export type Plot = { x: number; z: number; turns: number }
const plans = new Map<string, Plan[]>()
const upright = new Quaternion()

/** Assemble once on an empty patch of grid. Like the garage, this also
 * works out every real joint, so taking the roof off works as expected. */
export function denPlan(s: Sim, style: Home, turns = 0, rows = ROWS.least) {
  const name = style + rows
  let choices = plans.get(name)
  if (!choices) {
    const { rapier } = s.build,
      world = new rapier.World({ x: 0, y: 0, z: 0 })
    let kit: KitBuild
    try {
      const build = new BuildWorld(rapier, world, s.terrain)
      const y = s.terrain.heightAt(0, 0)
      buildHome(placer({ build, terrain: s.terrain }, 0, 0, y), style, rows)
      kit = gathered([...build.parts.values()], new Vector3(0, y, 0))
    } finally {
      world.free()
    }
    choices = [0, 1, 2, 3].map(i => new Plan(kit, i))
    plans.set(name, choices)
  }
  return choices[turns]
}

/** Whether a place is on dry land of the island itself: not at a destination, and not on a pier or a ship beside it. */
export function onMainland({ terrain }: Pick<Sim, 'terrain'>, { x, z }: { x: number; z: number }) {
  return Math.max(Math.abs(x), Math.abs(z)) < HALF && !terrain.landAt(x, z) && terrain.heightAt(x, z) > WATER_LEVEL
}

export function siteOf(s: Sim, p: Plot) {
  const x = p.x * STUD,
    z = p.z * STUD
  return new Vector3(x, s.terrain.heightAt(x, z), z)
}
const occupied = 'Something is in the way. Try another spot.'
const uneven = 'Find a level spot on the grass or building grid.'

/** Check the whole footprint including the empty room and its entrance.
 * A roof cannot be dropped over a parked car, a friend or a small build. */
export function siteIssue(s: Sim, style: Home, p: Plot, rows = ROWS.least) {
  const { terrain, build } = s
  const at = siteOf(s, p)
  if (Math.max(Math.abs(at.x), Math.abs(at.z)) > HALF - 5 || at.y <= WATER_LEVEL + 0.06) return uneven
  const plan = denPlan(s, style, p.turns, rows)
  const min = plan.min.clone().add(at),
    max = plan.max.clone().add(at)
  // Leave space for the companion to turn and enter even when placed
  // against an older build. Keep the approach on the same level as the bed.
  const direction = p.turns & 1 ? 'x' : 'z'
  if (p.turns < 2) max[direction] += 1.1
  else min[direction] -= 1.1
  for (let x = Math.floor(min.x / STUD + 0.08); x < Math.ceil(max.x / STUD - 0.08); x++)
    for (let z = Math.floor(min.z / STUD + 0.08); z < Math.ceil(max.z / STUD - 0.08); z++)
      if (!terrain.hasStud((x + 0.5) * STUD, at.y, (z + 0.5) * STUD)) return uneven
  min.y = at.y + 0.06
  const size = max.clone().sub(min).multiplyScalar(0.5)
  const room = new build.rapier.Cuboid(size.x + 0.048, size.y, size.z + 0.048)
  if (s.physics.intersectionWithShape(min.add(size), upright, room, build.rapier.QueryFilterFlags.EXCLUDE_SENSORS))
    return occupied
  return ''
}

export function availableSpots(s: Sim, style: Home, at: Vector3, yaw: number, rows = ROWS.least) {
  const sites: Plot[] = []
  for (const range of [6.8, 9.25, 5.4]) {
    for (const step of [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6]) {
      const a = yaw + (step * Math.PI) / 6
      const p = {
        x: Math.round((at.x - Math.sin(a) * range) / STUD),
        z: Math.round((at.z - Math.cos(a) * range) / STUD),
        turns: Math.round((a * 2) / Math.PI) & 3,
      }
      if (sites.some(v => Math.hypot(v.x - p.x, v.z - p.z) < 8)) continue
      if (!siteIssue(s, style, p, rows)) sites.push(p)
      if (sites.length === 8) return sites
    }
  }
  return sites
}

export function placeDen(s: Sim, who: Vector3, style: Home, p: Plot, rows = ROWS.least) {
  if (
    !s.companion ||
    !s.terrain.island.sanctuary ||
    typeof style !== 'string' ||
    !Object.hasOwn(HOMES, style) ||
    !Number.isInteger(rows) ||
    rows < ROWS.least ||
    rows > ROWS.most ||
    !Number.isSafeInteger(p.x) ||
    !Number.isSafeInteger(p.z) ||
    !Number.isInteger(p.turns) ||
    p.turns < 0 ||
    p.turns > 3 ||
    Math.hypot(p.x * STUD - who.x, p.z * STUD - who.z) > 10
  )
    return { why: 'Choose a nearby spot on Green Isle.' }
  const at = siteOf(s, p)
  if (Math.abs(at.y - who.y) > 3) return { why: 'Move closer to the ground first.' }
  const issue = siteIssue(s, style, p, rows)
  if (issue) return { why: issue }
  const plan = denPlan(s, style, p.turns, rows)
  // The broad phase does not see parts from the same tick yet. Also
  // check the live build list before committing a potentially large stamp.
  const boxMin = plan.min.clone().add(at),
    boxMax = plan.max.clone().add(at)
  const out = { pos: new Vector3(), quat: new Quaternion() }
  for (const part of s.build.parts.values()) {
    const { pos } = s.build.worldPose(part.links[0], out)
    if (
      pos.x >= boxMin.x - 0.02 &&
      pos.x <= boxMax.x + 0.02 &&
      pos.z >= boxMin.z - 0.02 &&
      pos.z <= boxMax.z + 0.02 &&
      pos.y >= at.y - 0.02 &&
      pos.y < boxMax.y
    )
      return { why: occupied }
  }
  if (s.build.blocked(plan, at)) return { why: occupied }
  return { why: '', parts: s.build.stamp(plan, at) }
}
