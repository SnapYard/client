/**
 * What one address may take, so that nobody can use the day or the places up for everybody else. An address can be a house, a school or
 * a whole mobile network, so its share is far more than a table of four sends that plays all day.
 */

/** Between these parts of the day's traffic a share shrinks, down to `least` of it. That much is everybody's, however little is left. */
const TIGHT = { from: 0.5, to: 0.75, least: 1 / 8 }
/** The part of all places that is kept for addresses that have none yet. */
const KEPT = 0.1
/** Addresses to remember the traffic of. */
const MOST = 50_000

interface Day {
  o: { daily: number; share: number }
  sent: number
}
/**
 * What one address may send today. Once half of the day's traffic is gone it shrinks, so that those who have sent the most are stopped
 * first and everybody else plays on: without it a few addresses could stop us all.
 */
export function allowanceOf(d: Day) {
  const day = d.o.daily * 1e9,
    tight = Math.min(1, Math.max(0, (d.sent / day - TIGHT.from) / (TIGHT.to - TIGHT.from)))
  return day * d.o.share * (1 - tight * (1 - TIGHT.least))
}
/** Forgets those who have sent the least, when there are more than can be remembered until the day is over. */
export function forgetSome(spent: Map<string, number>, most = MOST) {
  if (spent.size <= most) return
  const all = Float64Array.from(spent.values()).sort(),
    least = all[all.length - Math.ceil(most / 2)]
  for (const [address, n] of spent) if (n <= least) spent.delete(address)
}
/**
 * Whether there is no place for one more, of `most` in all and `each` for one address, which has `mine` already. The last few are for
 * those who have none, but a party that goes on to its next island has had its place all along.
 */
export const noPlace = (taken: number, most: number, mine: number, each: number, party = false) =>
  taken >= most || mine >= each || (mine > 0 && !party && taken >= most - Math.floor(most * KEPT))
