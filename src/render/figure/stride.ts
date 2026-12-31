// Where the boots of somebody on foot are. A boot that carries weight stays where it is on the ground; the other one swings to where the
// hips will be when it lands. All of it follows from how the figure moves, so everybody has the same gait, wherever they are played.
// Lengths are in meters, and a boot is `at` the point of its sole under the ankle. Forward is -z.
import { APART, Lanes } from './lanes.ts'
import { clamp, ease, mix, near, turned, wrap } from './math.ts'
import { AHEAD, boot, seat, WHOLE, type Boot, type Ground, type Hips, type Spot } from './boot.ts'
import { bears, beside, lands, stands, type Reaches } from './footing.ts'
import { Kinematics } from './kinematics.ts'
import { bend, climb, pace, sidle } from './pace.ts'
import { goes, rested } from './rest.ts'
import { over, rise } from './rise.ts'
import { advance, along, moved, planSteps } from './steps.ts'
import { swings } from './swing.ts'

export { pace }
export type { Boot, Ground, Hips, Spot }

/** Boots are this much farther from the middle on the move. */
const WIDER = 0.008,
  /** The same for boots under a robe, where they pass close by each other. */
  HIDDEN = 0.07,
  /** Slower than this is standing. */
  STILL = 0.3,
  /** Along a wall it may be as fast as this. */
  SLID = 0.5,
  /** A boot this far above the feet is let go of, on the way down. */
  HIGH = 0.2,
  /** Going slowly to a side, a boot comes down this much farther ahead. */
  LEADING = 0.06,
  /** A boot on the ground that is farther than this from under its hip is let go of at once. */
  TORN = 0.52,
  /** A boot in the air does not land farther than this behind the hips. */
  PASSED = 0.12

/** What a stride is told in every moment, besides where the hips are. */
export interface Input {
  /** On rough land. A step down is taken from one boot to the other there, and only leapt at a run. */
  rough: boolean
  /** How fast the figure means to go, over the ground. Against a wall it gets less far than that, and another way. */
  wish: { x: number; z: number } | null
  /** Whether it may step to a side on purpose. Whoever is only shoved keeps the legs together. */
  aside: boolean
  /** How far to the right the hips lean into a bend. */
  sway: number
  /** It goes on evenly, and no boot is ever left behind. */
  steady: boolean
}
/** For somebody of whom nothing is known but where they are. */
export const onward = (): Input => ({ rough: false, wish: null, aside: true, sway: 0, steady: true })

export class Stride extends Kinematics {
  readonly boots: [Boot, Boot] = [boot(), boot()]
  private known = false
  /** 0 walking, 1 at a run. */
  run = 0
  /** Strides of both legs in a second, and the share of one that a boot is on the ground. */
  rate = 1
  duty = 0.56
  /** Counts strides: the right boot leaves the ground at a whole one, the left one half way between. */
  beat = 0
  /** From 0 to 1: goes over treads. The hips then go by the places where the boots stand, `high` up, and `grade` steep. */
  treads = 0
  high = 0
  grade = 0
  /** On rough land and on the move: the height of the line over the places where boots stand and land, under the hips, and how steep it is. */
  line: { y: number; grade: number } | null = null
  /** Where boots have lately come down. */
  prints: Spot[] = []
  /** Which way it goes, from where the legs point: 1 straight ahead, 0 to a side, and -1 backward. */
  way = 1
  /** How far the legs are turned to the left of the chest, toward the way they go. Nobody walks sideways with square hips. */
  twist = 0
  /** What it was told last. A boot may still be let go of after the step, and goes by it then. */
  private input = onward()
  /** Whether a leg gets down to a height, so far from under the hips. A boot in the air waits until it does. */
  reaches: Reaches = () => true
  private late = 0
  /** A step has lately come out of turn. */
  private hasty = false
  /** Parts of a stride until the next boot leaves, and which one it is. */
  private wait = 0
  private next: 0 | 1 = 0
  moving = false
  /** Where under the hips legs keep to. */
  readonly lanes = new Lanes()
  private robe = false
  private ground: Ground | null = null
  /** A boot has come down in a step, since this was last looked at. On foot that is said once it has stood. */
  plant = false
  private fresh: Boot | null = null

