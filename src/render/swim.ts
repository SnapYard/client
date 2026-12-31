// How somebody in the water moves: a crawl on the way somewhere, and sculling hands in one place. swim/stroke.ts has the way of the
// hands, and swim/limbs.ts bends the arms and legs to them.
import { Quaternion, Vector3, type Group } from 'three'
import type { Person } from '../core/person.ts'
import { BODY, BONES } from './body.ts'
import type { Effects } from './effects.ts'
import { straighten, type Bones } from './figure/limb.ts'
import { clamp, ease, mix, near, wrap } from './figure/math.ts'
import { kick, reachFor, SIDES } from './swim/limbs.ts'
import { blend, breath, crawl, flung, pullFor, rate, reach, scull, wade } from './swim/stroke.ts'

const TAU = 2 * Math.PI,
  Y = new Vector3(0, 1, 0),
  X = new Vector3(1, 0, 0),
  NONE = new Quaternion(),
  REST = Object.fromEntries(Object.entries(BONES).map(([n, { at }]) => [n, new Vector3().fromArray(at)])),
  [, SHOULDERS] = BODY.shoulder,
  /** The water is so far over the feet of somebody who floats, in one place and on the way: see src/core/character/water.ts. */
  UPRIGHT = 1.01,
  LEVEL = 0.8,
  /** With less water than the first a swimmer has their feet on the ground, and with more than the second none of them. */
  SHALLOW = 0.52,
  AFLOAT = 0.8,
  /** How far a body can be from the way that somebody faces, in radians. */
  TRAIL = 0.9,
  /** Where the first stroke begins: the left hand reaches ahead and the right one comes out of the water. */
  START = 0.6
const _at = new Vector3(),
  _palm = new Vector3(),
  _pole = new Vector3(),
  _body = new Quaternion(),
  _face = new Quaternion(),
  _q = new Quaternion(),
  _hand = reach(),
  _other = reach()

/** What a swimmer has to know of the moment. */
export interface Wet {
  swimming: boolean
  /** How far the water is over the feet, in the lengths of this body. */
  depth: number
  /** On their feet, with each arm so free to go with the water. */
  afoot: boolean
  arms: readonly [left: number, right: number]
  robe: boolean
  dt: number
  /** How far the head looks up. */
  pitch: number
}

/** One clock drives both arms, the roll of the body, the kick, the splashes and the sound of the strokes. */
export class Swim {
  /** How many whole cycles of both arms are done. The left arm is half a cycle behind the right one. */
  private beat = 0
  /** The angle of the hands and the legs of somebody who stays in one place. */
  private tread = 0
  /** From 0 in one place to 1 on the way. */
  private power = 0
  private speed = 0
  /** How far this has the figure, and how far the arms of somebody who wades. */
  private blend = 0
  private wading = 0
  /** From 0 on their feet in the shallows to 1 with the ground out of reach. */
  private afloat = 0
  private wet = false
  private now!: Wet
  private bent = false
  /** How fast they come down, for as long as they are in the air. */
  private fall = 0
  /** How far under a fall has taken them, below where they float, and how fast. */
  private sunk = 0
  private sinking = 0
  /** Which way they faced a moment ago, how far the body is behind that, and how fast they turn, in radians. */
  private faced = 0
  private trail = 0
  private turning = 0
  /** How high over the water each hand was a moment ago. */
  private readonly over = [0, 0]
  private ripple = false
  private sculls = false
  private beats = 0
  /** Only on the frame in which somebody falls into the water. */
  entry = false
  /** Left -1, right +1. Only on the frame in which the hand goes into the water. */
  dip = 0

  get active() {
    return this.blend > 0.04
  }
  /** How far the body is rolled about its own length. */
  roll = 0
  /** Straight limbs in their places, before anything else poses them. */
  rest(b: Bones) {
    if (!this.bent) return
    this.bent = false
    straighten(b)
    for (const n of ['legL', 'legR', 'hips'] as const) b[n].position.copy(REST[n])
    b.hips.quaternion.identity()
    b.torso.quaternion.identity()
  }

