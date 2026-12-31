import { blockedKick } from './blocked.ts'
import { defensiveNumbers, numbers, OFFENSE, DEFENSE } from './book.ts'
import {
  distance,
  goalLength,
  pos,
  qb,
  team,
  clamp,
  LENGTH,
  touchdown,
  SIZE,
  COUNT,
  type Field,
  type Finish,
} from './field.ts'
import { lostFumble, progressAtWhistle } from './fumble.ts'
import { isKick, isTry } from './match.ts'
import { toucher } from './ground.ts'
import { outOfBounds } from './goal.ts'
import { call } from './plays.ts'

/** Offensive and defensive jerseys are different players. The two specialists
 * use the QB's on-field slot, but don't inherit his passing line. */
export const KICKER = COUNT
export const PUNTER = COUNT + 1
export function jersey(s: Field, shirt: number) {
  if (team(shirt) !== s.offense) return pos(shirt) + SIZE
  if (pos(shirt) === 0 && isKick(s.unit) && s.phase !== 'over') return s.unit === 'punt' ? PUNTER : KICKER
  return pos(shirt)
}
export function numberFor(t: number, j: number) {
  if (j === KICKER) return t === 0 ? 3 : 8
  if (j === PUNTER) return t === 0 ? 6 : 5
  return j < SIZE ? numbers[t][j] : defensiveNumbers[t][j - SIZE]
}
export function positionFor(j: number) {
  if (j === KICKER) return ['K', 'Kicker'] as const
  if (j === PUNTER) return ['P', 'Punter'] as const
  return j < SIZE ? OFFENSE[j] : DEFENSE[j - SIZE]
}
export function individual() {
  return {
    attempts: 0,
    complete: 0,
    passing: 0,
    scores: 0,
    picks: 0,
    carries: 0,
    rushing: 0,
    targets: 0,
    catches: 0,
    receiving: 0,
    after: 0,
    td: 0,
    pancakes: 0,
    tackles: 0,
    assists: 0,
    sacks: 0,
    tips: 0,
    interceptions: 0,
    returns: 0,
    returning: 0,
    blocks: 0,
    kicks: 0,
    made: 0,
    long: 0,
    tries: 0,
    extra: 0,
    punts: 0,
    punting: 0,
    pinned: 0,
    forced: 0,
    recoveries: 0,
    lost: 0,
  }
}
export type Line = ReturnType<typeof individual>
export function totals() {
  return { downs: 0, third: 0, converted: 0, fourth: 0, kept: 0, rush: 0, pass: 0, plays: 0, turnovers: 0 }
}
export const kinds = [
  'TD pass',
  'TD run',
  'Pick six',
  'Return TD',
  'Field goal',
  'Extra point',
  'Two points',
  'Defensive two',
  'Safety',
  'Fumble TD',
] as const
export type ScoreKind = (typeof kinds)[number]
export interface ScoringPlay {
  snap: number
  period: number
  /** Remaining seconds, or drive number in Quick Play. */
  time: number
  kind: ScoreKind
  yards: number
  shirt: number
  home: number
  away: number
}
export const scoreLimit = 40
/** The biggest collision in a play can belong to the other team. Credit
 * points and changes of lead to the scoring side, independent of the film. */
export function scoring(s: Field): { side: number; points: number; kind: ScoreKind; yards: number } | null {
  const r = s.result
  const t = s.offense
  if (r === 'Fumble TD' && s.fumble)
    return {
      side: team(s.carrier),
      points: s.clock.size ? 6 : 7,
      kind: r,
      yards: Math.max(0, Math.round(s.picked ? s.fumble.y : LENGTH - s.fumble.y)),
    }
  if (r === 'Touchdown')
    return { side: t, points: s.clock.size ? 6 : 7, kind: s.catch ? 'TD pass' : 'TD run', yards: s.gain }
  if (r === 'Pick six' || r === 'Return TD')
    return {
      side: 1 - t,
      points: s.clock.size ? 6 : 7,
      kind: r,
      yards: r === 'Pick six' ? Math.round(s.catch?.yard ?? 0) : s.gain,
    }
  if (r === 'Field goal') return { side: t, points: 3, kind: r, yards: goalLength(s) }
  if (r === 'Extra point') return { side: t, points: 1, kind: r, yards: 0 }
  if (r === 'Two points' || r === 'Defensive two')
    return { side: r === 'Two points' ? t : 1 - t, points: 2, kind: r, yards: 0 }
  if (r === 'Safety') return { side: s.picked ? t : 1 - t, points: isTry(s.unit) ? 1 : 2, kind: r, yards: 0 }
  return null
}
/** A tying or winning drive the defense ended. A return or a routine
 * change of possession at kickoff must never count as a last stand. */
