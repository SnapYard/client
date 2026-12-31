import type { Field } from './field.ts'

/** Seconds a runner has to gain another half yard once the countdown has ended. */
const PATIENCE = 1
const STEP = 0.5

/** The countdown of a play is there for one that goes nowhere: a runner who hides in a corner, or a passer who never throws. It
 * does not end a play in which the runner is still gaining ground, or the ball is in the air or on the ground. */
export class ExtraTime {
  /** Seconds played since the countdown ended. */
  time = 0
  private runner = -1
  private best = 0
  private stalled = 0
  step(s: Field, dt: number) {
    if (!s.left) this.time += dt
  }
  /** Whether the man with the ball has stopped gaining ground. */
  over(s: Field, dt: number) {
    if (s.left) return false
    const progress = s.picked ? -s.players[s.carrier].y : s.players[s.carrier].y
    // Getting up is on the way to somewhere.
    const rises = s.players[s.carrier].move === 'rise'
    if (this.runner !== s.carrier || progress >= this.best + STEP || rises) {
      this.runner = s.carrier
      this.best = progress
      this.stalled = 0
    } else this.stalled += dt
    return this.stalled > PATIENCE
  }
}
