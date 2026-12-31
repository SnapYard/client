import { MathUtils, Matrix4, Quaternion, Vector3, type Object3D } from 'three'
import { PALM, palmAt, palmTurn, type Side } from '../figure/hands.ts'
import { HEIGHT } from './scale.ts'

// Football is played with open hands. The ball lies on a palm, or between two, and a block is made with both palms.

/** How big a player holds the ball, and half its thickness and half its length then, as the player's own body measures them. */
export const BALL = 1.41,
  THICK = (0.129 * BALL) / HEIGHT,
  LONG = (0.216 * BALL) / HEIGHT
/** How far in the hand under a carried ball is turned: a little toward the ribs. */
const CRADLE = 0.5,
  PUSH = 1
const ACROSS = new Vector3(1, 0, 0),
  UP = new Vector3(0, 1, 0),
  bent = new Quaternion()
/** An empty hand hangs with its palm to the thigh and shows it when it is up. `push` lays it against somebody, from 0 to 1. */
export function openHand(hand: Object3D, side: number, lift: number, push = 0, holds = false) {
  const up = MathUtils.smoothstep(lift, 1.75, 2.6),
    turn = MathUtils.lerp(holds ? CRADLE : PALM.in, PALM.back, Math.max(up, push))
  palmTurn(side as Side, turn, hand.quaternion).multiply(bent.setFromAxisAngle(ACROSS, -PUSH * push))
}
/** The ball in a palm: its laces away from it, and its length along the hand, a little across. */
const LAID = [-1, 1].map(side =>
  new Quaternion()
    .setFromRotationMatrix(new Matrix4().makeBasis(new Vector3(-1, 0, 0), new Vector3(0, 0, -1), new Vector3(0, -1, 0)))
    .multiply(new Quaternion().setFromAxisAngle(UP, side * 0.45)),
)
const palm = new Vector3(),
  to = new Vector3(),
  x = new Vector3(),
  y = new Vector3(),
  z = new Vector3(),
  basis = new Matrix4(),
  q = new Quaternion(),
  armWas = new Quaternion(),
  handWas = new Quaternion(),
  point = new Vector3()
let scaleWas = 1
/** The middle of a palm in the space that the arms are in. */
export function palmOf(arm: Object3D, hand: Object3D, side: number, out: Vector3) {
  return palmAt(side as Side, 0, out)
    .multiply(hand.scale)
    .applyQuaternion(hand.quaternion)
    .add(hand.position)
    .multiply(arm.scale)
    .applyQuaternion(arm.quaternion)
    .add(arm.position)
}
/** From the middle of a ball that is turned like this to where its leather faces `way`, which is of length 1. */
export function leather(turn: Quaternion, way: Vector3, out: Vector3) {
  out.copy(way).applyQuaternion(q.copy(turn).invert())
  const long = Math.hypot(out.x * THICK, out.y * THICK, out.z * LONG)
  return out
    .set((out.x * THICK * THICK) / long, (out.y * THICK * THICK) / long, (out.z * LONG * LONG) / long)
    .applyQuaternion(turn)
}
/** Half the outline of the ball, from its thickest part to its point: how far along, and how thick it is there. */
const OUTLINE = [
  ...[0, 0.1294, 0.018, 0.1286, 0.036, 0.1257, 0.054, 0.1217, 0.072, 0.1166, 0.09, 0.1103, 0.108, 0.1029, 0.124, 0.097],
  ...[0.138, 0.0891, 0.15, 0.0814, 0.162, 0.071, 0.18, 0.056, 0.198, 0.0368, 0.207, 0.024, 0.216, 0],
].map(n => (n * BALL) / HEIGHT)
/** The outer corners of a quarter of its laces: across, up and along. */
const LACES = [
  ...[0.002, 0.1378, 0.002, 0.03, 0.135, 0, 0.002, 0.1364, 0.021, 0.03, 0.134, 0.019, 0.002, 0.134, 0.038],
  ...[0.03, 0.1311, 0.038, 0.002, 0.1297, 0.057, 0.03, 0.1267, 0.057, 0.002, 0.124, 0.076, 0.03, 0.1199, 0.08],
].map(n => (n * BALL) / HEIGHT)
/** How high the middle of a ball that is turned like this is when it touches the turf, laces and all. */
export function lies(turn: Quaternion) {
  const across = Math.abs(away.set(1, 0, 0).applyQuaternion(turn).y),
    up = away.set(0, 1, 0).applyQuaternion(turn).y,
    along = Math.abs(away.set(0, 0, 1).applyQuaternion(turn).y),
    thick = Math.hypot(across, up)
  let deep = 0
  for (let n = 0; n < OUTLINE.length; n += 2) deep = Math.max(deep, along * OUTLINE[n] + thick * OUTLINE[n + 1])
  for (let n = 0; n < LACES.length; n += 3)
    deep = Math.max(deep, across * LACES[n] - up * LACES[n + 1] + along * LACES[n + 2])
  return deep
}
/** A ball: its middle, and how it is turned. */
export interface Ball {
  readonly center: Vector3
  readonly turn: Quaternion
}
/** How far out a second hand swings on its way to the ball and back, so that it goes around it. */
export const AROUND = 0.6
/** The most that a palm is off the leather, in meters. */
const LOOSE = 0.008
const facing = new Quaternion(),
  away = new Vector3()
