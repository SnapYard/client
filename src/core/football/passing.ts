import {
  at,
  base,
  clamp,
  distance,
  LENGTH,
  pos,
  receiverPace,
  qb,
  SIDE,
  SIZE,
  targets,
  type Field,
  type Flight,
  type Point,
  type Runner,
} from './field.ts'
import { beside } from './hash.ts'
import { call, pattern } from './plays.ts'
import { width } from './builds.ts'
/** Follow the drawn route at most 'yards' ahead. The thrower can lead the cut as well as a straight run. */
export function along(p: Point, route: Point[], index: number, yards: number) {
  let q = p
  for (let k = index; k < route.length; k++) {
    const to = route[k],
      d = distance(q, to)
    if (d > yards) return at(q.x + ((to.x - q.x) * yards) / d, q.y + ((to.y - q.y) * yards) / d)
    q = to
    yards -= d
  }
  return at(q.x, q.y)
}

/** A pocket is safe while the rush is engaged. */
export function pressure(s: Field) {
  const q = s.players[qb(s)],
    def = base(1 - s.offense)
  let gap = 4.65
  for (let n = def; n < def + SIZE; n++) {
    const p = s.players[n]
    if (p.move === 'down' || p.move === 'spin' || p.move === 'engaged') continue
    gap = Math.min(gap, distance(p, q) - (p.move === 'dive' ? 0.76 : 0))
  }
  return clamp((4.65 - gap) / 3.2, 0, 1)
}
/** The stick gives the direction of the next strides. The player's velocity
 * carries through the first step and a burst may run out in mid-flight. */
function runningLine(w: Runner, target: number, direction: Point, time: number, extra: number) {
  const pace = receiverPace(target)
  const lag = Math.min(0.069, time)
  const yards = pace * (time + 0.3 * Math.min(w.boost, time) - lag * (w.boost > time ? 1.3 : 1)) + extra
  const scale = Math.max(0, yards) / Math.max(1, Math.hypot(direction.x, direction.y))
  return at(w.x + w.vx * lag + direction.x * scale, w.y + w.vy * lag + direction.y * scale)
}

// A quick throw can reach the end of a crossing route before the runner
// clears his own line. Estimate the closest approach from the visible strides
// of teammates, leaving defenders free to disrupt the pass after release.
function trafficAllowance(s: Field, target: number, to: Point, time: number) {
  if (time >= 0.97) return 0
  const w = s.players[target],
    vx = (to.x - w.x) / time,
    vy = (to.y - w.y) / time,
    first = qb(s)
  let lost = 0
  for (let i = first; i < first + SIZE; i++) {
    if (i === target) continue
    const p = s.players[i],
      x = p.x - w.x,
      y = p.y - w.y,
      dx = vx - p.vx,
      dy = vy - p.vy
    const closest = clamp((dx * x + dy * y) / Math.max(0.01, dx * dx + dy * dy), 0, time)
    if (Math.hypot(x - dx * closest, y - dy * closest) < width(s, i, target) + 0.7)
      lost = Math.max(lost, (time - closest + 0.16) * 5)
  }
  // Take at most one stride off the lead. On longer throws the runner can recover.
  return Math.min(2.15, lost) * clamp((0.97 - time) / 0.2, 0, 1)
}

export const shortPass = 16
/** How far ahead of the passer, in yards, a pass comes down at the very least. */
const FORWARD = 0.25