export function lastStand(s: Field) {
  const c = s.clock
  if (!(c.period === 4 && c.time <= 45) && !(c.period === 5 && c.extra === 1)) return false
  const lead = s.points[1 - s.offense] - s.points[s.offense]
  if (lead <= 0 || lead > 8 || scoring(s)) return false
  if (s.unit === 'field goal') return lead <= 3
  if (s.unit === 'point' || s.unit === 'two') return lead <= (s.unit === 'point' ? 1 : 2)
  return (
    s.unit === 'regular' &&
    (s.result === 'Interception' ||
      s.result === 'Fumble lost' ||
      s.result === 'Turnover on downs' ||
      (c.period === 4 && !c.time))
  )
}
function noteScore(s: Field, record: BoxScore) {
  const play = scoring(s)
  if (!play) return
  const { side, kind, yards } = play
  const scores = record[side].scoring,
    { period, time } = s.clock
  const star = kind === 'Safety' ? s.hold?.lead : s.carrier
  const shirt = star !== undefined && star >= 0 && team(star) === side ? jersey(s, star) : -1
  scores.push({
    snap: s.snap,
    period,
    time: period ? Math.ceil(time) : s.drive + 1,
    kind,
    // An interception caught behind the goal line is a play of less than no yards, and a guest reads no sheet that says so.
    yards: Math.min(110, Math.max(0, Math.round(yards))),
    shirt,
    home: s.points[0],
    away: s.points[1],
  })
  if (scores.length > scoreLimit) scores.shift()
}

function club() {
  return {
    players: Array.from({ length: PUNTER + 1 }, individual),
    team: totals(),
    scoring: [] as ScoringPlay[],
    points: [0, 0, 0, 0, 0],
  }
}
export type Club = ReturnType<typeof club>
export function boxScore() {
  return [club(), club()]
}
export type BoxScore = ReturnType<typeof boxScore>

function specials(s: Field, record: BoxScore) {
  const k = s.kick!,
    row = record[s.offense].players
  if (s.unit === 'onside') return
  if (s.unit === 'point') {
    row[KICKER].tries++
    if (s.result === 'Extra point') row[KICKER].extra++
  }
  if (s.unit === 'field goal') {
    const p = row[KICKER]
    p.kicks++
    if (s.result === 'Field goal') {
      p.made++
      p.long = Math.max(p.long, goalLength(s))
    }
  }
  if (blockedKick(s)) {
    record[team(k.jump)].players[jersey(s, k.jump)].blocks++
    if (touchdown(s)) record[team(s.carrier)].players[jersey(s, s.carrier)].td++
    return
  }
  if (s.unit === 'punt') {
    const p = row[PUNTER]
    p.punts++
    const land = k.stage === 'return' ? k.caught : k.from + k.range * clamp(k.elapsed / k.hang, 0, 1)
    p.punting += Math.round(Math.min(100, land) - s.spot)
    if (land > 80 && land < 100 && s.result !== 'Touchback') p.pinned++
  }
  if ((s.picked || s.fumble) && (s.result !== 'Touchback' || s.fumble)) {
    const player = record[1 - s.offense].players[jersey(s, s.fumble?.by ?? s.carrier)]
    player.returns++
    player.returning += s.fumble ? Math.round(k.caught - s.fumble.spot) : s.gain
    if (s.result === 'Return TD') player.td++
  }
}
function downs(s: Field, club: Club) {
  const t = club.team
  t.plays++
  const enough = !s.picked && !lostFumble(s) && (s.result === 'Touchdown' || s.spot + s.gain >= s.line)
  if (enough) t.downs++
  if (s.down === 3) {
    t.third++
    if (enough) t.converted++
  }
  if (s.down === 4) {
    t.fourth++
    if (enough) t.kept++
  }
  if (s.catch ? team(s.catch.who) !== s.offense : s.picked && !s.fumble) t.turnovers++
}
/** How near, in yards, a defender is who forces the quarterback out of bounds. */
const FORCED = 3
/** Whether the passer went out of bounds behind the line, still looking to throw. That is a sack too, for whoever chased him. */
function chasedOut(s: Field) {
  const q = s.players[qb(s)]
  return s.carrier === qb(s) && !s.passed && !s.hold && !s.fumble && !call(s).run && q.y < s.spot && outOfBounds(q)
}
function chaser(s: Field) {
  const q = s.players[s.carrier]
  let who = -1,
    near = FORCED
  for (const [i, p] of s.players.entries()) {
    if (team(i) === s.offense || distance(p, q) >= near) continue
    who = i
    near = distance(p, q)
  }
  return who
}
/** Exactly once at the whistle, including the original ruling before a
 * fourth-down sack can be relabeled a turnover on downs. */
