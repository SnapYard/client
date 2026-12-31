import { Bucket, LINE, PIECES } from './budget.ts'
import { MOST } from './messages.ts'

/**
 * Seconds of the host's own time that one guest may take: `some` at once and a fifth of the time from then on. The price of an ask
 * in `budget.ts` goes by its pieces, and some cost far more than those say: lifting a build of 3,000 takes half a second and counts
 * as one. A build that size put up, taken back and put up again fits in what they may take at once. `most` is what one ask counts
 * for, however long it took: a computer that fell asleep in the middle of it is not their doing.
 */
export const EFFORT = { rate: 0.2, some: 2, most: 3 }
/**
 * Characters of whole worlds that one guest may be sent: an even share of the line, after the biggest world that guests can build
 * in. Whoever drops their line over and over would otherwise fill it, and nobody else would see anything move.
 */
export const WORLDS = { rate: LINE.rate / (MOST - 1), some: PIECES * 400 }

/** What each guest has cost the host lately. It goes by their number, so that leaving and coming back does not wipe it out. */
export class Efforts {
  private readonly work = new Map<number, Bucket>()
  private readonly worlds = new Map<number, Bucket>()
  private of(all: Map<number, Bucket>, id: number, rate: number) {
    let b = all.get(id)
    if (!b) all.set(id, (b = new Bucket(rate)))
    return b
  }
  /** Whether the host has time for them now. Asking costs nothing. */
  rested(id: number, now: number) {
    return this.of(this.work, id, EFFORT.rate).add(0, now) <= EFFORT.some
  }
  /** Does something for them, and counts how long it took. */
  spend<T>(id: number, now: number, job: () => T): T {
    const began = performance.now()
    try {
      return job()
    } finally {
      const took = Math.max(0, performance.now() - began) / 1000
      this.of(this.work, id, EFFORT.rate).add(Math.min(EFFORT.most, took), now)
    }
  }
  /** Whether they may be sent the whole world now, or have to wait for it. */
  due(id: number, now: number) {
    return this.of(this.worlds, id, WORLDS.rate).add(0, now) <= WORLDS.some
  }
  /** They were sent one, of so many characters. */
  sent(id: number, characters: number, now: number) {
    this.of(this.worlds, id, WORLDS.rate).add(characters, now)
  }
}
