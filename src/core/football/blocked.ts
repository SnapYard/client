// After a kick is blocked the ball is anybody's. It uses the loose ball of a fumble, with the rules of a kick:
// either side may pick it up and run behind the line, and beyond it only the receivers may.
import { clamp, LENGTH, qb, team, type Field, type Finish, type Moment } from './field.ts'
import { progressAtWhistle, scramble } from './fumble.ts'
import { atPosts, isKick } from './match.ts'
import { remember } from './moments.ts'
import { trajectory } from './kicking.ts'

/** The loose ball of this down came off a blocked kick, not out of a runner's hands. */
export function blockedKick(s: Field) {
  const k = s.kick,
    b = s.fumble
  return !!k && !!b && s.unit !== 'onside' && k.jump >= 0 && b.hit === k.jump && b.by === qb(s)
}
/** The same thing told by the play's moment, which also holds for film from before the block. */
export const blockMoment = (s: Field, m: Moment) =>
  m.kind === 'Fumble' && isKick(s.unit) && s.unit !== 'onside' && m.other === qb(s)
/** Off the rusher's hands. Most go back or to the side; a few still cross the line. */
export function deflect(s: Field, luck: number) {
  const k = s.kick!,
    { x, y, h } = trajectory(k)
  const spin = (luck * 7.3) % 1,
    punt = s.unit === 'punt'
  s.fumble = {
    by: qb(s),
    hit: k.jump,
    stripSack: false,
    spot: y,
    won: -1,
    age: 0,
    x,
    y,
    h: clamp(h, 0.5, 3.6),
    // The edge rusher meets a punt off the foot, and it goes wide of the punter, usually back past him.
    vx: (spin < 0.5 ? -1 : 1) * (punt ? 5 + 3 * Math.abs(2 * spin - 1) : 1.5 + 6 * Math.abs(2 * spin - 1)),
    vy: punt ? 1.5 - 13.5 * luck : 3 - 14 * luck,
    vz: 1.2,
  }
  k.stage = 'return'
  k.caught = y
  s.carrier = qb(s)
  s.passed = true
  s.picked = false
  // Everybody is free to go after it. The blockers have their backs to the ball, and find out last.
  for (const [i, p] of s.players.entries()) {
    if (p.move !== 'engaged' && p.move !== 'reach') continue
    const blocker = team(i) === s.offense
    p.move = blocker ? 'block' : 'idle'
    p.action = blocker ? (punt ? 0.55 : 1) : 0
    p.link = -1
  }
  // The rusher lands on his feet and running. The kicker still has a leg in the air and his back to the ball.
  const hero = s.players[k.jump],
    kicker = s.players[qb(s)]
  hero.move = 'idle'
  hero.action = hero.cool = 0
  kicker.move = 'kick'
  kicker.action = 1.15
  // The holder has to get up off his knee.
  const holder = s.players[qb(s) + 5]
  if (holder.move === 'holder') holder.action = 1
  remember(s, 'Fumble', k.jump, qb(s))
}
export function blockedScramble(s: Field, dt: number): Finish | null {
  const raw = scramble(s, dt)
  const b = s.fumble!
  if (b.won === -2) return b.y >= LENGTH ? 'Touchback' : b.y <= 0 ? 'Safety' : 'Out of bounds'
  // The kickers may only fall on it beyond the line. That ends the play and it is the receivers' ball.
  if (b.won >= 0 && team(b.won) === s.offense && b.y >= s.spot) return b.y >= LENGTH ? 'Touchback' : 'Downed punt'
  return raw
}
/** Where a place kick that crossed the line and was never touched by the receivers there comes back to. */
export const missedSpot = (s: Field) => Math.max(20, LENGTH - s.spot + 7)

function blockedTry(s: Field, raw: Finish): Finish {
  const t = s.offense
  if (raw === 'Touchdown') {
    s.points[t] += 2
    return 'Two points'
  }
  if (raw === 'Pick six') {
    s.points[1 - t] += 2
    return 'Defensive two'
  }
  // One point for a safety on a try.
  if (raw === 'Safety') {
    s.points[s.picked ? t : 1 - t]++
    return raw
  }
  return 'Try failed'
}
export function blockedScore(s: Field, raw: Finish): Finish {
  if (s.unit === 'point') return blockedTry(s, raw)
  const t = s.offense,
    b = s.fumble!,
    spot = b.won === -2 ? b.y : progressAtWhistle(s)
  if (raw === 'Pick six') {
    s.points[1 - t] += 6
    s.gain = clamp(Math.round(b.y), 0, LENGTH)
    return 'Return TD'
  }
  if (raw === 'Touchdown') {
    s.points[t] += 6
    s.gain = LENGTH - s.spot
    return raw
  }
  if (raw === 'Safety') {
    s.points[s.picked ? t : 1 - t] += 2
    return raw
  }
  const yard = clamp(Math.floor(spot), 1, LENGTH - 1)
  s.next = raw === 'Touchback' ? 20 : LENGTH - yard
  if (raw === 'Touchback' && !atPosts(s.unit)) return raw
  if (s.picked) return raw === 'Touchback' ? raw : 'Blocked kick'
  // Out of bounds, or dead in the kickers' hands beyond the line.
  if (b.won === -2 || raw === 'Downed punt' || raw === 'Touchback') {
    if (atPosts(s.unit) && b.y >= s.spot) s.next = missedSpot(s)
    return 'Blocked kick'
  }
  // The kickers kept it behind the line, so the same series goes on from where they were stopped.
  s.gain = yard - s.spot
  if (yard >= s.line) {
    s.next = yard
    s.ended = false
    return 'First down'
  }
  if (s.down === 4) return 'Turnover on downs'
  s.next = yard
  s.ended = false
  return 'Blocked kick'
}
