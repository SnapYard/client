// How the hips ride over rough land. The boots are those of figure/stride.ts, which stay where they are planted: this only says how high
// the hips go over them, for the knee that carries to keep a soft bend while both legs reach.
import { Vector3, type Group, type Quaternion } from 'three'
import { BODY } from '../body.ts'
import { rollToReach } from './foot.ts'
import type { Under } from './ground.ts'
import { kneeOf, LONG, SHIN, THIGH } from './limb.ts'
import { clamp, ease, mix } from './math.ts'
import type { Boot, Stride } from './stride.ts'

/** How far the knee that carries is bent on uneven land, in degrees. From 0, which is straight, to about 20. */
export const SOFT = 18

/** The length from the hip to the ankle over a knee that is bent by so many degrees. */
const reach = (bend: number) =>
    Math.min(LONG, Math.sqrt(THIGH * THIGH + SHIN * SHIN + 2 * THIGH * SHIN * Math.cos((bend * Math.PI) / 180))),
  CARRIES = reach(SOFT),
  /** A leg that is far ahead of the hips or behind them reaches out more. */
  REACHES = reach(SOFT / 3),
  /** No knee that carries is folded more than this. */
  FOLDED = reach(105),
  TUCKED = reach(125),
  SMALL = reach(140),
  /** The hips do not sink closer to the height of the feet than this, for a boot that is left below. */
  LEAST = 0.25,
  /** How far ahead of the hips a boot is about to land. */
  AHEAD = 0.17,
  /** The hips go up and down no faster than this, in meters a second. */
  RISES = [0.72, 2.7],
  FALLS = 3,
  /** They see it coming, and mostly go down no faster than this. */
  GENTLY = 0.7,
  /** A step over even land ends so far ahead, and the heel that comes down first has the ankle this much higher. */
  FIRST = 0.24,
  STRIKE = 0.03,
  /** They never stay behind by more than this on the way down. */
  LAGS = 0.45,
  /** A heel comes up so much less for somebody who brakes hard. */
  BRAKES = 0.3,
  /** They look so many seconds ahead, but not past the moment when a leg that is left behind leaves the ground, and a little. */
  SOONS = [0.04, 0.08, 0.14, 0.2],
  ROOM = 0.05,
  /** On the move they are carried this much lower than somebody stands, at a walk and at a jog, and so go up and down less. */
  LOWER = [0.018, 0.04],
  /** A boot that the land has lifted comes down again no faster than this, in meters a second. */
  SINKS = 5,
  /** A boot that is farther than this from under its hip only holds the hips down. */
  LOST = 0.3,
  /** Farther than this and it goes at once. */
  GONE = 0.42,
  /** How far a heel comes up for the toe to stay where it is. */
  HEEL = 1.15

/** A leg in the space of the figure: where it hangs from, and where its boot is. */
export interface Leg {
  at: { x: number; y: number; z: number }
  hip: Vector3
  ankle: Vector3
  sole: Quaternion
  back: number
  roll: number
  /** How far the land has lifted its boot in the air. */
  lifted: number
}
const POINTS = [-BODY.heelEdge, -0.08, -0.045, 0, 0.045, 0.09, 0.135, BODY.toe],
  _p = new Vector3(),
  _knee = new Vector3(),
  _hip = new Vector3(),
  _was = new Vector3(),
  FORWARD = new Vector3(0, 0, -1),
  upTo = (long: number, across: number) => Math.sqrt(Math.max(0.0025, long * long - across * across)),
  across = (f: Leg) => Math.hypot(f.hip.x - f.ankle.x, f.hip.z - f.ankle.z)

export class Hills {
  /** From 0 to 1: on rough land. */
  blend = 0
  /** For how long there has been land under the feet. */
  private firm = 0
  /** The height of the hips in the world, and how fast it goes up. */
  private high = NaN
  private climb = 0
  /** Where they were put the last time. */
  private at = NaN
  /** How much lower they go for legs that lately did not reach. */
  private sag = 0

