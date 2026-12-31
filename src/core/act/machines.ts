import type { Done } from '../act.ts'
import { launch as launchBoat } from '../boatyard.ts'
import { assemble as assembleCar } from '../garage-cars.ts'
import { channelOf } from '../vehicle.ts'
import { type Asked, digit, GONE, NO, type Of, OK } from './asked.ts'

// Working what drives, flies or sails, and getting something to do it with.

export function channel({ build, reach }: Asked, a: Of<'channel'>): Done {
  const p = build.parts.get(a.id)
  if (!p || channelOf(p) === undefined || !digit(a.n)) return GONE
  if (!reach(p.links[0])) return NO
  build.setChannel(p, a.n)
  return OK
}

export function key({ build, driven }: Asked, a: Of<'key'>): Done {
  const m = driven(a.id)
  if (
    !m ||
    !['w', 'a', 's', 'd'].includes(a.key) ||
    !Array.isArray(a.channels) ||
    a.channels.length > 9 ||
    !a.channels.every(digit)
  )
    return NO
  build.setKey(m.seat!, a.key, a.channels)
  return OK
}

export function press({ vehicles, driven }: Asked, a: Of<'press'>): Done {
  const m = driven(a.seat)
  if (!m || (a.n !== null && !digit(a.n))) return NO
  return { why: vehicles.press(m, a.n ?? undefined)?.why ?? '' }
}

export function reverse({ vehicles, driven }: Asked, a: Of<'reverse'>): Done {
  const m = driven(a.seat)
  if (!m || !digit(a.n)) return NO
  vehicles.reverse(m, a.n)
  return OK
}

export function flip({ vehicles, driven }: Asked, a: Of<'flip'>): Done {
  const m = driven(a.seat)
  if (!m) return NO
  if (vehicles.flip(m)) return OK
  return { why: [...m.groups].some(g => g.fixed) ? 'It’s fixed in place' : 'Slow down to flip it' }
}

export function service({ sim, build, reach, driven }: Asked, a: Of<'service'>): Done {
  const m = driven(a.seat),
    bench = build.parts.get(a.bench)
  if (!m?.seat || !bench?.def.workshop || !reach(bench.links[0])) return NO
  return { why: sim.garage.service(m.seat, bench, a.action) }
}

export function assemble({ sim, who, build }: Asked, a: Of<'assemble'>): Done {
  const bench = build.parts.get(a.bench)
  if (who.seat || !bench?.def.workshop) return NO
  return assembleCar(sim, who.pos, bench, a.car)
}

export function launch({ sim, who }: Asked, a: Of<'launch'>): Done {
  return who.seat ? NO : launchBoat(sim, who.pos, a.boat, a.port)
}

export function take({ sim, who }: Asked, a: Of<'take'>): Done {
  return sim.berths.ask(who, a)
}

export function want({ sim, who }: Asked, a: Of<'want'>): Done {
  return sim.berths.ask(who, a)
}
