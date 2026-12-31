import { MathUtils, Quaternion, Vector3, type Object3D } from 'three'
import { layPalm, leather, lies, palmOf, type Ball } from './hands.ts'
import type { Bones } from './rig.ts'

// Whoever is on the ground with the ball has it and both hands on the turf, and none of them in it.

/** The outermost corners of the open right hand: the ends of its fingers, the thumb, and a cuff that is a little wider than the one it
 * has. */
const CORNERS = [
  ...[
    0.017, -0.257, -0.028, 0.057, -0.256, -0.029, 0.069, -0.253, -0.036, 0.068, -0.252, -0.022, 0.02, -0.251, -0.014,
    0.064, -0.244, -0.048,
  ],
  ...[
    0.018, -0.243, -0.047, -0.022, -0.241, -0.022, -0.017, -0.238, -0.006, -0.027, -0.235, -0.011, 0.103, -0.233,
    -0.024, -0.025, -0.228, -0.036,
  ],
  ...[
    0.099, -0.228, -0.011, 0.065, -0.228, 0.003, 0.015, -0.225, 0.011, -0.03, -0.209, 0.017, 0.1, -0.193, 0.016, -0.019,
    -0.169, 0.041,
  ],
  ...[
    -0.043, -0.166, 0.029, 0.16, -0.16, -0.049, 0.143, -0.159, -0.075, 0.161, -0.156, -0.062, 0.062, -0.155, 0.045,
    0.161, -0.148, -0.041,
  ],
  ...[
    0.153, -0.145, -0.075, 0.162, -0.142, -0.063, -0.058, 0.009, 0.094, -0.104, 0.011, 0.041, -0.102, 0.012, -0.068,
    -0.097, 0.015, -0.056,
  ],
  ...[
    -0.103, 0.017, -0.059, -0.067, 0.018, 0.092, -0.1, 0.018, 0.047, -0.061, 0.019, -0.115, -0.067, 0.024, -0.11,
    -0.059, 0.025, 0.093,
  ],
  ...[
    -0.088, 0.027, 0.036, -0.088, 0.027, -0.056, 0.052, 0.028, 0.094, -0.057, 0.033, 0.077, -0.057, 0.033, -0.097,
    0.057, 0.04, 0.092,
  ],
  ...[
    0.057, 0.04, -0.112, 0.047, 0.044, -0.112, 0.047, 0.044, 0.092, 0.094, 0.046, 0.041, 0.094, 0.046, -0.061, 0.042,
    0.05, -0.097,
  ],
  ...[0.042, 0.05, 0.077, 0.088, 0.051, 0.047, 0.088, 0.051, -0.067, 0.074, 0.056, 0.036, 0.074, 0.056, -0.056],
]
/** This much is left under them, for what is between the corners, in the measure of the player's own body like the lengths below. */
const SPARE = 0.003
/** A palm this near to the leather is on it, and one this far from it is not. */
const ON = 0.012,
  OFF = 0.06
/** A hand that has to move this far is laid on the leather for good. */
const LAID = 0.015
/** An arm gets no shorter than this to keep its hand out of the turf, and its shoulder comes up no further than that. */
const GIVES = 0.84,
  SHRUG = 0.07
const up = new Vector3(),
  axis = new Vector3(),
  v = new Vector3(),
  spot = new Vector3(),
  middle = new Vector3(),
  back = new Quaternion(),
  turned = new Quaternion(),
  q = new Quaternion(),
  outs = [new Vector3(), new Vector3()],
  grips = [0, 0],
  was = { arm: new Quaternion(), hand: new Quaternion(), long: new Vector3(), wide: new Vector3() }

/** How high the lowest corner of a hand is above the turf. */
function clears(arm: Object3D, hand: Object3D, side: number, body: Object3D) {
  let low = Infinity
  for (let n = 0; n < CORNERS.length; n += 3) {
    v.set(CORNERS[n] * side, CORNERS[n + 1], CORNERS[n + 2])
      .multiply(hand.scale)
      .applyQuaternion(hand.quaternion)
      .add(hand.position)
      .multiply(arm.scale)
      .applyQuaternion(arm.quaternion)
      .add(arm.position)
    low = Math.min(low, v.dot(up))
  }
  return low + body.position.y - SPARE
}
/** Finds the least turn between 0 and `most` with which `height` is not below 0, or else the one with which it is highest. */
function least(most: number, height: (n: number) => number) {
  const STEPS = 8
  let from = 0,
    to = most,
    best = 0,
    high = -Infinity
  for (let n = 0; n <= STEPS; n++) {
    to = (most * n) / STEPS
    const h = height(to)
    if (h >= 0) break
    if (h > high) [best, high] = [to, h]
    from = to
    if (n === STEPS) return height(best)
  }
  if (!to) return 0
  for (let n = 0; n < 7; n++) {
    const half = (from + to) / 2
    if (height(half) >= 0) to = half
    else from = half
  }
  return height(to)
}
function keep(arm: Object3D, hand: Object3D) {
  was.arm.copy(arm.quaternion)
  was.hand.copy(hand.quaternion)
  was.long.copy(arm.scale)
  was.wide.copy(hand.scale)
}
function restore(arm: Object3D, hand: Object3D) {
  arm.quaternion.copy(was.arm)
  hand.quaternion.copy(was.hand)
  arm.scale.copy(was.long)
  hand.scale.copy(was.wide)
}
/** An arm that hangs straight down could go up to any side. So at first it gets shorter and its shoulder comes up, which is enough most
 * of the time. `k` is how much of that it does. */
