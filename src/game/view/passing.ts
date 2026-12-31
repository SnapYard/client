/** What the view keeps behind: somebody on foot or in the water, or under a glider, riding a worm or an eagle. */
export type Carried = 'feet' | 'glider' | 'worm' | 'eagle'

/** How briskly the view passes over, each second: nine tenths of the way in a little over half a second. */
const BRISK = 7,
  /** Seconds after which there is nothing left of it to see. */
  OVER = 2

/**
 * Landing, taking the reins and opening a glider each change how far, how high and how far aside somebody is seen from. The view
 * passes from the one to the other without a jerk: it sets off gently, slows down gently and never goes past. At any other time
 * all of these are just what is asked for.
 */
export class Passing {
  private last: Carried | null = null
  private since = OVER
  /** What was still to go when it began: meters back, meters up, and a share of the way out over the shoulder. */
  private back = 0
  private up = 0
  private aside = 0
  /** Meters still to add to how far back the view is. */
  far = 0
  /** Meters that the view looks at over the feet. */
  high = 0
  /** How much of the way out over the shoulder it is. */
  side = 0

  /** For this picture: how high and how far aside it should be, how far back it should be and is. For anybody whom nothing here carries `now` is null. */
  step(now: Carried | null, high: number, wish: number, distance: number, dt: number) {
    const side = Number(now === 'feet')
    if (now && this.last && now !== this.last) {
      this.since = 0
      this.back = distance - wish
      this.up = this.high - high
      this.aside = this.side - side
    } else if (!now) this.since = OVER
    this.last = now
    this.since += dt
    const t = BRISK * this.since,
      left = this.since < OVER ? (1 + t) * Math.exp(-t) : 0
    this.far = this.back * left
    this.high = high + this.up * left
    this.side = side + this.aside * left
  }
  /** The view was somewhere else altogether: there is nothing to pass over from. */
  rest() {
    this.last = null
    this.since = OVER
  }
}
