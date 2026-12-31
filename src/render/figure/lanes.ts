// Legs do not go off to a side. Each has a narrow lane under its own hip, in which its boot stands, swings and lands, and its toe points
// where the hips do. All of this looks from the hips, `side` is -1 for the left leg and 1 for the right one, and `h` has the legs' yaw.
import type { Boot, Ground, Hips, Spot } from './boot.ts'
import { seat } from './boot.ts'
import { clamp, ease, mix, near, turned, wrap } from './math.ts'

/** Boots at rest are this far from the middle. */
export const APART = 0.108
/**
 * A boot goes no farther out from under its hip than this, nor in toward the other one. On the level and straight ahead it goes 50 mm out
 * and 20 mm in. A deliberate step to a side takes the second one of each.
 */
const OUTWARD = [0.06, 0.24],
  INWARD = [0.045, 0.07],
  /** But none is set down so far in. */
  LANDS = 0.03,
  /** Hips sway over the leg that carries. From here a boot stays in its lane while they do, and while they go around over it in a bend. */
  MID = 0.012,
  /** How far a boot may point aside from the hips, in radians, in the air and on the ground. */
  ASKEW = 0.33,
  TWISTED = 0.35,
  /** For so many seconds after a slide along a wall there are no lanes yet. */
  OPEN = 0.5,
  /** Hips move over a boot no farther than this, or for somebody who leans, and so many meters a second. */
  SHIFTS = 0.03,
  LEANS = 0.2,
  /** So many times as far out is a boot then. */
  WIDE = 6,
  SHIFTING = 0.4,
  /** Boots of somebody who goes sideways slowly stay this far apart: they step up to each other, and never cross. */
  BESIDE = 0.17

/** How the hips move. */
interface Moves {
  vx: number
  vz: number
  speed: number
  turn: number
  duty: number
  rate: number
}
type Way = { x: number; z: number }
/** Where the legs head. */
interface Heads extends Moves {
  twist: number
  way: number
  rough: boolean
  wish: Way | null
}
const other = (mate: Boot) => (mate.down ? mate : mate.to)

export class Lanes {
  /** Not so for a cast that lends its legs out: it turns its hips as it likes. */
  own = true
  /**
   * The body goes aslant of its chest and does not turn after it, as along a wall that somebody runs into at an angle. A boot that stands is
   * left off to a side there, farther than any lane is wide, so there are none then.
   */
  private aslant = false
  /** For so many seconds more there are none: the boots come back under the hips step by step. */
  private open = 0
  /** Somebody who stands by the edge of a rock leans over farther, and has a boot farther out, than on the move. */
  leans = false
  /** How far to the right the hips lean into a bend. The boots go under them. */
  sway = 0
  /** How far to the right of that they have moved over for a boot on the ground to stay in its lane. */
  shift = 0
  private outs: (number | null)[] = [null, null]
  /** From 0 to 1: goes to a side, and too slowly to cross the legs. */
  beside = 0
  /** Whether it may step to a side on purpose. Whoever is only shoved keeps the legs together. */
  free = true
  /** From 0 to 1: steps to a side on purpose. */
  private aside = 0
  /** For how long, with a chest that does not turn after the way it goes. */
  private astride = 0

