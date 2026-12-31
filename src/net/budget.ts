import type { Act } from '../core/act.ts'
import { BOAT_PIECES } from '../core/boatyard.ts'

/** Something that fills with use and drains with time. */
export class Bucket {
  private level = 0
  private at = 0
  private readonly rate: number
  /** `rate` is how much drains in a second. */
  constructor(rate: number) {
    this.rate = rate
  }
  /** How full it is at this moment, after putting this much more in. */
  add(much: number, now: number) {
    this.level = Math.max(0, this.level - (now - this.at) * this.rate) + much
    this.at = now
    return this.level
  }
}

/** Seconds without a word from a driver until their hands are off the controls. */
export const PATIENCE = 1.5
/** What one guest may ask for: this many at once and `rate` more a second. Past `most` nobody is only being quick, and they are sent away. */
export const ASKS = { rate: 30, some: 60, most: 240 }
/**
 * Pieces to one ask. A build of thousands put up, taken back or put back is that much work for the host, and at the price of one
 * brick thirty of them a second would stop the host's page. At this price it is about one of the biggest a second.
 */
export const WORK = 100
/** What an ask costs: one, and more for a build that is put up, taken back or put back. `step` says how many pieces the next undo, or redo, is. */
export function costOf(a: Act, step: (redo: boolean) => number) {
  const parts = a?.do === 'stamp' ? (a.kit as { parts?: unknown } | null)?.parts : null,
    undone = a?.do === 'undo' || a?.do === 'redo' ? step(a.do === 'redo') : 0
  return 1 + (Array.isArray(parts) ? parts.length : undone) / WORK
}
/** Refusals for asking too much, to all guests together. Past these they are not answered: the relay closes a world whose host says too much. */
export const NOES = { rate: 30, some: 60 }
/** The same for changing clothes. The last ones they chose are always shown in the end. */
export const LOOKS = { rate: 4, some: 10 }
/**
 * Characters a second to all guests together, and how many may be on their way before whatever is big has to wait.
 * The relay closes a world whose host sends 8 million more than 400,000 a second.
 */
export const LINE = { rate: 350_000, wait: 2.5e6 }
/**
 * Pieces in a world before guests can add no more. A piece takes up to about 400 characters, so this is 1.6 million:
 * less than half of the longest message the relay takes, and three guests can be sent it all at once.
 */
export const PIECES = 4000
/**
 * Joins to a piece in a build that a guest puts up. Builds have about one, and a lattice of long plates a few more. Without this a
 * build of two pieces could carry a hundred thousand joins, which the world would keep, save and send to whoever comes.
 */
export const JOINS = 6

/** Why a guest may not add this to a world with so many pieces, or an empty string. Whether it makes sense is for `act` to say. */
export function tooMany(a: Act, pieces: number) {
  const kit = a?.do === 'stamp' ? (a.kit as { parts?: unknown; edges?: unknown } | null) : null,
    parts = kit?.parts
  if (Array.isArray(parts) && Array.isArray(kit?.edges) && kit.edges.length > JOINS * parts.length + 16)
    return 'Friends can’t add a build with that many joins'
  const more = Array.isArray(parts)
    ? parts.length
    : a?.do === 'launch' || a?.do === 'take'
      ? BOAT_PIECES
      : a?.do === 'place' || a?.do === 'assemble' || a?.do === 'redo'
        ? 1
        : 0
  return more && pieces + more > PIECES ? `Friends can’t add more: ${PIECES} pieces is the most here` : ''
}
