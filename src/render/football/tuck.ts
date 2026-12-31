import { MathUtils, Matrix4, Quaternion, Vector3, type Object3D } from 'three'
import { untilHit } from '../../core/football/cover.ts'
import { back, clamp, loose, qb, throwing, touchdown, type Field } from '../../core/football/field.ts'
import { rest } from '../../core/football/moments.ts'
import { danceTime } from './celebrate.ts'
import { AROUND, bring, hold, layPalm, leather, lies } from './hands.ts'
import type { Bones } from './rig.ts'
import type { Stance } from './technique.ts'

// How a runner carries the ball. In the open it is tucked away under one arm: high against the pads, one point in the palm and the
// forearm along it. When a tackle is coming the other hand goes over the top, and both stay on through the hit and the fall.

type Three = [x: number, y: number, z: number]
/** Where the ball is on the chest: from its middle to the side of the arm that has it, up from the shoulders, and ahead. `point` is
 * where the end in the hand points. The palms lie where the leather faces `under` and `over`. All of it turns with the chest. */
interface Hold {
  at: Three
  point: Three
  under: Three
  over: Three
}
const ONE: Hold = {
    at: [0.088, -0.07, -0.325],
    point: [0.781, -0.613, -0.119],
    under: [0.831, -0.444, -0.335],
    over: [-0.503, 0.598, -0.624],
  },
  BOTH: Hold = {
    at: [0.043, -0.09, -0.317],
    point: [0.651, -0.752, 0.11],
    under: [0.641, -0.731, -0.233],
    over: [-0.503, 0.598, -0.624],
  }
/** Flat on the turf with the ball under the chest, the ball lies level and the palms are at its sides, with the ends of the fingers on
 * the turf. */
const FLAT: Hold = {
  at: [0.05, -0.09, -0.317],
  point: [0.72, -0.69, 0],
  under: [0.76, -0.5, 0.22],
  over: [-0.95, 0, 0.25],
}
/** Deeper chests than the plain one push the ball out by this much of the difference. */
const CHEST = 0.17
/** From the one, a chest that faces down this much starts to be flat on the turf, and with the other it is. */
const PRONE = [0.8, 0.98] as const
/** Cover up this many seconds before the hit, get ready for it this many before, and stay covered for this long after nobody is coming any more. */
const SOON = 0.3,
  EARLY = 0.6,
  CALM = 0.12
/** The hand is busy with something else, such as the balance in a slide, or both are. */
const FENDS = ['juke', 'power', 'through', 'slide'],
  DIVES = ['layout', 'dive'],
  HANDLES = ['throw', 'give', 'kneel', 'spike', 'holder', 'kick']

const ease = (n: number) => MathUtils.smoothstep(n, 0, 1)
const m = new Matrix4(),
  x = new Vector3(),
  y = new Vector3(),
  z = new Vector3(),
  out = new Vector3(),
  over = new Vector3(),
  p = new Vector3(),
  goal = { center: new Vector3(), turn: new Quaternion() },
  was = { center: new Vector3(), turn: new Quaternion() }
/** A direction or place between the two holds, on the chest as it is turned, and `flat` of the way to the one on the turf. */
function between(key: keyof Hold, k: number, flat: number, side: number, b: Bones, to: Vector3) {
  to.fromArray(ONE[key]).lerp(p.fromArray(BOTH[key]), k).lerp(p.fromArray(FLAT[key]), flat)
  to.x *= side
  return to.applyQuaternion(b.torso.quaternion)
}
function lay(k: number, flat: number, side: number, b: Bones, at: Vector3, turn: Quaternion) {
  const { scale, quaternion } = b.torso
  at.fromArray(ONE.at).lerp(p.fromArray(BOTH.at), k).lerp(p.fromArray(FLAT.at), flat)
  const high = at.y
  at.set(at.x * side * scale.x, 0, at.z - CHEST * (scale.z - 1)).applyQuaternion(quaternion)
  at.y += b.armR.position.y + high
  between('point', k, flat, side, b, z).normalize()
  // The laces face away from the chest.
  y.set(0, 0, -1).applyQuaternion(quaternion)
  y.addScaledVector(z, -y.dot(z)).normalize()
  turn.setFromRotationMatrix(m.makeBasis(x.crossVectors(y, z), y, z))
}