  /** Forgets every step: the figure has been put somewhere. */
  stand(h: Hips, ground: Ground) {
    for (const [i, b] of this.boots.entries()) {
      const [x, z] = turned((i ? 1 : -1) * (h.robe ? HIDDEN : APART), 0, h.yaw)
      Object.assign(b, boot(), { x: h.x + x, z: h.z + z, yaw: h.yaw })
      stands(b, h, ground)
    }
    this.halt(h)
    this.run = 0
    this.way = 1
    this.twist = this.treads = this.grade = 0
    this.high = h.y
    this.prints = []
    this.moving = this.flew = this.plant = false
    this.fresh = null
    this.known = true
  }
  /** Lost from sight: the next step begins by standing. */
  forget() {
    this.known = false
  }
  /** What the figure stands on has moved by so much and turned about it, and the boots with it. */
  carry(x: number, y: number, z: number, spin: number) {
    const { was } = this
    for (const b of this.boots)
      for (const p of b.down ? [b] : [b, b.to]) {
        const [dx, dz] = turned(p.x - was.x, p.z - was.z, spin)
        p.x = was.x + x + dx
        p.y += y
        p.z = was.z + z + dz
        p.yaw += spin
      }
    for (const p of this.prints) p.y += y
    for (const { way, from } of this.boots) {
      from.y += y
      if (!way) continue
      moved(way, was, { x, y, z }, spin)
    }
    was.x += x
    was.y += y
    was.z += z
    was.yaw += spin
  }

