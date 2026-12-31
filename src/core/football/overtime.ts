import { team, touchdown, type Field } from './field.ts'
import { lostFumble } from './fumble.ts'
import { freeKick, isTry, type Clock } from './match.ts'

/** Overtime is to a quarter as ten minutes are to fifteen. */
export const overtimeLength = (c: Pick<Clock, 'size'>) => (c.size * 2) / 3
export const OVERTIME_BREAKS = 2
/** Both sides have had the ball: whoever scores next wins. */
export const suddenDeath = (s: Field) => s.clock.period === 5 && s.clock.extra >= 2
/** The other side has had its turn, and this is the answer to it. */
export const answering = (s: Field) => s.clock.period === 5 && s.clock.extra === 1

/** How many turns with the ball ended on this down. A kickoff is a turn for
 * the side it goes to, even if the kickers get it back. A turnover ends one
 * turn, and a second one if the ball is then scored with or lost again. */
function turns(s: Field) {
  const t = s.offense,
    scorer = touchdown(s) ? team(s.carrier) : -1,
    lost = lostFumble(s),
    safety = s.result === 'Safety'
  if (freeKick(s.unit))
    return Number(lost || safety || s.result === 'Onside recovered' || scorer === 1 - t) + Number(scorer === t)
  const back = (lost && team(s.fumble!.by) !== t) || scorer === 1 - t || (safety && s.picked)
  return back ? 2 : 1
}
/** Count the turns that ended on this down, and say whether it settled the game.
 * Each side gets a turn, even after a touchdown. But the side that kicked off
 * wins at once if it is ahead: by a safety, or by scoring with a ball it took away. */
export function settled(s: Field) {
  const c = s.clock,
    lead = s.points[0] - s.points[1],
    ahead = lead > 0 ? 0 : 1
  if (s.ended && !isTry(s.unit)) c.extra = Math.min(2, c.extra + turns(s))
  if (!lead) return false
  // Behind by one or two after a touchdown, the try comes first.
  if (touchdown(s) && team(s.carrier) !== ahead) return false
  return c.extra >= 2 || ahead !== s.first || !c.time
}
