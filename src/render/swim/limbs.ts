// Puts the arms and legs of a swimmer where they belong, `k` of the way there from how they are.
import { Matrix4, Quaternion, Vector3, type Group } from 'three'
import { BODY } from '../body.ts'
import { palmTurn } from '../figure/hands.ts'
import { bendArm, type Bones } from '../figure/limb.ts'
import { clamp } from '../figure/math.ts'

export const SIDES = ['L', 'R'] as const
const UPPER = BODY.elbow,
  /** From the elbow to the middle of the palm, with the wrist straight. */
  FORE = BODY.wrist - BODY.elbow + BODY.palm[0],
  /** Undoes the lean that the arms are modeled with. */
  HANG = [1, -1].map(s => new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), s * BODY.splay)),
  STAND = HANG.map(q => q.clone().invert()),
  X = new Vector3(1, 0, 0),
  NONE = new Quaternion()
const _way = new Vector3(),
  _x = new Vector3(),
  _y = new Vector3(),
  _z = new Vector3(),
  _turn = new Matrix4(),
  _back = new Quaternion(),
  _q = new Quaternion(),
  _to = new Quaternion()

/**
 * Brings the palm of a hand to a place and points the elbow along `pole`, both in the space that the body itself is in.
 * What is out of reach is reached for.
 */
export function reachFor(b: Bones, body: Group, i: number, palm: Vector3, pole: Vector3, turn: number, k: number) {
  const arm = b[`arm${SIDES[i]}`],
    hand = b[`hand${SIDES[i]}`]
  _back.copy(body.quaternion).invert()
  _way.copy(palm).sub(body.position).applyQuaternion(_back).sub(arm.position)
  _z.copy(pole).applyQuaternion(_back)
  const far = clamp(_way.length(), FORE - UPPER + 0.03, (UPPER + FORE) * 0.995)
  _way.normalize()
  // The hinge of the elbow lies across the plane of the shoulder, the elbow and the hand.
  _x.crossVectors(_z, _way).normalize()
  const inner = Math.acos(clamp((UPPER * UPPER + far * far - FORE * FORE) / (2 * UPPER * far), -1, 1)),
    bend = Math.PI - Math.acos(clamp((UPPER * UPPER + FORE * FORE - far * far) / (2 * UPPER * FORE), -1, 1))
  _y.copy(_way).applyAxisAngle(_x, -inner).negate()
  _z.crossVectors(_x, _y)
  _to.setFromRotationMatrix(_turn.makeBasis(_x, _y, _z)).multiply(HANG[i])
  arm.quaternion.slerp(_to, k)
  arm.scale.y += (1 - arm.scale.y) * k
  bendArm(b, SIDES[i], _q.setFromAxisAngle(X, bend).premultiply(STAND[i]).multiply(HANG[i]), k)
  hand.quaternion.slerp(palmTurn(i ? 1 : -1, turn, _to).premultiply(b[`fore${SIDES[i]}`].quaternion), k)
}

/** Turns a leg at the hip, the knee and the ankle, in radians: forward, bent and with the toes pointed, and out to the side. */
export function kick(b: Bones, i: number, hip: number, knee: number, toes: number, out: number, k: number) {
  const side = SIDES[i],
    s = i ? 1 : -1
  b[`leg${side}`].quaternion.slerp(
    _to.setFromAxisAngle(_z.set(0, 0, 1), s * out).multiply(_q.setFromAxisAngle(X, hip)),
    k,
  )
  b[`shin${side}`].quaternion.slerp(_to.setFromAxisAngle(X, -knee), k)
  b[`knee${side}`].quaternion.slerp(_q.slerpQuaternions(NONE, _to, 0.5), k)
  b[`boot${side}`].quaternion.slerp(_to.setFromAxisAngle(X, -toes), k)
  b[`shaft${side}`].quaternion.slerp(_q.slerpQuaternions(NONE, _to, 0.2), k)
}
