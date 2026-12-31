// How somebody on foot moves: the boots of figure/stride.ts, and the rest of the body over them. The hips settle over whatever boot
// carries them, the shoulders turn against the hips, and the arms swing with bent elbows.
import { Quaternion, Vector3, type Group } from 'three'
import { LEDGE } from '../../core/character/shape.ts'
import { BODY, BONES } from '../body.ts'
import { swingArm, type Flow } from './arms.ts'
import { Even } from './even.ts'
import { foot, keep, rollToReach, shift, tip, turn, type Foot } from './foot.ts'
import { scaled } from './footing.ts'
import type { Under } from './ground.ts'
import { Hills } from './hills.ts'
import { bendLeg, LONG, straighten, type Bones } from './limb.ts'
import { bump, clamp, ease, mix, near, turned, wrap } from './math.ts'
import { onward, Stride, type Boot, type Ground, type Hips, type Spot } from './stride.ts'
import { Upper } from './upper.ts'

const TAU = 2 * Math.PI,
  /** How much lower the hips are on the way up a stair, and on the way down. */
  DEEP = 0.08,
  DEEPER = 0.13,
  /** How far they settle at most to let both legs reach, on the level and on stairs. */
  LOW = 0.045,
  LOWEST = 0.24,
  /** A step down goes no farther than this, as `room` has it. Farther is a fall. */
  DROP = LEDGE + 0.2,
  /** The least time, in seconds, in which a cast's figure goes over to the gait or back. */
  BLEND = 0.2,
  [HIP, HIPS] = BODY.hip,
  SIDES = ['L', 'R'] as const,
  /** Where the bones are in a figure that only stands there. */
  REST = Object.fromEntries(Object.entries(BONES).map(([n, { at }]) => [n, new Vector3().fromArray(at)]))

const UP = new Vector3(0, 1, 0),
  _hips = new Vector3(),
  _at = new Vector3(),
  _ankle = new Vector3(),
  _back = new Quaternion(),
  _undo = new Quaternion()
const _q = new Quaternion(),
  _pelvis = new Quaternion(),
  _chest = new Quaternion(),
  _right = new Vector3(),
  _ahead = new Vector3(),
  _p = new Vector3()

/** What the rest of the figure is doing in this moment. */
export interface Going {
  /** On its own feet, or in the air between two steps, and not taken up by anything else. */
  walking: boolean
  grounded: boolean
  /** Up or down, in meters a second. */
  rising: number
  /** How hard it has just come down, from 0 to 1. */
  squash: number
  /** How far each arm is free to swing: a hand that carries something is not. */
  arms: [left: number, right: number]
  robe: boolean
  /** How fast it means to go, in meters a second each way, whether or not something stops it. */
  wish?: { x: number; z: number }
  /** Where it is, is worked out right here, and not told from far away: when it stops at once, something has stopped it. */
  sure?: boolean
  /** Whether it may be stepping to a side on purpose, facing where it does not go. If not, something has shoved it. */
  aside?: boolean
  /** How far the head looks up. */
  pitch: number
}
/** What a cast that poses a figure itself leaves to the gait: how much of the legs, and how much of the arms, or of the left and the
 * right one, each from 0 to 1. The gait takes a moment to get there and back, so a cast may simply say 1 or 0. */
export interface Lent {
  legs: number
  arms: number | readonly [left: number, right: number]
  /** How high the ground is, for a cast on a level floor. Without it, the ground is looked for under every boot. */
  floor?: number
  /** Off the ground, in a leap that the gait may draw. */
  aloft?: boolean
}

/** Whether a leg does not reach its boot. */
const short = (f: Foot) => f.hip.distanceTo(f.ankle) > LONG

