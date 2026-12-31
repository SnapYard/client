import { blockedKick } from './blocked.ts'
import type { Field, Finish } from './field.ts'
import { ballX } from './goal.ts'
import { inbounds } from './hash.ts'
import { kickPath } from './kicking.ts'
import { atPosts, freeKick, isTry } from './match.ts'

/** Where across the field the ball was when the play ended, in the frame of the side that snapped it. A ball that is dead
 * between the inbounds lines stays where it is. One that is dead outside them, or out of bounds, comes in to the nearer. */
export function deadAt(s: Field, why: Finish) {
  const spill = blockedKick(s) ? s.fumble! : null,
    loose = spill?.won === -2
  // A blocked place kick that crossed the line and was never the receivers' ball comes back to the spot of the kick.
  if (spill && atPosts(s.unit) && !s.picked && spill.y >= s.spot)
    if (loose || why === 'Downed punt' || why === 'Touchback') return s.hash
  // After a touchback it may be put down anywhere between them.
  if (why === 'Touchback') return 0
  // Any other blocked kick is dead where it was carried or rolled to, or where momentum took over near the goal line.
  if (spill) return inbounds(loose ? spill.x : (s.aside ?? ballX(s)))
  // The rules have chosen the spot: that of a fumble, or of an interception near the goal line.
  if (s.aside !== null) return inbounds(s.aside)
  // An incomplete pass goes back to the previous spot, and a missed or blocked kick comes out from its own.
  // So does grounding, unless it is spotted where the pass was thrown.
  if (['Incomplete', 'Intentional grounding', 'Spike', 'Blocked kick'].includes(why)) return s.hash
  if (atPosts(s.unit) && !s.fumble) return s.hash
  const k = s.kick
  if (!k || k.stage === 'return' || s.fumble) return inbounds(ballX(s))
  const { x } = kickPath(s)
  // A kickoff that comes down short costs 25 yards on the side where it landed.
  return inbounds(why === 'Short' ? Math.sign(x) * 1e3 : x)
}
/** Put the ball down across the field for the next play. `before` is the side that snapped the last one. A free kick and a try
 * may start anywhere between the inbounds lines, and the middle is the best of it. */
export function placeBall(s: Field, before: number) {
  const x = s.aside ?? s.hash
  s.hash = freeKick(s.unit) || isTry(s.unit) ? 0 : inbounds(s.offense === before ? x : -x)
}