function give(arm: Object3D, hand: Object3D, height: () => number, k = 1) {
  const long = arm.scale.y,
    rest = (arm.userData.long as number | undefined) ?? long
  let most = 0
  const shorten = (less: number) => {
    arm.scale.y = long - less
    hand.scale.y = 1 / arm.scale.y
  }
  least(Math.max(0, long - rest * GIVES), less => {
    shorten((most = less))
    return height()
  })
  const high = MathUtils.clamp(-height(), 0, SHRUG)
  shorten(most * k)
  arm.position.addScaledVector(up, high * k)
}
/** An arm that has the ball in its one hand goes up from the shoulder with it, `k` of the way that it takes. */
function raise(arm: Object3D, hand: Object3D, side: number, body: Object3D, ball: Ball, k: number) {
  let most = 0
  const at = palmOf(arm, hand, side, new Vector3()),
    was = middle.clone(),
    /** How high the lower one of the hand and the ball in it is. */
    height = () => {
      middle
        .copy(was)
        .add(palmOf(arm, hand, side, v))
        .sub(at)
      ball.center.copy(middle).applyQuaternion(body.quaternion).add(body.position)
      return Math.min(ball.center.y - lies(ball.turn), clears(arm, hand, side, body))
    }
  give(arm, hand, height, k)
  height()
  const turn = (angle: number) => {
    restore(arm, hand)
    q.setFromAxisAngle(axis, angle)
    arm.quaternion.premultiply(q)
    ball.turn.copy(body.quaternion).multiply(q).multiply(turned)
    ball.center.copy(middle).sub(arm.position).applyQuaternion(q).add(arm.position)
    ball.center.applyQuaternion(body.quaternion).add(body.position)
  }
  keep(arm, hand)
  palmOf(arm, hand, side, v).sub(arm.position)
  axis.crossVectors(v, up).normalize()
  least(v.angleTo(up), angle => {
    turn((most = angle))
    return Math.min(ball.center.y - lies(ball.turn), clears(arm, hand, side, body))
  })
  turn(most * k)
}
/** Lifts a ball that is in the turf, or whose hands are, and the hands with it. A ball under the chest carries the body, and any other
 * one is lifted by the arms as far as they go. */
function lift(b: Bones, body: Object3D, ball: Ball, side: number, tucked: number, climbs: boolean) {
  const arms = [b.armL, b.armR],
    hands = [b.handL, b.handR],
    carried = climbs ? tucked : 1,
    deep = () => {
      let most = lies(ball.turn) - ball.center.y
      for (const [n, arm] of arms.entries()) {
        const j = n ? 1 : -1
        most = Math.max(most, -clears(arm, hands[n], j, body) * grips[n] * (j === side ? 1 : 1 - carried))
      }
      return Math.max(0, most)
    },
    under = deep(),
    risen = under * (1 - carried)
  ball.center.y += under
  body.position.y += under * carried
  if (risen) {
    middle.addScaledVector(up, risen)
    for (const [n, arm] of arms.entries()) {
      const lays = grips[n] * MathUtils.smoothstep(risen, 0, LAID)
      if (lays) layPalm(arm, hands[n], n ? 1 : -1, leather(turned, outs[n], spot).add(middle), outs[n], lays)
    }
  }
  const lack = deep()
  ball.center.y += lack
  body.position.y += lack
}
/** After everything else has been done to the arms. `side` is the hand that has the ball and `tucked` how far it is under the chest,
 * from 0 to 1. Such a ball carries the body, and any other is lifted by the arms. Everything here grows with how deep something is in
 * the turf, so that nothing jumps when it gets there. Without `climbs` the hands stay where they are on the ball. */
export function land(b: Bones, body: Object3D, ball: Ball, side: number, tucked: number, climbs = true) {
  back.copy(body.quaternion).invert()
  up.set(0, 1, 0).applyQuaternion(back)
  const arms = [b.armL, b.armR],
    hands = [b.handL, b.handR],
    n = side < 0 ? 0 : 1,
    /** How high whatever is lowest is. */
    clear = () =>
      Math.min(ball.center.y - lies(ball.turn), ...arms.map((arm, n) => clears(arm, hands[n], n ? 1 : -1, body)))
  if (clear() >= 0) return
  const read = () => {
    turned.copy(back).multiply(ball.turn)
    middle.copy(ball.center).sub(body.position).applyQuaternion(back)
  }
  read()
  for (const [n, arm] of arms.entries()) {
    q.copy(arm.quaternion).multiply(hands[n].quaternion)
    const out = outs[n].set(0, 0, 1).applyQuaternion(q)
    leather(turned, out, spot).add(middle)
    grips[n] = 1 - MathUtils.smoothstep(palmOf(arm, hands[n], n ? 1 : -1, v).distanceTo(spot), ON, OFF)
  }
  const alone = (1 - MathUtils.smoothstep(tucked, 0.2, 0.8)) * (1 - MathUtils.smoothstep(grips[1 - n], 0.2, 0.8))
  if (climbs && alone) {
    raise(arms[n], hands[n], side, body, ball, alone)
    read()
    outs[n].set(0, 0, 1).applyQuaternion(q.copy(arms[n].quaternion).multiply(hands[n].quaternion))
  }
  lift(b, body, ball, side, tucked, climbs)
  // Any other hand comes up as well.
  for (const [n, arm] of arms.entries()) {
    const hand = hands[n],
      j = n ? 1 : -1
    if (clears(arm, hand, j, body) >= 0) continue
    give(arm, hand, () => clears(arm, hand, j, body))
    keep(arm, hand)
    palmOf(arm, hand, j, v).sub(arm.position)
    axis.crossVectors(v, up).normalize()
    least(v.angleTo(up), angle => {
      restore(arm, hand)
      arm.quaternion.premultiply(q.setFromAxisAngle(axis, angle))
      return clears(arm, hand, j, body)
    })
  }
}