export class Walk {
  readonly stride = new Stride()
  /** What the stride is told in this moment. One object for good: nothing new is made for every figure in every frame. */
  private readonly input = onward()
  private readonly hills = new Hills()
  /** The hips go on evenly where the figure itself does not. */
  readonly even = new Even()
  constructor() {
    this.stride.reaches = (y, far) => this.hills.reaches(y, far)
  }
  /** How far this has the figure: 0 while it does anything else than stand and go on foot. */
  weight = 0
  private bent = false
  /** How much a cast has lent so far. */
  private readonly lent = { legs: 0, armL: 0, armR: 0 }
  private stood = 0
  /** The tip of each boot over its toe or on its heel, as it was last on the ground. */
  private readonly left = [0, 0]
  /** How far each boot was on its way a moment ago. */
  private readonly gone = [1, 1]
  private readonly feet: [Foot, Foot] = [foot(), foot()]
  /** The height of the hips' way over the ground, and how fast it goes up. Steps are quick. The body is not. */
  private high = 0
  private climb = 0
  private aloft = 0
  /** On its feet, or between two steps, on ground that it can step down to. Nothing else keeps any of the stance for rough land. */
  private treading = false
  /** Off rough land: the hips are over the figure's own feet, and no longer go down for boots that still are where they stood. */
  private quit = false
  /** From 0 to 1: legs drawn up in the air. */
  tuck = 0
  private lead: 0 | 1 = 0
  bank = 0
  private lean = 0
  private readonly above = new Upper()
  /** For a cape: how far back the legs reach. */
  get back() {
    return this.above.back
  }
  /** The space of the chest as it leans over the hips, without its twist: the back that a cape lies on. */
  get spine() {
    return this.above.spine
  }
  /** How far the hips have settled to let both legs reach. */
  private low = 0
  private dt = 0

  /** Straight limbs in their places, for poses that know nothing of joints. */
  rest(b: Bones, body: Group) {
    if (!this.bent) return
    this.bent = false
    this.spine.identity()
    straighten(b)
    for (const n of ['hips', 'torso', 'legL', 'legR', 'head', 'armL', 'armR']) b[n].position.copy(REST[n])
    b.hips.quaternion.identity()
    b.torso.quaternion.identity()
    body.position.x = body.position.z = 0
  }
  /** Nobody lends anything. When a cast begins to, it takes over from however much of the figure the gait has then. */
  own() {
    this.lent.legs = this.lent.armL = this.lent.armR = this.weight
  }
  /** How far the right arm swings ahead, from -1 to 1. */
  get swing() {
    const { beat, run, way } = this.stride
    return -way * Math.cos(TAU * (beat - mix(0.45, 0.56, run)))
  }
  /** Moves on by a moment, for a figure whose feet are at `root`. */
  move(root: Group, go: Going, dt: number, ground: Ground, room: (at: Spot) => number, steady = false) {
    this.dt = dt
    const { stride } = this,
      size = root.scale.y,
      { even } = this,
      y = root.position.y / size
    if (steady || !go.walking) even.forget()
    // Local motion needs less smoothing, especially when stopping on the last riser.
    else even.move(root.position.x / size, root.position.z / size, dt, stride.treads * (go.sure ? 0.65 : 1), !!go.sure)
    const h: Hips = {
      x: root.position.x / size + even.x,
      y,
      z: root.position.z / size + even.z,
      yaw: root.rotation.y,
      robe: go.robe,
    }
    if (size !== 1) [ground, room] = scaled(ground, room, size)
    this.aloft = go.grounded || !go.walking ? 0 : this.aloft + dt
    this.treading =
      stride.lanes.own &&
      size === 1 &&
      go.walking &&
      (go.grounded || (this.treading && go.rising <= 1.5 && y < this.high + 0.45 && room(h) < DROP))
    this.quit = !this.treading && stride.lanes.own && (this.quit || this.hills.blend > 0)
    if (!this.treading || !this.weight) this.hills.leave()
    if (!go.walking) {
      this.weight *= 1 - near(16, dt)
      if (this.weight < 0.01) {
        this.weight = 0
        stride.forget()
        return
      }
    } else this.weight = this.weight ? this.weight + (1 - this.weight) * near(16, dt) : dt > 0 ? 0.02 : 0
    const { input } = this
    input.rough = this.hills.blend > 0.5
    input.wish = go.wish ?? null
    input.aside = go.aside ?? true
    input.sway = stride.lanes.narrow ? -0.2 * this.bank : 0
    input.steady = steady || (even.calm && stride.treads < 0.1)
    const flying = this.aloft > 0.07 || (this.aloft > 0 && go.rising > 1.5),
      jump = Math.abs(y - this.high) > mix(0.45, 1.1, stride.treads)
    if (flying) {
      if (this.tuck < 0.02) this.lead = this.behind(h, 0) < this.behind(h, 1) ? 0 : 1
      const secs = go.rising > 0 ? 1 : room(h) / Math.max(0.5, -go.rising)
      this.tuck += (ease(0.04, 0.3, secs) - this.tuck) * near(15, dt)
      stride.fly(h, input, dt, [this.drawn(0, go.robe), this.drawn(1, go.robe)])
    } else {
      this.tuck = this.tuck < 0.01 ? 0 : this.tuck * (1 - near(22, dt))
      // Put somewhere else, it begins there by standing.
      if (stride.step(h, input, dt, ground)) this.hills.leave()
    }
    const stairs = ease(0.25, 0.6, Math.abs(stride.steep)),
      { treads, grade } = stride,
      // Over treads the hips go by where the boots stand, and a little lower, so that a leg reaches from one to the next.
      to = mix(y, stride.high - (grade > 0 ? DEEP : DEEPER) * ease(0.15, 0.6, Math.abs(grade)), treads)
    if (flying || jump || !dt || this.quit) {
      this.high = y
      this.climb = 0
    } else {
      // Follows a slope without lagging behind, and takes the edge off a step.
      const soft = Math.exp(-mix(mix(15, 9, stride.steep > 0 ? stairs : 0), 24, treads) * dt),
        off = to - (this.high + this.climb * dt)
      this.high += this.climb * dt + off * (1 - soft * soft)
      this.climb += (off * (1 - soft) ** 2) / dt
      // At the foot of a stair it does not go on down.
      this.high = clamp(this.high, to - mix(0.2, 0.03, ease(0, -0.3, stride.steep)), to + 0.16)
    }
    const s = stride.speed,
      bank = go.grounded ? 0.15 * Math.tanh((s * stride.turn) / 11) * ease(0.4, 2.2, s) : 0
    this.bank += (bank - this.bank) * near(Math.abs(bank) > Math.abs(this.bank) ? 16 : 9, dt)
    this.lean +=
      ((flying ? 0 : stride.push * stride.way * (1 - treads * ease(0.1, 0.5, grade))) - this.lean) * near(18, dt)
  }
  /** How far a boot is behind the hips. */
  private behind(h: Hips, i: number) {
    const b = this.stride.boots[i]
    return turned(b.x - h.x, b.z - h.z, -h.yaw)[1]
  }
  /** Where a boot is while jumping. */
  private drawn(i: number, robe: boolean): Spot {
    const ahead = i === this.lead,
      k = robe ? 0.3 : 1
    return {
      x: (i ? 1 : -1) * (HIP + 0.012),
      y: this.tuck * (ahead ? 0.17 : 0.13) * k,
      z: k * (ahead ? mix(-0.13, -0.15, this.tuck) : mix(0.06, 0.2, this.tuck)),
    }
  }