  /** Off the ground, or taken up by anything else, nothing is left of it at once. */
  leave() {
    this.blend = this.firm = this.climb = this.sag = 0
    this.high = this.at = NaN
  }
  /**
   * Whether this is rough land, by the places of the boots: the body also goes up and down where the land does not. It ends after a meter
   * of even land, and not while somebody stands on a level patch of a hill.
   */
  private look(under: Under | undefined, { steep, treads, speed, boots }: Stride, y: number, dt: number) {
    // A boot in the air counts where it is to land, not where it is: every step on a level floor is lifted.
    const [l, r] = boots.map(b => (b.down ? b.y : b.to.y)),
      off = Math.max(Math.abs(l - y), Math.abs(r - y)),
      // Up the face of a tall rock there is nothing under the middle of the body for a while. Built stairs are not land.
      land = !!under && (!!under.land || (!under.built && this.blend > 0 && off > 0.2)),
      apart = off > 0.03 || Math.abs(l - r) > 0.065,
      hilly = treads > 0.15 || Math.abs(steep) > 0.1 || boots.some(b => b.way),
      // Those may still be of a stair that somebody has just left, or of a fall. They do not begin it at once.
      uneven = land && (apart || (hilly && (this.blend > 0 || this.firm > 0.6)))
    this.firm = land ? this.firm + dt : 0
    this.blend = clamp(this.blend + (uneven ? 14 : land ? -speed : -7) * dt, 0, 1)
    return land
  }
  /**
   * How much higher the hips go than they are, with the figure's feet at the height `y`. `tip` lays a sole down again whose `roll` has
   * changed.
   */
  ride(
    under: Under | undefined,
    stride: Stride,
    legs: readonly Leg[],
    y: number,
    dt: number,
    tip: (i: number) => void,
  ) {
    const land = this.look(under, stride, y, dt),
      { boots, run } = stride,
      mid = (legs[0].hip.y + legs[1].hip.y) / 2,
      now = y + mid,
      rises = mix(RISES[0], RISES[1], Math.max(run, ease(0.2, 0.5, Math.abs(stride.grade))))
    // The ordinary walk has the hips again as soon as they are where it wants them.
    if (!this.blend && under && Math.abs(this.high - now) < 1 && Math.abs(this.at - now) > 0.03) this.blend = 1e-3
    if (!this.blend) {
      this.high = NaN
      this.at = now
      return 0
    }
    if (!(Math.abs(now - this.high) < 1)) {
      // From where they were a moment ago.
      this.high = this.at = Math.abs(now - this.at) < 0.4 ? this.at : now
      this.climb = 0
    }
    // Down a steep side the body may go faster than that, and takes them along.
    this.high = Math.min(this.high, now + LAGS)
    this.at = Math.min(this.at, now + LAGS)
    const goal = land ? (stride.line ? this.along(stride, legs, y, dt) : this.goal(stride, legs, y)) : now,
      off = goal - (this.high + this.climb * dt),
      quick = Math.exp(-(off > 0 ? 14 : mix(15, 22, run)) * dt),
      was = this.high
    this.high += this.climb * dt + off * (1 - quick * quick)
    this.climb += dt ? (off * (1 - quick) ** 2) / dt : 0
    this.high = clamp(this.high, was - FALLS * dt, was + rises * dt)
    const at = (i: number, long: number) => y + legs[i].ankle.y + upTo(long, across(legs[i])) + mid - legs[i].hip.y,
      lacks = (_: Leg, i: number) => at(i, LONG) < this.high,
      folds = (_: Leg, i: number) => at(i, FOLDED) > this.high && at(i, LONG) > this.high + 0.05,
      rolled = (_: Leg, i: number) => tip(i)
    let top = Infinity,
      floor = -Infinity
    for (const [i, f] of legs.entries()) {
      if (!boots[i].down) {
        floor = Math.max(floor, at(i, SMALL))
        continue
      }
      // The heel comes up for a leg that is left behind, and the toe stays.
      if (f.back > 0) rollToReach(f, i, -1, -HEEL * ease(0, 0.12, f.back), 16, lacks, rolled)
      // It stays lower where the knee would fold up for it.
      rollToReach(f, i, 1, -0.06, 16, folds, rolled)
      // A boot that the hips cannot come down to in time leaves the ground, or one that would fold up the other leg.
      const mate = boots[1 - i],
        // At a run a leg that is drawn out behind pushes off, before it draws the hips down.
        off = f.back > 0.3 && run > 0.5 ? this.at - 0.02 : -Infinity,
        // Backward it is the boot in front that is left.
        left = stride.way < 0 ? -f.back : f.back,
        kneels = f.back > 0.25 && f.roll < -0.3 && this.kneels(f, this.high - y - mid),
        low = mate.down || left < LOST ? -Infinity : mate.to.y + BODY.ankle + TUCKED
      if (dt && (across(f) > GONE || kneels || at(i, LONG) < Math.max(this.at - FALLS * dt, y + LEAST, low, off)))
        stride.release(i, dt)
      else {
        top = Math.min(top, at(i, LONG))
        floor = Math.max(floor, at(i, FOLDED))
      }
    }
    // Where one stands too far above the other for both legs, the one that is left behind goes, or at rest the higher one first.
    if (dt && boots[0].down && boots[1].down && Math.max(at(0, TUCKED), at(1, TUCKED)) > top) {
      const high = at(0, TUCKED) > at(1, TUCKED) ? 0 : 1,
        // One that has just found no better place leaves it to the other one to come to it.
        i = stride.moving ? (legs[0].back > legs[1].back ? 0 : 1) : boots[high].age < 0.3 ? 1 - high : high
      stride.release(i, dt)
      top = at(1 - i, LONG)
      floor = at(1 - i, FOLDED)
    }
    this.high = Math.max(Math.min(clamp(floor, this.high, was + rises * dt), top), y + LEAST)
    if (dt) this.climb = clamp(this.climb, (this.high - was) / dt - 0.6, (this.high - was) / dt + 0.6)
    // The ordinary walk may have the hips elsewhere. They get there no faster either.
    const to = mix(now, this.high, ease(0, 1, this.blend))
    this.at = Math.max(Math.min(clamp(to, this.at - FALLS * dt, this.at + rises * dt), top), y + LEAST)
    return this.at - now
  }
  /** Whether the heel of a boot on the ground is above its knee, for hips that are `up` higher. It is time to push off. */
  private kneels(f: Leg, up: number) {
    const heel = _p.set(0, -BODY.ankle, BODY.heelEdge).applyQuaternion(f.sole).add(f.ankle).y
    _hip.copy(f.hip).y += up
    return heel > kneeOf(_hip, f.ankle, FORWARD, _knee).y
  }
  /** Whether the hips are low enough for a boot to come down at a place that is `far` from under them. */
  reaches(y: number, far: number) {
    return !(this.blend > 0.5 && y + BODY.ankle + upTo(LONG, far) < this.at - 0.04)
  }
  /**
   * A heel is thrown up no higher than on the level at this speed, over the higher of its two places, and not above its knee. Whoever
   * brakes throws it up less.
   */
  lower(f: Leg, { from, to }: Boot, { speed, push }: Stride, y: number, ahead: Vector3, tip: () => void) {
    if (this.blend < 0.5) return false
    const most = Math.max(from.y, to.y) - y + 0.292 + 0.0025 * speed * speed - BRAKES * ease(-0.1, -0.5, push)
    for (let n = 0; n < 5; n++) {
      const heel = _p.set(0, -BODY.ankle, BODY.heelEdge).applyQuaternion(f.sole).add(f.ankle).y,
        over = heel - Math.min(most, kneeOf(f.hip, f.ankle, ahead, _knee).y)
      if (over < 0.002) return n > 0
      if (f.roll < 0) f.roll = Math.min(0, f.roll + over / 0.25)
      else f.at.y -= over
      tip()
    }
    return true
  }
  /** Keeps a boot in the air within reach of its leg, and its sole above the land. */
  clear(
    f: Leg,
    under: Under,
    { position: at, rotation }: Group,
    even: { x: number; z: number },
    dt: number,
    again: boolean,
  ) {
    if (!this.blend) return
    const { ankle, hip } = f,
      far = ankle.distanceTo(hip)
    _was.copy(ankle)
    if (far > LONG) ankle.lerpVectors(hip, ankle, LONG / far)
    // No knee folds up altogether: under low hips the boot goes by below them, as near to the land as it may.
    const side = ankle.x - hip.x,
      z = ankle.z - hip.z
    ankle.y = Math.min(ankle.y, hip.y - Math.sqrt(Math.max(0, SMALL * SMALL - side * side - z * z)))
    const s = Math.sin(rotation.y),
      c = Math.cos(rotation.y)
    let into = 0
    for (const p of POINTS) {
      _p.set(0, -BODY.ankle, -p).applyQuaternion(f.sole).add(ankle)
      const y = under.at(at.x + even.x + c * _p.x + s * _p.z, at.z + even.z + c * _p.z - s * _p.x, at.y),
        need = y === null ? 0 : y + 0.004 - at.y - _p.y
      if (need < 0.5) into = Math.max(into, need)
    }
    // Off the side of a bush or a rock it comes down as fast as a leg does, and not at once.
    const up = again ? into : Math.max(into, f.lifted - SINKS * dt)
    f.lifted = again ? f.lifted + into : up
    ankle.y += up
    // Whoever tips the sole again finds it here.
    f.at.x += ankle.x - _was.x
    f.at.y += ankle.y - _was.y
    f.at.z += ankle.z - _was.z
  }
  /** On the move they go along the line over the places where the boots stand and land, and not up and down with each of them. */
  private along({ line, boots, speed }: Stride, legs: readonly Leg[], y: number, dt: number) {
    const { y: base, grade } = line!,
      high = base + BODY.ankle + CARRIES - mix(LOWER[0], LOWER[1], ease(1.6, 3.6, speed))
    let most = Infinity
    for (const [i, f] of legs.entries()) {
      const b = boots[i]
      if (b.down) {
        // Where the leg will be in a moment, over a heel that comes up, until it pushes off.
        const far = across(f),
          mate = boots[1 - i],
          left = mate.down ? 0 : (1 - mate.u) * mate.secs
        for (const soon of SOONS) {
          if (f.back > 0 && soon > left + ROOM) break
          const back = f.back + speed * soon,
            heel = 0.12 * ease(0.08, 0.3, back),
            out = f.back > 0 ? Math.max(far, Math.min(0.26, far + speed * soon)) : Math.max(0, far - speed * soon)
          most = Math.min(most, y + f.ankle.y + heel + upTo(LONG, Math.max(0, out - heel * 0.6)) + GENTLY * soon)
        }
      } else if (b.u > 0.02)
        most = Math.min(
          most,
          Math.max(b.to.y, y - 0.2) +
            BODY.ankle +
            (b.way ? upTo(LONG, Math.min(0.3, b.way.ahead + 0.05)) : upTo(LONG, FIRST) + STRIKE) +
            GENTLY * (1 - b.u) * b.secs,
        )
    }
    this.sag = Math.max(this.sag - mix(0.35, 3, ease(0.03, 0.15, Math.abs(grade))) * dt, Math.min(0.25, high - most), 0)
    return high - this.sag
  }
  /** Where the hips want to be: as high as the leg that has the least room lets them, and down in time for a boot that is about to land. */
  private goal({ boots, moving }: Stride, legs: readonly Leg[], y: number) {
    let stand = Infinity,
      land = Infinity,
      late = -1
    for (const [i, f] of legs.entries()) {
      const b = boots[i],
        far = across(f)
      if (b.down) stand = Math.min(stand, y + f.ankle.y + upTo(mix(CARRIES, REACHES, ease(0.08, 0.3, far)), far))
      else if (b.u > late) {
        // Of two in the air, the one that lands next.
        late = b.u
        land = b.to.y + BODY.ankle + upTo(REACHES, mix(AHEAD, Math.max(AHEAD, far), ease(0.5, 0.9, late)))
      }
    }
    const soon = ease(0.25, 0.9, late)
    // In a leap the hips do not come down before the feet do.
    if (stand === Infinity) return clamp(land, y + (moving ? 0.4 : 0.2), y + 0.7)
    return land < stand ? mix(stand, land, soon) : stand
  }
}
