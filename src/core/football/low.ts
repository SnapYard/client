import { clamp, type Field, type Runner } from './field.ts'

/** Seconds from the start of a slide until the runner is sitting on the turf, and how long the pose of it lasts. */
export const SIT = 0.2,
  SLIDE = 0.62
/** Seconds he may lie there without trying to get up. Then he has given himself up. */
export const IDLE = 1.5
/** What is on the clock of his pose when he lands, and when he starts to get up. */
export const LIE = IDLE + 1,
  RISE = 0.5

/** A diver with a pass in his hands who has yet to come down with it. It is not a catch until he lands in bounds (8-1-3). */
export const falling = (s: Field) => !!s.catch && !s.flight && s.players[s.carrier].move === 'layout'
/** On the ground or getting up, with the ball, and still in play. */
export const grounded = (p: Runner) => p.move === 'grounded' || p.move === 'rise'

const lerp = (a: number, b: number, t: number) => a + (b - a) * clamp(t, 0, 1)
/** Where the ball of a runner who is sliding, lying or getting up is: yards ahead of his middle, and to the side of the arm that
 * has it. A slider leans back, and the ball with him. A diver lands with it out in front and pulls it in under him. Null for
 * whoever is on his feet. */
export function lowBall(p: Runner): { ahead: number; side: number } | null {
  if (p.move === 'slide') {
    const sat = (SLIDE - p.action) / SIT
    return { ahead: lerp(0.6, 0.06, sat), side: lerp(0.25, 0.57, sat) }
  }
  if (p.move === 'grounded') return { ahead: lerp(0.95, 0.27, (LIE - p.action) / 0.15), side: 0.1 }
  if (p.move === 'rise') return { ahead: lerp(0.27, 0.6, (RISE - p.action) / 0.25), side: 0.1 }
  return null
}
