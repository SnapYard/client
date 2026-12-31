import { clamp, goalLength, LENGTH, touchdown, type Field, type Finish } from './field.ts'
import { blockedKick, blockedScore, missedSpot } from './blocked.ts'
import { lostFumble, progressAtWhistle, turnoverScore } from './fumble.ts'
import { remember, pauseTime } from './moments.ts'
import { atPosts } from './match.ts'
import { touchbackSpot } from './kicking.ts'
import { whistleClock } from './clock.ts'

function tryPoints(s: Field, raw: Finish): Finish {
  if (raw === 'Safety') {
    s.points[s.picked ? s.offense : 1 - s.offense]++
    return raw
  }
  if (raw === 'Touchdown') {
    s.points[s.offense] += 2
    return 'Two points'
  }
  if (raw === 'Pick six') {
    s.points[1 - s.offense] += 2
    return 'Defensive two'
  }
  return 'Try failed'
}
function kicking(s: Field, raw: Finish, progress: number): Finish {
  const t = s.offense
  if (s.unit === 'onside') {
    const yard = Math.floor(s.kick!.caught)
    s.next = raw === 'Onside recovered' ? yard : LENGTH - yard
    return raw
  }
  if (atPosts(s.unit)) {
    if (raw === 'Field goal' || raw === 'Extra point') {
      s.points[t] += s.unit === 'field goal' ? 3 : 1
      if (
        raw === 'Field goal' &&
        (goalLength(s) >= 48 || s.clock.period === 5 || (s.clock.period === 4 && s.clock.time < 15))
      )
        remember(s, 'Long field goal', s.carrier, -1)
    } else s.next = missedSpot(s)
    return raw
  }
  const punt = s.unit === 'punt'
  if (raw === 'Touchback') s.next = touchbackSpot(s)
  else if (s.picked) {
    const stop = raw === 'Pick six' ? 0 : clamp(progress, 0, LENGTH)
    s.next = clamp(Math.floor(LENGTH - stop), 1, 99)
    s.gain = Math.round(s.kick!.caught - stop)
    if (raw === 'Pick six') {
      s.points[1 - t] += 6
      remember(s, 'Return TD', s.carrier, -1)
      return 'Return TD'
    }
    if (raw === 'Safety') {
      s.points[t] += 2
      return 'Safety'
    }
    if (s.gain >= 32) remember(s, 'Kick return', s.carrier, -1)
    return punt ? 'Punt return' : 'Kick return'
  }
  return raw
}
/** Both formats use whole yards. Only a scoring play can end on a goal line. */
export function scrimmageSpot(s: Field, raw: Finish, progress: number) {
  if (raw === 'Safety') return 0
  if (raw === 'Touchdown') return LENGTH
  if (raw === 'Incomplete' || raw === 'Spike') return s.spot
  return clamp(raw === 'Kneel' ? s.spot - 1 : Math.floor(progress), 1, LENGTH - 1)
}
function scrimmage(s: Field, raw: Finish, progress: number): Finish {
  const t = s.offense
  if (s.picked) {
    s.ended = true
    if (raw === 'Pick six') {
      s.points[1 - t] += 6
      remember(s, 'Pick six', s.carrier, -1)
      return raw
    }
    if (raw === 'Safety') {
      s.points[t] += 2
      return raw
    }
    s.next = progress >= LENGTH ? 20 : clamp(Math.floor(LENGTH - progress), 1, 99)
    return 'Interception'
  }
  const yard = scrimmageSpot(s, raw, progress)
  // The yards of a penalty are nobody's to lose.
  s.gain = raw === 'Intentional grounding' ? 0 : yard - s.spot
  s.yards[t] += s.gain
  s.next = yard
  s.ended = s.down === 4 && yard < s.line
  if (raw === 'Touchdown') {
    s.points[t] += 6
    remember(s, 'Touchdown', s.carrier, -1)
    s.ended = true
  } else if (raw === 'Safety') {
    s.points[1 - t] += 2
    s.ended = true
  } else if (s.ended) {
    s.next = LENGTH - yard
    return raw === 'Intentional grounding' ? raw : 'Turnover on downs'
  } else if (yard >= s.line) {
    if (s.gain >= 23) remember(s, 'Big gain', s.carrier, -1)
    else if (s.gain >= 10 || s.down >= 3) remember(s, 'First down', s.carrier, -1)
    return 'First down'
  }
  return raw
}
/** During the dead ball next is expressed from the next offense's own goal line.
 * Never award a fresh start after a real turnover or a short punt. */
export function timedScore(s: Field, raw: Finish) {
  const progress = progressAtWhistle(s)
  s.gain = 0
  s.ended = true
  if (s.unit === 'two') s.result = tryPoints(s, raw)
  else if (blockedKick(s)) s.result = blockedScore(s, raw)
  else if (lostFumble(s)) s.result = turnoverScore(s, raw, 6)
  else if (s.kick) s.result = kicking(s, raw, progress)
  else s.result = scrimmage(s, raw, progress)
  if (touchdown(s)) s.next = 85
  s.phase = 'dead'
  s.left = pauseTime(s)
  whistleClock(s, raw)
}
