import type { Done } from '../act.ts'
import { type Asked, NO, OK } from './asked.ts'

/** Whoever asks goes back to the start, alone: where to is for the host to find. Nothing that is built or driven is touched. */
export function home({ sim, who, build }: Asked): Done {
  const why = sim.homeward.refuses(who)
  if (why) return { why }
  const pos = sim.homeward.room(who.id)
  if (!pos) return { why: 'There is no room at the start' }
  build.emit({ type: 'home', pos })
  return OK
}

/** The host checks the player's feet at the drum, even for an action from this computer. */
export function drum({ sim, who }: Asked): Done {
  const l = sim.worms.lookout
  if (!l || who.seat || !l.atDrum(who.pos)) return NO
  return { why: l.beat() }
}