/** How a ball lies in a hand: how it is turned there, and how far it is from touching the middle of the palm, which is next to
 * nothing. Between two of these the ball rolls over the palm and never leaves it. */
class Lie {
  private readonly turn = new Quaternion()
  private readonly off = new Vector3()
  /** As it lies in a hand that only holds it. */
  rest(side: number) {
    this.turn.copy(LAID[side < 0 ? 0 : 1])
    this.off.set(0, 0, 0)
  }
  private touch(arm: Object3D, hand: Object3D, side: number, turn: Quaternion) {
    facing.copy(arm.quaternion).multiply(hand.quaternion)
    return palmOf(arm, hand, side, palm).sub(leather(turn, away.set(0, 0, 1).applyQuaternion(facing), to))
  }
  read(arm: Object3D, hand: Object3D, side: number, ball: Ball) {
    this.off
      .copy(ball.center)
      .sub(this.touch(arm, hand, side, ball.turn))
      .applyQuaternion(facing.invert())
    // A ball that is out of reach stays with the palm.
    this.off.clampLength(0, LOOSE)
    this.turn.copy(facing).multiply(ball.turn)
  }
  toward(b: Lie, k: number) {
    this.turn.slerp(b.turn, k)
    this.off.lerp(b.off, k)
  }
  write(arm: Object3D, hand: Object3D, side: number, ball: Ball, roll?: (turn: Quaternion) => void) {
    ball.turn.copy(arm.quaternion).multiply(hand.quaternion).multiply(this.turn)
    roll?.(ball.turn)
    ball.center.copy(this.touch(arm, hand, side, ball.turn)).add(away.copy(this.off).applyQuaternion(facing))
  }
}
const now = new Lie(),
  then = new Lie()
/** Puts the ball in the palm of a hand as the arm is. */
export function hold(arm: Object3D, hand: Object3D, side: number, ball: Ball) {
  now.rest(side)
  now.write(arm, hand, side, ball)
}
/** Moves an arm that has the ball in its hand, which goes along in the palm. There `roll` turns it. */
export function keep(
  arm: Object3D,
  hand: Object3D,
  side: number,
  ball: Ball,
  move: () => void,
  roll?: (turn: Quaternion) => void,
) {
  now.read(arm, hand, side, ball)
  move()
  now.write(arm, hand, side, ball, roll)
}
/** Takes a ball that is in this hand `k` of the way to `goal`, where the palm has the leather that faces `out`. The arm leads and
 * the ball goes along in the palm. Without a turn in the goal it comes to lie as in a hand that only holds it. */
export function bring(
  arm: Object3D,
  hand: Object3D,
  side: number,
  ball: Ball,
  goal: { center: Vector3; turn?: Quaternion },
  out: Vector3,
  k: number,
) {
  const { center, turn } = goal
  now.read(arm, hand, side, ball)
  if (turn) leather(turn, out, point)
  else point.copy(out).multiplyScalar(THICK)
  const laid = aim(arm, hand, side, point.add(center), out)
  if (turn) then.read(arm, hand, side, { center, turn })
  else then.rest(side)
  if (laid) back(arm, hand, 1 - k)
  now.toward(then, k)
  now.write(arm, hand, side, ball)
}
/** Lays a palm flat on a point of something whose surface faces `out` there. `k` is how much of the way the arm goes, which
 * stretches by a sixth at most of the length that `rig` gave it, however often it is laid on something in a frame. */
export function layPalm(arm: Object3D, hand: Object3D, side: number, point: Vector3, out: Vector3, k: number) {
  if (aim(arm, hand, side, point, out)) back(arm, hand, 1 - k)
}
/** Lets go of what `aim` did last, `k` of the way. */
function back(arm: Object3D, hand: Object3D, k: number) {
  arm.quaternion.slerp(armWas, k)
  hand.quaternion.slerp(handWas, k)
  arm.scale.y = MathUtils.lerp(arm.scale.y, scaleWas, k)
  hand.scale.y = 1 / arm.scale.y
}
function aim(arm: Object3D, hand: Object3D, side: number, point: Vector3, out: Vector3) {
  const long = (arm.userData.long as number | undefined) ?? arm.scale.y
  let stretch = arm.scale.y / long
  scaleWas = arm.scale.y
  armWas.copy(arm.quaternion)
  handWas.copy(hand.quaternion)
  // The palm moves when the hand turns, so aim again.
  for (let n = 0; n < 4; n++) {
    to.copy(point).sub(arm.position)
    palmOf(arm, hand, side, palm).sub(arm.position)
    const reach = palm.length()
    if (to.lengthSq() < 0.0025 || reach < 0.05) return false
    stretch = MathUtils.clamp((stretch * to.length()) / reach, 0.84, 1.16)
    arm.quaternion.premultiply(q.setFromUnitVectors(palm.normalize(), to.normalize()))
    arm.scale.y = long * stretch
    hand.scale.y = 1 / arm.scale.y
    // The fingers go on in the direction of the arm as far as the surface lets them.
    z.copy(out).normalize()
    y.copy(to).addScaledVector(z, -to.dot(z))
    if (y.lengthSq() < 0.01) y.copy(UP).addScaledVector(z, -z.y)
    y.normalize().negate()
    basis.makeBasis(x.crossVectors(y, z), y, z)
    hand.quaternion.setFromRotationMatrix(basis).premultiply(q.copy(arm.quaternion).invert())
  }
  return true
}