/** Throw into a break on an assisted route, or lead a teammate's actual movement. */
export function spiral(s: Field, target: number, route: Point[], index: number, direction?: Point | null): Flight {
  const q = s.players[qb(s)],
    w = s.players[target],
    from = at(q.x, q.y)
  const deep = direction
    ? direction.y > 0.52
    : ['go', 'post', 'fade', 'corner', 'seam', 'wheel', 'streak'].includes(pattern(s, target))
  const initial = distance(q, w)
  const high = s.lob || (deep && w.y > s.spot + 7) || (!!direction && initial > 30)
  const speed = high ? (direction && !s.lob ? 25.4 : 24) : initial < shortPass ? 34 : 30
  let d = initial,
    to = at(w.x, w.y)
  const pace = pos(target) === 3 ? 8.36 : 9.08
  const extra = high && deep && initial > shortPass ? 0.78 : 0.34
  // A throw arrives in front of a runner so he can catch it in stride.
  // Re-solve the flight time against the moving target, including the far hash.
  for (let k = 0; k < (direction ? 8 : 4); k++) {
    const t = 0.155 + d / speed
    to = direction ? runningLine(w, target, direction, t, extra) : along(w, route, index, pace * t)
    const lost = trafficAllowance(s, target, to, t)
    if (lost > 0)
      to = direction
        ? runningLine(w, target, direction, t, extra - lost)
        : along(w, route, index, Math.max(0, pace * t - lost))
    to.x = clamp(to.x, 0.85 - SIDE, SIDE - 0.85)
    to.y = clamp(to.y, -8, LENGTH + 8)
    d = distance(q, to)
  }
  // A back running straight into the QB cannot pass through his pads.
  // Pitch to the near shoulder before the projected stride crosses the pocket.
  if (direction && initial < width(s, target, qb(s)) + 0.6) {
    const dx = q.x - w.x,
      dy = q.y - w.y
    if (dx * direction.x + dy * direction.y > 0.9 * initial) to = at(w.x + dx * 0.4, w.y + dy * 0.4)
  }
  const hurry = pressure(s)
  const moving = Math.hypot(q.vx, q.vy)
  if (hurry > 0 || moving > 7.8) {
    const cross = Math.max(0, -Math.sign(to.x - q.x) * q.vx)
    const rush = hurry * (5.05 + cross * 0.45 + Math.min(1, d / 32)) + Math.max(0, moving - 7.8) * 0.64
    const dx = to.x - w.x,
      dy = to.y - w.y,
      len = Math.max(1, Math.hypot(dx, dy))
    to.x = clamp(to.x + (dx / len) * rush, 0.03 - SIDE, SIDE - 0.03)
    to.y = clamp(to.y + (len > 1 ? dy / len : 1) * rush, -8, LENGTH + 8)
  }
  const range = high ? (direction && !s.lob ? 62 : 57) : 42
  d = distance(q, to)
  if (d > range) {
    to = at(q.x + ((to.x - q.x) * range) / d, q.y + ((to.y - q.y) * range) / d)
    d = range
  }
  // Every throw is a forward pass. One that went backward would be a live ball where it fell.
  if (to.y < q.y + FORWARD) {
    to.y = q.y + FORWARD
    d = distance(q, to)
  }
  return {
    target,
    from,
    to,
    age: 0,
    duration: 0.155 + d / speed,
    loft: high ? 1.76 + d * 0.118 : 0.64 + d * 0.068,
    // Keep the arc on a short lob, but let it drop into open hands.
    high: s.lob && (d > shortPass || windowAt(s, w, to) < 3.45),
  }
}
function windowAt(s: Field, w: Runner, to: Point, lead = 0) {
  const first = base(1 - s.offense),
    q = s.players[qb(s)]
  let near = 12,
    under = 0
  const dx = to.x - q.x,
    dy = to.y - q.y,
    length = dx * dx + dy * dy
  for (let i = first; i < first + SIZE; i++) {
    const d = s.players[i]
    if (!available(d)) continue
    // On a read, weigh where the defender's next strides take him. A lob
    // at release still uses the actual separation at the catch window.
    const gap = distance(d, w)
    const space = lead
      ? (gap + 2 * Math.hypot(to.x - d.x - d.vx * lead, to.y - d.y - d.vy * lead)) / 3
      : 0.58 * gap + 0.42 * distance(d, to)
    near = Math.min(near, space)
    const t = ((d.x - q.x) * dx + (d.y - q.y) * dy) / Math.max(1, length)
    if (t > 0.65 && t < 1 && Math.hypot(q.x + dx * t - d.x, q.y + dy * t - d.y) < 1.85) under = 1.75
  }
  return near - under
}
function available(w: Runner) {
  return w.move !== 'spin' && w.move !== 'down' && w.move !== 'engaged'
}

