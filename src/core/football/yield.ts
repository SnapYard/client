import { carriedIn, LENGTH, loose, mayKneel, qb, throwing, type Field } from './field.ts'
import { contactIn } from './ground.ts'
import { grounded } from './low.ts'
import { goesDown } from './own-goal.ts'

/** One button for whoever has the ball and wants no more of the play. What it does depends on where he is: the passer throws the
 * ball away, any runner goes down where nobody may hit him (7-2-1), and whoever lies on the ground untouched stays there. Whoever
 * got the ball in his own end zone takes a knee for the touchback. Whoever was carried in by momentum may go down there, and his
 * side has the ball where he got it (11-5-1). After he has been out in the field and come back it would be a safety, so he is offered nothing. */
export function yieldFor(s: Field, i: number) {
  if (throwing(s, i)) return s.exchange ? '' : 'Throw away'
  if (s.carrier !== i || s.flight || s.hold || s.exchange || loose(s)) return ''
  if (s.unit === 'kneel' || s.unit === 'spike' || (s.kick && s.kick.stage !== 'return')) return ''
  const { move, y } = s.players[i]
  const returning = s.picked || s.kick || s.fumble
  if (move === 'layout' || move === 'slide') return ''
  if (mayKneel(s)) return 'Take a knee'
  if (returning && (s.picked ? y >= LENGTH : y <= 0) && !carriedIn(s)) return ''
  if (grounded(s.players[i])) return 'Stay down'
  return i === qb(s) ? 'Slide' : 'Go down'
}

/** Seconds before a hit at which a computer quarterback goes down. */
const SOON = 0.45
/** Whether a computer quarterback on the run slides now. He takes the hit when the yard is worth it. */
export function slides(s: Field, i: number) {
  if (i !== qb(s) || s.picked || s.kick || s.unit === 'two') return false
  const { y } = s.players[i],
    need = s.line - y,
    c = s.clock
  if (y < s.spot + 0.5 || LENGTH - y < 5 || contactIn(s) > SOON) return false
  if (c.period >= 4 && c.time <= 120 && s.points[s.offense] < s.points[1 - s.offense]) return false
  return need <= 0 || (s.down < 4 && need > (s.down === 3 ? 4 : 2))
}
/** Whether a computer with the ball gives itself up now. */
export const quits = (s: Field, i: number) => slides(s, i) || (carriedIn(s) && goesDown(s, i))
