// The forge's dock for the tests: who stands where in it, the ship in her berth, and other boats set adrift.
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { act, type Act } from '../src/core/act.ts'
import { boatKit, foundBoat, waterline } from '../src/core/boatyard.ts'
import type { Part } from '../src/core/build.ts'
import { DESTINATIONS } from '../src/core/destination.ts'
import { Plan } from '../src/core/kit.ts'
import { type MoldsSpec } from '../src/core/puzzles.ts'
import { alignKit } from '../src/core/showroom.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import { run } from './help.ts'
import RAPIER from './physics.ts'

export const volcano = DESTINATIONS.find(d => d.id === 'volcano-island')!,
  floor = volcano.puzzles!.find(p => p.id === 'casting-floor') as MoldsSpec,
  KEY = 'volcano-island/emberkeel',
  SOLVED = 'volcano-island/casting-floor',
  PIECES_OF_HER = volcano.finds!.find(f => f.id === 'emberkeel')!.build!.pieces.length - 1,
  TAKE: Act = { do: 'take', find: KEY },
  deg = 180 / Math.PI

export const UP = new Vector3(0, 1, 0)
export const at = (sim: Sim, x: number, y: number, z: number) => {
  const o = sim.terrain.offshore.find(o => o.spec === volcano)!
  return new Vector3(o.x + x, y, o.z + z)
}
/** On the quay of the dock, beside her helm. */
export const gangway = (sim: Sim) => at(sim, 49.9, 1.6, -6.2)
/** Puts our own figure somewhere on the volcano. */
export function go(sim: Sim, x: number, y: number, z: number) {
  const p = at(sim, x, y, z)
  sim.terrain.ensure(p.x, p.z, 40)
  sim.character.teleport(p)
}
/** Somebody who has still to take her stands on the quay in the dock. */
export function docked(solved = true) {
  const sim = new Sim(RAPIER, new Terrain('island'))
  if (solved) sim.terrain.solve([SOLVED], true)
  sim.berths.want(0, KEY, true)
  go(sim, 49.9, 1.6, -6.2)
  run(sim, 3)
  return sim
}
export const me = (sim: Sim) => ({ id: 0, pos: sim.character.pos, seat: sim.character.seat, here: true })
export const ship = (sim: Sim) => sim.berths.of(KEY)!.ship
/** Where every piece is. */
export const poses = (sim: Sim, parts: readonly Part[]) => parts.map(p => sim.build.worldPose(p.links[0]))
/** The most that any piece differs between two moments, in meters, and in degrees. */
export const apart = (a: ReturnType<typeof poses>, b: ReturnType<typeof poses>) => {
  assert.equal(a.length, b.length)
  return [
    Math.max(...a.map((p, n) => p.pos.distanceTo(b[n].pos))),
    Math.max(...a.map((p, n) => p.quat.angleTo(b[n].quat))) * deg,
  ]
}
/** Takes her and sits down at the wheel, as the game does. */
export function take(sim: Sim) {
  const done = act(sim, me(sim), TAKE)
  assert.equal(done.why, '')
  const seat = done.parts!.find(p => p.def.seat)!
  sim.character.sit(seat)
  return { seat, parts: done.parts! }
}

/** Everything that a ship touches now that is not a part of her. */
export function touching(sim: Sim, parts: readonly Part[]) {
  const own = new Set(parts.flatMap(p => p.links.flatMap(l => l.colliders.map(c => c.handle)))),
    out: number[] = []
  for (const p of parts)
    for (const l of p.links)
      for (const c of l.colliders)
        sim.physics.contactPairsWith(c, other => {
          if (own.has(other.handle) || other.handle === sim.character.collider.handle) return
          sim.physics.contactPair(c, other, m => {
            if (m.numContacts() && m.contactDist(0) < 0) out.push(other.handle)
          })
        })
  return out
}
/** Puts a build down so many meters east and south of the middle of the berth, afloat, and lets go of it. */
export function adrift(sim: Sim, id: string, east: number, south: number, bow = -Math.PI / 2) {
  const b = sim.berths.of(KEY)!,
    kit = boatKit(sim, id === 'launch' ? id : foundBoat('volcano-island', id))!,
    plan = new Plan(kit, alignKit(kit, bow)),
    { min, max } = plan,
    foot = new Vector3(b.x + east - (min.x + max.x) / 2, waterline(plan), b.z + south - (min.z + max.z) / 2),
    made = sim.build.stamp(plan, foot)
  sim.build.release(made.find(p => p.def.seat)!.links[0])
  return made.filter(p => !p.def.jack)
}
/** Whether anything of the world's own touches the ship in the berth, or lies in the same water. */
export const alone = (sim: Sim) => !ship(sim) || !touching(sim, ship(sim)!).some(o => sim.build.byCollider.has(o))
