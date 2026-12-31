// Machines on hover pads over level sand and over the dunes, for the tests about how they fly.
import { def } from '../src/core/catalog.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import { run } from './help.ts'
import RAPIER from './physics.ts'
import { carry, FLAT, launch, type Ride } from './skimmers.ts'

export const calm = (terrain: Terrain) => {
  const sim = new Sim(RAPIER, terrain)
  sim.worms.list.length = 0 // they come up wherever they like
  return sim
}
export const flat = () => calm(new Terrain(FLAT, [])),
  dunes = () => calm(new Terrain('desert'))
export const LARGE = def('hover-pad').hover!,
  SMALL = def('hover-pad-small').hover!
export const list = (v: number[], d = 2) => v.map(n => n.toFixed(d)).join(' ')
export const middle = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length
/** Up over open sand, with somebody at the controls. */
export function ride(rig: { seat: Ride['seat']; pads: Ride['seat'][] }, sim: Sim, x = 60, z = 200) {
  const r = launch(sim, rig.seat)
  carry(r, x, z)
  run(sim, 4)
  return { ...r, r, pads: rig.pads, gaps: () => r.gaps(rig.pads), now: r.now }
}

/** The most it moved, spun and rose in a while, for places where it could go mad. */
export function worst(sim: Sim, r: Ride, seconds: number) {
  const w = { speed: 0, climb: 0, spin: 0 }
  run(sim, seconds, () => {
    const s = r.now(),
      a = r.body().angvel()
    w.speed = Math.max(w.speed, s.speed)
    w.climb = Math.max(w.climb, s.climb)
    w.spin = Math.max(w.spin, Math.hypot(a.x, a.y, a.z))
  })
  return w
}
