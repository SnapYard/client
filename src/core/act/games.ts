import type { Done } from '../act.ts'
import { type Asked, NO, nums, type Of, OK } from './asked.ts'

// What only means something in a battle or a match.

export function hero({ sim, who }: Asked, a: Of<'hero'>): Done {
  return !sim.battle ? NO : sim.battle.choose(a.id, who.id) ? OK : { why: 'Somebody else has that hero' }
}

export function buy({ sim, who }: Asked, a: Of<'buy'>): Done {
  const f = sim.battle?.of(who.id),
    s = Number.isInteger(a.site) && sim.battle?.sites[a.site]
  return f && s ? { why: sim.battle!.buy(f, s) ?? '' } : NO
}

export function ready({ sim, who }: Asked): Done {
  sim.match?.ready(who.id)
  return OK
}

export function scrap({ sim, who }: Asked): Done {
  sim.match?.scrap(who.id)
  return OK
}

export function fire({ sim, who }: Asked, a: Of<'fire'>): Done {
  if (nums([a.yaw, a.pitch, a.power], 3, 1e4)) sim.match?.fire(who.id, a.yaw, a.pitch, a.power)
  return OK
}