  /** Goes on by a moment. `pose` then draws it, as many times as it takes. */
  step(c: Pick<Person, 'vel' | 'yaw'>, now: Wet) {
    const { swimming, dt } = now
    this.now = now
    this.entry = this.ripple = this.sculls = false
    this.dip = this.beats = 0
    if (swimming && !this.wet) this.enter(c.yaw, now.depth)
    this.wet = swimming
    if (!swimming) this.fall = Math.max(0, -c.vel.y)
    const goal = !swimming && now.afoot ? ease(0.34, 0.68, now.depth) : 0
    this.wading += (goal - this.wading) * near(8, dt)
    if (this.wading < 0.001) this.wading = 0
    this.blend += (Number(swimming) - this.blend) * near(swimming ? 13 : 7, dt)
    if (this.blend < 0.001) this.blend = 0
    if (this.blend) this.move(c, now)
  }
  pose(b: Bones, body: Group) {
    this.roll = 0
    if (!this.blend && !this.wading) return
    this.bent = true
    if (this.wading && this.blend < 1) this.wade(b, body, this.now)
    if (this.blend) this.swim(b, body, this.now)
  }
  private enter(yaw: number, depth: number) {
    this.entry = this.fall > 3.2
    this.ripple = !this.entry
    if (!this.blend) {
      this.tread = 0
      this.beat = START
      this.power = this.speed = this.sunk = 0
      this.trail = this.turning = 0
      this.faced = yaw
      this.afloat = ease(SHALLOW, AFLOAT, depth)
    }
    this.sinking = -Math.min(6, 0.6 * Math.max(0, this.fall - 1.5))
  }
  /** Moves the clocks on. */
  private move(c: Pick<Person, 'vel' | 'yaw'>, { dt, swimming, depth }: Wet) {
    if (!dt) return
    this.afloat += (ease(SHALLOW, AFLOAT, depth) - this.afloat) * near(6, dt)
    // Only what goes ahead is swum. To a side or back they tread.
    const ahead = Math.max(0, -c.vel.x * Math.sin(c.yaw) - c.vel.z * Math.cos(c.yaw))
    this.speed += (ahead - this.speed) * near(8, dt)
    this.power += (ease(0.35, 2.7, this.speed) * (1 - ease(-0.02, -0.2, this.sunk)) - this.power) * near(5, dt)
    const flick = this.kicks,
      // The hands wait ahead of somebody who does not get anywhere.
      go = dt * rate(this.speed) * ease(0.02, 0.3, this.power)
    this.beat += go
    if (this.power < 0.02) this.beat = START
    const was = this.tread
    this.tread += dt * (2.7 + 1.2 * Math.min(1, Math.hypot(c.vel.x, c.vel.z)))
    if (swimming && this.power < 0.4) this.sculls = Math.floor(was / TAU) !== Math.floor(this.tread / TAU)
    if (swimming && this.power > 0.6 && this.kicks !== flick) this.beats = this.kicks % 2 ? 1 : -1
    // A fall takes them under, and the water brings them up again.
    this.sinking += (-60 * this.sunk - 9 * this.sinking) * dt
    this.sunk += this.sinking * dt
    // The body comes around after the head and the arms.
    const turned = wrap(c.yaw - this.faced)
    this.faced = c.yaw
    this.turning += (clamp(turned / dt, -5, 5) - this.turning) * near(7, dt)
    this.trail = clamp((this.trail - turned) * (1 - near(6.5, dt)), -TRAIL, TRAIL)
  }
  /** Each leg comes down three times while either arm goes around once. */
  private get kicks() {
    return Math.floor(this.beat * 6)
  }

