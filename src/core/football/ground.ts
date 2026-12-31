import { width } from './builds.ts'
import { base, clamp, distance, LENGTH, pos, SIDE, SIZE, team } from './field.ts'
import type { Field, Finish, Moment, Runner } from './field.ts'
import { ARMS } from './contact.ts'
import { inOwnEndZone, outOfBounds } from './goal.ts'
import { falling, grounded, IDLE, LIE, RISE, SIT, SLIDE } from './low.ts'
import { remember } from './moments.ts'
import { threat } from './pursuit.ts'

/** A runner on the ground whom nobody has touched. The rules call the play dead when he is touched there, or gives himself up:
 * section 7-2-1. Until then he may get up and run on. */

/** Seconds it takes to land and to scramble up. */
const LAND = 0.14
/** How far past his pads a defender reaches down to touch him, or dives. In the air it takes a real hit. */
const HAND = 0.35,
  DIVE = 0.56,
  HIT = 0.05
/** Slower than this, in yards a second, he takes a knee instead of sliding. */
const JOG = 2.6
/** A tackler who will be on him within this many seconds has him already: it is too late to slide. */
const TOO_LATE = 0.09

/** Whoever is sliding or on the ground is left alone by tacklers. */
export const lying = (s: Field) =>
  !s.flight && !s.hold && (grounded(s.players[s.carrier]) || s.players[s.carrier].move === 'slide')

