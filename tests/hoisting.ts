// Names and counts at the hoists of Kestrel Rock, for the tests about using them.
import type { Sim } from '../src/core/sim.ts'
import { rock } from './rigs.ts'

export const BIG = 'balloon',
  SMALL = 'balloon-small',
  STONE = 'windhover-core-small',
  FLOOR = 5.74,
  [AX, AZ] = rock.at,
  BERTH = 'kestrel-rock/windhover',
  FAR = 'That can’t be done from here'
export const kept = (s: Sim) => [...s.build.parts.values()].filter(p => p.kept).length,
  loose = (s: Sim) => [...s.build.parts.values()].filter(p => !p.kept).length,
  door = (s: Sim, key: string) => s.terrain.doors.find(d => d.opens === key)!
