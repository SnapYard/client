import { BURST } from '../../../core/puzzles/pairs.ts'
import { ease } from '../pairs/timing.ts'

/** When the molds of a floor glow, and how brightly. Only times and numbers, from what the simulation says. */
const { exp, max, min, sin, PI } = Math

/** Seconds that the metal takes from a crucible to the far corner of its mold. */
export const SPREAD = 0.5
/** Seconds that the metal takes to sink away once a mold is no longer poured rightly. */
export const FADE = 0.4
/** Seconds that one mold flares for when the floor is solved, and how long it is before the first. */
const FLARE = 0.7,
  FIRST = 0.25

/**
 * How brightly a crucible's number, or a cell of its mold, glows, so many seconds after it was poured: nothing before the metal gets there, most
 * just after, and 1 from then on. `far` is how far from the crucible the cell is, from 0 to 1.
 */
export function pourLight(t: number, far: number) {
  const s = t - far * SPREAD
  return s <= 0 ? 0 : ease(0, 0.3, s) * (1 + 0.9 * exp(-s / 0.6))
}
/** Seconds after a floor is solved that mold `k` of `n` begins to flare. The last has done by the time the door moves. */
export const turnOf = (k: number, n: number) => FIRST + k * min(0.45, (BURST - 0.1 - FLARE - FIRST) / max(1, n - 1))
/** What a solved floor adds to a mold: one soft flare in its turn, and a little more light for good. */
export function flare(t: number, k: number, n: number) {
  if (t < 0) return 0
  const s = (t - turnOf(k, n)) / FLARE
  return (s > 0 && s < 1 ? 0.9 * sin(PI * s) ** 2 : 0) + 0.2 * ease(0, BURST, t)
}
