import { Quaternion, Vector3, type Group, type Object3D } from 'three'
import { build } from '../../core/football/builds.ts'
import { clamp, type Field } from '../../core/football/field.ts'
import { BODY } from '../body.ts'
import { bendArm, straighten } from '../figure/limb.ts'
import { openHand } from './hands.ts'
import type { Legs } from './legs.ts'
import type { Stance } from './technique.ts'

const [SHOULDER, SHOULDERS] = BODY.shoulder,
  HIPS = BODY.hip[1],
  INTO = [-1, 1].map(s => new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), s * BODY.splay)),
  ACROSS = new Vector3(1, 0, 0),
  bent = new Quaternion(),
  way = new Vector3()
export type Bones = Record<string, Group>
/** The middle of a hand from its shoulder: out to its side, and down. */
export const HAND = [BODY.reach * Math.sin(BODY.splay), -BODY.reach * Math.cos(BODY.splay)] as const
/** The furthest a head goes down. Any lower, or further over to a side, and the chin goes into the collar. */
export const LOWEST = -0.16
/** A hand on a bent arm lies askew to what makes the arm longer or broader, and keeps its own size. */
function unsheared(hand: Object3D, wide: number, long: number) {
  const size = (x: number, y: number, z: number) => {
    way.set(x, y, z).applyQuaternion(hand.quaternion)
    return 1 / Math.hypot(way.x * wide, way.y * long, way.z * wide)
  }
  hand.scale.set(size(1, 0, 0), size(0, 1, 0), size(0, 0, 1))
}
/** Change leg, trunk, shoulder and arm dimensions around their joints. The shells stay
 * round on both the long-striding wideouts and the lower, heavier runners. `holds` is the side of the hand with the ball. */
export function rig(
  b: Bones,
  body: Object3D,
  a: Stance,
  s: Field,
  i: number,
  holds: number,
  legs: Legs,
  root?: Object3D,
) {
  const size = build(s, i),
    w = size.breadth,
    l = size.legs
  const trunk = (BODY.neck * size.height - HIPS * l) / (BODY.neck - HIPS),
    shoulder = HIPS * l + (SHOULDERS - HIPS) * trunk
  const arm = (size.depth + size.height) * 0.5
  const flex = 1 - a.hip
  const reach = (size.height * 0.75 + 0.25) * flex
  const leg = l * flex
  const hip = HIPS * leg
  b.hips.scale.set(w, 1, size.depth)
  b.hips.position.set(0, hip, 0)
  b.hips.rotation.y = a.twist * 0.25
  b.torso.position.set(0, hip + (BODY.waist - HIPS) * trunk, 0)
  b.torso.scale.set(w, trunk, size.depth)
  b.torso.rotation.set(0, a.twist, 0)
  b.head.position.set(0, hip + (BODY.neck - HIPS) * trunk, 0)
  b.head.scale.setScalar(1 + (w - 1) * 0.18)
  b.head.rotation.set(Math.max(LOWEST, a.lean * 0.76 + a.nod), a.scan, clamp(a.cock, -0.18, 0.18))
  straighten(b)
  const cos = Math.cos(a.twist),
    sin = Math.sin(a.twist)
  const armWidth = 1 + (w - 1) * 0.68
  for (const side of [-1, 1]) {
    const left = side < 0,
      top = left ? b.armL : b.armR
    const x = SHOULDER * w * side
    top.position.set(x * cos, shoulder + HIPS * (leg - l), -x * sin)
    top.scale.set(armWidth, arm, armWidth)
    top.userData.long = arm
    top.rotation.set(
      left ? a.left : a.right,
      a.twist + (left ? a.crossL : a.crossR),
      left ? a.spreadL : a.spreadR,
      'YXZ',
    )
    const hand = left ? b.handL : b.handR
    openHand(hand, side, top.rotation.x, left ? a.palmL : a.palmR, side === holds)
    hand.scale.set(1 / armWidth, 1 / arm, 1 / armWidth)
    const elbow = left ? a.elbowL : a.elbowR
    if (elbow > 0.001) {
      // About the arm as it is modeled, which leans out.
      bent
        .setFromAxisAngle(ACROSS, elbow)
        .premultiply(INTO[left ? 0 : 1])
        .multiply(INTO[left ? 1 : 0])
      bendArm(b, left ? 'L' : 'R', bent)
      unsheared(hand, armWidth, arm)
    }
  }
  body.rotation.set(-a.lean, a.roll, a.tilt, 'YXZ')
  // Rotate about the hips, keeping at least one planted toe on the turf.
  const bob = hip * (1 - Math.cos(a.lean)) * (1 - a.dive)
  body.position.set(
    a.step,
    bob + a.lift * reach + 0.318 * a.dive,
    hip * Math.sin(a.lean) * (1 - a.dive) + 0.77 * a.dive,
  )
  legs.pose(b, body, a, size, flex, a.lift * reach, a.roll, root)
}