/** The ball under a runner's arm, and how far they have it covered. */
export class Tuck {
  /** Where the ball is and how it is turned, in the player's own space. */
  readonly center = new Vector3()
  readonly turn = new Quaternion()
  private held = 0
  private covered = 0
  private calm = CALM
  private looms = 0
  /** From 0, the ball is in a hand that does something else with it, to 1. */
  get tucked() {
    return ease(this.held)
  }
  /** From 0, one hand is on the ball, to 1. */
  get cover() {
    return ease(this.covered) * this.tucked
  }
  /** From 0, there is room to run, to 1, somebody is about to be there: the other arm stops swinging and comes to the front. */
  get looming() {
    return ease(this.looms)
  }
  update(s: Field, i: number, dt: number, reset: boolean, display: boolean) {
    const { move, action } = s.players[i],
      dead = s.phase === 'dead',
      stop = dead ? rest(s) - s.left : 0
    const holds = s.carrier === i && !s.flight && !loose(s),
      busy =
        throwing(s, i) ||
        // Whoever dives with it holds it out ahead until they land.
        (DIVES.includes(move) && action > stop) ||
        HANDLES.includes(move) ||
        (s.exchange && (i === qb(s) || i === back(s))),
      dance = s.phase === 'over' || (dead && touchdown(s) && danceTime(s, stop) > 0),
      tucks = display || (holds && !busy && !dance),
      // The whistle keeps on the ball whichever hands are on it.
      fends = FENDS.includes(move) && !(dead && this.calm < CALM)
    if (!holds || display || fends) this.calm = CALM
    else if (s.phase === 'live')
      this.calm = move === 'grounded' || untilHit(s) < SOON ? 0 : reset ? CALM : this.calm + dt
    // Whoever went down with both hands on it gets up with both on it.
    else if (!dead || stop > 1.45) this.calm = CALM
    const wary = this.calm < CALM,
      looms = wary || (holds && !display && !fends && s.phase === 'live' && untilHit(s) < EARLY)
    if (reset) {
      this.held = +tucks
      this.covered = +wary
      this.looms = +looms
      return
    }
    this.looms = clamp(this.looms + (looms ? dt / 0.24 : -dt / 0.4), 0, 1)
    this.held = holds || display ? clamp(this.held + (tucks ? dt / 0.2 : -dt / (dance ? 0.24 : 0.15)), 0, 1) : 0
    this.covered = clamp(this.covered + (wary ? dt / 0.19 : -dt / (fends ? 0.09 : 0.32)), 0, 1)
  }
  /** What the rest of the body does about it: the chest squares up over the ball and the head goes down. `open` is how far the arms
   * may bend: not while they reach for a catch. */
  brace(a: Stance, side: number, open = 1) {
    const k = this.cover,
      // The ball lies in the crook of a bent arm, which closes around it once it is nearly there. On the ground there is
      // no room for that.
      crook = 0.95 * MathUtils.smoothstep(this.held, 0.35, 1) * open * (1 - a.dive),
      // The arm that comes over it is straight before it gets there.
      still = 1 - k
    if (side < 0) {
      a.elbowL = crook
      a.elbowR *= still * open
    } else {
      a.elbowR = crook
      a.elbowL *= still * open
    }
    a.nod -= 0.12 * k
    a.hip += 0.03 * k
    a.twist *= 1 - 0.5 * k
  }
  /** Puts the ball in its place and the palms on it. `across` runs from 0 to 1 while it goes over from the other side. The hand that
   * has the ball leads all the way, from the pose's own arm and back to it, so that the ball never leaves the palm. */
  fit(s: Field, b: Bones, body: Object3D, across: number) {
    const side = s.tuck,
      { cover, center, turn } = this,
      swaps = across < 1,
      // Halfway across both hands are on it, and the other one has it from there.
      first = swaps && across < 0.5 ? -side : side,
      k = swaps ? MathUtils.lerp(1, this.tucked, ease(Math.abs(2 * across - 1))) : this.tucked,
      [arm, hand] = first < 0 ? [b.armL, b.handL] : [b.armR, b.handR],
      // How far the chest faces the turf.
      flat = MathUtils.smoothstep(-p.set(0, 0, -1).applyQuaternion(body.quaternion).y, ...PRONE)
    // The shoulders come forward around it.
    for (const at of [-1, 1])
      (at < 0 ? b.armL : b.armR).position.add(
        p
          .set(-0.03 * at, 0, -0.045)
          .multiplyScalar(cover)
          .applyQuaternion(b.torso.quaternion),
      )
    hold(arm, hand, first, this)
    if (k > 0) {
      lay(cover, flat, side, b, goal.center, goal.turn)
      if (swaps) {
        const t = ease(across)
        lay(cover, flat, -side, b, was.center, was.turn)
        goal.center.lerp(was.center, 1 - t)
        goal.center.addScaledVector(p.set(0, 0, -0.05).applyQuaternion(b.torso.quaternion), Math.sin(Math.PI * t))
        goal.turn.slerp(was.turn, 1 - t)
      }
      bring(arm, hand, first, this, goal, between('under', cover, flat, first, b, out).normalize(), k)
      // The other hand comes to it or leaves it, or covers it all the while and slides around.
      const t = swaps ? ease(first === side ? 2 * across - 1 : across / 0.35) : 1,
        covers = between('over', cover, flat, first, b, over)
      if (swaps) covers.lerp(between('under', cover, flat, -first, b, out), first === side ? 1 - t : t)
      this.grip(b, -first, covers, Math.max(cover, first === side ? k * (1 - t) : k * t))
    }
    center.applyQuaternion(body.quaternion).add(body.position)
    turn.premultiply(body.quaternion)
    // Whoever falls on the ball lies on it, not through it.
    const under = Math.max(0, lies(turn) - center.y) * k
    body.position.y += under
    center.y += under
  }
  /** Lays the palm of the hand that comes to help where the leather faces `way`. */
  private grip(b: Bones, hand: number, way: Vector3, k: number) {
    if (k <= 0) return
    // On the way there and back it goes around the ball, not through it.
    leather(this.turn, way.normalize(), p)
      .add(this.center)
      .addScaledVector(way, AROUND * Math.sqrt(1 - k))
    layPalm(hand < 0 ? b.armL : b.armR, hand < 0 ? b.handL : b.handR, hand, p, way, k)
  }
}
