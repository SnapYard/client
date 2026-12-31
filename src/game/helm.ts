/** How the view keeps behind a boat. Looking round is an offset from astern: the view goes on turning with the
 * hull meanwhile, and gives the look up gently once the mouse has been still a while. It used to stop dead for
 * as long as the mouse had moved, which left a turning boat far off its own bow, and then came back with a jerk. */
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a))
const ease = (from: number, to: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - from) / (to - from)))
  return t * t * (3 - 2 * t)
}
/** Seconds a look is kept after the mouse stops, and that the view takes to start back in earnest. */
export const HOLD = 1.4,
  EASE = 0.7
/** The pitch a boat is seen at from astern: low enough to see where it is going, high enough to see its deck. */
export const DOWN = -0.26
/** How closely the view keeps to the hull, and how fast it gives up a look, each a share per second. */
const KEEP = 6.5,
  GIVE = 2.8,
  /** The fastest the view comes round of its own accord, in radians a second, however far it was turned. */
  SWING = 1.3

export class Helm {
  /** The heading of the hull, smoothed, so that a wave or a bump does not shake the view. */
  private astern = 0
  private boat: unknown = null
  /** Seconds under way. The view starts in behind a boat that sets off as gently as it gives up a look. */
  private under = 0
  /** Nobody is at a helm: the next boat starts from its own bow. */
  rest() {
    this.boat = null
  }
  /** Turns `view` for one frame. `bow` is the hull's heading, `under` whether it is under way or being steered,
   * `since` the seconds since the player last looked around, and `down` the pitch it is seen at. */
  turn(
    boat: unknown,
    bow: number,
    under: boolean,
    since: number,
    dt: number,
    view: { yaw: number; pitch: number },
    down = DOWN,
  ) {
    if (boat !== this.boat || !under) {
      // At rest nothing follows: the hull may swing at its mooring while somebody looks about.
      this.boat = boat
      this.astern = bow
      this.under = 0
      return
    }
    this.under += dt
    const was = this.astern
    this.astern = was + wrap(bow - was) * (1 - Math.exp(-KEEP * dt))
    view.yaw += this.astern - was
    const give = ease(HOLD, HOLD + EASE, since) * ease(0, EASE, this.under)
    const back = wrap(this.astern - view.yaw) * (1 - Math.exp(-GIVE * give * dt))
    view.yaw += Math.max(-SWING * dt, Math.min(SWING * dt, back))
    view.pitch += (down - view.pitch) * (1 - Math.exp(-1.5 * give * dt))
  }
}
