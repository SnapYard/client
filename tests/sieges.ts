// A match at Siege Isles, for the tests about it.
import { act } from '../src/core/act.ts'
import type { Siege } from '../src/core/siege.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import RAPIER from './physics.ts'

export const phase = (sim: Sim): string => sim.match!.phase
export const start = () => {
  const sim = new Sim(RAPIER, new Terrain('siege-isles')),
    m = sim.match!,
    siege = m.rules as Siege,
    me = m.places[0],
    who = { id: 0, pos: me.at, seat: null }
  const put = (id: string, x: number, y: number, z: number, at = me.at) =>
    act(sim, who, {
      do: 'place',
      def: id,
      color: 0,
      pos: [at.x + x * 0.35, at.y + y * 0.14, at.z + z * 0.35],
      quat: [0, 0, 0, 1],
      group: 0,
      clip: null,
    })
  return { sim, m, siege, me, who, put }
}
