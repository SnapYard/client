import { nearly } from './day.ts'
import { AGAIN, CLOSED, PACE } from './options.ts'
import type { Rooms } from './rooms.ts'
import type { World } from './rooms/world.ts'
import { keptOut, LATE, struck } from './seats.ts'
import { noPlace } from './share.ts'

/**
 * Every reason to turn a caller away: what the relay's page calls it, and the code that their line is closed with. Those without a code
 * never got a line: door.ts turns them away before that. Another reason is another line here, and a place that gives it: `noWorld` or
 * `noSeat` below, `come` in parties.ts, or door.ts.
 */
const REASONS = {
  origin: { name: 'Not from the game’s own pages' },
  day: { name: 'The day’s traffic was used up', code: CLOSED.busy },
  nearly: { name: 'The day’s traffic was nearly used up', code: CLOSED.busy },
  connections: { name: 'Too many connections in all' },
  callers: { name: 'Too many different addresses' },
  calls: { name: 'Too many calls a minute from one address' },
  lines: { name: 'Too many connections from one address' },
  looks: { name: 'Looked at the list of games too often' },
  reports: { name: 'Sent too many bug reports' },
  nonsense: { name: 'Said something that makes no sense', code: CLOSED.nonsense },
  silent: { name: 'Connected and said nothing', code: CLOSED.nonsense },
  gone: { name: 'The world is not open, or no longer', code: CLOSED.gone },
  full: { name: 'The world was full', code: CLOSED.full },
  wait: { name: 'The host was cut off for a moment', code: CLOSED.wait },
  often: { name: 'Came back too often, and has to wait a moment', code: CLOSED.wait },
  away: { name: 'Had been sent away by that host', code: CLOSED.away },
  worlds: { name: 'All places for worlds were taken', code: CLOSED.busy },
  busy: { name: 'One address had used up its share', code: CLOSED.busy },
  late: { name: 'Took a place several times and never arrived', code: CLOSED.busy },
  follower: { name: 'Wanted to open a party’s world, and does not lead that party', code: CLOSED.gone },
  kept: { name: 'The places left were for the rest of a party', code: CLOSED.full },
  again: { name: 'The relay was making way for a newer one', code: AGAIN },
  parties: { name: 'All places for parties were taken', code: CLOSED.busy },
} satisfies Record<string, { name: string; code?: number }>

export type Refusal = keyof typeof REASONS
/** The reasons that somebody who has a line can hear. */
export type Told = { [why in Refusal]: (typeof REASONS)[why] extends { code: number } ? why : never }[Refusal]
export const REFUSED = Object.keys(REASONS) as Refusal[]
export const NAMES = Object.fromEntries(REFUSED.map(why => [why, REASONS[why].name]))
export const codeOf = (why: Told): number => REASONS[why].code

/**
 * Why somebody may not open a world, or take a new place in one, or null if they may. What is looked at first is what they hear, so the
 * order matters. Nobody who comes back to a place that they had is asked any of this.
 *
 * `party` is the one that the world is for, null for none, and undefined when whoever asks does not lead the one that they name.
 */
export function noWorld(r: Rooms, address: string, party: object | null | undefined): Told | null {
  const { o, day } = r
  if (party === undefined) return 'follower'
  if (r.draining && !party) return 'again'
  if (nearly(day) && !party) return 'nearly'
  if (r.worlds.size >= o.worlds) return 'worlds'
  if (noPlace(r.worlds.size, o.worlds, r.worldsByAddress.get(address) ?? 0, o.worldsPerAddress, !!party)) return 'busy'
  if (day.greedy(address)) return 'busy'
  if (r.debts.owes('host', address) > PACE.host.burst / 2) return 'busy'
  return null
}

/** `who` is what their browser calls itself, and `key` the one that they have as a member of a party. */
export function noSeat(r: Rooms, w: World, address: string, who: string, key: unknown, now: number): Told | null {
  if (keptOut(w.barred, who, address, w.address)) return 'away'
  if (address !== w.address && (struck(w.late, address, now) || struck(w.came, address, now, LATE.places)))
    return 'late'
  if (w.guests.size >= r.o.guests) return 'full'
  if (!w.host.socket) return 'wait'
  if (nearly(r.day) && !r.parties.knows(w, key)) return 'nearly'
  if (r.day.greedy(address)) return 'busy'
  if (r.debts.owes('guest', address) > PACE.guest.burst / 2) return 'busy'
  return null
}
