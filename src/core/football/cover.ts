import { width } from './builds.ts'
import { base, distance, loose, SIZE, team, type Field } from './field.ts'

/** How much farther than their pads a tackler reaches, by what they are doing. As `tackle` has it. */
const REACH: Record<string, number> = { dive: 0.56, rip: 0.29 }
/** Out of it for now: on the ground, or spun off their feet. */
const OUT = ['down', 'pancake', 'spin', 'layout']

/** Seconds until the first tackler gets a hand on the runner if everybody keeps on as they are, and Infinity while nobody will. It
 * only reads the field, and nothing in the play goes by it: it is for how the runner holds the ball. */
export function untilHit(s: Field) {
  if (s.hold) return 0
  if (s.flight || loose(s)) return Infinity
  const c = s.players[s.carrier],
    first = base(1 - team(s.carrier))
  let soonest = Infinity
  for (let i = first; i < first + SIZE; i++) {
    const d = s.players[i],
      far = distance(c, d)
    if (far > 5.5 || OUT.includes(d.move)) continue
    const gap = far - width(s, i, s.carrier) - (REACH[d.move] ?? 0.05),
      blocked = d.move === 'engaged'
    // Somebody who is still being blocked matters only within arm's length: they may come off the block at any moment.
    if (gap <= (blocked ? 0.4 : 0.25)) return 0
    const x = d.x - c.x,
      y = d.y - c.y,
      vx = d.vx - c.vx,
      vy = d.vy - c.vy,
      closing = -(x * vx + y * vy) / far
    if (closing < 0.5) continue
    if (blocked) {
      // Unless the blocker is no longer in their way.
      const b = s.players[d.link]
      if (b && (d.x - b.x) * x + (d.y - b.y) * y < 0.6 * far) soonest = Math.min(soonest, gap / closing)
      continue
    }
    // From here a dive arrives sooner than anybody could cover up.
    if (far < 2.9) return 0
    // How far the two pass from each other at the closest. Well clear is no danger.
    const miss = Math.abs(x * vy - y * vx) / Math.hypot(vx, vy)
    if (miss < far - gap + 0.9) soonest = Math.min(soonest, gap / closing)
  }
  return soonest
}
