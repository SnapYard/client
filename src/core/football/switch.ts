import { chaseLoose } from './fumble.ts'
import {
  assigned,
  at,
  loose,
  base,
  control,
  distance,
  snapLimit,
  pos,
  side,
  SIZE,
  solo,
  team,
  type Field,
} from './field.ts'

/** Huddle and set use the same formation order, even when a teammate
 * has taken control of a different player during the countdown. */
function cycleDefender(s: Field, i: number) {
  const current = control(s, i),
    start = base(side(i))
  const teammate = solo(s, i) ? -1 : control(s, i ^ 1)
  const saved = teammate < 0 ? -1 : assigned(s, i ^ 1)
  for (let k = 1; k < SIZE; k++) {
    const n = start + ((pos(current) + k) % SIZE)
    if (n !== teammate && n !== saved) return n
  }
  return current
}
function startAs(s: Field, i: number, role: number) {
  const a = s.seats[i],
    b = s.seats[i ^ 1]
  if (b.defend === role) b.defend = a.defend
  a.defend = role
}
export function rotate(s: Field, i: number) {
  if (side(i) === s.offense) return
  startAs(s, i, pos(cycleDefender(s, i)))
  s.seats[i].change = 0
  s.seats[i].swap = s.seats[i ^ 1].swap = -1
}
/** Keep the play and adjustments on their original shirts until the
 * whistle. Only deliberate selections on defense choose the next starter.
 * Chasing a pick and automatically controlling a return never count. */
export function keepDefenders(s: Field) {
  const start = (1 - s.offense) * 2
  for (const i of [start, start + 1]) {
    const seat = s.seats[i]
    if (seat.owner >= 0 && seat.focus >= 0) startAs(s, i, seat.focus)
  }
}

/** Before the snap cycle in formation order. Afterwards switch to the closest
 * available defender. Rapid presses work down the list instead of toggling a pair. */
export class Switches {
  private readonly wheels = Array.from({ length: 4 }, () => ({ until: -2, target: -2, used: new Set<number>() }))
  next(s: Field, i: number) {
    const start = base(side(i)),
      current = control(s, i)
    const spill = loose(s)
    if (!spill && team(s.carrier) === side(i)) return current
    if (s.phase === 'set') return cycleDefender(s, i)
    const mate = solo(s, i) ? -1 : control(s, i ^ 1)
    const spare = mate < 0 ? -1 : assigned(s, i ^ 1)
    const free = (n: number) => n !== mate && n !== spare && n !== current
    const carrier = s.players[s.carrier],
      to = spill
        ? chaseLoose(spill)
        : (s.flight?.to ?? at(carrier.x + carrier.vx * 0.17, carrier.y + carrier.vy * 0.17))
    const t = snapLimit(s) - s.left,
      key = spill ? -1 : (s.flight?.target ?? s.carrier),
      cycle = this.wheels[i]
    if (t > cycle.until || key !== cycle.target) cycle.used.clear()
    cycle.until = t + 0.87
    cycle.target = key
    cycle.used.add(current)
    let next = current,
      high = Infinity
    for (let n = start; n < start + SIZE; n++) {
      if (!free(n)) continue
      const p = s.players[n]
      const slow =
        p.move === 'pancake' || p.move === 'down' || p.move === 'spin' || p.move === 'dive' || p.move === 'layout'
      const penalty = slow ? 19 : p.move === 'engaged' ? 5 : 0
      const cost = distance(p, to) + penalty + (cycle.used.has(n) ? 1000 : 0)
      if (cost < high) {
        next = n
        high = cost
      }
    }
    if (high >= 1000) cycle.used.clear()
    return next
  }
}
