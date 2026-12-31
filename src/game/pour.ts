// A finger on the phone's build board, and the sweep that it begins on the squares of a puzzle.
import type { Builder } from './builder.ts'

export interface Finger {
  id: number
  x: number
  y: number
  x0: number
  y0: number
  at: number
  slid: boolean
  /** It pressed a square of a puzzle and waited: a piece goes on each square that it slides over. */
  pours?: boolean
}
/** Milliseconds that a finger waits on a square of a puzzle before it begins to lay a piece on each that it slides over. */
const HOLD = 350

/** A finger that presses a square of a puzzle and waits lays a piece there, and then one on each square it slides over. Whether it began to. */
export function pours(f: Finger | null, placing: boolean, builder: Builder) {
  if (!f || f.pours || f.slid || !placing || performance.now() - f.at < HOLD) return false
  if (!builder.sweeps || !builder.snap?.valid) return false
  f.pours = true
  builder.press(0)
  return true
}
