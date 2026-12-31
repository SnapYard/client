import { performance } from 'node:perf_hooks'
import type { Counts } from './counts.ts'
import { CLOSED } from './options.ts'
import { allowanceOf, forgetSome } from './share.ts'

/** How much of the day's traffic may be gone before nobody new comes in. What is left is for those who are playing already. */
export const NEARLY = 0.9
const LONG = 864e5

interface Sent {
  o: { daily: number }
  sent: number
}
export const nearly = (d: Sent) => d.sent > d.o.daily * 1e9 * NEARLY
/**
 * What goes with the code for busy when the day's traffic is the reason, or nearly is: `day` and the hours until it counts from nothing
 * again. The page makes a sentence of it. One that does not know it goes by the code alone, and says that the relay is busy. `greedy` is for
 * somebody whose address has used up its own share: for them the day is over as well.
 */
export function dayWord(d: Sent & { dayFrom: number }, now = performance.now(), greedy = false) {
  const hours = Math.ceil((LONG - (now - d.dayFrom)) / 36e5)
  return greedy || nearly(d) ? `day ${Math.min(24, Math.max(1, hours))}` : ''
}

/** The day's traffic: what was sent in all and for each address, and what may still be. A new day counts from nothing. */
export class Day {
  readonly o: { daily: number; share: number }
  sent = 0
  /** Bytes sent today for each address, and the most of any one. */
  readonly spent = new Map<string, number>()
  topSpent = 0
  dayFrom = performance.now()
  private readonly counts: Counts
  constructor(o: { daily: number; share: number }, counts: Counts) {
    this.o = o
    this.counts = counts
  }
  /** Begins a new day, if this one is over or `anyway`. Gives whether it did. */
  begin(now: number, anyway = false) {
    if (!anyway && now - this.dayFrom <= LONG) return false
    this.dayFrom = now
    this.sent = this.topSpent = 0
    this.spent.clear()
    return true
  }
  /** Notes bytes that were sent. */
  send(bytes: number) {
    this.sent += bytes
    this.counts.out += bytes
  }
  /** Notes for whom. */
  charge(address: string, bytes: number) {
    const n = (this.spent.get(address) ?? 0) + bytes
    this.spent.set(address, n)
    if (n > this.topSpent) this.topSpent = n
  }
  /** Whether all of it is used up. */
  capped() {
    return this.sent > this.o.daily * 1e9
  }
  /** What one address may send today: see share.ts. */
  get allowance() {
    return allowanceOf(this)
  }
  /** Whether an address has used up its share. */
  greedy(address: string) {
    return (this.spent.get(address) ?? 0) > this.allowance
  }
  /** Keeps what is remembered of addresses within bounds. */
  forget() {
    forgetSome(this.spent)
  }
  /** What goes with a code that closes a line. */
  readonly word = (code: number, address = '') =>
    code === CLOSED.busy ? dayWord(this, undefined, this.greedy(address)) : ''
}
