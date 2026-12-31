import { blockedKick } from '../../core/football/blocked.ts'
import { scoring, lastStand } from '../../core/football/stats.ts'
import { qb, team, touchdown, empty, type Field, type Moment } from '../../core/football/field.ts'
import { priority } from '../../core/football/moments.ts'
export interface Still {
  t: number
  field: Field
}
export interface Clip {
  frames: Still[]
  end: number
  at: number
  moment: Moment
  opening?: Moment
  snap: number
  team: number
  value: number
  result: string
  score: string
}

export function copy(target: Field, s: Readonly<Field>) {
  // The next huddle can change the score, roles, and play calls while a
  // player reviews this snap. Reuse each frame's own arrays.
  const { players, seats, points, yards, calls, wing, tiebreak } = target
  Object.assign(target, s, { players, seats, points, yards, calls, wing, tiebreak })
  for (let i = 0; i < seats.length; i++) Object.assign(seats[i], s.seats[i])
  for (let i = 0; i < 2; i++) {
    points[i] = s.points[i]
    yards[i] = s.yards[i]
    calls[i] = s.calls[i]
    wing[i] = s.wing[i]
    tiebreak[i] = s.tiebreak[i]
  }
  for (let i = 0; i < players.length; i++) Object.assign(players[i], s.players[i])
  target.clock = { ...s.clock, breaks: [...s.clock.breaks] }
  target.kick = s.kick ? { ...s.kick } : null
  target.fumble = s.fumble ? { ...s.fumble } : null
  target.hold = s.hold ? { ...s.hold } : null
  target.catch = s.catch ? { ...s.catch } : null
  target.moment = s.moment ? { ...s.moment } : null
  target.flight = s.flight ? { ...s.flight } : null
}

/** When an exciting play starts well before the goal line, show the
 * exchange first, then cut to the score. Never invent an unseen catch for
 * a guest who joined in the middle of a return. */
function twoAngles(s: Field, clip: Clip, frames: Still[], count: number) {
  const { end, moment: m } = clip
  if (end - frames[0].t < 2.03) return
  if (touchdown(s)) {
    const kind =
      s.result === 'Return TD' || (s.result === 'Fumble TD' && s.picked)
        ? 'Return TD'
        : s.result === 'Pick six'
          ? 'Pick six'
          : 'Touchdown'
    if (m.kind === 'Fumble') {
      if (end - m.at > 1.45) clip.opening = { ...m }
    } else if (end - m.at > 1.99 && s.carrier === m.star) clip.opening = { ...m }
    else if (s.catch && s.catch.time > frames[0].t + 0.23 && end - s.catch.time > 1.99) {
      clip.opening = {
        kind: s.picked ? 'Interception' : 'Completion',
        star: s.carrier,
        other: s.catch.opponent,
        at: s.catch.time,
      }
    } else if (s.result === 'Return TD') {
      for (let j = 1; j < count; j++) {
        if (frames[j].field.kick?.stage === 'return' && frames[j - 1].field.kick?.stage === 'air') {
          if (end - frames[j].t > 2.04)
            clip.opening = { kind: 'Kick return', star: s.carrier, other: -1, at: frames[j].t }
          break
        }
      }
    }
    if (clip.opening) {
      clip.moment = { kind, star: s.carrier, other: -1, at: end }
      clip.at = end
    }
  } else if (s.unit === 'field goal' && !blockedKick(s)) {
    for (let j = 1; j < count; j++) {
      if (frames[j].field.kick?.stage === 'air' && frames[j - 1].field.kick?.stage === 'approach') {
        if (end - frames[j].t > 1.67)
          clip.opening = { kind: 'Field goal', star: qb(s), other: qb(s) + 5, at: frames[j].t }
        break
      }
    }
  }
}
/** Only five plays survive. Keep the setup of a late winning drive
 * and prefer the touchdown to a routine kick that follows it. */
