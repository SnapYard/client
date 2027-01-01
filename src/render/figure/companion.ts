import { Quaternion, Vector3, type Group } from 'three'
import { BODY } from '../body.ts'
import { seatJoints } from '../emotes.ts'

export type Gesture = { at: { x: number; y: number; z: number }; t: number }
const axis = new Vector3(Math.sin(BODY.splay), -Math.cos(BODY.splay), 0)
const point = new Vector3(),
  turn = new Quaternion()
const { sin, cos, atan2 } = Math
function ease(x: number) {
  const v = Math.min(Math.max(x, 0), 1)
  return v * v * (3 - 2 * v)
}

/** The same rigid toy bones as an emote, with the hand aimed at the
 * moving eye socket. Tall and short companions need different bows. */
export function reach(b: Record<string, Group>, body: Group, root: Group, g: Gesture) {
  const t = g.t
  const arm = b.armR
  if (t < 0) {
    const arc = ease(-t / 0.118) * ease((0.63 + t) / 0.49)
    b.torso.rotation.set(-arc * 0.21, arc * 0.34, arc * 0.07, 'YXZ')
    b.head.rotation.set(0.085 * arc, -0.12 * arc, 0)
    seatJoints(b)
    arm.rotation.set(arm.rotation.x + (1.96 - arm.rotation.x) * arc, 0.16 * arc, -0.31 * arc)
    b.armL.rotation.x -= 0.33 * arc
    return
  }
  point.copy(g.at).sub(root.position)
  const distance = Math.hypot(point.x, point.z)
  const close = ease((1.46 - distance) / 0.55) * ease((1.88 - point.y) / 0.33)
  const k = ease(t / 0.34) * ease((2.03 - t) / 0.42) * close
  const yaw = atan2(-point.x, -point.z) - root.rotation.y
  const delta = atan2(sin(yaw + 0.31), cos(yaw + 0.31))
  const aim = delta * ease(t / 0.24) * ease((2.03 - t) / 0.34) * close
  body.rotation.y = aim
  const pulse = sin(t * 11.7)
  const bend = Math.min(1.13, Math.max(0.04, 0.56 + (1.04 - point.y) * 1.11 + 0.54 * (distance - 0.78)))
  b.torso.rotation.set(-k * (bend + 0.024 * pulse), -0.17 * k, -0.035 * k, 'YXZ')
  seatJoints(b)
  b.head.rotation.set(
    b.head.rotation.x * (1 - k) - k * (0.39 + (1.07 - point.y) * 0.68),
    -0.27 * k + 0.12 * k * sin(t * 5.7),
    -0.12 * k,
  )
  b.armL.rotation.x -= k * 0.23
  b.armL.rotation.z -= k * 0.29
  point.applyQuaternion(turn.copy(root.quaternion).invert()).applyQuaternion(turn.copy(body.quaternion).invert())
  if (point.y > 1.18 && point.z < -0.08) {
    // On the largest builds cradle the snout between both hands.
    const left = point.clone().sub(b.armL.position)
    left.x -= 0.17
    left.y -= 0.036 - 0.029 * pulse
    b.armL.quaternion.slerp(turn.setFromUnitVectors(new Vector3(-axis.x, axis.y, 0), left.normalize()), k)
    point.x += 0.14
  }
  point.sub(arm.position)
  point.y += 0.067 + 0.042 * pulse
  point.z += 0.081 * Math.cos(t * 11.7)
  if (point.lengthSq() > 0.001) arm.quaternion.slerp(turn.setFromUnitVectors(axis, point.normalize()), k)
  b.handR.rotateY(-k * (0.85 + 0.27 * pulse))
}
