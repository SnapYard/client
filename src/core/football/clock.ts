import { captain, clamp, GAIN, goalLength, LENGTH, side, team, touchdown, type Field, type Finish } from './field.ts'
import { freeKick, isKick, isTry, shortClock, type Clock, type Package } from './match.ts'
import { lostFumble } from './fumble.ts'
import { outOfBounds } from './goal.ts'
import { pauseTime } from './moments.ts'
import { answering, OVERTIME_BREAKS, overtimeLength, settled, suddenDeath } from './overtime.ts'

export const interval = (r: Finish | null) => r === 'Halftime' || r === 'End of quarter' || r === 'End of regulation'
/** Nothing carries over from the end of this period. In overtime every second one is the end of a half. */
export const isHalfEnd = (s: Field) =>
  s.clock.period === 5 ? (s.clock.rounds ?? 1) % 2 === 0 : s.clock.period % 2 === 0
/** Somebody has to score before this period ends, or lose the chance. */
const closing = (s: Field) => isHalfEnd(s) || (s.clock.period === 5 && s.points[0] !== s.points[1])
/** Has this side stopped play since the last down? A guest only knows who did so last. */
const stopped = (c: Clock, t: number) => c.called?.[t] ?? c.caller === t
/** Any time the ball is dead, once for each side before the next snap. At zero only a try is left to talk about. */
export function timeOutAllowed(s: Field, i: number) {
  const c = s.clock,
    t = side(i)
  return (
    c.period > 0 &&
    (c.time > 0 || (isTry(s.unit) && s.phase !== 'dead')) &&
    !stopped(c, t) &&
    c.breaks[t] > 0 &&
    captain(s, t) === i &&
    (s.phase === 'huddle' || s.phase === 'dead' || s.phase === 'set')
  )
}
export function stopClock(s: Field, i: number) {
  if (!timeOutAllowed(s, i)) return false
  useTimeout(s, side(i))
  return true
}
function useTimeout(s: Field, t: number) {
  const c = s.clock
  c.breaks[t]--
  // The offense spends it instead of the ten seconds a late delay or grounding takes away, never as well as them (4-7-1).
  if (t === s.offense) {
    c.time = c.runoff || c.time
    delete c.runoff
  }
  c.called = [stopped(c, 0), stopped(c, 1)]
  c.called[t] = true
  c.running = false
  c.notice = 'Timeout'
  c.caller = t
  c.hurry = false
}
export function canHurry(s: Field, i: number) {
  const c = s.clock
  return (
    s.phase === 'dead' &&
    !!c.size &&
    c.time > 0 &&
    c.running &&
    !s.ended &&
    !interval(s.result) &&
    s.unit === 'regular' &&
    i === captain(s, s.offense)
  )
}
export function hurry(s: Field, i: number) {
  if (!canHurry(s, i)) return false
  s.clock.hurry = true
  s.clock.notice = 'Hurry up'
  s.left = Math.min(s.left, 0.24)
  return true
}
export function snapClock(s: Field) {
  const c = s.clock
  if (!c.size) return
  c.notice = ''
  c.caller = -1
  delete c.called
  delete c.runoff
  c.hurry = false
  c.running = !isTry(s.unit) && !freeKick(s.unit)
}
/** The last two minutes of the first half and the last five of the second, by the clock on the board. */
const lateHalf = (c: Clock) => (c.period === 2 ? c.time <= 120 : c.period >= 4 && c.time <= 300)
/** A runner who was stopped in bounds and then driven back over the sideline has not gone out (3-12-1, 7-2-1). */
function drivenBack(s: Field) {
  const lost = s.hold ? s.hold.mark - s.players[s.carrier].y : 0
  return (s.picked ? -lost : lost) > 0.05
}
export function whistleClock(s: Field, raw: Finish) {
  const c = s.clock
  // A runner who goes out stops the clock only until the ball is brought back in, which is when the huddle opens.
  // A fumble that goes out never does more than that.
  const out = raw === 'Out of bounds' || (outOfBounds(s.players[s.carrier]) && !drivenBack(s))
  c.running =
    !!c.time &&
    !s.ended &&
    raw !== 'Incomplete' &&
    raw !== 'Intentional grounding' &&
    raw !== 'Spike' &&
    !(out && lateHalf(c) && s.fumble?.won !== -2)
  if (shortClock(c) && !c.warned && c.time > 0) {
    c.warned = true
    c.notice = 'Two-minute warning'
    c.running = false
  } else if (raw === 'Intentional grounding' && c.warned && c.time && !s.ended && saving(s)) tenSeconds(s)
  if (!c.running || !shortClock(c)) return
  const t = s.offense,
    d = 1 - t,
    lead = s.points[d] - s.points[t]
  // At the whistle, next is the new spot. In a one-score game, save time
  // for a reply inside the 40 (the 20 if a field goal still leaves us ahead).
  // With seconds left and a lead, a timeout would just help the offense.
  // In overtime only the first side to have the ball leaves time for a reply.
  const threat =
    !answering(s) && !suddenDeath(s) && Math.abs(lead) <= 8 && s.next >= LENGTH - (lead <= 3 ? 40 : 20) && c.time > 12
  const chasing = lead < 0 && lead >= -16 && c.time < 88
  if ((threat || chasing) && c.breaks[d] && captain(s, d) < 0) useTimeout(s, d)
  else if (closing(s) && c.time < 39 && lead >= 0 && c.breaks[t] && captain(s, t) < 0) useTimeout(s, t)
}