  /** Works out where the boots, the hips and the pelvis go in this moment, and how the arms swing with them. */
  private flow(root: Group, go: Going): Flow {
    const { stride } = this,
      { speed, run, beat, boots, duty, rate, way } = stride,
      // How long both boots are off the ground between two steps.
      leap = Math.max(0, 0.5 - duty) / rate,
      sprint = ease(4.8, 7.2, speed),
      work = ease(0.15, 1.3, speed) * (1 - this.tuck),
      stiff = go.robe ? 0 : 1
    for (let i = 0; i < 2; i++) this.place(i, boots[i], root, go.robe, sprint)
    const [l, r] = this.feet,
      phase = TAU * beat,
      gap = clamp((l.at.z - r.at.z) / 0.6, -1, 1),
      steady = work * (1 - ease(2, 5, Math.abs(stride.turn))) * (1 - ease(0.25, 0.7, Math.abs(this.lean))),
      // The arms swing on evenly through a footfall.
      swing = mix(gap, way * Math.cos(phase - TAU * mix(0.45, 0.56, run)), 0.8 * steady),
      up = (i: number) => (boots[i].down ? 0 : 16 * boots[i].u ** 2 * (1 - boots[i].u) ** 2),
      carry = clamp(up(0) - up(1), -1, 1) * work,
      // Highest over a straight leg at a walk. At a run it is thrown up from one bent leg to the next, as high as falling takes that long.
      // On shallow stairs the feet already lift the hips. Fade out the bounce of a run over level ground.
      shallow = stride.treads * ease(0, 0.16, stride.grade) * ease(0.55, 0.25, stride.grade),
      bob =
        Math.cos(2 * (phase + TAU * duty * 0.5)) *
        mix(0.012, -0.012 - 0.61 * leap * leap, run) *
        work *
        (1 - 0.8 * shallow),
      drop = work * mix(0.002, -0.016, run) + 0.08 * go.squash + 0.03 * Math.max(0, -this.lean)
    _hips.set(
      carry * mix(0.02, 0.01, run) - this.bank * 0.2,
      this.high - root.position.y / root.scale.y + (bob - drop) * (go.robe ? 0.4 : 1),
      -0.03 * this.lean,
    )
    turn(
      _pelvis,
      0.2 * swing * work * stiff + stride.twist * (1 - this.tuck),
      -0.03 * work,
      (0.03 * carry + this.bank * 0.3) * stiff,
    )
    return { swing, carry, sprint, work }
  }
  /** Poses the figure, over the pose that it would have without knees. */
  pose(b: Bones, body: Group, root: Group, go: Going, clock: number, under?: Under) {
    const k = this.weight
    if (!k) return
    this.bent = this.stride.lanes.own = true
    const flow = this.flow(root, go),
      hips = _hips
    for (const f of this.feet) {
      f.hip.applyQuaternion(_pelvis).add(hips)
      f.hip.y += HIPS
    }
    this.settle(hips, k)
    const { feet, stride, treading } = this
    shift(feet, hips, stride, treading && !go.robe && this.tuck <= 0.02, this.dt)
    const up = this.hills.ride(treading ? under : undefined, stride, feet, root.position.y, this.dt, i =>
      tip(feet[i], stride.boots[i]),
    )
    hips.y += up
    for (const [i, f] of feet.entries()) {
      f.hip.y += up
      const b = stride.boots[i],
        // Up a built stair a boot still swings around the knee.
        lane = () => {
          if (treading && stride.lanes.narrow && this.tuck <= 0.02 && (this.hills.blend > 0 || !b.way?.up))
            keep(f, i, stride, root.rotation.y, i => this.dt && stride.release(i, this.dt))
        }
      if (b.down) f.lifted = 0
      lane()
      // Twice, where the land has lifted it again.
      for (let n = 0; n < 2 && under && !b.down; n++) {
        const low = this.hills.lower(f, b, stride, root.position.y, this.points(i, _q.identity()), () => tip(f, b))
        if (n && !low) break
        // A sole that rolls over its toe takes the ankle along, to wherever it points.
        if (low) lane()
        this.hills.clear(f, under, root, this.even, this.dt, n > 0)
      }
    }
    body.position.lerp(hips, k)
    body.quaternion.slerp(_q.identity(), k)
    b.hips.quaternion.slerpQuaternions(_q.identity(), _pelvis, k)
    // The body is where the hips are, and the legs hang in it.
    this.hang(b, body, root, hips, _q.identity(), k)
    this.above.pose(b, this, this.lean, go, flow, k, clock)
  }
  /**
   * Gives a figure that its cast has posed the gait's legs, and its arms, as far as they are lent. Everything else stays as it is posed:
   * the legs hang from the hips wherever the cast has them, and the arms from its chest.
   */
  lend(b: Bones, body: Group, root: Group, want: Lent, robe: boolean, dt: number, clock: number, under: Under) {
    this.stride.lanes.own = false
    const { lent } = this,
      { arms } = want,
      [armL, armR] = typeof arms === 'number' ? [arms, arms] : arms,
      wants = { legs: want.legs, armL, armR }
    for (const part of ['legs', 'armL', 'armR'] as const)
      lent[part] += clamp(clamp(wants[part], 0, 1) - lent[part], -dt / BLEND, dt / BLEND)
    const y = root.position.y,
      { floor } = want,
      go: Going = {
        walking: Math.max(...Object.values(wants), ...Object.values(lent)) > 0,
        grounded: !want.aloft,
        rising: dt && this.weight ? (y - this.stood) / dt : 0,
        squash: 0,
        arms: [1, 1],
        robe,
        pitch: 0,
      }
    this.stood = y
    if (!go.walking) {
      this.weight = 0
      this.stride.forget()
      return
    }
    // What is lent blends by itself.
    this.weight = 1
    if (floor === undefined) this.move(root, go, dt, under.at, at => under.room(at))
    else
      this.move(
        root,
        go,
        dt,
        () => floor,
        at => at.y - floor,
        true,
      )
    this.bent = true
    const flow = this.flow(root, go),
      { legs } = lent
    if (legs) {
      const at = _at.copy(body.position)
      for (const [i, f] of this.feet.entries())
        // The pelvis is the cast's, and the legs turn in it a little toward the way they go.
        f.hip
          .copy(b[`leg${SIDES[i]}`].position)
          .applyAxisAngle(UP, this.stride.twist * 0.6 * legs)
          .applyQuaternion(body.quaternion)
          .add(at)
          .add(_hips)
      this.settle(_hips, 1)
      // Where the legs are lent in part, they hang from where the hips have got to.
      for (const f of this.feet) f.hip.addScaledVector(_hips, legs - 1)
      at.addScaledVector(_hips, legs)
      body.position.copy(at)
      this.hang(b, body, root, at, _back.copy(body.quaternion).invert(), legs)
    }
    this.above.lend(legs)
    _chest.copy(b.torso.quaternion)
    for (const [i, side] of SIDES.entries()) {
      const k = lent[`arm${side}`]
      if (k) swingArm(b, i, flow, this, _chest, 0, k * flow.work, k, clock)
    }
  }
  /**
   * Hangs the legs in a body whose hips are `at` a place, and whose turn `undo` takes back. Then the body goes where its hips are, if that is
   * not quite where the figure is.
   */
  private hang(b: Bones, body: Group, root: Group, at: Vector3, undo: Quaternion, k: number) {
    this.legs(b, at, undo, k)
    this.above.trail(this.feet, at, this.dt)
    const [x, z] = turned(this.even.x, this.even.z, -root.rotation.y)
    body.position.x += x * k
    body.position.z += z * k
  }
  /** Where a boot is, and how it is tipped: over its toe as the hips leave it behind, and on its heel as it comes down. */
  private place(i: number, b: Boot, root: Group, robe: boolean, sprint: number) {
    const f = this.feet[i],
      { run, way } = this.stride,
      ahead = clamp(way, 0, 1),
      yaw = root.rotation.y,
      size = root.scale.y,
      [x, z] = turned(b.x - root.position.x / size - this.even.x, b.z - root.position.z / size - this.even.z, -yaw),
      stiff = robe ? 0.12 : 1
    let y = b.y - root.position.y / size
    // On stairs a boot keeps clear of the hips, which are only a short leg above it, and most of all one that is behind.
    const top =
        this.high -
        (b.down ? 0 : this.low * (1 - ease(0.5, 0.9, b.u)) * (1 - ease(0.08, 0.22, z))) -
        root.position.y / size +
        mix(0.2, 0.34, b.down ? 1 : ease(0.6, 1, b.u)) -
        0.14 * ease(0.05, 0.3, z) * ease(-0.2, -0.6, this.stride.steep),
      over = y - top + 0.06
    // Keep the sole on the tread even when the builder stops with one boot a step higher.
    if (over > 0 && !this.stride.rough && this.stride.treads < 0.5 && !b.way && (this.stride.moving || b.full))
      y = top - 0.06 + 0.06 * Math.tanh(over / 0.06)
    // Swing the boot slightly out to clear the bent knee on a high step of a stair. On rough land it goes straight through.
    const around =
      !b.down && b.way?.up && !this.stride.rough
        ? (i ? 1 : -1) * 0.107 * ease(0.27, 0.42, b.to.y - b.from.y) * bump(0.12, 0.7, 0.98, b.u)
        : 0
    Object.assign(f.at, { x: x + around, y, z })
    f.heading = wrap(b.yaw - yaw)
    // How far behind the hips it is, along the boot.
    const back = (f.back = turned(x, z, -f.heading)[1])
    // Off again, from how it was tipped then.
    if (!b.down && b.u < this.gone[i]) this.left[i] = f.roll
    this.gone[i] = b.down ? 1 : b.u
    const heel = (far: number) => 0.3 * ease(0.07, 0.2, far) * (1 - 0.35 * run)
    if (this.tuck > 0.02) {
      const goal = i === this.lead ? -0.12 : -0.8
      this.left[i] += (goal * this.tuck * stiff - this.left[i]) * near(17.26, this.dt)
      f.roll = this.left[i]
    } else if (b.down)
      f.roll = this.left[i] =
        stiff * ((!this.stride.moving || b.way?.up ? 0 : heel(-back)) - ease(0.06, 0.42, back) * (0.95 + 0.15 * run))
    else {
      // The heel is thrown up behind, and by the time that the boot passes under the hips its toe has come up again.
      const kick = b.full * (mix(0.12, 0.5, run) + 0.3 * sprint) * stiff * (1 - 0.75 * Math.abs(this.stride.steep))
      f.roll =
        this.left[i] * (1 - ease(0.08, mix(0.5, 0.42, run), b.u)) -
        // Backward it is the toe that comes down first.
        kick * mix(0.35, 1, ahead) * bump(0, 0.27, mix(0.56, 0.64, run), b.u) +
        b.full * stiff * mix(-0.2, heel(0.2), clamp(0.5 + way, 0, 1)) * ease(0.62, 0.95, b.u)
      if (b.way) f.roll = this.left[i] * (1 - ease(0.02, 0.28, b.u)) + b.tip
    }
    f.hip.set((i ? 1 : -1) * HIP, 0, 0)
    tip(f, b)
  }
  /**
   * Lifts the heel of a boot that the hips are leaving, and then lowers the hips, until both legs reach. A boot that has just left the
   * ground asks for nothing: it comes along with its leg.
   */
  private settle(hips: Vector3, k: number) {
    const { boots, way } = this.stride,
      // On rough land the hips go as low as it takes, before a heel comes up.
      even = 1 - this.hills.blend,
      tilt = 0.75 * ease(0.1, -0.5, way) * even
    for (const [i, f] of this.feet.entries()) {
      // At a tall riser the heel starts to come up sooner, with the toe still planted.
      const roll = (boots[i].way?.up ? ease(-0.125, 0.085, f.back) : ease(0.02, 0.16, f.back)) * even
      if (boots[i].down) rollToReach(f, boots[i], -1, -1.2 * roll, 14, short, tip)
      // Backward the boot that is left behind is the one in front, and tips onto its heel.
      if (boots[i].down && f.back < 0) rollToReach(f, boots[i], 1, tilt * ease(0.02, 0.16, -f.back), 12, short, tip)
      if (boots[i].down) this.left[i] = f.roll
    }
    const down = Math.max(ease(-0.2, -0.6, this.stride.steep), ease(-0.05, -0.3, this.stride.grade))
    let low = 0,
      soon = 0
    for (const [i, f] of this.feet.entries()) {
      const across = (f.hip.x - f.ankle.x) ** 2 + (f.hip.z - f.ankle.z) ** 2,
        over = f.hip.y - (boots[i].down ? low : 0) - f.ankle.y - Math.sqrt(Math.max(0.05, LONG * LONG - across))
      // Gently: a knee never snaps straight.
      const more = 0.5 * (over + Math.sqrt(over * over + 0.00004 * this.stride.run + 1e-9))
      if (boots[i].down) low += more
      else soon = Math.max(soon, more * ease(mix(0.45, 0.2, down), mix(0.95, 0.85, down), boots[i].u))
    }
    // Down at once for a leg that carries, softly toward a boot that is about to land, and up again as a leg pushes.
    if (soon > this.low) this.low += (soon - this.low) * near(mix(20, 40, down), this.dt)
    else this.low *= 1 - near(mix(24, 11, ease(0.25, 0.6, Math.abs(this.stride.steep))), this.dt)
    // Down a stair a boot rather comes down a moment late than the hips fall onto it.
    if (low > this.low) this.low += (low - this.low) * mix(1, near(45, this.dt), down)
    // On the level the hips never settle by more than a little. A leg that would need it lets go of the ground.
    this.low = Math.min(
      this.low,
      mix(LOW, LOWEST, Math.max(this.stride.treads, ease(0.1, 0.4, Math.abs(this.stride.steep)))),
    )
    if (this.quit) this.low = 0
    low = this.low * k
    hips.y -= low
    for (const f of this.feet) f.hip.y -= low
  }
  /** Which way a knee points, in a space that `undo` turns to. */
  private points(i: number, undo: Quaternion) {
    const f = this.feet[i]
    turn(_q, f.heading * 0.5, 0, 0).premultiply(undo)
    _right.set(1, 0, 0).applyQuaternion(_q)
    _ahead.set(i ? 0.1 : -0.1, 0, -1).applyQuaternion(_q)
    // A knee that is drawn up on a tall rock points up, and one that kneels points down.
    const high = this.hills.blend * ease(0.25, 0.1, f.hip.y - f.ankle.y)
    if (high) _ahead.lerp(_p.subVectors(f.ankle, f.hip).applyQuaternion(undo).normalize().cross(_right).negate(), high)
    return _ahead
  }
  /** Bends both legs, in the space of a body whose place is `at` and whose turn `undo` takes back. */
  private legs(b: Bones, at: Vector3, undo: Quaternion, k: number) {
    _undo.copy(undo)
    for (const [i, side] of SIDES.entries()) {
      const f = this.feet[i]
      this.points(i, _undo)
      f.hip.sub(at).applyQuaternion(_undo)
      _ankle.copy(f.ankle).sub(at).applyQuaternion(_undo)
      bendLeg(b, side, f.hip, _ankle, f.sole.premultiply(_undo), _ahead, _right, k)
    }
  }
}
