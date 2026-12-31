// What is over the hips of somebody on foot: the chest leans and turns against them, the head stays on where it looks, the arms swing from
// the chest, and a cape lies on its back.
import { Matrix4, Quaternion, Vector3 } from 'three'
import { BODY, BONES } from '../body.ts'
import { swingArm, type Flow } from './arms.ts'
import { turn, type Foot } from './foot.ts'
import type { Bones } from './limb.ts'
import { clamp, ease, mix, near } from './math.ts'
import type { Stride } from './stride.ts'

const HIPS = BODY.hip[1],
  /** What hangs on the chest, besides what is modeled on it. */
  HANGS = ['head', 'armL', 'armR'] as const,
  WAIST = new Vector3().fromArray(BONES.torso.at),
  REST = HANGS.map(n => new Vector3().fromArray(BONES[n].at)),
  _q = new Quaternion(),
  _chest = new Quaternion(),
  _p = new Vector3()

/** How the legs go, how far the body leans into a bend, and how far its legs are drawn up in the air. */
interface Below {
  stride: Stride
  bank: number
  tuck: number
}
/** How hard it has just come down, how far each arm is free to swing, and how far the head looks up. */
interface Does {
  squash: number
  arms: [left: number, right: number]
  pitch: number
}

export class Upper {
  /** For a cape: how far back the legs reach. */
  back = 0
  private reach = 0
  /** The space of the chest as it leans over the hips, without its twist: the back that a cape lies on. */
  readonly spine = new Matrix4()

  /** For a figure whose cast has the chest, and is lent so much of the legs. */
  lend(legs: number) {
    this.back = legs ? this.reach * legs : 0
    this.spine.identity()
  }
  /** How far a cape is pushed back. Cloth is pushed out by a leg at once, and falls back in its own time. */
  trail(feet: readonly Foot[], hips: Vector3, dt: number) {
    const back = Math.max(
      0,
      ...feet.map(f => Math.atan2(f.ankle.z - hips.z - 0.03, Math.max(0.12, HIPS + hips.y - f.ankle.y))),
    )
    this.reach += (back - this.reach) * near(back > this.reach ? 24 : 6, dt)
    this.back = this.reach
  }
  /** `lean` is how hard the body sets off, and below 0 how hard it brakes. `all` is how far the gait has the figure. */
  pose(b: Bones, below: Below, lean: number, go: Does, flow: Flow, all: number, clock: number) {
    const { swing, carry, sprint } = flow,
      { bank } = below,
      { run, turn: around, grade, treads, way } = below.stride,
      k = all * flow.work,
      forward =
        -0.145 * ease(0.12, 0.7, grade) * treads * k -
        0.035 * k -
        k * (0.12 * run + 0.07 * sprint) * mix(0.35, 1, ease(-0.5, 0.7, way)) -
        0.17 * Math.max(0, lean) +
        0.13 * Math.max(0, -lean) -
        0.16 * go.squash,
      twist = -swing * mix(0.09, 0.11, run) + 0.06 * clamp(around / 6, -1, 1)
    turn(_chest, twist * k, forward * all, (bank - 0.02 * carry) * all)
    b.torso.quaternion.premultiply(_chest)
    turn(_q, 0, forward * all, bank * all)
    this.spine.makeRotationFromQuaternion(_q).setPosition(_p.copy(WAIST).applyQuaternion(_q).negate().add(WAIST))
    this.back = Math.max(0, this.back + forward * all)
    for (const [i, n] of HANGS.entries()) b[n].position.copy(REST[i]).sub(WAIST).applyQuaternion(_chest).add(WAIST)
    // The eyes stay on where they look. The head takes little of all this.
    const look = clamp(around * 0.05, -0.3, 0.3)
    turn(_q, (twist * 0.35 + look) * k, go.pitch * 0.45 + forward * 0.25 * all, bank * 0.35 * all)
    b.head.quaternion.slerp(_q, k)
    for (let i = 0; i < 2; i++) {
      const arm = i ? 'armR' : 'armL'
      b[arm].quaternion.premultiply(_chest)
      swingArm(b, i, flow, below, _chest, forward, k * go.arms[i], all * go.arms[i], clock)
    }
  }
}
