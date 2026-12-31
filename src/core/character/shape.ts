import { PLATE } from '../units.ts'

/** The highest ledge the figure can scramble onto on the tiled ground, in meters. */
export const LEDGE = 5 * PLATE

/** The figure's solid shape is a capsule: half its length without the round ends, its radius, and from its feet to its middle. */
export const HALF_BODY = 0.52,
  RADIUS = 0.33,
  REACH = HALF_BODY + RADIUS
