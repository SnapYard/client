// How the figure holds on to whatever carries it. Each pose is laid over the one before by `k`, from 0 to 1: how settled they are into it.
import * as THREE from 'three'
import { STEERING, STEERING_RATIO } from '../../core/catalog.ts'
import type { Person } from '../../core/character.ts'
import { BODY } from '../body.ts'
import { brace, caught, tug } from '../tension.ts'
import { grasp } from './hands.ts'

type Bones = Record<string, THREE.Group>

const _grip = new THREE.Vector3(),
  _along = new THREE.Vector3(),
  _bar = new THREE.Vector3(),
  _flat = new THREE.Quaternion(),
  _back = new THREE.Vector3(),
  _outer = new THREE.Vector3(),
  _basis = new THREE.Matrix4(),
  _hand = new THREE.Quaternion()
const RAKE = THREE.MathUtils.degToRad(STEERING.tilt)
/** How far the figure comes down to sit astride an eagle, its hips on the saddle. */
const DOWN = BODY.sat.hip - BODY.hip[1]
/** Where the figure sits in the seat: as high as `BODY.sat.crown` says, which machines are built around. */
export const SAT = new THREE.Vector3(0, BODY.sat.crown - BODY.crown, 0.02)
/** How far the thighs of somebody who sits are turned up: the boots clear the floor as they always have. */
const THIGHS = 1.46
/** Lays the thighs on the seat, `k` from 0 to 1, for a figure of this `size` whose feet are at `SAT`. */
export function settle(b: Bones, k: number, size = 1) {
  for (const l of [b.legL, b.legR]) {
    l.position.y = THREE.MathUtils.lerp(BODY.hip[1], (BODY.sat.hip - SAT.y) / size, k)
    l.scale.y = THREE.MathUtils.lerp(1, BODY.sat.leg / BODY.hip[1] / size, k)
    l.rotation.x += (THIGHS - l.rotation.x) * k
  }
}
/** How far from the middle the hands hold it: on its grips, and clear of a hat with a broad brim. */
const APART = 0.405
/** From the bar to the middle line of the forearms, which come up to it from behind and below. */
const BEHIND = new THREE.Vector3(0, 0.0053, 0.0085)
const UNSPLAY = [-1, 1].map(s => new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -s * BODY.splay))

/** Reaches for a point of a bar and closes the hand around it. The bar runs `along` the hand's x axis there, which for what the right
 * hand carries is forward, and for what the left hand carries is backward. An arm that is a little short or long stretches.
 * Returns how the bar really runs, square to the arm. */
export function lay(
  arm: THREE.Object3D,
  hand: THREE.Object3D,
  s: -1 | 1,
  at: THREE.Vector3,
  along: THREE.Vector3,
  k = 1,
) {
  grasp(hand, k)
  _back.copy(arm.position).sub(at)
  const length = _back.length()
  _back.divideScalar(length)
  _bar.copy(along).addScaledVector(_back, -along.dot(_back)).normalize()
  _outer.crossVectors(_bar, _back)
  _hand.setFromRotationMatrix(_basis.makeBasis(_bar, _back, _outer)).multiply(UNSPLAY[s < 0 ? 0 : 1])
  arm.quaternion.slerp(_hand, k)
  arm.scale.y = 1 + (length / BODY.reach - 1) * k
  hand.quaternion.slerp(_flat, k)
  return _bar
}

/** Lays a hand on the wheel's rim at nine or three o'clock, and goes around with it. */
export function drive(arm: THREE.Group, hand: THREE.Group, s: -1 | 1, k: number, steer: number) {
  if (k < 0.01) return
  const turn = -steer * STEERING_RATIO,
    cos = Math.cos(turn) * s,
    sin = Math.sin(turn) * s,
    { r, y, z } = STEERING
  // Up the face of the wheel is (0, sin, -cos) of its rake.
  _grip.set(cos * r, y + sin * r * Math.sin(RAKE), z - sin * r * Math.cos(RAKE)).sub(SAT)
  // Up the face of the wheel the bar runs along the tangent.
  _along.set(-sin, cos * Math.sin(RAKE), -cos * Math.cos(RAKE))
  lay(arm, hand, s, _grip, _along, k)
}

