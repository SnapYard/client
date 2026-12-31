import { opening, setBall, type Reach } from './reception.ts'
import { greeting, celebrate } from './celebrate.ts'
import { Quaternion, type Object3D } from 'three'
import { boots } from './kick.ts'
import { turf } from './turf.ts'
import { holdPunt, punting } from './punt.ts'
import { Arms, collision, hands } from './contact.ts'
import { neutral, type Stance } from './technique.ts'
import { rig, type Bones } from './rig.ts'
import { pace } from './coast.ts'
import { Legs } from './legs.ts'
import { driveFeet, onFoot } from './running.ts'
import { brace, toPad } from './carry.ts'
import { facing } from './handoff.ts'
import { Tuck } from './tuck.ts'
import { action, bigPlay, blend, ease, engage, onShow, preSnap, smooth, STANCE } from './stances.ts'
import { build } from '../../core/football/builds.ts'
import { beside } from '../../core/football/hash.ts'
import { isReturner } from '../../core/football/landing.ts'
import {
  back,
  clamp,
  distance,
  lineman,
  snapLimit,
  pos,
  qb,
  team,
  throwing,
  returner,
  touchdown,
  winner,
  type Field,
} from '../../core/football/field.ts'

const pi = Math.PI
/** How long everybody takes to come out of what they were doing at the whistle, in seconds. */
const SETTLE = 0.22
/** A ball is caught before it is seen to get there. For this many seconds the catcher goes on looking at it. */
export const TAKE = 0.067
/** How long the rest of the body takes to go from the jump or the stride into the catch. The feet are down sooner at the sideline. */
const LAND = 0.16,
  TOES = 0.1
/** Nobody but the passer knows of a throw before the ball is gone. In this many seconds the arm that had it comes up and into the
 * swing, which goes on meanwhile. */
const WIND = 0.14,
  /** The most that a hand turns over meanwhile, in radians a second. */
  TWIST = 25,
  ROLL = 9