export function addHighlight(best: Clip[], s: Field, m: Moment, frames: Still[], count: number, end: number) {
  const scoringPlay = scoring(s)
  const stop = lastStand(s)
  const t = stop ? 1 - s.offense : (scoringPlay?.side ?? team(m.star))
  if (
    stop &&
    m.kind !== 'Fumble' &&
    s.hold &&
    !s.picked &&
    s.down === 4 &&
    !s.kick &&
    m.kind !== 'Swim & sack' &&
    m.kind !== 'Sack'
  )
    m = {
      kind: 'Fourth-down stop',
      star: s.hold.lead,
      other: s.carrier,
      at: Math.max(frames[0].t, end - s.hold.age * 0.54),
    }
  const score = scoringPlay?.points ?? 0
  const late = (s.clock.period === 4 && s.clock.time <= 45) || s.clock.period === 5
  const margin = s.points[t] - s.points[1 - t]
  const turnover = late && (s.result === 'Interception' || s.result === 'Fumble lost') && margin <= 0 && margin >= -8
  const rally = late && touchdown(s) && (margin === -1 || margin === -2)
  const clutch = late && score > 0 && margin >= 0 && margin <= score
  if (s.result === 'Extra point') {
    const six = best.at(-1)
    if (six && six.snap === s.snap - 1 && six.team === t) {
      six.score = s.points.join(' – ')
      six.result = clutch ? (margin === 0 ? 'Tied after kick' : 'Lead after kick') : six.result
      if (clutch) six.value = Math.max(six.value, 24)
      return
    }
  }
  // Keep routine restarts on V. Reserve the recap for plays that
  // mattered, especially a kick that tied the game or took the lead.
  if (
    !clutch &&
    !stop &&
    s.kick &&
    (!priority[m.kind] ||
      s.result === 'Kick secured' ||
      s.result === 'Fair catch' ||
      s.result === 'Touchback' ||
      s.result === 'Kick out of bounds' ||
      (m.kind === 'Kick return' && s.gain < (s.unit === 'kickoff' ? 32 : 18) && !s.moment))
  )
    return
  const value =
    (turnover ? 16 : rally ? 13 : 0) +
    (clutch ? 19 : stop ? (!s.clock.time || s.clock.period === 5 ? 27 : 19) : 0) +
    (s.result === 'Turnover on downs' && s.line === 100 ? 7 : 0) +
    priority[m.kind] +
    (touchdown(s) ? 6 : s.result === 'Field goal' && (!late || Math.abs(margin) <= 8) ? 5 : 0) +
    (s.down === 4 && !s.kick ? 2 : 0) +
    Math.min(2, Math.max(0, s.gain) / 22)
  const clip: Clip = {
    moment: { ...m },
    frames: [],
    end: end,
    at: m.at,
    snap: s.snap,
    team: t,
    value,
    result: stop
      ? !s.clock.time || s.clock.period === 5
        ? 'Holds the lead'
        : (s.result ?? 'Defensive stop')
      : clutch
        ? margin === 0
          ? 'Ties the game'
          : s.clock.period === 4 && !s.clock.time && s.result === 'Field goal'
            ? 'Walk-off kick'
            : 'Takes the lead'
        : (s.result ?? ''),
    score: s.points.join(' – '),
  }
  best.push(clip)
  // Keep one play for each team when possible. A string of sacks
  // shouldn't crowd a great grab out of the recap.
  if (best.length > 5) {
    let lowest = Infinity,
      out = 0
    for (const [j, p] of best.entries()) {
      const same = best.filter(a => a !== p && a.moment.kind === p.moment.kind).length
      const solo = best.every(a => a === p || a.team !== p.team)
      const v = p.value + (solo ? 9 : 0) - Math.min(12, 5 * same)
      if (v < lowest) {
        lowest = v
        out = j
      }
    }
    if (best.splice(out, 1)[0] === clip) return
  }
  twoAngles(s, clip, frames, count)
  // Copy just the frames this short edit can use. Playback interpolates
  // over the same samples in slow motion on both desktop and phone.
  let prev = -1
  for (let j = 0; j < count; j++) {
    const a = frames[j],
      offset = a.t - clip.at,
      before = clip.opening ? a.t - clip.opening.at : Infinity
    const tail = m.kind === 'Fumble' ? 1.52 : 1.14
    if (
      ((offset < -1.76 || offset > tail) && (before < -1.76 || before > tail)) ||
      (a.t - prev < 1 / 42 && j < count - 1)
    )
      continue
    const b = empty()
    copy(b, a.field)
    clip.frames.push({ t: a.t, field: b })
    prev = a.t
  }
  if (clip.frames.length < 2) best.pop()
  else clip.end = Math.min(clip.end, clip.frames.at(-1)!.t)
}
