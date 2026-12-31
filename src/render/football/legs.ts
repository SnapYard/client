import { Group, MathUtils, Quaternion, Vector3, type Object3D } from 'three'
import type { Under } from '../figure/ground.ts'
import { bendLeg, type Bones } from '../figure/limb.ts'
import { Walk } from '../figure/walk.ts'
import { BODY } from '../body.ts'

// The legs of everybody on the field. Whoever goes somewhere on foot has the same gait as everybody else in the game, in lengths of
// their own legs. A stance, a dive or a kick is posed, with knees that give as far as the hips are down.

/** What a pose says of the legs. */
export interface Posed {
  legL: number
  legR: number
  /** How far each knee is drawn up, from 0 to 1, besides what the height of the hips asks for. */
  kneeL: number
  kneeR: number
  wide: number
  lean: number
  dive: number
}
/** How big the legs are: across, along, and from front to back. */
export interface Size {
  breadth: number
  legs: number
  depth: number
}
/** The least time, in seconds, in which legs go over to the gait or back. */
const BLEND = 0.2,
  /** How soon a leg is where another pose wants it, per second. */
  FOLLOW = 32,
  [HIP, HIPS] = BODY.hip,
  SIDES = ['L', 'R'] as const,
  UP = new Vector3(0, 1, 0),
  BACK = new Vector3(0, 0, 1),
  ACROSS = new Vector3(1, 0, 0),
  // The gait asks for whatever is under the boots only where nobody tells it how high the floor is.
  NOWHERE = null as unknown as Under
const ease = (a: number, b: number, v: number) => MathUtils.smoothstep(v, a, b),
  own = new Quaternion(),
  level = new Quaternion(),
  thigh = new Quaternion(),
  sole = new Quaternion(),
  flat = new Quaternion(),
  q = new Quaternion(),
  hip = new Vector3(),
  ankle = new Vector3(),
  ahead = new Vector3(),
  right = new Vector3()

/** How high an ankle is over a sole that is tipped by so much, toe up. */
const over = (tip: number) =>
  Math.cos(tip) * BODY.ankle + (tip < 0 ? BODY.toe * Math.sin(-tip) : BODY.heelEdge * Math.sin(tip))

