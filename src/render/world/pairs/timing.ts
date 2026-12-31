import { BURST } from '../../../core/puzzles/pairs.ts'
import type { Pair, Progress } from '../../../core/solving.ts'

/** When everything on a wall of pairs lights up, and how brightly. Only times and numbers, from what the simulation says. */
const { exp, max, min, sin } = Math
export const ease = (from: number, to: number, t: number) => {
  const k = min(1, max(0, (t - from) / (to - from)))
  return k * k * (3 - 2 * k)
}

/** Seconds that light takes along a way of so many cells. */
export const runTime = (cells: number) => 0.75 + 0.06 * cells
/** How far along it is, from 0 to 1: it sets off gently and arrives gently. */
export const runAt = (cells: number, t: number) => ease(-0.08, 1.04, t / runTime(cells))
/** Seconds that a broken path takes to go dark. */
export const FADE = 1.1

/** Seconds after a wall is solved: the light begins to gather, it is all in one place, and all is calm again. */
export { BURST }
export const GATHER = 1.3,
  CALM = 8
/** How much brighter than it was the wall stays for good. */
export const STEADY = 1.08
/** How much more the paths shine while their light gathers, and what is left of that for good. */
export const surge = (t: number) =>
  t < 0 || t > 1e6 ? (t < 0 ? 0 : 0.35) : ease(GATHER, BURST, t) * (1 - 0.65 * ease(BURST, BURST + 2.6, t))

/** Seconds after it is linked that the light of a pair is at one of its stones. */
export const arrival = (cells: number, end: 0 | 1) => (end ? runTime(cells) - 0.12 : 0)
/** Seconds that the rays last that a stone throws then. */
export const RAYS = 0.75
/** How far those have got, from 0 to 1, or less than 0 while there are none. */
export function raysOf(pair: Pair, end: 0 | 1, time: number) {
  const t = pair.way ? (time - pair.since - arrival(pair.way.length, end)) / RAYS : -1
  return t >= 0 && t < 1 ? t : -1
}

/** What a stone that waits looks like: an ember, breathing slowly. */
const EMBER = 0.13
/** How brightly a stone shines: about 1 while its pair is linked, and up to twice that as it catches. */
export function stoneLight(wall: Progress, pair: Pair, end: 0 | 1, time: number) {
  const t = time - pair.since,
    ember = EMBER + 0.035 * sin(time * 1.1 + pair.n * 0.9)
  if (!pair.way) return ember + (1 - ember) * exp(-t / 0.45)
  // One wakes as the light sets off and the other stirs. That one blazes when the light gets there.
  const there = arrival(pair.way.length, end),
    waking = end ? 0.35 * ease(0, 0.5, t) : 0,
    lit = max(waking, ease(there, there + 0.28, t)),
    blaze = t > there ? ease(there, there + 0.22, t) * exp(-(t - there) / 0.7) : 0
  return (
    ember +
    (1 - ember) * lit +
    1.1 * blaze +
    0.05 * sin(time * 0.9 + pair.n) * lit +
    0.45 * (wall.solved ? surge(time - wall.solvedAt) : 0)
  )
}
