import { Vector3 } from 'three'
import type { Character } from '../../core/character.ts'
import { GRAVITY } from '../../core/units.ts'

/** How briskly the view comes down after somebody, each second. */
const CATCHES = 20,
  /** Farther behind than this it hurries, by such a share of the rest each second, and it is never farther behind than `MOST`. In meters. */
  NEAR = 0.25,
  HURRY = 15,
  MOST = 0.45,
  /**
   * Whoever gets farther than this in one picture, in any direction, was put there, and the view begins afresh. A long fall, a grapple or
   * a throw may be as fast where there are few pictures a second. That is intended: the view is then right over them, as without steps.
   * No run gets there, however long a picture takes: the world goes on by at most 7/120 s in one, which is 43 cm at a full run, and
   * the most that feet moved in one on rocks and hillsides, jumps included, was 79 cm.
   */
  FAR = 1,
  /** Too little to see: feet that stand still go up and down by less. */
  LITTLE = 0.005,
  /** How fast somebody gets faster who falls, in meters a second each second. */
  FALLS = 2.2 * GRAVITY,
  /** Whoever is off the ground for no longer than this has only come down a step, in seconds. */
  SOON = 0.1

/**
 * Feet go down a step at once, and hills are steps too. The view comes down after them softly, and never goes past. It only
 * takes steps: it falls as fast as somebody who falls, and on the way up it is never behind.
 */
export class Sinking {
  /** Meters that the view still is above where it belongs, and how fast that changes. */
  high = 0
  private speed = 0
  private readonly last = new Vector3(NaN, NaN, NaN)
  /** How fast they were falling. They already count as standing for the last bit of it, so it goes on until they stop. */
  private falls = 0
  /**
   * For how long they have been off the ground. Without end for whoever was put somewhere, until their feet have stood still there.
   * So the first step down straight from a seat, the water or another view is not softened. On foot that is over in a picture or two.
   */
  private aloft = Infinity

  /** For this picture: where the feet are, and who they belong to. */
  step(feet: Vector3, { grounded, on, vel }: Pick<Character, 'grounded' | 'on' | 'vel'>, dt: number) {
    // Written so that it holds for no place at all, too.
    if (!(feet.distanceTo(this.last) < FAR)) {
      this.rest()
      this.last.copy(feet)
      return
    }
    const down = this.last.y - feet.y,
      step = down > 0 && this.aloft > SOON ? Math.max(0, down - (this.falls + FALLS * dt) * dt) : down
    this.last.copy(feet)
    if (!grounded) {
      this.falls = Math.max(0, -vel.y)
      this.aloft += dt
    } else if (down < LITTLE || this.aloft <= SOON) this.aloft = 0
    // What carries them moves by itself, and that is no step. Up one the view stays where it is, for as long as it was still on its way down.
    if (this.aloft < Infinity && !on && (grounded || (vel.y <= 0 && this.aloft <= SOON)) && (step > 0 || this.high > 0))
      this.high = Math.max(0, this.high + step)
    if (!this.high) {
      this.speed = 0
      return
    }
    const left = Math.exp(-CATCHES * dt),
      a = this.speed + CATCHES * this.high
    this.high = (this.high + a * dt) * left
    this.speed = (this.speed - CATCHES * a * dt) * left
    if (this.high > NEAR) this.high = Math.min(MOST, NEAR + (this.high - NEAR) * Math.exp(-HURRY * dt))
    if (this.high < LITTLE) this.high = this.speed = 0
  }
  /** Something else has the view, or carries them. After that they may still be coming down to the ground. */
  rest() {
    this.high = this.speed = this.falls = 0
    this.aloft = Infinity
    this.last.setScalar(NaN)
  }
}