/** A full play clock, and what a computer spends of it getting everybody up and lined up in a hurry. */
const HUDDLE = 30,
  HURRY = 3
/** Late in a half, a side that is tied or behind wants the time for itself. */
const saving = (s: Field) => shortClock(s.clock) && closing(s) && s.points[s.offense] <= s.points[1 - s.offense]
/** A defense that is ready at once does not get the computer to the line any faster.
 * What the huddle has not used of its hurry rolls off the clock at the line. */
export function lineUp(s: Field, left: number) {
  if (!s.clock.size || !s.clock.running || isKick(s.unit) || captain(s, s.offense) >= 0 || !saving(s)) return 0
  return clamp(left - (HUDDLE - HURRY), 0, HURRY)
}
/** Replays never use game time. Only the offense can spend the huddle
 * clock. Waiting for another device to choose coverage cannot end a half. */
export function counting(s: Field) {
  const c = s.clock
  if (!c.size || !c.running || s.phase === 'dead') return false
  // Deliberate, and not what the rules say (4-3, 4-4): whoever kicks has time for the kick meter.
  if (s.phase === 'set' && s.kick) return false
  if (s.phase !== 'huddle') return true
  const lead = captain(s, s.offense)
  if (lead < 0) return s.left > HUDDLE - (saving(s) ? HURRY : 5)
  return !(s.seats[lead].ready && s.seats[lead ^ 1].ready)
}
/** Show the clock rolling down at the line rather than making both players
 * sit through a 30-second victory formation. The defense can call time. */
export function spend(s: Field) {
  return (
    s.unit === 'kneel' &&
    s.phase === 'set' &&
    s.clock.running &&
    s.clock.period === 4 &&
    s.points[s.offense] > s.points[1 - s.offense]
  )
}

/** A timed offense gets a second, short window to set up after a delay.
 * A missing teammate cannot keep the other seats waiting indefinitely. */
export function delay(s: Field) {
  const i = captain(s, s.offense)
  if (
    !s.clock.size ||
    s.phase !== 'huddle' ||
    i < 0 ||
    s.seats[i].ready ||
    s.clock.hurry ||
    s.clock.notice === 'Delay of game' ||
    freeKick(s.unit) ||
    isTry(s.unit)
  )
    return false
  // At the one there is no whole yard to give up. Still flag the delay
  // and enforce the shorter second clock, without creating a safety.
  s.spot -= Math.min(5, Math.floor(s.spot / 2))
  s.clock.notice = 'Delay of game'
  s.unit = 'regular'
  runOff(s)
  return true
}
/** A delay leaves the clock as it was, until it would help to stop it. Then the clock
 * waits for the snap, and after the two-minute warning a side that needs the time loses ten seconds. */
function runOff(s: Field) {
  const c = s.clock,
    t = s.offense,
    had = c.breaks[t]
  if (!c.running || (c.period !== 4 && !lateHalf(c))) return
  c.running = false
  // Behind, the defense would rather have the clock stopped.
  if (!saving(s)) return
  tenSeconds(s)
  if (c.breaks[t] < had) c.notice = 'Delay of game'
  if (!c.time) expire(s)
}
/** What a foul that saves time costs after the two-minute warning (4-7-1): ten seconds and a running clock, or a timeout. The last
 * ten are never given up while there is a timeout left. */
