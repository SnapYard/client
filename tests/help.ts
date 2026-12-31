import { Vector3 } from 'three'
import { q4, type Part } from '../src/core/build.ts'
import { DESTINATIONS } from '../src/core/destination.ts'
import type { Sim } from '../src/core/sim.ts'
import type { Controls } from '../src/core/vehicle.ts'

/**
 * Leaves only the destinations named, for the rest of a test file that pins what a world is with them: how many pieces lie about,
 * which models come later, where the nearest pier is. A destination that is added has no part in such a file, and does not break it.
 * What tries a new destination is `npm run places`, tests/destinations.test.ts and the `destination` scene.
 */
export function only(...ids: string[]) {
  const kept = DESTINATIONS.filter(d => ids.includes(d.id))
  if (kept.length !== ids.length) throw new Error(`Of ${ids.join(', ')} only ${kept.map(d => d.id).join(', ')} exist`)
  DESTINATIONS.splice(0, DESTINATIONS.length, ...kept)
}

export const run = (sim: Sim, seconds: number, each?: (t: number) => void) => {
  for (let i = 0; i < seconds * 120; i++) {
    each?.(i / 120)
    sim.step()
  }
}
export const upright = (p: Part) => new Vector3(0, 1, 0).applyQuaternion(q4(p.links[0].group.body.rotation())).y
export const DOWN = new Vector3(0, -1, 0)

export function drive(sim: Sim, seat: Part): Controls {
  const m = sim.vehicles.machineOf(seat)!
  m.occupied = true
  return (m.controls = { throttle: 0, steer: 0, brake: false, boost: false, turn: 0, on: 0 })
}
