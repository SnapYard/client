import { Quaternion, Vector3 } from 'three'
import { BuildWorld } from './build.ts'
import { def } from './catalog.ts'
import { Plan, type Kit, type KitBuild } from './kit.ts'
import type { Sim } from './sim.ts'
import { VEHICLES } from './starter.ts'
import { PLATE, STUD } from './units.ts'

/** Rooms are measured in meters, as are the pieces. A tall tower needs headroom even if it has a tiny base. */
export const ROOMS = ['Workshop', 'Service bay', 'Aircraft hangar', 'Construction yard'] as const
export function roomFor(plan: Plan) {
  const { x, y, z } = plan.max.clone().sub(plan.min),
    span = Math.max(x, z)
  if (span <= 4.8 && y <= 3) return 0
  if (span <= 5.8 && y <= 4) return 1
  if (span <= 9 && y <= 6) return 2
  return 3
}

/** Assemble examples on a separate workbench. No edits, events or undo records in the live world. */
export function examples(sim: Sim) {
  return (['roadster', 'buggy', 'plane', 'skiff'] as const).map((key, i): Kit => {
    const rapier = sim.build.rapier,
      physics = new rapier.World({ x: 0, y: 0, z: 0 })
    try {
      const build = new BuildWorld(rapier, physics, null)
      const car = VEHICLES[key].put({ build, terrain: sim.terrain }, 0, 0)
      return {
        id: 'example-' + key,
        name: ['Roadster', 'Dune buggy', 'Jetwing', 'Sand skiff'][i],
        at: 0,
        ...build.pack(car.jack.links[0])!,
      }
    } finally {
      physics.free()
    }
  })
}

/** Align the driver's forward axis to the door (or to the player's line of sight). */
export function alignKit(kit: KitBuild, yaw: number) {
  const seat = kit.parts.find(p => def(p.def).seat)
  if (seat) {
    const back = new Vector3(0, 0, 1).applyQuaternion(new Quaternion(...seat.quat).normalize())
    yaw -= Math.atan2(back.x, back.z)
  }
  return Math.round(yaw / (Math.PI / 2)) & 3
}

function heading(quat: Quaternion) {
  const v = new Vector3(0, 0, 1).applyQuaternion(quat)
  return Math.atan2(v.x, v.z)
}

/** Check the envelope on its wheels. The separate obstruction check uses the full, raised height in the bay. */
export function throughDoor(plan: Plan, halfWidth = 8 * STUD, height = 23 * PLATE, offset = 0) {
  return (
    plan.min.x >= offset - halfWidth + 0.01 &&
    plan.max.x <= offset + halfWidth - 0.01 &&
    plan.max.y - plan.drop < height - 0.01
  )
}

/** Keep the lifted vehicle clear of the rear bench and the front tracks, with room to roll out. */
export function fitsGarage(plan: Plan, door?: { halfWidth: number; height: number; offset: number } | null) {
  return (
    plan.max.z <= 7 * STUD + 0.001 &&
    plan.min.z >= -11 * STUD &&
    throughDoor(plan, door?.halfWidth, door?.height, door?.offset)
  )
}

export function liftSpot(sim: Sim, kit: KitBuild) {
  const me = sim.character.pos,
    bench = sim.garage.at(me)
  if (!bench || sim.garage.parked(bench) || !sim.garage.clearOfLift(bench, me)) return null
  const bay = sim.garage.spot(bench)
  if (!bay) return null
  const local = new Plan(kit, alignKit(kit, 0))
  if (!fitsGarage(local, sim.garage.doorway(bay))) return null
  const turns = alignKit(kit, heading(bay.quat)),
    plan = new Plan(kit, turns)
  if (sim.build.blocked(plan, bay.pos)) return null
  return { x: bay.pos.x, z: bay.pos.z, turns }
}

/** Try the forecourt first. Never place anything here: the player sees a ghost and confirms as usual. */
export function outsideSpot(sim: Sim, kit: KitBuild, yaw: number) {
  const me = sim.character.pos,
    bench = sim.garage.at(me),
    bay = bench && sim.garage.spot(bench)
  if (bay) yaw = heading(bay.quat)
  const turns = alignKit(kit, yaw),
    plan = new Plan(kit, turns),
    span = Math.max(Math.abs(plan.min.x), Math.abs(plan.min.z), plan.max.x, plan.max.z),
    snap = (n: number) => Math.round(n / STUD) * STUD
  for (const extra of [0, 4, 9, 15])
    for (const turn of [0, 0.52, -0.52, 1, -1, 1.57, -1.57, Math.PI]) {
      const a = yaw + turn,
        dist = span + (bay ? 5 : 3.6) + extra
      if (dist >= 43) continue
      const x = snap(me.x - Math.sin(a) * dist),
        z = snap(me.z - Math.cos(a) * dist),
        { y, gap } = plan.rest((u, v) => sim.terrain.heightAt(u, v), x, z)
      if (gap > 0.6 || y < -0.1 || Math.abs(me.y - y) > 5) continue
      sim.terrain.ensure(x, z, span + 2)
      if (!sim.build.blocked(plan, new Vector3(x, y, z))) return { x, z, turns }
    }
  return null
}
