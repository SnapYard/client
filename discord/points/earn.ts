import { type Member, NOTES } from './book.ts'
import { DAY, eventAt, type First, type Kind, type Rules, startOf, tierFor } from './rules.ts'

/** The UTC day of a moment, counted from 1970. */
export const dayOf = (now: number) => Math.floor(now / DAY)

export interface Outcome {
  /** What the total changed by, bonuses and all. */
  points: number
  /** The tier that this reached, if it is a new and higher one. */
  reached?: string
}
/** A maintainer asked for more than the rules let anybody be given. */
export class Refusal extends Error {}

/** Begins a new day's count when the day has changed. */
function today(m: Member, now: number) {
  const d = dayOf(now)
  if (m.day !== d) {
    m.day = d
    m.today = {}
  }
  return d
}
/** Adds to the total, and moves the tier up when that is earned. Nothing here ever moves it down. */
function add(m: Member, points: number, r: Rules): Outcome {
  m.total += points
  const t = tierFor(r, m.total)
  if (!t || t.from <= startOf(r, m.tier)) return { points }
  m.tier = t.role
  return { points, reached: t.role }
}
/** What comes on top of something earned: the bonus for the first time, and the one for a streak that this day lengthens. */
function extras(m: Member, kind: First, r: Rules, day: number) {
  let more = 0
  const first = r.firsts[kind]
  if (first && !m.firsts.includes(kind)) {
    m.firsts.push(kind)
    more += first
  }
  if (kind !== 'linked' && r.streak.counts.includes(kind) && m.last !== day) {
    m.streak = m.last === day - 1 ? m.streak + 1 : 1
    m.last = day
    more += r.streak.bonuses.find(b => b.days === m.streak)?.points ?? 0
  }
  return more
}
const times = (r: Rules, now: number) => eventAt(r, now)?.times ?? 1

/** Somebody did something that earns points, `count` times over. Gives what that came to, which is nothing once the day's limit is reached. */
export function earn(m: Member, kind: Kind, r: Rules, now: number, count = 1): Outcome {
  const day = today(m, now),
    rule = r.earn[kind],
    had = m.today[kind] ?? 0,
    got = Math.max(0, Math.min(rule.points * count, rule.daily - had))
  if (!got) return { points: 0 }
  m.today[kind] = had + got
  return add(m, Math.round((got + extras(m, kind, r, day)) * times(r, now)), r)
}
/** Somebody has connected their Snapyard account, which counts once. */
export function connected(m: Member, r: Rules, now: number): Outcome {
  if (!r.firsts.linked || m.firsts.includes('linked')) return { points: 0 }
  return add(m, Math.round(extras(m, 'linked', r, dayOf(now)) * times(r, now)), r)
}
/**
 * A maintainer gives points, or takes them with a number below 0. Given points are exactly what was said, whatever event is on, and count
 * toward the day's limit for `helped`. Taking is the one thing after which the tier follows the total down.
 */
export function byHand(m: Member, n: number, why: string, by: string, r: Rules, now: number): Outcome {
  const day = today(m, now)
  let out: Outcome
  if (n > 0) {
    const had = m.today.helped ?? 0,
      most = r.earn.helped.daily
    if (had + n > most)
      throw new Refusal(
        `Nobody is given more than ${most} by hand in a day, and ${had ? `${had} of that went to them today` : `${n} is more`}. The limit is daily for helped, in the rules`,
      )
    m.today.helped = had + n
    out = add(m, n + extras(m, 'helped', r, day), r)
  } else {
    const was = m.total
    m.total = Math.max(0, was + n)
    m.tier = tierFor(r, m.total)?.role ?? ''
    out = { points: m.total - was }
  }
  // Taking from somebody who has nothing is not worth a note.
  if (out.points)
    m.notes = [...m.notes, { by, n: n > 0 ? n : out.points, why, at: Math.floor(now / 1000) }].slice(-NOTES)
  return out
}
/** Days in a row as they stand now: a streak that missed yesterday is over. */
export const streakOf = (m: Member, now: number) => (m.last >= dayOf(now) - 1 ? m.streak : 0)
