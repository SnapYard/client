import { Quaternion, Vector3, type Object3D } from 'three'
import { clamp, pos, type Field } from '../../core/football/field.ts'
import { build } from '../../core/football/builds.ts'
import { HAND } from './rig.ts'
import type { Stance } from './technique.ts'
import { HEIGHT, YARD } from './scale.ts'

const ease = (v: number) => {
  const t = clamp(v, 0, 1)
  return t * t * (3 - 2 * t)
}

/** Sink into a planted cut, or square up to strike. Side is local to the
 * shoulders, so the same motion works on a sideline or a return. */
export function brace(a: Stance, s: Field, remaining: number) {
  const i = s.carrier,
    p = s.players[i],
    side = -s.tuck
  const cut = p.move === 'juke',
    hit = p.move === 'through'
  if (!cut && !hit && p.move !== 'power') return 0
  const level = hit
    ? ease(remaining / 0.26)
    : cut
      ? ease((0.34 - remaining) / 0.082) * ease(remaining / 0.061)
      : ease((0.465 - remaining) / 0.087) * ease(remaining / 0.116)
  const truck = !s.picked && (pos(i) === 5 || pos(i) === 3)
  a.lean += ((cut ? 0.34 : truck ? 0.48 : 0.3) - a.lean) * level
  a.hip += ((cut ? 0.158 : 0.091) - a.hip) * level
  a.twist += (side * (cut ? 0.23 : 0.32) - a.twist) * level
  a.tilt += ((cut ? 0.32 : -0.052) * side - a.tilt) * level
  a.scan += ((cut ? 0.23 : -0.42) * side - a.scan) * level
  a.nod = (cut ? 0.15 : -0.08) * level
  if (cut) {
    a.wide += 0.2 * level
    a.legL += 0.28 * level * side
    a.legR -= 0.28 * level * side
  }
  // Pull the ball tight to the far ribs while the other palm pushes off.
  if (side > 0) {
    a.left += (1.42 - a.left) * level
    a.crossL = -0.21
    a.right += (1.33 - a.right) * level
    a.spreadR += 0.61 * level
    a.palmR = level
  } else {
    a.right += (1.42 - a.right) * level
    a.crossR = 0.21
    a.left += (1.33 - a.left) * level
    a.spreadL -= 0.61 * level
    a.palmL = level
  }
  return level
}
const aim = new Vector3(),
  glove = new Vector3(),
  rotate = new Quaternion(),
  up = new Vector3(0, 1, 0)
/** Solve from the actual shoulder after planting, leaning and turning.
 * Follow through past contact, without chasing a falling defender behind us. */
export function toPad(s: Field, body: Object3D, arm: Object3D, yaw: number, amount: number) {
  if (s.fend < 0 || amount <= 0) return
  const p = s.players[s.carrier],
    d = s.players[s.fend],
    side = -s.tuck
  const h = build(s, s.fend).height
  const cut = p.move === 'juke'
  aim.set(((d.x - p.x) * YARD) / HEIGHT, h * (cut ? 0.93 : 1.015), ((p.y - d.y) * YARD) / HEIGHT)
  aim.applyAxisAngle(up, -yaw)
  aim.z = Math.min(aim.z, -0.075)
  aim.x = side * Math.max(0.295, side * aim.x)
  aim.sub(body.position).applyQuaternion(rotate.copy(body.quaternion).invert()).sub(arm.position)
  const reach = aim.length()
  if (reach < 0.05) return
  // The molded glove sits off the arm's centerline.
  glove
    .set(HAND[0] * side * arm.scale.x, HAND[1] * arm.scale.y, 0)
    .normalize()
    .applyQuaternion(arm.quaternion)
  rotate.setFromUnitVectors(glove, aim.normalize())
  rotate.slerp(identity, 1 - amount)
  arm.quaternion.premultiply(rotate)
  if (!cut) arm.scale.y *= 1 + 0.092 * amount * ease((reach - 0.43) / 0.26)
}
const identity = new Quaternion()