export class Motion {
  private stride: number
  private age = 0
  private fall = 0
  private recoiling = false
  private start = 0
  private last = 0
  private clock = 0
  private set = false
  private face = 0
  private grabbed = 0
  private cutting = 0
  private cut = 1
  /** How far the arms are free to swing. */
  private free = 0
  /** How long somebody has had the ball, up to 1. */
  private settled = 0
  /** How far the hands are out for a catch. */
  private reaching = 0
  private readonly legs = new Legs()
  private readonly i: number
  readonly tuck = new Tuck()
  private readonly arms = new Arms()
  /** The stance of the last frame before the whistle, and once it has gone, how much that differs from the one after it. */
  private leaves: Stance | null = null
  private whistled = false
  /** Seconds since a pass came into these hands, and what the stance still has of the one before. */
  private took = 9
  private takes = false
  /** Seconds since that stance began to go: at the catch, and again if a tackle ends the catch halfway. */
  private eased = 9
  private moved = ''
  private over = LAND
  private frame = 0
  /** Seconds since a throw, and how the hands were turned in the last frame. */
  private throwing = 9
  private readonly palms = [new Quaternion(), new Quaternion()]
  private readonly turning = [false, false]
  private before: Stance | null = null
  constructor(i: number) {
    this.i = i
    this.stride = i * 2.399
    this.age = i * 0.403
  }
  get yaw() {
    return this.face
  }
  update(s: Field, v: number | undefined, dt: number, reset: boolean, receive?: Reach, caught = false) {
    const i = this.i,
      p = s.players[i],
      off = team(i) === s.offense
    this.reaching = receive ? opening(receive) : 0
    const speed = pace(s, i),
      live = s.phase === 'live'
    const stand = v !== undefined || s.phase === 'set' || s.phase === 'huddle'
    this.set = stand
    if (reset) {
      this.leaves = this.before = null
      this.turning.fill(false)
    }
    this.took = reset ? 9 : caught ? 0 : this.took + dt
    this.takes = caught && !reset
    this.eased = reset ? 9 : this.eased + dt
    this.frame = dt
    this.arms.update(dt, reset || stand)
    this.age += dt
    const cadence = lineman(s, i) ? 1.19 : i === back(s) ? 1.27 : build(s, i).legs > 1.1 ? 0.9 : 1
    this.stride += dt * 0.85 * (6 + 1.32 * speed) * cadence
    const dead = s.phase === 'dead'
    this.tuck.update(s, i, dt, reset, v !== undefined)
    this.clock = dead ? (touchdown(s) ? 3.9 : 2.45) - s.left : 0
    const wrapped =
      dead && s.carrier === i && !touchdown(s) && (p.move === 'high' || p.move === 'reach') && this.clock > 0.21
    const dive =
      !stand && this.clock < 1.39 && (p.move === 'dive' || p.move === 'down' || p.move === 'pancake' || wrapped)
    this.fall = reset || stand ? 0 : this.fall + (+dive - this.fall) * (1 - Math.exp(-dt * (dive ? 17 : 9)))
    if (dive && p.move === 'pancake') {
      // Hold the boots for the first shove, then fall onto the pads.
      // Use the captured action time even when the film cuts mid-fall.
      const k = ease((0.97 - p.action + Math.max(0, this.clock)) / 0.32)
      this.fall = k * k * (3 - 2 * k)
    }
    if (dive || this.fall < 0.01 || stand)
      this.recoiling = dive && (p.move === 'pancake' || (s.fend === i && p.move === 'down'))
    const bearing = off ? 0 : pi,
      angle = live && speed > 0.35 ? Math.atan2(-p.vx, p.vy) : this.face
    const slash = Math.atan2(Math.sin(angle - this.last), Math.cos(angle - this.last))
    this.cutting = Math.max(0, this.cutting - dt)
    if (live && speed > 4.3 && Math.abs(slash) > 0.143 && !lineman(s, i)) {
      this.cutting = 0.23
      this.cut = Math.sign(slash)
    }
    this.last = angle
    this.grabbed = reset ? 0 : Math.max(0, this.grabbed - dt * 4.3)
    const f = s.flight
    if (f && live && (f.target === i || !off) && distance(p, f.to) < 4.2 && f.duration - f.age < 0.31)
      this.grabbed = ease(1 - (f.duration - f.age) / 0.31)
    let target = angle
    if (s.phase === 'set' || s.phase === 'huddle' || p.move === 'engaged' || p.move === 'block') target = bearing
    else if (p.move === 'throw' && f) target = Math.atan2(f.from.x - f.to.x, f.to.y - f.from.y)
    else if (live && s.exchange && i === qb(s)) target = facing(s, i)
    // The back only looks over: they are about to run on.
    else if (live && s.exchange && i === back(s) && distance(p, s.players[qb(s)]) < 2.6)
      target = clamp(facing(s, i), -0.9, 0.9)
    else if (throwing(s, i)) target = clamp(-p.vx * 0.11, -0.68, 0.68)
    else if (off && !s.passed && lineman(s, i)) target = clamp(-p.vx * 0.088, -0.46, 0.46)
    else if (!off && !s.passed && pos(i) >= 4 && p.vy > -0.61 && p.y < s.spot + 14)
      target = pi + Math.sign(beside(s, p.x)) * -0.26
    // Look back for the spiral. The outside shoulder opens first, then
    // turn upfield only after high-pointing the catch.
    if (f && live && p.move !== 'layout' && (i === f.target || !off)) {
      const time = f.duration - f.age
      if (time < 0.6 && distance(p, f.to) < 6.1) {
        const look = Math.atan2(p.x - f.from.x, f.from.y - p.y)
        const k = ease((0.61 - time) / 0.35) * (!off || p.move === 'jump' || p.move === 'swat' ? 1 : 0.42)
        target += Math.atan2(Math.sin(look - target), Math.cos(look - target)) * k
      }
    }
    if (receive && receive.age <= 0 && !s.hold && receive.kind !== 'dive' && p.move !== 'toes') {
      const turn = ease((receive.age + 0.24) / 0.19) * ease((0.21 - receive.age) / 0.16)
      const delta = receive.facing - target
      target += Math.atan2(Math.sin(delta), Math.cos(delta)) * turn
    }
    if (live && p.move === 'juke') {
      const forward = s.picked ? pi : 0
      target = forward + 0.52 * Math.atan2(Math.sin(angle - forward), Math.cos(angle - forward))
    }
    if (!stand && p.link >= 0 && (p.move === 'engaged' || p.move === 'wrap' || p.move === 'pancake')) {
      const rival = s.players[p.link]
      target = Math.atan2(p.x - rival.x, rival.y - p.y)
    }
    if (s.hold && s.carrier === i) {
      const facing = s.picked ? pi : 0
      const delta = facing - this.face
      target = this.face + Math.atan2(Math.sin(delta), Math.cos(delta)) * ease((s.hold.age - 0.04) / 0.21)
    }
    if (p.move === 'toes') target = -Math.sign(p.x) * 0.78
    if (p.move === 'high' && p.action > 0.18) target = this.face
    if (!reset && ((dead && dive) || (this.recoiling && this.fall > 0.05))) target = this.face
    if (s.kick && s.kick.stage !== 'return' && (i === returner(s) || (s.unit === 'kickoff' && isReturner(s, i))))
      target = pi
    if (p.move === 'holder' || (this.set && i === qb(s) + 5 && (s.unit === 'field goal' || s.unit === 'point')))
      target = 1.49
    if (p.move === 'kick' || punting(s, i)) target = 0
    // They see the ball into their hands and only then turn to run with it.
    if (this.took < TAKE && !stand) target = this.face
    if (dead) target = greeting(s, i, this.clock, target)
    if (v !== undefined) target = v
    const delta = Math.atan2(Math.sin(target - this.face), Math.cos(target - this.face)),
      // Nobody spins around while getting up.
      rate = p.move === 'rise' ? 4 : 8 + 9 * ease((this.took - TAKE) / 0.25)
    this.face = reset || stand ? target : this.face + delta * (1 - Math.exp(-dt * rate))
    const falls = dive || this.fall > 0.35
    this.legs.update(dt, !stand && onFoot(s, i, Math.max(0, this.clock), falls), reset)
    const swings = !stand && !falls && p.move === 'idle' && !this.grabbed && !throwing(s, i) && !this.busy(s)
    // Whoever has just got the ball sees to it first.
    this.settled = s.carrier !== i || s.flight ? 0 : reset ? 1 : Math.min(1, this.settled + dt / 0.6)
    this.free = reset ? 0 : clamp(this.free + (swings ? dt : -dt) / 0.13, 0, 1)
    this.start = live ? ease((snapLimit(s) - s.left) * 6.2) : 0
  }
  /** Whether something else than running is asked of the arms. */
  private busy(s: Field) {
    const i = this.i,
      p = s.players[i]
    if (p.ask > 0 || p.link >= 0 || (s.exchange && (i === qb(s) || i === back(s)))) return true
    if (lineman(s, i) && !s.passed) return true
    if (team(i) !== s.offense && !s.passed && pos(i) >= 4 && p.vy > 0.12) return true
    // Hands get ready a moment before a pass comes down.
    const f = s.flight
    return !!f && f.duration - f.age < 0.5 && (f.target === i || distance(p, f.to) < 5)
  }
  /** Into a catch, and out of one that a tackle cuts short, everybody goes from the stance they were in. */
  private settle(a: Stance, move: string, carries: boolean) {
    const cut = this.took < 0.5 && carries && move === 'churn' && this.moved !== 'churn'
    // The arms come up to throw and go down again, also when a hit ends it.
    const swings = (move === 'throw') !== (this.moved === 'throw')
    if (this.takes || cut || swings) {
      this.eased = move === 'throw' ? this.frame : 0
      this.over = move === 'toes' ? TOES : move === 'throw' ? WIND : LAND
    }
    if ((this.takes || cut || swings) && this.leaves) {
      this.before = this.leaves
      for (const n of STANCE) this.before[n] -= a[n]
    }
    // An arm that throws is fast at once, to go up with the ball.
    const left = move === 'throw' ? (1 - ease(this.eased / WIND)) ** 2 : 1 - smooth(this.eased / this.over)
    if (!left) this.before = null
    if (this.before) for (const n of STANCE) a[n] += this.before[n] * left
    this.takes = false
    this.moved = move
    this.leaves = { ...a }
  }
  /** The hands turn over as an arm goes up to throw, and with the ball gone, or in a dance with it. None of that happens at once. */
  private turnOver(b: Bones, throws: boolean, dances: boolean) {
    this.throwing = throws && this.leaves ? 0 : this.throwing + this.frame
    for (const [n, hand] of [b.handL, b.handR].entries()) {
      const most = (dances ? ROLL : TWIST) * this.frame,
        palm = this.palms[n]
      if (this.throwing === 0 || dances) this.turning[n] = true
      else if (this.throwing > LAND && palm.angleTo(hand.quaternion) <= most) this.turning[n] = false
      if (this.turning[n]) hand.quaternion.copy(palm.rotateTowards(hand.quaternion, most))
      else palm.copy(hand.quaternion)
    }
  }
  /** `root` is their place in the world, for legs that walk on it. */
  pose(s: Field, b: Bones, body: Object3D, display: boolean, held: boolean, passAcross = 1, root?: Object3D) {
    const i = this.i,
      p = s.players[i],
      a = neutral(),
      t = this.age,
      wave = Math.sin(t * 2.43)
    let contact = 0
    const step = s.phase === 'live' || s.phase === 'dead' ? ease(pace(s, i) / 6) : 0
    const stop = Math.max(0, this.clock)
    const cheer = s.phase === 'over' ? team(i) === winner(s) : touchdown(s) && team(s.carrier) === team(i)
    if (display) onShow(a, i, wave, held, s.phase === 'over' && !cheer)
    else if (this.set) preSnap(a, s, i, wave, s.phase === 'set' ? s.left : 0)
    else {
      {
        const { legs } = this,
          k = root ? legs.weight : 0,
          phase = Math.sin(this.stride)
        const { looming } = this.tuck,
          free = this.free * k * (1 - looming),
          ready = Math.max(looming, 1 - smooth(this.settled)) * k,
          swing = phase + (legs.swing - phase) * k
        driveFeet(a, s, i, { phase: swing, rate: step, run: legs.run * k, legs: k, free, ready }, wave)
        // Turning to run with a catch is no curve yet.
        a.tilt += legs.bank * k * ease((this.took - TAKE) / 0.3)
        a.lean += (legs.push > 0 ? 0.2 : 0.16) * legs.push * k
      }
      if (this.cutting > 0) {
        const plant = Math.sin((pi * this.cutting) / 0.23)
        a.hip += 0.1 * plant
        a.tilt = this.cut * 0.24 * plant
        a.wide += 0.15 * plant
        a.scan += this.cut * 0.34 * plant
      }
      if (p.move === 'engaged') engage(a, s, i, t, Math.sin(13 * t + i))
      else action(a, s, i, Math.max(0, p.action - stop), this.grabbed, wave)
      collision(a, s, i, stop)
      if (held && i === s.carrier) contact = brace(a, s, p.action - stop)
      if (s.phase === 'live' && this.start < 1) {
        const start = neutral()
        preSnap(start, s, i, wave, 0)
        for (const k of STANCE) a[k] = start[k] + (a[k] - start[k]) * this.start
      }
      if (s.phase === 'dead' && stop > 0.12) {
        const easeOut = ease(
          (stop - (p.move === 'layout' ? 0.55 : s.hold && (i === s.carrier || p.move === 'wrap') ? 0.86 : 0.12)) * 2.4,
        )
        if (p.move === 'layout') {
          // Bring the ball down to the chest after the catch, before
          // getting up. Keep the catcher’s helmet above the turf.
          const tuck = ease((stop - 0.08) / 0.26)
          if (held) {
            a.right -= 0.42 * tuck
            a.left -= 0.3 * tuck
            a.spreadR -= 0.22 * tuck
          }
          a.dive *= 1 - easeOut
          a.hip += 0.22 * easeOut * (1 - easeOut)
          a.lift *= 1 - easeOut
        }
        a.twist *= 1 - easeOut
        a.lean *= 1 - easeOut
        a.left += ((held && s.tuck < 0 ? 1.22 : 0.14) - a.left) * easeOut
        a.right += ((held && s.tuck > 0 ? 1.22 : 0.17) - a.right) * easeOut
        a.nod += ((held ? -0.07 : (Math.sin(i * 2) * 0.15 + 0.21) * (cheer ? 1 : -1)) - a.nod) * easeOut
      }
    }
    if (!display) {
      boots(a, s, i, stop)
      turf(a, s, i, stop)
    }
    if (this.fall > 0.01) {
      const k = this.fall,
        dive = p.move === 'dive',
        hop = dive ? Math.sin(pi * ease((p.action - stop) / 0.28)) : 0
      a.dive = k
      a.lean += (1.54 - a.lean) * k
      a.nod += ((dive ? 0.1 : 0.35) - a.nod) * k
      a.left += ((dive ? 2.87 : 1.39) - a.left) * k
      a.right += ((dive ? 2.95 : 1.2) - a.right) * k
      a.legL += (-0.55 * hop - a.legL) * k
      a.legR += (-0.27 * hop - a.legR) * k
      a.twist *= 1 - k
      a.lift += hop * 0.39
      a.tilt += ((dive ? 0.038 : -0.36) - a.tilt) * k
      if (this.recoiling) {
        a.lean -= 2.96 * k
        a.nod += (-0.31 - a.nod) * k
        a.tilt += (0.21 - a.tilt) * k
        const tip = p.move === 'pancake' ? Math.sin(pi * k) : 0
        a.lift += 0.105 * tip
        a.legL += (0.45 + 0.36 * tip - a.legL) * k
        a.legR += (-0.09 + 0.11 * tip - a.legR) * k
        a.spreadL += (-0.78 - a.spreadL) * k
        a.spreadR += (0.74 - a.spreadR) * k
      }
    }
    if (s.phase === 'over' && cheer) bigPlay(a, i, t, held)
    else if (s.phase === 'dead' && touchdown(s)) {
      if (held || !cheer) celebrate(a, s, i, stop)
      else if (stop > 0.56) {
        const from = { ...a }
        bigPlay(a, i, t, held)
        blend(a, from, (stop - 0.56) / SETTLE)
      }
    }
    // The whistle stops nobody in a pose. Whatever it changes in the stance they come out of from where they were, and what they
    // are in the middle of, like a fall, goes on meanwhile.
    if (s.phase === 'live') {
      this.settle(a, p.move, i === s.carrier)
      this.whistled = false
    } else if (s.phase === 'dead' && this.leaves && stop < SETTLE) {
      const off = this.leaves,
        left = 1 - smooth(stop / SETTLE)
      for (const n of STANCE) {
        if (!this.whistled) off[n] -= a[n]
        a[n] += off[n] * left
      }
      this.whistled = true
    } else this.leaves = null
    const bends = 1 - this.reaching
    a.elbowL *= bends
    a.elbowR *= bends
    if (held) this.tuck.brace(a, s.tuck, bends)
    rig(b, body, a, s, i, held ? s.tuck : 0, this.legs, root)
    this.turnOver(b, p.move === 'throw', held && s.phase === 'dead' && touchdown(s))
    if (this.recoiling) body.position.z -= 1.19 * this.fall
    else if (a.lean < 0 && a.dive > 0.05) body.position.z -= 1.46 * a.dive
    if (!display && !this.set) {
      const on = hands(s, i, b, body, this.face, t, stop)
      if (!held) this.arms.settle(b, on)
      if (p.move === 'holder') setBall(s, i, b, body, this.face)
      if (punting(s, i)) holdPunt(s, b, body)
    }
    if (contact) toPad(s, body, s.tuck < 0 ? b.armR : b.armL, this.face, contact)
    if (held) this.tuck.fit(s, b, body, passAcross)
  }
}