  get rough() {
    return this.input.rough
  }
  get wish() {
    return this.input.wish
  }
  /** True for a figure that has been put somewhere else. */
  step(h: Hips, input: Input, dt: number, ground: Ground) {
    this.input = input
    this.lanes.free = input.aside
    this.lanes.sway = input.sway
    this.plant = dt > 0 && !!this.fresh?.down
    if (dt > 0) this.fresh = null
    this.robe = h.robe
    this.ground = ground
    const put = !this.known || this.jumps(h, dt)
    if (put) this.stand(h, ground)
    if (dt <= 0) return put
    if (this.flew) this.touch(h)
    this.moments(h, dt, (h, dt) => this.moment(h, dt, ground))
    return put
  }
  /** Off the ground: the boots go with the figure, to these places from its feet, and find the ground again when it lands. */
  fly(h: Hips, input: Input, dt: number, to: [Spot, Spot]) {
    this.input = input
    if (!this.known) this.stand(h, () => null)
    const { was } = this,
      spin = wrap(h.yaw - was.yaw)
    this.plant = this.moving = false
    this.fresh = null
    this.push *= 1 - near(8, dt)
    for (const [i, b] of this.boots.entries()) {
      const [x, z] = turned(b.x - was.x, b.z - was.z, spin),
        [tx, tz] = turned(to[i].x, to[i].z, h.yaw),
        k = near(13, dt)
      b.y = h.y + mix(b.y - was.y, to[i].y, k)
      b.x = h.x + mix(x, tx, k)
      b.z = h.z + mix(z, tz, k)
      b.yaw += spin + wrap(h.yaw - b.yaw - spin) * k
      b.slope *= 1 - k
      Object.assign(b, WHOLE, { down: false, u: 0, way: null })
    }
    this.prints = []
    this.treads *= 1 - near(12, dt)
    this.flies(h, dt, spin)
    this.flew = true
  }
  private flew = false
  /** Down again: both boots go straight to the ground, the one ahead first. */
  private touch(h: Hips) {
    this.flew = false
    const z = this.boots.map(b => turned(b.x - h.x, b.z - h.z, -h.yaw)[1])
    for (const [i, b] of this.boots.entries()) {
      this.lift(b, h, z[i] <= z[1 - i] ? 0.06 : 0.11, 0)
      b.lift = 0
    }
    this.next = z[0] > z[1] ? 0 : 1
    this.wait = 0.1
    this.moving = this.speed > STILL
  }
  private moment(h: Hips, dt: number, ground: Ground) {
    const { boots } = this,
      spin = wrap(h.yaw - this.was.yaw)
    // A leg in the air turns with the hips.
    for (const { down, from } of boots)
      if (!down) {
        ;[from.x, from.z] = turned(from.x, from.z, spin)
        from.yaw += spin
      }
    const wanted = this.wish ? Math.hypot(this.wish.x, this.wish.z) : 0,
      wish = wanted > STILL ? this.wish : null,
      speed = this.goes(h, dt, spin, wish, wanted, this.rough),
      // Whoever slides slowly along what they push against stands there, and only brings the boots along.
      // On a stair, the body may still be finishing a step after the keys have been released.
      stopping = !wish && this.wish && this.treads > 0.01,
      still = wish ? clamp(0.11 * wanted, STILL, SLID) : stopping ? 1.5 : STILL,
      set = !this.moving && speed > still,
      going = speed > STILL * 0.7 && !h.robe
    this.lanes.heads(this, h.yaw, going ? wish : null, going, set, dt)
    h = { ...h, yaw: h.yaw + this.twist }
    const level = h.robe ? pace(speed, true) : sidle(pace(speed), speed, this.way),
      straight = climb(level, speed, this.rough ? 0 : ease(0.25, 0.6, Math.abs(this.steep))),
      p = this.lanes.narrow ? bend(straight, speed, this.turn) : straight
    // Who only steps up beside the other boot does so more often.
    p.rate = Math.max(p.rate, mix(p.rate, Math.min(2.6, 0.85 + 1.2 * speed), this.lanes.beside))
    const ways = boots.map(b => b.way).filter(w => w !== null)
    if (ways.length) {
      // From one tread to the next, as far apart as they are.
      const far = Math.max(...ways.map(w => w.on - w.off))
      p.rate = clamp(speed / Math.max(0.3, far), 0.5, this.rough ? 1.2 * level.rate : 3)
      p.duty = clamp(0.35 / Math.max(0.3, far), 0.15, 0.58)
    }
    this.run += (p.run - this.run) * near(14, dt)
    this.rate += (p.rate - this.rate) * near(14, dt)
    this.duty += (p.duty - this.duty) * near(14, dt)
    this.moving = speed > (this.moving ? still * 0.7 : still)
    for (const b of boots) b.age += dt
    if (this.moving) {
      this.beat += p.rate * dt
      // The arms never jump to where the legs have got to. They catch up.
      const catching = clamp(this.late, -1.7 * dt, 1.7 * dt)
      this.beat += catching
      this.late -= catching
      this.wait -= p.rate * dt
      this.walk(h, p, set, ground)
    } else this.settle(h)
    this.lanes.leans = this.rough && !this.moving && boots.some(b => b.room || b.rest > 0.06)
    for (const [i, b] of boots.entries()) {
      if (b.down) continue
      const side = i ? 1 : -1
      // The hips are past where it was to land: on it goes, to a place beyond the other one.
      if (b.way && along(b.way, h) - b.way.on > PASSED) {
        Object.assign(b, { u: 0, from: { ...b.from, y: b.y, yaw: b.yaw, slope: b.slope } })
        this.plan(b, boots[1 - i], side, h, ground)
      }
      if (b.way && this.lanes.narrow) this.lanes.bring(b, side, h, this, dt, this.rough ? ground : null)
      if (!b.way || !this.tread(b, h, dt)) this.swing(b, boots[1 - i], side, h, p, dt, ground)
    }
    if (this.rough) for (const b of boots) if (b.down && !b.borne) seat(b, ground, h.y, false)
    this.rise(h, dt)
  }
  /** How far a boot is behind where it would be under the hips, and off to its side. */
  private behind(b: Boot, i: number, h: Hips) {
    const [ox, oz] = turned((i ? 1 : -1) * (h.robe ? HIDDEN : APART), 0, h.yaw),
      x = h.x + ox - b.x,
      z = h.z + oz - b.z,
      s = Math.max(0.01, this.speed)
    return {
      back: (x * this.vx + z * this.vz) / s,
      off: Math.abs(x * this.vz - z * this.vx) / s,
      far: Math.hypot(x, z),
    }
  }
  /** On the move: lets go of the boot whose turn it is, or of one that the hips are leaving behind. */
  private walk(h: Hips, p: ReturnType<typeof pace>, set: boolean, ground: Ground) {
    const { boots } = this,
      where = boots.map((b, i) => this.behind(b, i, h)),
      ahead = this.reach(p),
      torn = where.findIndex((w, i) => !this.input.steady && boots[i].down && w.far > TORN)
    if (torn >= 0) {
      this.lift(boots[torn], h, 0.12, 0.3)
      this.plan(boots[torn], boots[1 - torn], torn ? 1 : -1, h, ground)
      this.next = (1 - torn) as 0 | 1
      this.wait = 0.25
      return
    }
    if (set) {
      // The boot that is farther behind goes first.
      this.next = where[0].back > where[1].back + 0.02 ? 0 : 1
      this.wait = 0
    }
    const most = (p.span - ahead + 0.04) * (1 - 0.35 * ease(0.3, 0.9, Math.abs(this.steep))),
      lost = (i: number) =>
        boots[i].down &&
        (where[i].back > most ||
          (boots[i].y - h.y > HIGH && where[i].back > 0.1) ||
          where[i].off > 0.3 ||
          this.lanes.strays(this.lanes.stands(i), wrap(boots[i].yaw - h.yaw), 0.9) ||
          Math.abs(wrap(boots[i].yaw - h.yaw)) > 1)
    let i = this.next
    const treads = !set && boots.some(b => b.way),
      { narrow } = this.lanes
    if (treads && (!narrow || lost(0) === lost(1)))
      i = !boots[0].down || (boots[1].down && where[1].back > where[0].back) ? 1 : 0
    else if (!lost(i) && lost(1 - i)) i = (1 - i) as 0 | 1
    const b = boots[i],
      mate = boots[1 - i],
      urgent = lost(i),
      // Over treads only a boot that has left its lane does not wait for them.
      strayed = urgent && narrow
    if (!b.down) return
    // One that came down late, after the other one was let go of, still carries for its time.
    if (narrow && (this.rough || Math.abs(this.turn) > 0.3)) this.hasty = true
    if (!urgent && this.hasty && b.age < (0.6 * p.duty) / p.rate) return
    this.hasty = false
    if (treads) {
      // Over treads it goes by the way that the hips have made: as soon as the other boot carries, or in a leap as the leg runs out.
      const { back } = where[i],
        most = mix(0.32, this.grade > 0 ? 0.2 : 0.13, ease(0.2, 0.6, Math.abs(this.grade)))
      if (mate.way?.up) {
        // The supporting boot stays put until the other has landed, even if the hips speed up at the lip.
        if (!mate.down || (back < 0.045 && !strayed)) return
      } else if (this.rough && !mate.down && p.duty > 0.42) {
        mate.most = 0.17
        return
      } else if (mate.down ? back < 0.12 && !strayed : b.way?.up || back < (this.speed > 1.5 ? most : 0.36)) return
    } else if (this.wait > 0 && !urgent) return
    // Only at a run are both in the air at once.
    if (!treads && !mate.down && (p.duty > 0.5 || mate.u < 0.35)) {
      mate.most = 0.17
      return
    }
    const swing = (1 - p.duty) / p.rate
    this.lift(b, h, set ? Math.min(0.17, swing) : swing, set ? 0.6 : 1)
    this.plan(b, mate, i ? 1 : -1, h, ground)
    if (!mate.down) mate.most = Math.max(0.15, Math.max(0.09, (1.2 * (0.5 - p.duty)) / p.rate) / (1.001 - mate.u))
    this.wait = set ? 0.17 * p.rate - 0.02 : urgent ? 0.5 : 0.5 + clamp(this.wait, -0.1, 0)
    this.next = (1 - i) as 0 | 1
    const off = (i ? 0 : 0.5) - this.beat
    this.late = off - Math.round(off)
  }
  /** Standing: brings the boots under the hips again, one after the other, if they are far from there. */
  private settle(h: Hips) {
    const { boots } = this,
      torn = boots.find((b, i) => !this.input.steady && b.down && this.behind(b, i, h).far > TORN)
    if (torn) this.lift(torn, h, 0.12, 0)
    const b = goes(boots, h, (b, i) => this.behind(b, i, h).far)
    if (b) this.lift(b, h, 0.19, 0)
  }
  /** Lets go of a boot that the hips have left out of reach. One that has only just come down there has not landed at all: it waits above. */
  release(i: number, dt: number) {
    const b = this.boots[i]
    if (b.down && !b.age && b.u === 1 && b.held < 0.1) {
      Object.assign(b, { down: false, u: 0.97, held: b.held + dt })
      this.prints = this.prints.filter(p => p !== b.to)
      return
    }
    const h = { ...this.was, yaw: this.was.yaw + this.twist, robe: this.robe },
      go = this.moving && this.speed > 0.8,
      mate = this.boots[1 - i],
      // The other one has only just left. This one is quick, or both would come down together, as in a hop.
      both = !mate.down && mate.u < 0.4
    this.lift(
      this.boots[i],
      h,
      go ? Math.max(0.14, ((both ? 0.45 : 0.8) * (1 - this.duty)) / this.rate) : 0.14,
      go ? 1 : 0.3,
    )
    if (go && this.ground) this.plan(this.boots[i], this.boots[1 - i], i ? 1 : -1, h, this.ground)
    this.next = (1 - i) as 0 | 1
    this.wait = 0.4
    this.hasty = true
  }
  /** Holds a boot over a place that the leg does not get down to yet. If the hips do not come, it goes to a place under them. */
  private waits(b: Boot, h: Hips, dt: number) {
    if (!this.rough || bears(b, h, this.lanes.shift, this.reaches)) return false
    b.u = 0.97
    b.held += dt
    if (b.held > 0.08) this.lift(b, h, 0.12, 0.3)
    return true
  }
  private lift(b: Boot, h: Hips, secs: number, full: number) {
    b.down = false
    b.u = b.over = b.rest = b.held = 0
    b.way = null
    b.lacks = false
    b.tip = 0
    Object.assign(b, WHOLE)
    b.secs = secs
    b.most = 1
    b.full = full
    b.from = { x: b.x - h.x, y: b.y, z: b.z - h.z, yaw: b.yaw, slope: b.slope }
    b.to = { x: b.x, y: b.y, z: b.z, yaw: b.yaw, slope: b.slope, ...WHOLE }
    const off = Math.hypot(b.x - h.x, b.z - h.z)
    b.lift = h.robe
      ? 0.02
      : full
        ? mix(0.085, 0.135, this.run) + 0.045 * ease(5, 7.4, this.speed)
        : 0.025 + 0.03 * ease(0.15, 0.4, off)
  }
  /** How far ahead of the hips a boot comes down. */
  private reach(p: ReturnType<typeof pace>) {
    // Of two boots that step up to each other, the one behind has the longer way. Farther ahead, both have as long a one.
    return Math.min(p.span * 0.47, mix(0.21, 0.15, p.run)) + LEADING * this.lanes.beside * ease(0.2, 0.9, this.speed)
  }

