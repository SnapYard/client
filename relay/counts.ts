import { CLOSED } from './options.ts'
import { REFUSED, type Refusal } from './refusals.ts'

/** Why the line of somebody who was already in ended, when it was this side that ended it. */
export const ENDED = [
  'over',
  'gone',
  'away',
  'busy',
  'nonsense',
  'much',
  'slow',
  'behind',
  'waiting',
  'pings',
  'quiet',
] as const
export type Ending = (typeof ENDED)[number]

/** How the log puts it when this side cuts somebody off. */
export const CUT: Partial<Record<Ending, string>> = {
  slow: 'too slow for too long',
  behind: 'too far behind',
  pings: 'too many pings',
  waiting: 'too much waiting',
  quiet: 'no answer',
}
/** What the codes that end a line are counted as. */
export const ENDING: Record<number, Ending> = {
  [CLOSED.over]: 'over',
  [CLOSED.gone]: 'gone',
  [CLOSED.away]: 'away',
  [CLOSED.busy]: 'busy',
}

/** Totals since the start. Numbers only: nothing here can say who. */
export class Counts {
  /** Bytes from and to everybody. */
  in = 0
  out = 0
  readonly refused = new Map<Refusal, number>(REFUSED.map(why => [why, 0]))
  readonly ended = new Map<Ending, number>(ENDED.map(why => [why, 0]))
  refusedInAll = 0
  refuse(why: Refusal) {
    this.refused.set(why, this.refused.get(why)! + 1)
    this.refusedInAll++
  }
  end(why: Ending) {
    this.ended.set(why, this.ended.get(why)! + 1)
  }
}

interface Place {
  text: string
  host: { socket: unknown }
  guests: Map<number, { socket: unknown }>
}
/** How many worlds and players there are. Walks every world, so it is for once a second and not for every message. */
export function census(worlds: Iterable<Place>, seats: number) {
  const all = { worlds: 0, listed: 0, hosts: 0, guests: 0, away: 0, spread: Array<number>(seats + 1).fill(0) }
  for (const w of worlds) {
    let here = 0
    for (const g of w.guests.values()) if (g.socket) here++
    all.worlds++
    all.guests += here
    all.away += w.guests.size - here
    if (w.host.socket) {
      all.hosts++
      here++
      if (w.text) all.listed++
    } else all.away++
    all.spread[here]++
  }
  return all
}