  private swim(b: Bones, body: Group, now: Wet) {
    const { blend: k, power: p, turning, trail, afloat } = this,
      { depth, pitch, robe } = now,
      vigor = ease(3.5, 4.7, this.speed),
      around = TAU * this.beat,
      // Close to level at speed, and up on the feet where there is ground under them.
      lean = mix(mix(0.12, 0.5, p), mix(0.12 + 0.03 * Math.sin(this.tread), 1.27 + 0.05 * vigor, p), afloat),
      // Toward the arm that pulls, and into a bend.
      roll = p * ((0.4 + 0.17 * vigor) * Math.sin(around) * mix(0.5, 1, afloat) - clamp(0.13 * turning, -0.4, 0.4)),
      bob = mix(0.03 * Math.sin(2 * this.tread), 0.012 * Math.cos(2 * around), p),
      still = clamp(depth, SHALLOW, mix(UPRIGHT, LEVEL, Math.min(1, this.speed / 3.35))),
      sunk = -0.045 * p + bob + this.sunk
    _face.setFromAxisAngle(Y, trail)
    _body.copy(_face).multiply(_q.setFromAxisAngle(X, -lean)).multiply(_q.setFromAxisAngle(Y, roll))
    // The shoulders are where the water has them, and the body hangs from there.
    _at
      .set(0, mix(SHOULDERS * Math.cos(lean) - 0.05 * p, still + sunk, afloat), -0.3 * Math.sin(lean))
      .applyQuaternion(_face)
    _at.addScaledVector(_palm.set(0, SHOULDERS, 0).applyQuaternion(_body), -1)
    body.position.lerp(_at, k)
    body.quaternion.slerp(_body, k)
    this.roll = roll * k

    b.torso.position.lerp(REST.torso, k)
    b.torso.quaternion.slerp(NONE, k)
    this.head(b, lean, roll, pitch, k)
    this.legs(b, lean, roll, vigor, afloat, robe, k)
    this.arms(b, body, depth, lean, vigor, afloat, k)
  }
  /** The face is low and looks where they go. It stays level while the body rolls, turns ahead of it in a bend, and to a side for air. */
  private head(b: Bones, lean: number, roll: number, pitch: number, k: number) {
    const { power: p, turning, trail } = this,
      air = breath(this.beat) * p,
      side =
        -0.75 * air + clamp(0.09 * turning, -0.3, 0.3) - 0.45 * trail + 0.14 * (1 - p) * Math.sin(0.31 * this.tread)
    _q.setFromAxisAngle(Y, -roll).multiply(_face.setFromAxisAngle(X, lean * mix(1, 0.72, p) + pitch * 0.2))
    b.head.quaternion.slerp(_q.multiply(_face.setFromAxisAngle(Y, side)), k)
    b.head.position.lerp(REST.head, k)
  }
  private legs(b: Bones, lean: number, roll: number, vigor: number, afloat: number, robe: boolean, k: number) {
    const { power: p, tread, beat, turning } = this,
      swims = p * afloat,
      wide = robe ? 0.45 : 1,
      beatSize = (0.17 + 0.08 * vigor) * wide
    // The hips roll less than the shoulders do.
    _face.setFromAxisAngle(Y, -0.45 * roll)
    b.hips.quaternion.slerp(_face, k)
    b.hips.position.lerp(REST.hips, k)
    for (const [i, side] of SIDES.entries()) {
      const s = i ? 1 : -1,
        at = TAU * 3 * beat + (i ? 0 : Math.PI),
        step = tread + (i ? 0 : Math.PI),
        // In one place they pedal. In the shallows they look for the ground.
        hip = mix(
          0.42 + 0.3 * wide * Math.sin(step),
          lean * 0.95 + 0.35 * wide * Math.sin(TAU * beat + (i ? Math.PI : 0)),
          p * (1 - afloat),
        ),
        knee = mix(0.72 + 0.36 * Math.cos(step), 0.75, p * (1 - afloat))
      kick(
        b,
        i,
        mix(hip, 0.02 + beatSize * Math.sin(at), swims),
        mix(knee * wide, (0.24 + 0.2 * Math.cos(at + Math.PI / 2 - 0.7)) * wide, swims),
        mix(0.35, 0.85 + 0.22 * Math.cos(at - 0.5), swims),
        mix(0.13, 0.035, swims) * wide + s * clamp(-0.05 * turning, -0.2, 0.2) * swims,
        k,
      )
      _palm.copy(REST[`leg${side}`]).applyQuaternion(_face)
      b[`leg${side}`].position.lerp(_palm, k)
    }
  }
  private arms(b: Bones, body: Group, depth: number, lean: number, vigor: number, afloat: number, k: number) {
    const { power: p, turning } = this,
      pull = pullFor(this.speed),
      up = ease(-0.03, -0.22, this.sunk)
    _face.setFromAxisAngle(Y, this.trail)
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1,
        u = this.beat + (i ? 0 : 0.5)
      scull(this.tread, _hand)
      if (p > 0.001) blend(_hand, crawl(u - Math.floor(u), pull, vigor, _other), p)
      if (up) blend(_hand, flung(_other), up)
      // Over the ground there is no room to pull as deep.
      if (_hand.y < -0.1) _hand.y = -0.1 + (_hand.y + 0.1) * mix(0.4, 1, afloat)
      // The hands reach into a bend.
      const bend = clamp(-0.07 * turning, -0.16, 0.16) * p * Math.max(0, _hand.z / 0.43),
        // Of the shoulders, which are ahead of the middle.
        z = -0.3 * Math.sin(lean) - _hand.z
      _palm.set(s * _hand.x + bend, depth + _hand.y, z).applyQuaternion(_face)
      _pole.set(s * _hand.out, _hand.up, -_hand.on).applyQuaternion(_face)
      b[SIDES[i] === 'L' ? 'armL' : 'armR'].position.lerp(REST[`arm${SIDES[i]}`], k)
      reachFor(b, body, i, _palm, _pole, _hand.palm, k)
      if (this.wet && p > 0.4 && this.over[i] >= 0 && _hand.y < 0 && _hand.z > 0.1) this.dip = s
      this.over[i] = _hand.y
    }
  }
  /** Up to the waist in water the arms are lifted onto it, and begin to work. */
  private wade(b: Bones, body: Group, { depth, arms, robe }: Wet) {
    const swing = clamp(b.legL.rotation.x * (robe ? 2 : 1.2), -1, 1)
    for (let i = 0; i < 2; i++) {
      const k = this.wading * arms[i] * 0.85,
        s = i ? 1 : -1
      if (!k) continue
      wade(i ? swing : -swing, _hand)
      _palm.set(s * _hand.x, Math.max(depth, 0.45) + _hand.y, -_hand.z)
      _pole.set(s * _hand.out, _hand.up, -_hand.on)
      reachFor(b, body, i, _palm, _pole, _hand.palm, k)
    }
  }

  splash(b: Bones, root: Group, fx: Effects, t: number) {
    if (!this.wet) return
    if (this.dip) fx.splash(_at.setFromMatrixPosition(b[this.dip > 0 ? 'handR' : 'handL'].matrixWorld), t, 'hand')
    if (this.beats) fx.splash(_at.setFromMatrixPosition(b[this.beats > 0 ? 'bootR' : 'bootL'].matrixWorld), t, 'kick')
    if (this.sculls)
      for (const side of SIDES) fx.splash(_at.setFromMatrixPosition(b[`hand${side}`].matrixWorld), t, 'scull')
    if (this.entry || this.ripple)
      fx.splash(_at.setFromMatrixPosition(root.matrixWorld), t, this.entry ? 'plunge' : 'ripple')
  }
}
