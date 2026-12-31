import { Vector3 } from 'three'
import { BuildWorld, type Part } from './build.ts'
import { Plan, type KitBuild } from './kit.ts'
import type { Sim } from './sim.ts'
import { VEHICLES } from './starter.ts'

export type Car = 'roadster' | 'buggy'
const kits = new Map<Car, KitBuild>()

/** Pack the very same car players start with, without touching the island or its undo history. */
function carKit(s: Sim, car: Car) {
  let kit = kits.get(car)
  if (kit) return kit
  const { rapier } = s.build,
    world = new rapier.World({ x: 0, y: 0, z: 0 })
  try {
    const build = new BuildWorld(rapier, world, s.terrain)
    const { seat } = VEHICLES[car].put({ build, terrain: s.terrain }, 0, 0)
    kit = build.pack(seat.links[0])!
    kits.set(car, kit)
    return kit
  } finally {
    world.free()
  }
}

/** The host checks the whole bay before fitting the new car. It goes down as one undoable build. */
export function assemble(s: Sim, at: Vector3, bench: Part, car: Car) {
  if ((car !== 'roadster' && car !== 'buggy') || s.garage.at(at) !== bench)
    return { why: 'Stand in the garage entrance' }
  const bay = s.garage.spot(bench)!
  if (s.garage.parked(bench)) return { why: 'There’s a vehicle in that bay' }
  const forward = new Vector3(0, 0, 1).applyQuaternion(bay.quat)
  const plan = new Plan(carKit(s, car), Math.round((Math.atan2(forward.x, forward.z) * 2) / Math.PI))
  const { y } = plan.rest((x, z) => s.terrain.heightAt(x, z), bay.pos.x, bay.pos.z)
  if (Math.abs(y - bay.pos.y) > 0.02) return { why: 'Build the garage on level ground' }
  if (!s.garage.clearOfLift(bench, at)) return { why: 'Step back to the entrance first' }
  if (s.build.blocked(plan, bay.pos)) return { why: 'Wait for the door or clear the bay' }
  return { why: '', parts: s.build.stamp(plan, bay.pos) }
}