export class Legs {
  /** From 0, the pose has the legs, to 1, the gait has them. */
  weight = 0
  private readonly walk = new Walk()
  private readonly root = new Group()
  private readonly body = new Group()
  private readonly leg = [new Group(), new Group()]
  private readonly lent = { legs: 0, arms: 0, floor: 0 }
  private dt = 0
  /** How far each posed leg swings. */
  private readonly swung = [0, 0]
  private fresh = true
  /** The bones of the body, with these legs in place of its own. */
  private bones: Bones = {}
  private of: Bones | null = null
  constructor() {
    this.root.rotation.order = 'YXZ'
  }
  /** `on`: whether they are on their feet and nothing else has their legs. */
  update(dt: number, on: boolean, reset: boolean) {
    this.dt = dt
    this.fresh ||= reset
    this.weight = reset ? 0 : MathUtils.clamp(this.weight + (on ? dt : -dt) / BLEND, 0, 1)
  }
  /** How far the left leg is ahead, from -1 to 1. */
  get swing() {
    return this.walk.swing
  }
  /** How hard they set off, or brake below 0. */
  get push() {
    return this.walk.stride.push
  }
  /** Into a curve at speed they lean: this far, to the left. */
  get bank() {
    const { speed, turn } = this.walk.stride
    return 0.2 * Math.tanh((speed * turn) / 13) * ease(1, 3, speed)
  }
  /** 0 at a walk, 1 at a run. */
  get run() {
    return this.walk.stride.run
  }
  /** Puts both legs under a body that is posed already. `lift` is how far all of it is off the ground. Only with a `root`, which has the
   * place in the world, is there anywhere to walk. */
  pose(b: Bones, body: Object3D, a: Posed, size: Size, flex: number, lift: number, roll: number, root?: Object3D) {
    const long = size.legs,
      { body: near } = this
    for (const [i, to] of [a.legL, a.legR].entries())
      this.swung[i] += (to - this.swung[i]) * (this.fresh || !root ? 1 : 1 - Math.exp(-this.dt * FOLLOW))
    this.fresh = false
    if (this.of !== b) {
      this.of = b
      this.bones = { ...b, legL: this.leg[0], legR: this.leg[1] }
    }
    // The body without its spin, which the boots go along with, and in lengths of these legs.
    level.setFromAxisAngle(UP, -roll)
    near.quaternion.copy(body.quaternion).premultiply(level)
    near.position.copy(body.position).applyQuaternion(level).divideScalar(long)
    own.copy(near.quaternion).invert()
    for (const [i, side] of SIDES.entries()) this.plant(i, side, a, size, flex, lift / long)
    if (root) this.go(root, roll, long)
    body.position.copy(near.position).applyQuaternion(level.invert()).multiplyScalar(long)
    // Limbs that bend are as deep as they are long, or they would shear.
    const deep = MathUtils.lerp(long, size.depth, 0.15),
      extra = this.weight * MathUtils.clamp((a.wide - 0.095) * 0.5, 0, 0.09)
    for (const [i, side] of SIDES.entries()) {
      const leg = b[`leg${side}`],
        boot = b[`boot${side}`]
      leg.position.copy(this.leg[i].position).multiplyScalar(long)
      leg.quaternion.copy(this.leg[i].quaternion)
      leg.scale.set(size.breadth, long, deep)
      boot.scale.z = MathUtils.lerp(1, size.depth / deep, 0.6)
      if (!extra) continue
      // Broad players walk with their boots farther apart.
      const out = q.setFromAxisAngle(BACK, (i ? 1 : -1) * extra)
      thigh.copy(leg.quaternion).multiply(b[`shin${side}`].quaternion)
      leg.quaternion.premultiply(out)
      boot.quaternion.premultiply(thigh).premultiply(out.invert()).premultiply(thigh.invert())
    }
  }
  /** Bends a posed leg so that its boot is where a straight one of that length would have it, and flat on the turf if it stands there. */
  private plant(i: number, side: 'L' | 'R', a: Posed, size: Size, flex: number, lift: number) {
    const s = i ? 1 : -1,
      { position, quaternion } = this.body,
      leg = this.leg[i]
    leg.position.set((s * HIP * size.breadth) / size.legs, HIPS * flex, 0)
    leg.scale.setScalar(1)
    thigh.setFromAxisAngle(ACROSS, this.swung[i] + a.lean * (1 - a.dive)).multiply(q.setFromAxisAngle(BACK, s * a.wide))
    const far = Math.max(0.1, (HIPS * flex - BODY.ankle) * (1 - (i ? a.kneeR : a.kneeL)))
    ankle.set(0, -far, 0).applyQuaternion(thigh)
    // How far it is ahead of the hips, for somebody who sees them from the side.
    right.copy(ankle).applyQuaternion(quaternion)
    const angle = Math.atan2(-right.z, -right.y),
      stands =
        (1 - a.dive) * (1 - ease(0.6, 1, angle)) * (1 - ease(0.9, 1.3, -angle)) * (i ? 1 - a.kneeR : 1 - a.kneeL),
      tip = angle > 0 ? 0.2 * angle : 0.8 * angle
    ankle.add(leg.position).applyQuaternion(quaternion).add(position)
    ankle.y = MathUtils.lerp(ankle.y, over(tip) + lift, stands)
    ankle.sub(position).applyQuaternion(own)
    sole.copy(thigh).slerp(flat.setFromAxisAngle(ACROSS, tip).premultiply(own), stands)
    // Knees point the way they face, and along the body of somebody who lies.
    ahead.set(s * 0.1, 0, -1).applyQuaternion(q.copy(own).slerp(level.identity(), a.dive))
    hip.copy(leg.position)
    bendLeg(this.bones, side, hip, ankle, sole, ahead, ACROSS, 1)
  }
  /** Gives them as much of the gait as they are to have. */
  private go(root: Object3D, roll: number, long: number) {
    const { root: at } = this
    at.position.copy(root.position)
    at.rotation.y = root.rotation.y + roll
    at.scale.setScalar(root.scale.y * long)
    this.lent.legs = this.weight
    this.lent.floor = root.position.y
    this.walk.lend(this.bones, this.body, at, this.lent, false, this.dt, 0, NOWHERE)
  }
}
