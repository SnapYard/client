// Bends legs and arms, in the space of the figure's body.
import { Matrix4, Quaternion, Vector3, type Group } from 'three'
import { BODY, JOINTS } from '../body.ts'
import { clamp } from './math.ts'

export type Bones = Record<string, Group>
export const THIGH = BODY.hip[1] - BODY.knee,
  SHIN = BODY.knee - BODY.ankle,
  /** A leg is never drawn out quite straight on the move. */
  LONG = (THIGH + SHIN) * 0.992

const _x = new Vector3(),
  _y = new Vector3(),
  _z = new Vector3(),
  _way = new Vector3(),
  _pole = new Vector3(),
  _knee = new Vector3(),
  _turn = new Matrix4(),
  _thigh = new Quaternion(),
  _shin = new Quaternion(),
  _back = new Quaternion(),
  _mild = new Quaternion(),
  NONE = new Quaternion()

/** How something turns that hangs from `top` to `end`, with its right side toward `right`. */
function hangs(top: Vector3, end: Vector3, right: Vector3, out: Quaternion) {
  _y.subVectors(top, end).normalize()
  _x.copy(right).addScaledVector(_y, -right.dot(_y)).normalize()
  _z.crossVectors(_x, _y)
  return out.setFromRotationMatrix(_turn.makeBasis(_x, _y, _z))
}

/** Where the knee is of a leg between a hip and an ankle, which points `ahead`. */
export function kneeOf(hip: Vector3, ankle: Vector3, ahead: Vector3, out = _knee) {
  _way.subVectors(ankle, hip)
  const far = clamp(_way.length(), 0.08, THIGH + SHIN - 1e-5)
  _way.normalize()
  const along = (far * far + THIGH * THIGH - SHIN * SHIN) / (2 * far)
  _pole.copy(ahead).addScaledVector(_way, -ahead.dot(_way)).normalize()
  return out
    .copy(hip)
    .addScaledVector(_way, along)
    .addScaledVector(_pole, Math.sqrt(Math.max(0, THIGH * THIGH - along * along)))
}

/**
 * Puts a leg between its hip and its boot, `k` of the way there from how it is. The knee points `ahead`, and gives whatever the length
 * between them leaves over. It cannot bend the other way.
 */
export function bendLeg(
  b: Bones,
  side: 'L' | 'R',
  hip: Vector3,
  ankle: Vector3,
  sole: Quaternion,
  ahead: Vector3,
  right: Vector3,
  k: number,
) {
  const leg = b[`leg${side}`]
  kneeOf(hip, ankle, ahead)
  const far = clamp(hip.distanceTo(ankle), 0.08, THIGH + SHIN - 1e-5)
  hangs(hip, _knee, right, _thigh)
  // A boot that is out of reach comes along with the leg.
  _way.multiplyScalar(far).add(hip)
  hangs(_knee, _way, right, _shin)
  leg.position.lerp(hip, k)
  leg.quaternion.slerp(_thigh, k)
  leg.scale.y += (1 - leg.scale.y) * k
  _back.copy(_shin).invert().multiply(sole)
  b[`boot${side}`].quaternion.slerp(_back, k)
  // The leather gives at the ankle.
  b[`shaft${side}`].quaternion.slerp(_mild.slerpQuaternions(NONE, _back, 0.2), k)
  _back.copy(_thigh).invert().multiply(_shin)
  b[`shin${side}`].quaternion.slerp(_back, k)
  b[`knee${side}`].quaternion.slerp(_mild.slerpQuaternions(NONE, _back, 0.5), k)
}

/** From the elbow to the wrist, as the arm is modeled. */
const FORE = (['L', 'R'] as const).map(side => {
  const s = side === 'L' ? -1 : 1
  return new Vector3(s * Math.sin(BODY.splay), -Math.cos(BODY.splay), 0).multiplyScalar(BODY.wrist - BODY.elbow)
})
/** Bends an elbow, by a turn in the space of the upper arm, `k` of the way there from how it is, and brings the hand along. */
export function bendArm(b: Bones, side: 'L' | 'R', turn: Quaternion, k = 1) {
  const fore = b[`fore${side}`],
    hand = b[`hand${side}`]
  _back.copy(fore.quaternion).invert()
  fore.quaternion.slerp(turn, k)
  _back.premultiply(fore.quaternion)
  hand.position.sub(fore.position).applyQuaternion(_back).add(fore.position)
  hand.quaternion.premultiply(_back)
}
/** Straightens every limb again. */
export function straighten(b: Bones) {
  for (const name in JOINTS) b[name].quaternion.identity()
  for (const [i, side] of (['L', 'R'] as const).entries())
    b[`hand${side}`].position.copy(FORE[i]).add(b[`fore${side}`].position)
}