const out = (p: Runner) => ['down', 'spin', 'pancake', 'engaged', 'layout'].includes(p.move)
/** Seconds until the first free defender is on the runner, as they both run now. */
export function contactIn(s: Field) {
  const c = s.players[s.carrier],
    first = base(1 - team(s.carrier))
  let soonest = Infinity
  for (let i = first; i < first + SIZE; i++) {
    const d = s.players[i],
      far = distance(c, d)
    if (out(d) || far > 9) continue
    const gap = far - width(s, i, s.carrier) - HIT - (d.move === 'dive' ? DIVE - HIT : ARMS)
    if (gap <= 0) return 0
    const closing = ((c.x - d.x) * (d.vx - c.vx) + (c.y - d.y) * (d.vy - c.vy)) / far
    if (closing > 0.5) soonest = Math.min(soonest, gap / closing)
  }
  return soonest
}
/** The defender who has touched him, if any. */
function touch(s: Field, reach: number) {
  const c = s.players[s.carrier],
    first = base(1 - team(s.carrier))
  let best = -1,
    near = Infinity
  for (let i = first; i < first + SIZE; i++) {
    const d = s.players[i],
      gap = distance(c, d) - width(s, i, s.carrier)
    if (out(d) || gap > (d.move === 'dive' ? DIVE : reach) || gap >= near) continue
    best = i
    near = gap
  }
  return best
}
function pose(p: Runner, move: Runner['move'], seconds: number) {
  p.move = move
  p.action = p.cool = seconds
  p.boost = 0
}
/** Whoever the ball carrier was touched down by, for the box score. There is no hold in a touch. */
export function toucher(s: Field) {
  const p = s.players[s.carrier]
  return !s.hold && grounded(p) && p.link >= 0 ? p.link : -1
}
/** Where a play that ends on the ground leaves the ball: behind his own goal line he is down for a safety. */
const dead = (s: Field, why: Finish): Finish => (inOwnEndZone(s, s.players[s.carrier].y) ? 'Safety' : why)
/** Carries a play from the moment its runner goes to ground until he is up again or the ball is dead. */
export class Ground {
  private readonly s: Field
  private ending: Finish | null = null
  private lies = 0
  /** Touched before he landed: he is down as soon as he does. */
  private hit = -1
  /** What there was to tell of the play before a diver got his hands on the ball. */
  private before: Moment | null = null
  /** A button says he wants up. */
  wants = false
  constructor(s: Field) {
    this.s = s
  }
  /** A diving catch keeps the ball alive. Nothing that touched him before he had it counts. */
  caught(before: Moment | null) {
    this.before = before
    this.hit = -1
    this.wants = false
    this.lies = 0
    this.s.players[this.s.carrier].link = -1
  }
  /** The dive is over and he is on the turf. */
  land() {
    const s = this.s,
      p = s.players[s.carrier],
      pass = falling(s) && s.catch
    pose(p, 'grounded', LIE)
    if (!pass) return
    // Here he gets possession, if he is in bounds.
    pass.yard = p.y
    if (!outOfBounds(p)) return
    this.ending = 'Incomplete'
    s.catch = null
    s.picked = false
    s.moment = this.before
    remember(s, 'Pass attempt', s.carrier, -1)
  }
  /** A diver came down out of bounds with the ball. */
  get dropped() {
    return this.ending === 'Incomplete'
  }
  /** Whether the runner is out of reach of an ordinary tackle: in a dive, a slide or on the ground. */
  get has() {
    const p = this.s.players[this.s.carrier]
    return !this.s.flight && (p.move === 'layout' || p.move === 'slide' || grounded(p))
  }
  /** Goes down on purpose: feet first at a run, on a knee when he has all but stopped, or stays where he lies. */
  giveUp() {
    const s = this.s,
      p = s.players[s.carrier]
    if (grounded(p)) this.ending = dead(s, 'Down')
    else if (Math.hypot(p.vx, p.vy) < JOG) {
      p.vx = p.vy = 0
      pose(p, 'kneel', 0.4)
      this.ending = dead(s, 'Down')
    } else if (contactIn(s) > TOO_LATE) pose(p, 'slide', SLIDE)
  }
  private rise() {
    const p = this.s.players[this.s.carrier]
    if (p.move === 'grounded' && this.lies >= LAND && this.hit < 0) pose(p, 'rise', RISE)
  }
  /** Moves him over the turf. */
  slip(p: Runner, dt: number, stick: { x: number; y: number } | null) {
    if (p.move === 'rise') {
      // He gets his feet under him on the way he wants to go.
      const way = stick ?? { x: 0, y: this.s.picked ? -1 : 1 },
        pull = Math.min(1, 6 * dt),
        speed = 3.4 * clamp(1 - p.action / RISE, 0, 1)
      p.vx += (way.x * speed - p.vx) * pull
      p.vy += (way.y * speed - p.vy) * pull
    } else {
      const keep = Math.exp(-dt * (p.move === 'slide' ? 1.6 : 9))
      p.vx *= keep
      p.vy *= keep
    }
    p.x = clamp(p.x + p.vx * dt, -SIDE - 0.2, SIDE + 0.2)
    p.y = clamp(p.y + p.vy * dt, -9, LENGTH + 9)
  }
  /** After everybody has moved. `up` is whether he tries to get up. */
  step(dt: number, up: () => boolean): Finish | null {
    const s = this.s,
      p = s.players[s.carrier]
    if (this.ending) return this.ending
    if (p.move === 'slide') return p.action <= SLIDE - SIT ? dead(s, 'Slide') : null
    if (p.move === 'layout') {
      if (this.hit < 0) this.hit = touch(s, HIT)
      return null
    }
    if (!grounded(p)) return null
    if (this.hit < 0) this.hit = touch(s, HAND)
    if (this.hit >= 0) {
      const d = s.players[this.hit]
      p.link = this.hit
      if (d.move !== 'dive') pose(d, 'tag', 0.5)
      return dead(s, 'Tackle')
    }
    if (p.move === 'rise') return null
    this.lies += dt
    if (this.wants || up()) this.rise()
    return this.lies > IDLE ? dead(s, 'Down') : null
  }
}
/** Whether a computer gets up. With a tackler on top of him there is nothing to gain by it. */
export const getsUp = (s: Field) => threat(s, s.carrier).near > 2.4
/** Whoever is near a runner on the ground runs to him and touches him. Whoever would hit one who is sliding pulls up beside him. */
export function toGround(s: Field, i: number) {
  const p = s.players[i],
    c = s.players[s.carrier]
  if (c.move !== 'slide') return { x: c.x, y: c.y }
  const far = Math.max(0.1, distance(p, c)),
    dx = (p.x - c.x) / far,
    dy = (p.y - c.y) / far,
    side = Math.sign(dx * p.vy - dy * p.vx) || (pos(i) % 2 ? 1 : -1)
  // Past his shoulder, on the side he is already on.
  return { x: c.x + dx * 1.6 - side * dy * 2.4, y: c.y + dy * 1.6 + side * dx * 2.4 }
}