export function tally(record: BoxScore, s: Field, raw: Finish, target: number, pancakes: readonly number[]) {
  const a = record[s.offense]
  const player = (i: number) => record[team(i)].players[jersey(s, i)]
  for (let i = 0; i < 2; i++) {
    const byPeriod = record[i].points
    byPeriod[Math.max(0, s.clock.period - 1)] += s.points[i] - byPeriod.reduce((n, v) => n + v, 0)
  }
  noteScore(s, record)
  if (s.unit === 'two') return
  const f = s.fumble
  if (f && !blockedKick(s)) {
    player(f.hit).forced++
    if (f.stripSack) player(f.hit).sacks++
    if (lostFumble(s)) {
      record[team(f.by)].team.turnovers++
      player(f.by).lost++
    }
    if (f.won >= 0) {
      const scoop = player(f.won)
      scoop.recoveries++
      if (lostFumble(s)) {
        const stop = touchdown(s) ? (s.picked ? 0 : LENGTH) : progressAtWhistle(s)
        if (s.result !== 'Touchback')
          scoop.returning += Math.round((stop - clamp(f.y, 0, LENGTH)) * (s.picked ? -1 : 1))
        if (s.result === 'Fumble TD') scoop.td++
      }
    }
  }
  if (s.hold && !touchdown(s)) {
    const { lead, second, third } = s.hold
    player(lead).tackles++
    if (raw === 'Sack' || s.hold.kind === 'sack') player(lead).sacks++
    if (second >= 0) player(second).assists++
    if (third >= 0) player(third).assists++
  }
  const by = toucher(s)
  if (by >= 0 && raw === 'Tackle') player(by).tackles++
  if (s.kick) return specials(s, record)
  downs(s, a)
  for (const i of pancakes) player(i).pancakes++
  if (s.tipper >= 0) player(s.tipper).tips++
  const passer = a.players[0]
  const out = chasedOut(s),
    who = out ? chaser(s) : -1
  if (who >= 0) player(who).sacks++
  if (out || raw === 'Sack' || s.hold?.kind === 'sack' || f?.stripSack) {
    a.team.pass += s.gain
    return
  }
  const star = player(f?.by ?? s.carrier)
  // A pass thrown away counts against the passer, and was meant for nobody.
  if (target || s.unit === 'spike') {
    passer.attempts++
    if (target > 0) a.players[target].targets++
    if (raw === 'Incomplete') return
    if (team(f?.by ?? s.carrier) !== s.offense) {
      passer.picks++
      star.interceptions++
      const stop = f ? f.spot : raw === 'Pick six' ? 0 : clamp(progressAtWhistle(s), 0, LENGTH)
      // Whoever goes down where they caught it, behind their own goal line, has not returned it.
      if (f || raw === 'Safety' || stop < LENGTH) star.returning += Math.round((s.catch?.yard ?? 0) - stop)
      if (s.result === 'Pick six') player(s.carrier).td++
      return
    }
    if (!s.catch) return
    passer.complete++
    passer.passing += s.gain
    a.team.pass += s.gain
    star.catches++
    star.receiving += s.gain
    star.after += s.spot + s.gain - Math.min(100, Math.floor(s.catch.yard))
    if (s.result === 'Touchdown' && (!f || f.by === s.carrier)) passer.scores++
  } else {
    a.team.rush += s.gain
    star.carries++
    star.rushing += s.gain
  }
  if (s.result === 'Touchdown') player(s.carrier).td++
}
/** Reward two-way contributions and decisive defensive plays in the local match. */
export function impact(l: Line) {
  return (
    l.passing * 0.041 +
    l.scores * 4.1 -
    l.picks * 2.6 +
    (l.receiving + l.rushing) * 0.104 +
    l.catches * 0.42 +
    l.td * 6 +
    l.pancakes * 1.45 +
    l.tackles * 0.91 +
    l.assists * 0.4 +
    l.sacks * 2.5 +
    l.tips * 1.15 +
    l.interceptions * 5.8 +
    l.forced * 2.7 +
    l.recoveries * 2.4 -
    l.lost * 2.6 +
    l.returning * 0.056 +
    l.blocks * 4.2 +
    l.made * 2.54 +
    (l.long >= 47 ? 1.8 : 0) +
    l.extra * 0.63 +
    l.pinned * 1.9
  )
}
export function starPlayer(book: BoxScore, won: number) {
  let best = 0,
    who = 0,
    side = won
  for (let t = 0; t < book.length; t++)
    for (const [n, l] of book[t].players.entries()) {
      const value = impact(l) * (won === t ? 1.22 : 1)
      if (value > best) {
        best = value
        who = n
        side = t
      }
    }
  return best > 0 ? { team: side, jersey: who, line: book[side].players[who] } : null
}