function tenSeconds(s: Field) {
  const c = s.clock
  if (c.time <= 10 && c.breaks[s.offense]) return useTimeout(s, s.offense)
  c.runoff = c.time
  c.time = Math.max(0, c.time - 10)
  c.running = !!c.time
}

export function tick(s: Field, dt: number, pace = 1) {
  const c = s.clock
  if (!counting(s)) return false
  if (s.phase === 'set' && pace !== 1) dt = Math.min(dt, s.left) * pace
  if (s.phase !== 'live' && !c.warned && shortClock(c, c.time - dt)) {
    c.warned = true
    c.running = false
    c.notice = 'Two-minute warning'
    c.time = 120
    return true
  }
  c.time = Math.max(0, c.time - dt)
  if (c.time > 0 || s.phase === 'live') return false
  expire(s)
  return true
}
/** The clock has reached zero between two downs. */
function expire(s: Field) {
  const c = s.clock
  c.running = c.hurry = false
  delete c.runoff
  s.phase = 'dead'
  s.result = c.period === 4 ? 'End of regulation' : c.period === 2 ? 'Halftime' : 'End of quarter'
  s.left = pauseTime(s)
  s.next = s.spot
  s.gain = 0
  s.ended = false
  s.kick = null
  s.exchange = false
}
export function canCall(s: Field, unit: Package) {
  const c = s.clock
  if (!c.size || s.phase !== 'huddle') return false
  // An onside kick may be declared at any time, after a safety too.
  if (freeKick(s.unit)) return freeKick(unit)
  if (isTry(s.unit)) return unit === 'two' || unit === 'point'
  if (unit === 'regular') return true
  if (unit === 'field goal') return goalLength(s) <= 62
  if (unit === 'punt') return s.spot < 76
  if (unit === 'kneel') return s.spot > 1
  return unit === 'spike' && c.running
}
export function chooseUnit(s: Field, unit: Package) {
  if (!canCall(s, unit)) return false
  if (isTry(unit)) s.spot = unit === 'point' ? 85 : 98
  if (s.unit !== unit) {
    s.unit = unit
    s.lane = 0
    // Switching units replaces assignments, but only the caller is editing their choice.
    for (const p of s.seats) p.change = 0
    const caller = captain(s, s.offense)
    if (caller >= 0) s.seats[caller].ready = false
  }
  return true
}
/** Field position, game situation and the score determine whether the CPU risks fourth down. */
export function coach(s: Field, random: () => number) {
  const t = s.offense,
    d = 1 - t,
    c = s.clock
  if (!c.size) return
  if (captain(s, t) < 0) {
    const difference = s.points[d] - s.points[t]
    // The answer to a score in overtime is the last chance there is.
    const answer = answering(s)
    const final = c.period >= 4 && c.time <= 70
    const mustScore = (final || answer) && difference > 0
    const short = s.line - s.spot <= 2
    const range = goalLength(s)
    const reachable = range <= (s.level === 'easy' ? 52 : 56)
    const lastKick =
      closing(s) && c.time <= (c.running ? 9 + HURRY : 9) && (!final || (difference >= 0 && difference <= 3))
    // The rule allows it at any time. The computer only tries it when it is behind late.
    const chasing = s.unit === 'kickoff' && c.period === 4 && s.spot === 35 && difference > 0
    if (chasing && (c.time <= 60 || (c.time <= 109 && (difference > 8 || c.breaks[t] < 2)))) chooseUnit(s, 'onside')
    else if (s.unit === 'point') {
      if (
        (c.period === 4 && c.time < 100 && [2, 5, 10, -1, -5, -12].includes(difference)) ||
        (c.period === 5 && difference === 2)
      )
        chooseUnit(s, 'two')
    } else if (s.unit === 'regular') {
      if (
        final &&
        difference < 0 &&
        s.spot > 1 &&
        c.time < Math.max(0, 4 - s.down - c.breaks[d] + Number(c.running)) * 25 + 0.2
      )
        chooseUnit(s, 'kneel')
      else if (
        (lastKick && range <= 62) ||
        (s.down === 4 &&
          reachable &&
          !(mustScore && difference > 3 && (answer || c.time <= 12 || difference <= 8)) &&
          !(short && s.spot >= 94 && difference !== 0 && random() < 0.53))
      )
        chooseUnit(s, 'field goal')
      else if (s.down === 4 && !mustScore && s.spot < 62 && (!short || s.spot < 44 || random() < 0.23))
        chooseUnit(s, 'punt')
    }
  }
  if (captain(s, d) < 0 && (s.unit === 'punt' || freeKick(s.unit))) {
    s.lane = s.unit === 'punt' && random() < 0.14 ? 2 : Math.floor(random() * 3) - 1
  }
}
export function newSeries(s: Field, t: number, yard: number) {
  s.offense = t
  s.down = 1
  s.spot = clamp(Math.floor(yard), 1, LENGTH - 1)
  s.line = Math.min(LENGTH, s.spot + GAIN)
  s.unit = 'regular'
}
function kickoff(s: Field, t: number, yard = 35) {
  newSeries(s, t, yard)
  s.unit = 'kickoff'
}
export function startClock(s: Field) {
  const c = s.clock
  c.period = 1
  c.time = c.size
  c.notice = 'Opening kick'
  // The other team receives after halftime.
  kickoff(s, 1 - s.first)
}
function final(s: Field) {
  s.phase = 'over'
  s.clock.running = false
  s.left = 0
  return false
}
/** The toss is made again: whoever wins it receives, and the other side kicks off.
 * A period that ends level is followed by another. After the first and third the sides
 * only change ends and play on; after the second there is a kickoff to the side that
 * lost the toss, and after the fourth a new toss. */
