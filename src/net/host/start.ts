import { board } from '../football.ts'
import type { Host } from '../host.ts'
import type { Down } from '../messages.ts'
import type { Visitor } from './visitor.ts'

/**
 * All that somebody is sent who has just come, or who missed something. What a newcomer must know goes here, in `start` in
 * `messages.ts`, and in `src/net/guest/start.ts`, which takes it in.
 */
export function wholeWorld({ sim, side, battle, match }: Host, g: Visitor): Extract<Down, { k: 'start' }> {
  const at = sim.clearing(sim.character.pos),
    { engineering, football } = sim
  return {
    k: 'start',
    turn: side.temple?.turn,
    t: sim.time,
    patch: { ...sim.build.describe(sim.build.parts.values()), ...sim.terrain.told },
    worms: sim.worms.list.map(w => w.lie),
    at: at.toArray(),
    clips: sim.build.rules.clips,
    ...battle?.start(g.who.id),
    ...(football && { football: board(football, g.who.id) }),
    ...(engineering && {
      engineering: engineering.snapshot(),
      freight: engineering.freight.snapshot(),
      carried: engineering.carried,
    }),
    ...(match && { match: match.say(side.me().name) }),
  }
}