  /** Whether boots are kept in their lanes. */
  get narrow() {
    return this.own && !this.open
  }
  /** Turns the legs toward the way they go, for a chest that looks along `yaw`. `wish` is where somebody means to go. */
  heads(s: Heads, yaw: number, wish: Way | null, going: boolean, set: boolean, dt: number) {
    const to = ({ x, z }: Way) => wrap(Math.atan2(-x, -z) - yaw),
      goes = s.speed > 0.1 ? to({ x: s.vx, z: s.vz }) : 0,
      off = going ? goes : 0,
      // Backward they point away from where they go. A wall that sends them another way does not turn them.
      mean = wish ? to(wish) : off,
      askew = Math.abs(mean) > (s.way < 0 ? 1.35 : 1.62) ? wrap(mean + Math.PI) : mean
    this.aslant = !s.rough && Math.abs(Math.sin(goes)) > (this.aslant ? 0.08 : 0.13) && Math.abs(s.turn) < 0.6
    this.open = s.rough ? 0 : this.aslant ? OPEN : Math.max(0, this.open - dt)
    s.twist = this.face(s.twist, askew, s.turn, !!wish || !s.wish, set, dt)
    s.way += (Math.cos(off - s.twist) - s.way) * (set ? 1 : near(14, dt))
    // With square hips the legs cross badly, so they do not at any speed that they can do without.
    const square = Math.abs(wrap(mean - off)) > 0.5
    this.beside =
      ease(0.2, 0.5, Math.abs(Math.sin(off))) * (square ? 1 - ease(2, 2.8, s.speed) : 1 - ease(0.9, 1.05, s.speed))
  }
  /**
   * How far the hips are turned toward the way they go, which is `askew` from the chest. They turn all of a small way, for the legs to
   * swing straight under them. They turn farther, and the legs go out to a side, only for somebody who goes on sidestepping: a body that is
   * still turning about catches up in a moment.
   */
  private face(twist: number, askew: number, turn: number, goes: boolean, set: boolean, dt: number) {
    const { narrow } = this,
      far = Math.abs(askew),
      small = narrow ? Math.min(far, 0.35) : 0,
      most = narrow ? mix(0.35, 0.8, this.aside) : 0.8,
      goal = clamp(Math.sign(askew) * Math.max(small, (far - 0.12) * 0.55, 0), -most, most)
    this.astride = goes && this.free && far > 0.5 && Math.abs(turn) < 0.6 ? this.astride + dt : 0
    this.aside += (ease(0.5, 0.9, far) * ease(0.05, 0.15, this.astride) - this.aside) * near(14, dt)
    return twist + (goal - twist) * (set && !narrow ? 1 : near(narrow ? 16 : 10, dt))
  }
  /** How far out from under its own hip a boot is, or below 0 how far in. */
  out(p: Spot, side: number, h: { x: number; z: number }, yaw: number) {
    return (turned(p.x - h.x, p.z - h.z, -yaw)[0] - this.sway) * side - APART
  }
  /** The same for the boot `i` on the ground, as the posed legs had it, with the hips where they sway and have moved over to. */
  stands(i: number) {
    return (this.outs[i] ?? 0) - this.shift * (i ? 1 : -1)
  }
  /** The nearest to so far `out` that is in the lane, of which `k` is used. */
  nearest(out: number, k = 1, wide = this.leans ? WIDE : 1) {
    const { aside } = this
    return clamp(
      out,
      -k * wide * mix(INWARD[0], k < 0.85 ? LANDS : INWARD[1], aside),
      k * wide * mix(OUTWARD[0], OUTWARD[1], aside),
    )
  }
  /**
   * Moves the hips over a little, for the boots on the ground to stay in their lanes where those would soon be let go of. `outs` has how far
   * out each of them is with the hips unmoved, or null for one in the air.
   */
  over(outs: (number | null)[], dt: number) {
    this.outs = outs
    let least = -Infinity,
      most = Infinity
    for (const [i, out] of outs.entries()) {
      if (out === null) continue
      const s = i ? 1 : -1,
        ends = [-1, 1].map(end => (out - this.nearest(end, 0.86, 1)) * s)
      least = Math.max(least, Math.min(...ends))
      most = Math.min(most, Math.max(...ends))
    }
    // Somebody who leans has the hips right above both.
    const up = this.leans ? LEANS : SHIFTS,
      middle = ((outs[1] ?? 0) - (outs[0] ?? 0)) / 2,
      goal = this.leans ? middle : least > most ? (least + most) / 2 : clamp(0, least, most)
    this.shift += clamp(clamp(goal, -up, up) - this.shift, -SHIFTING * dt, SHIFTING * dt)
  }
  /** Keeps a boot in the air pointing where the hips do. */
  points(askew: number) {
    return clamp(askew, -ASKEW, ASKEW)
  }
  /** Whether a boot on the ground is out of its lane, or points too far aside, for hips that have turned or drifted. `k` is how strict. */
  strays(out: number, askew: number, k = 1) {
    return this.narrow && (Math.abs(out - this.nearest(out, k)) > 0.004 || Math.abs(askew) > TWISTED * k)
  }
  /** How much of its lane a boot lands in. In a bend it needs all of the rest, for the hips to go around over it. */
  strict(turn: number) {
    return mix(1, 0.2, ease(0.5, 2, Math.abs(turn)))
  }
  /** Moves a place to land into the lane that the hip will have then. */
  into(p: Spot, side: number, x: number, z: number, yaw: number, k: number) {
    const out = this.out(p, side, { x, z }, yaw),
      by = this.nearest(out - MID * (1 - k), k) + MID * (1 - k) - out
    if (!by) return 0
    const [dx, dz] = turned(by * side, 0, yaw)
    p.x += dx
    p.z += dz
    return by
  }
  /** How far the hips turn over a boot until they are right above it. In a bend it lands turned so much farther than they are. */
  lead({ turn }: Moves, { duty, rate }: { duty: number; rate: number }) {
    return this.narrow ? clamp((clamp(turn, -3, 3) * duty * 0.5) / rate, -0.3, 0.3) : 0
  }
  /** Brings a place to land along with hips that are to be somewhere else, or turned another way, than was foreseen. */
  follow(to: Boot['to'], side: number, h: Hips, go: Moves, left: number) {
    const { vx, vz, turn } = go,
      yaw = h.yaw + clamp(turn * left, -0.5, 0.5),
      strict = this.strict(turn),
      aim = yaw + this.lead(go, go) * (1 - strict),
      askew = wrap(to.yaw - aim),
      by = clamp(askew, -0.8 * ASKEW * strict, 0.8 * ASKEW * strict) - askew
    to.yaw += by
    return !!this.into(to, side, h.x + vx * left, h.z + vz * left, yaw, 0.8 * strict) || !!by
  }
  /** Shifts the way of a boot over treads, for it to land under a hip that turns or drifts. `rough` is the ground, on rough land. */
  bring(b: Boot, side: number, h: Hips, go: Moves, dt: number, rough: Ground | null) {
    const w = b.way!,
      { to } = b,
      left = Math.min((1 - b.u) * b.secs, 0.4),
      at = { x: to.x, y: 0, z: to.z },
      yaw = h.yaw + clamp(go.turn * left, -0.6, 0.6),
      askew = wrap(yaw + this.lead(go, go) - to.yaw),
      [vx, vz] = turned(go.vx * left, go.vz * left, clamp(go.turn * left * 0.5, -0.3, 0.3)),
      off = Math.abs(this.into(at, side, h.x + vx, h.z + vz, yaw, 0.6 * this.strict(go.turn)))
    if (off < 0.004 && Math.abs(askew) < 0.02) return
    const k = near(b.u > 0.7 ? 60 : 30, dt),
      { x, z } = to
    to.x += (at.x - x) * k
    to.z += (at.z - z) * k
    to.yaw += askew * k
    // Beside its old way there may be a wall in front of the toe.
    if (rough) seat(to, rough, to.y, true)
    // The way itself only goes over to a side. Its treads stay where they are, and the boot comes down farther along it, or less far.
    const dx = to.x - x,
      dz = to.z - z,
      over = dx * w.wz - dz * w.wx
    w.x += over * w.wz
    w.z -= over * w.wx
    w.on += dx * w.wx + dz * w.wz
  }
  /** Keeps the place where a boot will land off the other one. */
  clear(goal: Spot, mate: Boot, side: number, yaw: number, twist: number) {
    const m = other(mate),
      [x, z] = turned(goal.x - m.x, goal.z - m.z, -yaw),
      // Legs that are turned pass closer by each other.
      askew = Math.abs(twist) / 0.8,
      long = 0.34 - 0.1 * askew,
      close = 0.225 - 0.07 * askew - x * side
    if (Math.abs(z) > long || close <= 0 || close > 0.4) return
    const [cx, cz] = turned(side * close * (1 - ease(long - 0.08, long, Math.abs(z))), 0, yaw)
    goal.x += cx
    goal.z += cz
  }
  /** Slowly to a side, one boot steps up beside the other one, and then that one goes on. `yaw` is the chest's. */
  uncross(goal: Spot, mate: Boot, side: number, yaw: number) {
    if (!this.beside) return
    const m = other(mate),
      [x] = turned(goal.x - m.x, goal.z - m.z, -yaw),
      short = BESIDE - x * side
    if (short <= 0) return
    const [cx, cz] = turned(side * short * this.beside, 0, yaw)
    goal.x += cx
    goal.z += cz
  }
}
