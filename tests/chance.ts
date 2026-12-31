// Chance that can be had again, for the tests that try many things nobody thought of: the same seed gives the same things.
export type Chance = ReturnType<typeof chance>

/** The seed of this run. `SEED=7 node --test tests/build-fuzz.test.ts` tries other things than the usual run does. */
export const SEED = Number(process.env.SEED) || 1

export function chance(seed: number) {
  let s = Math.imul(seed, 0x9e3779b1) >>> 0
  /** From 0 up to 1. */
  const next = () => {
    s = (s + 0x6d2b79f5) >>> 0
    let t = Math.imul(s ^ (s >>> 15), s | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 2 ** 32
  }
  /** A whole number from 0, less than `n`. */
  const below = (n: number) => Math.floor(next() * n)
  return { next, below, pick: <T>(of: readonly T[]): T => of[below(of.length)], odds: (p: number) => next() < p }
}
