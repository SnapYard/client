import { distance, type Field } from './field.ts'
import { ballSpan } from './goal.ts'
import { call } from './plays.ts'

/** What a player on offense may do past the line on a pass play. The game refuses what the rules forbid; it has no flags. */

/** Yards past the line of scrimmage where the rules on passes begin. */
const NEUTRAL = 1
/** How far past the line a lineman may be sent. Not beyond that yard on a pass play until the ball has been thrown. */
export const linemanLimit = (s: Field, yards: number) => (call(s).run || s.passed ? yards : Math.min(NEUTRAL, yards))

/** Half a passer from chest to back, in yards. Any of him still over the line keeps the pass legal. */
const HALF = 0.4
/** Where the middle of the passer is when all of him is past the line. */
export const passLimit = (s: Field) => s.spot + HALF

/** Follows the ball of a passer who runs up to the line. */
export class LineOfScrimmage {
  private over = false
  /** Whether all of the ball has been past the line and none of it is any more. Then there is no pass (8-1-2). */
  returned(s: Field) {
    const { front, back } = ballSpan(s, s.players[s.carrier].y)
    this.over ||= back > s.spot
    return this.over && front <= s.spot
  }
}

/** Whether `i` may block, there and then, a defender who stands where `j` does. Not past the line while a pass is in the air
 * and nobody has touched it, if that defender could still get to where it comes down. */
export function mayBlock(s: Field, i: number, j = i) {
  const f = s.flight
  if (!f || f.tip || s.players[i].y <= s.spot + NEUTRAL) return true
  return distance(s.players[j], f.to) > 4 + 9.5 * (f.duration - f.age)
}
