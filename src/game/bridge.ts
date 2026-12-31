import type { Vector3 } from 'three'

/**
 * How a ship is seen from her own bridge. From astern her funnels and her mast hide whoever is at the wheel, and from her quarter
 * the mast fills a third of the picture. So the eye is close over the bridge's after rail, with all that is tall behind it: the
 * captain is in the lower middle, and past them there are the bow, the water and the horizon.
 */
const step = (from: number, to: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - from) / (to - from)))
  return t * t * (3 - 2 * t)
}
const mix = (a: number, b: number, t: number) => a + (b - a) * t
/** The pitch that the bridge is seen at. */
export const LEVEL = -0.38

/** Meters from the captain's shoulders to the eye, to port, aft and up, and how far the view is turned in from the bow, in radians. */
export function bridge(aspect: number) {
  // An upright phone sees a narrow slice, so there the eye is more nearly behind them, for the bow to be in it as well.
  const narrow = step(1.3, 0.6, aspect)
  return {
    port: mix(0.7, 0.4, narrow),
    aft: mix(1.7, 1.6, narrow),
    up: mix(1.4, 1.55, narrow),
    turn: mix(0.1, 0.06, narrow),
  }
}
/** The same as a way from the captain, on a ship that heads this way. It goes by her bow and not by the view, which trails it: she has a mast close behind. */
export function overBridge(bow: number, aspect: number, out: Vector3) {
  const { port, aft, up } = bridge(aspect)
  return out.set(-port * Math.cos(bow) + aft * Math.sin(bow), up, port * Math.sin(bow) + aft * Math.cos(bow))
}
/**
 * How much of that is used, from 0 to 1. Whoever looks around, or pulls the view back, sees the whole ship from farther off as ever.
 * `off` is how far the view is turned from where the bridge has it, and `zoom` how far it is pulled back.
 */
export const atBridge = (off: number, zoom: number) =>
  (1 - step(0.3, 0.85, Math.abs(Math.atan2(Math.sin(off), Math.cos(off))))) * (1 - step(1.15, 1.6, zoom))
