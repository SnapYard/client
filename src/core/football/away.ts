import { width } from './builds.ts'
import {
  at,
  base,
  clamp,
  distance,
  eligible,
  LENGTH,
  qb,
  SIDE,
  SIZE,
  type Field,
  type Finish,
  type Flight,
} from './field.ts'

/** Yards from where the ball leaves the field to a receiver it can still be said to have been thrown toward. */
export const VICINITY = 6
/** A free rusher this near the passer, or this many seconds away from him, is pressure. */
export const PRESSURE = 4,
  CLOSING = 0.7
/** Yards from the middle of the passer to his chest or his back. */
const HALF = 0.4
/** The most a grounding costs, unless the pass came from farther back than that. Never more than half the way to the goal. */
const PENALTY = 10
/** How far outside the sideline the ball comes down, and past the line of scrimmage at the least. */
const WIDE = 3.5,
  PAST = 2
const RANGE = 38

const free = (move: string) => move !== 'down' && move !== 'spin' && move !== 'engaged' && move !== 'pancake'

/** Seconds until the first free rusher reaches the passer, as they both run now, and how far away the nearest one is. */
export function rushed(s: Field) {
  const who = qb(s),
    q = s.players[who],
    first = base(1 - s.offense)
  let gap = Infinity,
    time = Infinity
  for (let i = first; i < first + SIZE; i++) {
    const d = s.players[i]
    if (!free(d.move)) continue
    const far = distance(d, q)
    gap = Math.min(gap, far)
    const closing = ((q.x - d.x) * (d.vx - q.vx) + (q.y - d.y) * (d.vy - q.vy)) / Math.max(0.01, far)
    if (closing > 0.5) time = Math.min(time, Math.max(0, far - width(s, who, i)) / closing)
  }
  return { gap, time }
}
/** Where a ball coming down at `to` crosses the sideline, or lands if it stays in. Receivers are measured from there. */
const crossing = (f: Flight) => {
  const over = Math.abs(f.to.x) - SIDE
  if (over <= 0) return f.to
  const k = 1 - over / Math.max(0.01, Math.abs(f.to.x - f.from.x))
  return at(f.from.x + (f.to.x - f.from.x) * k, f.from.y + (f.to.y - f.from.y) * k)
}
/** How far the nearest receiver will be from there when the ball gets there. */
function nearest(s: Field, f: Flight) {
  const spot = crossing(f),
    time = f.duration - f.age
  let near = Infinity
  for (const [i, p] of s.players.entries()) {
    if (!eligible(s, i)) continue
    const x = clamp(p.x + p.vx * time, -SIDE, SIDE)
    near = Math.min(near, Math.hypot(x - spot.x, p.y + p.vy * time - spot.y))
  }
  return near
}
/** Over the head of the receiver nearest the near sideline, if one is close to it, and a few yards past the line if not. */
function aim(s: Field): Flight {
  const q = s.players[qb(s)],
    from = at(q.x, q.y)
  const flight = (side: number) => {
    let y = s.spot + 6,
      near = VICINITY
    for (const [i, p] of s.players.entries()) {
      if (!eligible(s, i)) continue
      const time = 0.155 + Math.hypot(SIDE - side * q.x, p.y - q.y) / 27
      const wide = SIDE - side * (p.x + p.vx * time)
      if (wide >= near) continue
      near = Math.max(0, wide)
      y = p.y + p.vy * time
    }
    const to = at(side * (SIDE + WIDE), clamp(y, s.spot + PAST, Math.min(q.y + RANGE, LENGTH + 8)))
    const d = distance(from, to)
    return { target: qb(s), from, to, age: 0, duration: 0.155 + d / 27, loft: 2.2 + 0.07 * d, high: false }
  }
  const near = flight(Math.sign(q.x) || 1)
  // From the middle of the field either sideline will do. Take the far one only if somebody is near that and nobody near this.
  if (Math.abs(q.x) >= 4 || nearest(s, near) <= VICINITY) return near
  const far = flight(-(Math.sign(q.x) || 1))
  return nearest(s, far) <= VICINITY ? far : near
}

/** What the passer did behind the line decides whether he may throw the ball away: whether he has left the pocket, whether he is
 * under pressure and whether a receiver is about. The rules call it intentional grounding, section 8-2. */
export class ThrowAway {
  private readonly s: Field
  /** The outside edges of where the two tackles lined up. */
  private readonly edges: [number, number]
  private roamed = false
  private foul = false
  constructor(s: Field) {
    this.s = s
    const tackles = [6, 10].map(n => qb(s) + n)
    const xs = tackles.flatMap(i => [s.players[i].x - width(s, i, i) / 2, s.players[i].x + width(s, i, i) / 2])
    this.edges = [Math.min(...xs), Math.max(...xs)]
  }
  /** Any part of him outside the pocket, once, is enough for the whole down. */
  watch() {
    const s = this.s,
      q = s.players[qb(s)],
      half = width(s, qb(s), qb(s)) / 2
    if (q.x - half < this.edges[0] || q.x + half > this.edges[1]) this.roamed = true
  }
  /** `margin` yards closer than the rule asks, for a computer that has to be sure. */
  private grounds(f: Flight, margin = 0) {
    if (this.roamed || nearest(this.s, f) <= VICINITY - margin) return false
    const { gap, time } = rushed(this.s)
    return gap < PRESSURE || time < CLOSING
  }
  /** Whether the passer could get rid of it now without a penalty. */
  get legal() {
    return !this.grounds(aim(this.s), 1.5)
  }
  /** A hit on the arm while he throws excuses him. */
  launch(struck: boolean) {
    this.watch()
    const f = aim(this.s)
    this.foul = !struck && this.grounds(f)
    return f
  }
  /** The ball has come down out of bounds. */
  verdict(): Finish {
    const s = this.s,
      f = s.flight!
    if (!this.foul || nearest(s, f) <= VICINITY) return 'Incomplete'
    // All of the passer and the ball behind his own goal line when he threw it.
    if (f.from.y < -HALF) return 'Safety'
    const penalty = s.spot - Math.min(PENALTY, Math.floor(s.spot / 2)),
      thrown = Math.floor(f.from.y)
    s.mark = Math.max(1, Math.min(penalty, thrown))
    // From the previous spot the ball only goes back. Where the pass was thrown it is put down there, or at the inbounds line.
    if (thrown < penalty) s.aside = f.from.x
    return 'Intentional grounding'
  }
}