function overtime(s: Field, toss: () => number) {
  const c = s.clock,
    round = (c.rounds ?? 0) + 1
  c.rounds = round
  c.time = overtimeLength(c)
  // A period that starts with two minutes or less has no warning left to give.
  c.warned = c.time <= 120
  c.notice = 'Overtime'
  if (round % 2 === 0) return
  s.first = round % 4 === 1 ? toss() : 1 - s.first
  if (round === 1 || c.extra < 2) c.extra = 0
  c.breaks = [OVERTIME_BREAKS, OVERTIME_BREAKS]
  kickoff(s, 1 - s.first)
}
function nextPeriod(s: Field, toss: () => number) {
  const c = s.clock
  c.hurry = c.running = false
  if (c.period >= 4 && s.points[0] !== s.points[1]) return final(s)
  if (c.period < 5) c.period++
  c.time = c.size
  c.warned = false
  c.caller = -1
  if (c.period === 3) {
    c.breaks = [3, 3]
    c.notice = 'Second half'
    kickoff(s, s.first)
  } else if (c.period === 5) overtime(s, toss)
  else c.notice = c.period === 2 ? 'Second quarter' : 'Fourth quarter'
  return true
}
/** The toss names the side that receives in overtime. Only the host makes it. */
export function nextTimed(s: Field, toss = () => s.first) {
  const c = s.clock,
    t = s.offense
  if (interval(s.result)) {
    s.unit = 'regular'
    return nextPeriod(s, toss)
  }
  if (c.period === 5 && settled(s)) return final(s)
  if (touchdown(s)) {
    const margin = s.points[team(s.carrier)] - s.points[1 - team(s.carrier)]
    if (c.period === 4 && !c.time && Math.abs(margin) > 2) return final(s)
    newSeries(s, team(s.carrier), 85)
    s.line = LENGTH
    s.unit = 'point'
    return true
  }
  if (!c.time && isHalfEnd(s)) return nextPeriod(s, toss)
  if (isTry(s.unit) || s.result === 'Field goal') {
    kickoff(s, t)
  } else if (s.result === 'Safety') {
    kickoff(s, s.picked ? 1 - t : t, 20)
  } else if (s.ended) {
    const keep = s.result === 'Onside recovered' || (lostFumble(s) && team(s.fumble!.by) !== t)
    newSeries(s, keep ? t : 1 - t, s.next)
    s.drive++
  } else {
    s.unit = 'regular'
    s.spot = s.next
    if (s.spot >= s.line) {
      s.down = 1
      s.line = Math.min(LENGTH, s.spot + GAIN)
    } else s.down++
  }
  return c.time ? true : nextPeriod(s, toss)
}
