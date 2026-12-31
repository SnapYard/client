import { lostFumble, progressAtWhistle, turnoverScore } from './fumble.ts'
import { deadAt, placeBall } from './inbounds.ts'
import { scrimmageSpot, timedScore } from './score.ts'
import { nextTimed } from './clock.ts'
import { remember, pauseTime } from './moments.ts'
import { GAIN, LENGTH, START, overtime, team, type Field, type FootballSpec, type Finish } from './field.ts'

/** Alternate teams. Overtime gives each side a single snap from twelve yards out. */
export function beginDrive(s: Field, spec: FootballSpec, team = (s.first + s.drive) % 2) {
  const extra = overtime(s, spec)
  s.offense = team
  s.spot = extra ? LENGTH - 12 : START
  if (s.drive % 2 === 0) {
    s.tiebreak = [0, 0]
  }
  s.line = extra ? LENGTH : s.spot + GAIN
  s.hash = 0
  s.aside = null
  s.down = 1
}
export function whistle(s: Field, spec: FootballSpec, reason: Finish) {
  s.aside = deadAt(s, reason)
  if (s.clock.size) return timedScore(s, reason)
  if (lostFumble(s)) {
    s.result = turnoverScore(s, reason, 7)
    if (overtime(s, spec)) s.tiebreak[s.offense] = s.picked ? -100 : s.gain
    s.phase = 'dead'
    s.left = pauseTime(s)
    return
  }
  const t = s.offense
  const yard = s.picked ? s.spot : scrimmageSpot(s, reason, progressAtWhistle(s))
  s.gain = reason === 'Intentional grounding' ? 0 : yard - s.spot
  s.yards[t] += s.gain
  s.next = yard
  s.ended =
    s.picked || reason === 'Touchdown' || reason === 'Safety' || overtime(s, spec) || (s.down === 4 && yard < s.line)
  if (s.picked) {
    if (reason === 'Pick six') s.points[1 - t] += 7
    else if (reason === 'Safety') s.points[t] += 2
    else reason = 'Interception'
  } else if (reason === 'Touchdown') s.points[t] += 7
  else if (reason === 'Safety') s.points[1 - t] += 2
  else if (yard >= s.line) reason = 'First down'
  else if (s.ended && !overtime(s, spec) && reason !== 'Intentional grounding') reason = 'Turnover on downs'
  if (overtime(s, spec)) s.tiebreak[t] = s.picked ? -100 : s.gain
  s.result = reason
  if (reason === 'Touchdown') remember(s, 'Touchdown', s.carrier, -1)
  else if (reason === 'Pick six' && !s.moment) remember(s, 'Pick six', s.carrier, -1)
  else if (s.gain >= 23) remember(s, 'Big gain', s.carrier, -1)
  else if (reason === 'First down' && (s.gain >= 10 || s.down >= 3)) remember(s, 'First down', s.carrier, -1)
  s.phase = 'dead'
  s.left = pauseTime(s)
}
/** A touchdown return uses the defense's next possession. Never charge it
 * against a future overtime period or give the scoring team the ball again. */
export function possession(s: Field, spec: FootballSpec) {
  const score = s.result === 'Pick six' || (s.result === 'Fumble TD' && s.picked)
  const regained = lostFumble(s) && team(s.fumble!.by) !== s.offense && s.result !== 'Fumble TD'
  const limit = overtime(s, spec) ? (Math.floor(s.drive / 2) + 1) * 2 : spec.drives * 2
  const drive = Math.min(limit, s.drive + (score ? 2 : 1))
  if (drive === limit && (s.points[0] !== s.points[1] || s.tiebreak[0] !== s.tiebreak[1])) return null
  return { drive, team: score || regained ? s.offense : 1 - s.offense }
}
export function nextDown(s: Field, spec: FootballSpec, toss?: () => number) {
  const before = s.offense,
    on = advance(s, spec, toss)
  placeBall(s, before)
  return on
}
function advance(s: Field, spec: FootballSpec, toss?: () => number) {
  if (s.clock.size) return nextTimed(s, toss)
  if (s.ended) {
    const next = possession(s, spec)
    if (!next) {
      s.phase = 'over'
      s.left = 0
      return false
    }
    s.drive = next.drive
    beginDrive(s, spec, next.team)
  } else {
    s.spot = s.next
    if (s.spot >= s.line) {
      s.down = 1
      s.line = Math.min(LENGTH, s.spot + GAIN)
    } else s.down++
  }
  return true
}
