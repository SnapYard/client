// The figure's hands. Each has two shapes on the same joint, `handL~open` and `handL~closed` in the model of the figure
// (blender/figure_hands.py), and shows one of them. The rule: a hand is closed around whatever it holds, and open otherwise. It is
// decided here and nowhere else:
//   - A thing in the hand needs nothing said. While something of the slot `held` or the riding `gear` shows on a hand, or on that arm
//     like a shield, `fills` has that hand closed.
//   - A pose that holds on to something else, like a wheel, a bar or a bowstring, says so with `grasp`, on every frame it does.
import { Quaternion, Vector3, type Object3D } from 'three'
import { BODY } from '../body.ts'

export type Side = -1 | 1
export type Shape = 'open' | 'closed'
type Bones = Record<string, Object3D>

/** The hand that a piece of clothing fills, by its bone, if it is a thing to hold. */
export const fills = (p: { slot: string; bone: string }) =>
  p.slot === 'held' || p.slot === 'gear' ? (p.bone.endsWith('L') ? 'handL' : 'handR') : null

const grasping = new WeakSet<Object3D>()
/** For poses: this hand holds on to something, once they have settled into the pose by more than a little (`k`, from 0 to 1). */
export function grasp(hand: Object3D, k = 1) {
  if (k > 0.3) grasping.add(hand)
}
/** Before each frame's pose: nothing is held on to until a pose says so. */
export function release(b: Bones) {
  grasping.delete(b.handL)
  grasping.delete(b.handR)
}
export const grasps = (hand: Object3D) => grasping.has(hand)
/** Which hands are closed, with these things showing. */
export function closedHands(b: Bones, showing: Iterable<{ slot: string; bone: string }>) {
  const closed = new Set<string | null>(['handL', 'handR'].filter(h => grasping.has(b[h])))
  for (const p of showing) closed.add(fills(p))
  return closed
}
/** Whether a piece is drawn, as far as it is a shape of a hand. */
export const handShows = (p: { bone: string; hand?: Shape }, closed: Set<string | null>) =>
  !p.hand || (p.hand === 'closed') === closed.has(p.bone)

/** Along the forearm, which a hand turns about. */
const FOREARM = [-1, 1].map(s => new Vector3(-s * Math.sin(BODY.splay), Math.cos(BODY.splay), 0))
/** How far a hand is turned in: at 0 the palm faces ahead while the arm hangs, and up while the arm is held out. */
export const PALM = {
  /** Toward the thigh, as an empty hand hangs. */
  in: 1.35,
  /** What is held stands across the arm. */
  carry: Math.PI / 2,
  /** Behind while the arm hangs, down while it is held out, and ahead while it is up. */
  back: 2.95,
  /** On a bar overhead: palms ahead, the fingers over it from above and the thumb around it from below. */
  over: Math.PI,
}
/** The turn of a hand about its forearm. */
export const palmTurn = (side: Side, turn: number, out = new Quaternion()) =>
  out.setFromAxisAngle(FOREARM[side < 0 ? 0 : 1], side * turn)
/** The middle of the open palm, `off` meters clear of it, in the frame of that hand's bone. A ball lies there, `off` its radius. */
export const palmAt = (side: Side, off = 0, out = new Vector3()) =>
  out.set(side * Math.sin(BODY.splay) * BODY.palm[0], -Math.cos(BODY.splay) * BODY.palm[0], -BODY.palm[1] - off)