  private swing(b: Boot, mate: Boot, side: number, h: Hips, p: ReturnType<typeof pace>, dt: number, ground: Ground) {
    if (!this.moving) b.most = Math.min(b.most, 0.19)
    b.secs += (Math.min(b.secs, b.most) - b.secs) * near(28, dt)
    b.u = Math.min(1, b.u + dt / b.secs)
    const { u, to } = b,
      left = (1 - u) * b.secs,
      // Somebody who brakes does not get as far as their speed says.
      braking = ease(-0.05, -0.3, this.push),
      drift = this.treads ? 0 : 0.3,
      on = this.moving ? mix(left, (1 - Math.exp(-14 * left)) / 14, braking) : drift * left,
      // Who drifts along while standing sets each boot down a little ahead, or it is behind again at once.
      gone = on * this.speed,
      ahead = this.moving ? this.reach(p) * (1 - 0.7 * braking) : drift * this.speed,
      bend = clamp(this.turn * on * 0.5, -0.6, 0.6),
      lanes = this.lanes,
      lead = lanes.lead(this, p),
      yaw = h.yaw + clamp(this.turn * on, -0.9, 0.9) + lead,
      s = Math.max(0.01, this.speed),
      // The hips go by a bend. From there the boot is ahead where they then go.
      [wx, wz] = turned(this.vx / s, this.vz / s, bend),
      [ax, az] = lanes.narrow ? turned(wx, wz, bend) : [wx, wz],
      apart = h.robe ? HIDDEN : APART + (this.moving ? WIDER : 0),
      [ox, oz] = turned(side * apart + lanes.sway, 0, yaw),
      goal = { x: h.x + ox + wx * gone + ax * ahead, y: b.y, z: h.z + oz + wz * gone + az * ahead }
    if (!h.robe) lanes.clear(goal, mate, side, yaw, this.twist)
    if (this.moving) lanes.uncross(goal, mate, side, h.yaw - this.twist)
    // Whatever the land is like there, it lands under its own hip.
    if (lanes.narrow && !h.robe)
      lanes.into(goal, side, h.x + wx * gone, h.z + wz * gone, yaw - lead, 0.5 * lanes.strict(this.turn))
    // The last of the way is not steered any more.
    const steer = u * b.secs <= dt * 1.01 ? 1 : near(60, dt) * (1 - ease(0.78, 0.95, u))
    to.x = mix(to.x, goal.x, steer)
    to.z = mix(to.z, goal.z, steer)
    to.yaw += wrap(yaw - to.yaw) * steer
    // But it never lands on an old line: until it is down it is brought along into the lane of hips that go another way than they did.
    const moved = lanes.narrow && !h.robe && steer < 1 && lanes.follow(to, side, h, this, left)
    // Early on it is still far from sure where it will be.
    const sure = this.rough && (moved || (steer > 0 && (steer === 1 || u > 0.4)))
    if (steer > 0 || moved)
      if (this.moving) lands(b, h, [wx, wz], ground, sure)
      else beside(b, mate, h, goal, [ox, oz], ground, !!this.treads, sure)
    const late = swings(b, h, this, side, ground, dt)
    if (u < 1) return
    // On rough land it comes down where that was looked at, and nowhere before.
    if (late && this.rough) {
      b.u = 0.97
      return
    }
    if (this.waits(b, h, dt)) return
    this.set(b)
    if (late) stands(b, h, ground)
    else Object.assign(b, { x: to.x, y: to.y, z: to.z, slope: to.slope })
  }
  /** The height of the way over the treads. */
  private rise(h: Hips, dt: number) {
    const { boots, moving } = this,
      on = moving && boots.some(b => b.way)
    this.treads += ((on ? 1 : 0) - this.treads) * near(on ? 16 : 9, dt)
    this.line = this.rough && moving ? over(this, h, AHEAD * this.way) : null
    if (this.treads < 0.01) {
      this.treads = this.grade = 0
      this.high = h.y
    } else if (moving) Object.assign(this, rise(this, h))
  }
  /** Down it comes. */
  private set(b: Boot) {
    b.down = true
    b.age = 0
    rested(b)
    this.prints.push(b.to)
    if (this.prints.length > 3) this.prints.shift()
    if (!b.full || this.speed <= 0.48) return
    if (this.lanes.own) this.fresh = b
    else this.plant = true
  }
  /** Looks at the ground ahead of a boot that has just left it. Where that is not all one level, picks a tread to land on. */
  private plan(b: Boot, mate: Boot, side: number, h: Hips, ground: Ground) {
    const s = this.speed
    if (s < STILL || !this.moving) return
    const [ox, oz] = turned(side * (h.robe ? HIDDEN : APART), 0, h.yaw),
      w = { x: h.x + ox, z: h.z + oz, wx: this.vx / s, wz: this.vz / s },
      far = s / (2 * pace(s, h.robe).rate)
    if (planSteps(b, mate, h, w, ground, s, far, this.way, this.rough)) b.lift = 0.06 + 0.04 * this.run
  }
  /** Takes a boot on over its treads. It lands when the hips have come near enough, however fast they are. False if it is not to go there any more. */
  private tread(b: Boot, h: Hips, dt: number) {
    const w = b.way!,
      s = Math.max(0.01, this.speed)
    if (!this.moving || (this.vx * w.wx + this.vz * w.wz) / s < 0.85) {
      this.lift(b, h, 0.16, 0)
      return false
    }
    if (!advance(b, w, h, this.prints.at(-1), s, dt, this.high + 0.2, this.rough)) return true
    if (this.waits(b, h, dt)) return true
    const { to } = b
    this.set(b)
    b.x = to.x
    b.y = to.y
    b.z = to.z
    return true
  }
}