/** Read the visible coverage at bot reaction intervals. Don't peek at defenders' assignments. */
function read(
  s: Field,
  time: number,
  k: number,
  paths: Point[][],
  indices: number[],
  random: () => number,
  steer: (i: number) => Point | null,
  scanning: boolean,
) {
  const offense = call(s),
    rack = qb(s),
    hurry = pressure(s)
  if (time < 0.55 - k * 0.074 || s.exchange) return -1
  let best = -1,
    value = -Infinity
  const q = s.players[rack]
  // Throw hot when a free rusher is bearing down, before the pressure
  // has already spoiled the throw. Only use the rush visible after the snap.
  const tense =
    hurry > 0.13 ||
    s.players.some((v, i) => {
      if ((i >= rack && i < rack + SIZE) || !available(v)) return false
      const d = distance(q, v)
      return d < 7.25 && v.vx * (q.x - v.x) + v.vy * (q.y - v.y) > d * 4.16
    })
  for (const r of targets) {
    const i = rack + r,
      w = s.players[i]
    if (!available(w)) continue
    const direction = steer(i)
    const projected = direction ? runningLine(w, i, direction, 0.56, 0) : along(w, paths[i], indices[i], 5)
    const range = distance(q, projected)
    // Extra air time gives the safety a chance to close a deep window.
    const room = windowAt(s, w, projected, 0.34) - 0.08 * Math.max(0, range - 20)
    const gain = projected.y - s.spot
    const want = w.ask > 0 ? 5.2 : r === offense.primary ? 0.6 : 0
    if (!tense && !want && time < 1 && gain < 5) continue
    const punt = range > 48 ? -7 : 0
    const quick = tense && w.y < s.spot + 6 && Math.abs(w.vx) > 4 && Math.abs(beside(s, w.x)) < 17 ? 1.56 : 0
    const underneath = gain < 2 && s.line - s.spot >= 6 ? (s.down > 2 ? 5 : 1.65) : 0
    const score =
      quick -
      underneath +
      Math.min(9.5, room) +
      gain * 0.11 +
      (projected.y >= s.line ? 1.05 : 0) +
      want +
      punt +
      (random() - 0.5) * (1.7 - 0.8 * k)
    if (score > value) {
      value = score
      best = r
    }
  }
  const deep = offense.routes.some(p => p === 'seam' || p === 'post')
  const asked = best > 0 && s.players[rack + best].ask > 0
  if (asked || (scanning && (tense || value > 6))) return best
  if (!tense && time < (deep ? 1.25 : 0.85) - k * 0.08) return -1
  return tense || value > 9.1 - 0.24 * k - time * 0.75 || time > 2.44 - 0.1 * k ? best : -1
}

/** One quarterback per snap. A zero target means the QB is still looking
 * past his first read. A positive target is locked while he plants to throw. */
export class Pocket {
  private pending?: { at: number; target: number }

  get next() {
    return this.pending?.at ?? Infinity
  }
  /** He has picked his man and is about to throw. */
  get set() {
    return !!this.pending?.target
  }

  decide(
    s: Field,
    time: number,
    k: number,
    paths: Point[][],
    indices: number[],
    random: () => number,
    steer: (i: number) => Point | null,
  ) {
    const pending = this.pending,
      first = qb(s)
    if (pending && time < pending.at) {
      // A teammate asking for the ball can cut a search short, but cannot
      // redirect a throw that is already committed.
      if (pending.target || !targets.some(r => s.players[first + r].ask > 0)) return -1
    }
    this.pending = undefined
    if (pending?.target && available(s.players[first + pending.target])) return pending.target
    const scanning = pending?.target === 0
    const target = read(s, time, k, paths, indices, random, steer, scanning)
    if (target <= 0) return -1
    if (!scanning && target !== call(s).primary && !s.players[first + target].ask) {
      // A quick glance is common. Occasionally it takes a full progression.
      // Recheck live coverage after the delay, with no peek at the defense.
      this.pending = { at: time + 0.05 + 0.8 * random() ** 3, target: 0 }
    } else {
      // Still carrying the ball here. Snap resolves any tackle before
      // throwBall starts its usual contact and release checks.
      this.pending = { at: time + 0.14, target }
    }
    return -1
  }
}
