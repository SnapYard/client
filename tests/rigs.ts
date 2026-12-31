// At the hoists of Kestrel Rock, for the tests: the rock alone in the sea, pieces put on a rail as a builder puts them, and a lever pulled.
import type { Vector3 } from 'three'
import { act, type Actor } from '../src/core/act.ts'
import { PART_BY_ID } from '../src/core/catalog.ts'
import { DESTINATIONS } from '../src/core/destination.ts'
import { stock } from '../src/core/pit.ts'
import type { HoistSpec } from '../src/core/puzzles/hoist.ts'
import { poseOn } from '../src/core/puzzles/rig.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import { run } from './help.ts'
import RAPIER from './physics.ts'

export const rock = DESTINATIONS.find(d => d.id === 'kestrel-rock')!,
  SHUTTER = 'kestrel-rock/great-shutter',
  CRATE = 'kestrel-rock/test-crate',
  PLANK = 'kestrel-rock/long-plank'
export const specOf = (key: string) => rock.puzzles!.find(p => `${rock.id}/${p.id}` === key) as HoistSpec

/** A kind of lifting piece, and the stud of the rail that its middle is over: between two studs for one that is two wide. */
export type Lay = [id: string, at: number]
const BALLOON = 'balloon',
  STONE = 'windhover-core-small'
/** On the shutter's rail: what raises it, and what is too little, too much, and enough but too far left. */
export const RAISES: Lay[] = [
    [STONE, 1.5],
    [BALLOON, 3.5],
    [STONE, 7.5],
  ],
  SHORT: Lay[] = [
    [BALLOON, 1.5],
    [STONE, 3.5],
  ],
  OVER: Lay[] = [
    [BALLOON, 1.5],
    [BALLOON, 3.5],
    [STONE, 7.5],
  ],
  TILTS: Lay[] = [
    [BALLOON, 1.5],
    [STONE, 3.5],
    [STONE, 7.5],
  ]

/** The rock alone in the sea off Green Isle, with what stands on it. */
export function alone() {
  const s = new Sim(RAPIER, new Terrain('island', [rock]))
  s.terrain.ensure(rock.at[0] + 10, rock.at[1] - 50, 80)
  stock(s)
  run(s, 0.1)
  return s
}
export const hoist = (s: Sim, key: string) => s.puzzles.hoists.of(key)!
/** Somebody who stands there. */
export const who = (pos: Vector3, id = 0): Actor => ({ id, pos: pos.clone(), seat: null })
/** What putting a piece on a rail asks for. */
export function placing(s: Sim, key: string, [id, at]: Lay) {
  const { pos, quat } = poseOn(hoist(s, key).rig, PART_BY_ID.get(id)!, at)
  return {
    do: 'place' as const,
    def: id,
    color: 3,
    pos: pos.toArray(),
    quat: quat.toArray() as [number, number, number, number],
    group: 0,
    clip: null,
  }
}
/** Puts one piece on a rail, as somebody beside it: why not, or nothing. */
export const hang = (s: Sim, key: string, lay: Lay) => act(s, who(hoist(s, key).at), placing(s, key, lay)).why
/** Takes everything off a rail and puts these on it. */
export function lay(s: Sim, key: string, on: readonly Lay[]) {
  const h = hoist(s, key)
  for (const { part } of [...h.rig.on]) act(s, who(h.at), { do: 'remove', id: part.id })
  const whys = on.map(l => hang(s, key, l))
  run(s, 0.1)
  return whys
}
/** Pulls its lever, as somebody beside that: why not, or nothing. */
export const pull = (s: Sim, key: string) => act(s, who(hoist(s, key).rig.lever), { do: 'pull', rig: key }).why
