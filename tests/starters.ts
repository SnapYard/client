// The car and the flyer that an island starts with, for the tests about them.
import { islandOf } from '../src/core/island.ts'
import { Sim } from '../src/core/sim.ts'
import { CAR_SPOT, FLYER_SPOT, startersOf } from '../src/core/starter.ts'
import { Terrain } from '../src/core/terrain.ts'
import { drive, run } from './help.ts'
import RAPIER from './physics.ts'

export const WORLDS = ['island', 'desert'] as const
/** Both on their jacks, where an island has them at the start. */
export const start = (world: string) => {
  const sim = new Sim(RAPIER, new Terrain(world)),
    car = startersOf(islandOf(world)).car(sim, ...CAR_SPOT),
    flyer = startersOf(islandOf(world)).flyer(sim, ...FLYER_SPOT)
  return { sim, car, flyer }
}
/** The flyer in the air, with somebody at its controls. */
export const aloft = (world: string) => {
  const sim = new Sim(RAPIER, new Terrain(world)),
    flyer = startersOf(islandOf(world)).flyer(sim, ...FLYER_SPOT)
  sim.build.release(flyer.seat.links[0])
  run(sim, 1)
  const c = drive(sim, flyer.seat)
  sim.vehicles.press(sim.vehicles.machineOf(flyer.seat)!, 2)
  run(sim, 4)
  return { sim, flyer, c, m: () => sim.vehicles.machineOf(flyer.seat)!, body: () => flyer.seat.links[0].group.body }
}
