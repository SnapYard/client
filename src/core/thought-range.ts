/**
 * Pip's thought is words of one size above a body of any distance. It is read beside Pip: from far off it would hang
 * over a speck, bigger than the one who thinks it. Plain up to `clear` meters from the eye, gone from `gone` on.
 */
export const THOUGHT = { clear: 24, gone: 32 }
/** How plainly a thought shows from so many meters away: 1 beside Pip, 0 where it is not shown at all. */
export const legible = (meters: number) =>
  Math.min(1, Math.max(0, (THOUGHT.gone - meters) / (THOUGHT.gone - THOUGHT.clear)))
