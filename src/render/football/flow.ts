import { MathUtils, Quaternion, type Object3D } from 'three'
import { keep, type Ball } from './hands.ts'
import type { Bones } from './rig.ts'

/** Seconds for the arms to get from where they were to where a catch wants them. */
const FLOW = 0.12
/** More than this at once is no hand going out or coming in: somebody has just come into reach of a pass, or a tackle ends a
 * catch. In a second the hands open or close up to seven times. */
const START = 0.12,
  RATE = 7
/** Arms may turn this far at once, in radians. */
const TURN = 0.13
/** For this many seconds after a catch, an arm that turns further than this at once goes there gradually too, like the free hand
 * when it lets go of the ball. */
const AFTER = 0.5,
  LEAP = 0.5
const now = new Quaternion(),
  back = new Quaternion(),
  none = new Quaternion()

/** The host awards a catch when it is decided, which is before the ball that everybody sees is there, and it can end the play in
 * the same step. Until then the arms were on the way to the ball, and from then on they hold it. They go from the one to the
 * other from where they were. */
export class Flow {
  private left = 0
  private fresh = true
  private held = false
  private since = 9
  private open = 0
  private readonly was = [new Quaternion(), new Quaternion()]
  /** Where the arms would have been without this. */
  private readonly aim = [new Quaternion(), new Quaternion()]
  private readonly palm = [new Quaternion(), new Quaternion()]
  private readonly off = [new Quaternion(), new Quaternion()]
  private readonly turned = [new Quaternion(), new Quaternion()]
  /** How the ball was turned in the last frame, and how far that is from where it is going. */
  private readonly lay = new Quaternion()
  private readonly rolled = new Quaternion()
  /** After everything else has been done to the arms. `caught` is whether the ball that this player has came through the air,
   * `open` how far the hands are out for it and `side` the arm that has it. Hands that close on the ball from both sides do not move
   * it. */
  fit(
    b: Bones,
    body: Object3D,
    dt: number,
    reset: boolean,
    caught: boolean,
    open: number,
    side: number,
    ball?: Ball,
    closes = false,
  ) {
    const arms = [b.armL, b.armR],
      hands = [b.handL, b.handR],
      takes = !!ball && !this.held && caught,
      // The second hand on a ball that has just been thrown or lost has nothing under it any more.
      gone = !ball && this.held,
      had = this.held,
      wants = takes || Math.abs(open - this.open) > START + RATE * dt
    this.since = takes ? 0 : reset || !ball ? 9 : this.since + dt
    back.copy(body.quaternion).invert()
    // Arms that are as good as there need no help, like those of a diver.
    const late = this.since < AFTER
    let starts = false
    for (const [j, arm] of arms.entries()) {
      now.copy(body.quaternion).multiply(arm.quaternion)
      starts ||=
        (wants && now.angleTo(this.was[j]) > TURN) ||
        (late && now.angleTo(this.aim[j]) > LEAP) ||
        (gone && now.angleTo(this.was[j]) > LEAP)
      this.aim[j].copy(now)
    }
    this.left = reset || this.fresh ? 0 : starts ? 1 : Math.max(0, this.left - dt / FLOW)
    this.fresh = false
    this.held = !!ball
    this.open = open
    if (this.left) {
      const k = MathUtils.smoothstep(this.left, 0, 1),
        n = side < 0 ? 0 : 1
      const move = () => {
        for (const [j, arm] of arms.entries()) {
          now.copy(body.quaternion).multiply(arm.quaternion)
          if (starts) {
            this.off[j].copy(now).invert().premultiply(this.was[j])
            this.turned[j].copy(hands[j].quaternion).invert().premultiply(this.palm[j])
          }
          now.premultiply(none.identity().slerp(this.off[j], k))
          arm.quaternion.copy(back).multiply(now)
          hands[j].quaternion.premultiply(none.identity().slerp(this.turned[j], k))
        }
      }
      if (ball && !closes) {
        ball.center.sub(body.position).applyQuaternion(back)
        ball.turn.premultiply(back)
        // It does not turn over at once in the hand that has it either.
        keep(arms[n], hands[n], side, ball, move, turn => {
          turn.premultiply(body.quaternion)
          if (starts)
            this.rolled
              .copy(turn)
              .invert()
              .premultiply(had ? this.lay : turn)
          turn.premultiply(none.identity().slerp(this.rolled, k)).premultiply(back)
        })
        ball.center.applyQuaternion(body.quaternion).add(body.position)
        ball.turn.premultiply(body.quaternion)
      } else move()
    }
    if (ball) this.lay.copy(ball.turn)
    for (const [j, arm] of arms.entries()) {
      this.was[j].copy(body.quaternion).multiply(arm.quaternion)
      this.palm[j].copy(hands[j].quaternion)
    }
  }
}
