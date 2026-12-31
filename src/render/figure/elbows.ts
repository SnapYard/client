// Elbows for a cast that poses its arms straight: the hands stay on the line where the pose has them, turned as they are, so that what
// they hold keeps its direction, and are drawn in a little toward the shoulders.
import { Quaternion, Vector3 } from 'three'
import { BODY } from '../body.ts'
import { straighten, type Bones } from './limb.ts'

const UPPER = BODY.elbow,
  FORE = BODY.wrist - BODY.elbow,
  /** From the wrist to the grip. */
  GRIP = BODY.reach - BODY.wrist,
  /** What a forearm turns about: across the arm as it is modeled. */
  ACROSS = [-1, 1].map(s => new Vector3(Math.cos(BODY.splay), s * Math.sin(BODY.splay), 0)),
  DOWN = [-1, 1].map(s => new Vector3(s * Math.sin(BODY.splay), -Math.cos(BODY.splay), 0)),
  SIDES = ['L', 'R'] as const
const _turn = new Quaternion()

/** How far a joint between two lengths turns away from straight, for their ends to be so far apart. */
const between = (a: number, b: number, far: number) =>
  Math.PI - Math.acos(Math.max(-1, Math.min(1, (a * a + b * b - far * far) / (2 * a * b))))

/** Bends both elbows, once the arms are posed. `slack` is how much nearer each hand comes, as a share of the arm. An arm that the pose has
 * made shorter bends instead, and its hand stays exactly where it is. */
export function elbows(b: Bones, slack: [left: number, right: number]) {
  straighten(b)
  for (const [i, side] of SIDES.entries()) {
    const arm = b[`arm${side}`],
      hand = b[`hand${side}`],
      grip = BODY.reach * arm.scale.y * (1 - slack[i]),
      far = Math.max(FORE - UPPER + 0.09, grip - GRIP)
    if (far > BODY.wrist - 0.0005) continue
    arm.scale.y = 1
    const bend = between(UPPER, FORE, far),
      // The upper arm goes back by as much as leaves the wrist on its line.
      back = Math.asin(Math.min(1, (FORE * Math.sin(bend)) / far))
    arm.quaternion.multiply(_turn.setFromAxisAngle(ACROSS[i], -back))
    b[`fore${side}`].quaternion.setFromAxisAngle(ACROSS[i], bend)
    hand.position.copy(DOWN[i]).multiplyScalar(FORE).applyAxisAngle(ACROSS[i], bend).add(b[`fore${side}`].position)
    hand.quaternion.premultiply(_turn.setFromAxisAngle(ACROSS[i], back))
  }
}