/** How far the head looks up from the lean of the body, so that a broad brim stays off the hands. */
export const LOOK_UP = 0.2

/** Hanging from the glider's bar, legs trailing. The hands hold it from above, turned by PALM.over.
 * With `showing` only the arms go up to it, to look at. `step` is how freely the legs move: less in a robe. */
export function hang(
  b: Bones,
  body: THREE.Object3D,
  k: number,
  c: Person,
  showing: boolean,
  time: number,
  step: number,
) {
  if (k < 0.01) return
  // Palms ahead, the bar is that much in front of the forearms.
  _along.set(1, 0, 0)
  lay(b.armL, b.handL, -1, _grip.fromArray(BODY.bar).setX(-APART).add(BEHIND), _along, k)
  lay(b.armR, b.handR, 1, _grip.setX(APART), _along, k)
  if (showing) return
  const sway = Math.sin(time * 2.3) * 0.05
  body.rotation.x += (-0.3 - c.nose * 0.32 - body.rotation.x) * k
  body.rotation.z += (-c.bank * 0.5 - body.rotation.z) * k
  b.legL.rotation.x += ((-0.34 + sway - c.nose * 0.2) * step - b.legL.rotation.x) * k
  b.legR.rotation.x += ((-0.2 - sway - c.nose * 0.2) * step - b.legR.rotation.x) * k
}

/** In an eagle's saddle, by its bar: low over its neck, legs around it, leaning with it. */
export function jockey(b: Bones, body: THREE.Object3D, k: number, steer: number, nose: number, time: number) {
  if (k < 0.01) return
  grasp(b.handL, k)
  grasp(b.handR, k)
  const sway = Math.sin(time * 2.1) * 0.02
  body.position.y += DOWN * k
  body.rotation.x += (-0.34 - nose * 0.2 + sway - body.rotation.x) * k
  body.rotation.z += (-steer * 0.16 - body.rotation.z) * k
  for (const [a, s] of [
    [b.armL, -1],
    [b.armR, 1],
  ] as const) {
    a.rotation.x += (1.32 - steer * s * 0.22 + sway - a.rotation.x) * k
    a.rotation.z += (s * -0.1 - a.rotation.z) * k
  }
  for (const [l, s] of [
    [b.legL, -1],
    [b.legR, 1],
  ] as const) {
    l.rotation.x += (1.05 - l.rotation.x) * k
    l.rotation.z = s * 0.42 * k
  }
}

/** Leaning back against the ropes, dragging one in while the other arm is drawn forward. */
export function haul(b: Bones, body: THREE.Object3D, k: number, pull: number, time: number, since = 0) {
  if (k < 0.01) return
  const jolt = Math.sin(time * 9) * 0.012,
    load = brace(since)
  body.rotation.x += (0.2 + Math.abs(pull) * 0.13 + jolt - 0.14 * load - body.rotation.x) * k
  body.rotation.z += (-pull * 0.2 - body.rotation.z) * k
  for (const [a, s] of [
    [b.armL, -1],
    [b.armR, 1],
  ] as const) {
    const h = pull * s,
      snap = tug(caught(since, s))
    a.rotation.x += ((h > 0 ? 1.3 - h * 1.25 : 1.3 - h * 0.28) + 0.34 * snap + jolt - a.rotation.x) * k
    a.rotation.z += (s * ((h > 0 ? h * 0.5 : 0.04) + 0.12 * snap) - a.rotation.z) * k
  }
  b.legL.rotation.x += (0.32 - b.legL.rotation.x) * k
  b.legR.rotation.x += (-0.3 - b.legR.rotation.x) * k
}
