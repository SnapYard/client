// Stairs, curbs and ledges. A boot that is about to leave the ground looks along its way first, finds the treads there, and picks the
// one to land on. Then it goes over whatever lies between, and never through it. Lengths along the way are from where it was looked at.
import { LEDGE } from '../../core/character/shape.ts'
import { clamp, ease, mix, turned, wrap } from './math.ts'
import { WHOLE, type Boot, type Ground, type Hips, type Spot } from './boot.ts'

/** Level ground between two edges, and how high it is at its near and at its far end. */
export interface Tread {
  from: number
  to: number
  a: number
  b: number
}
/** A straight way over treads, from a place and toward `wx`, `wz`. */
interface Lane {
  x: number
  z: number
  wx: number
  wz: number
}
export interface Way extends Lane {
  treads: Tread[]
  /** Where along it the boot leaves the ground, where it lands, and how far behind that the hips are then. */
  off: number
  on: number
  ahead: number
  /** The most that its swing takes, and where the hips were as it began. */
  secs: number
  hip: number
  /** A forward climb, and whether a corner comes close to the side of the boot. */
  up: boolean
  skew: boolean
}

/** A rise or a drop of this much within `LOOK` is an edge. */
const EDGE = 0.065,
  LOOK = 0.035,
  /** How far a sole reaches ahead of the ankle and behind it, with a finger's breadth to spare. */
  TOE = 0.185,
  HEEL = 0.125,
  SPARE = 0.012,
  /** How much of a toe may stand out over an edge. */
  OUT = 0.09,
  /** How far a toe is held up in front of a riser, in radians. */
  TIP = 0.5,
  /** As fast as a boot is pulled up in front of a riser or let down behind an edge, in meters a second, for somebody at a walk and at a run. */
  PULL = [5, 8],
  DROP = [3, 9],
  /** The hips cut a corner this much, to either side three times. */
  CUT = 0.045,
  /** As fast as a boot is tipped, in radians a second. */
  ROLL = 11

/** How far along a way a place is. */
export const along = (w: Lane, p: { x: number; z: number }) => (p.x - w.x) * w.wx + (p.z - w.z) * w.wz

/** What the treads belong to has moved `by` so much, and turned about a place. */
export function moved(w: Way, about: Spot, by: Spot, spin: number) {
  const [x, z] = turned(w.x - about.x, w.z - about.z, spin)
  w.x = about.x + by.x + x
  w.z = about.z + by.z + z
  ;[w.wx, w.wz] = turned(w.wx, w.wz, spin)
  for (const t of w.treads) {
    t.a += by.y
    t.b += by.y
  }
}

/** The treads from `back` to `to` along a way, on which the ground is `y` high at `start`. It ends at a wall and at a drop too deep for a leg. */
export function survey(ground: Ground, w: Lane, back: number, start: number, to: number, y: number): Tread[] {
  const at = (s: number, near: number) => ground(w.x + w.wx * s, w.z + w.wz * s, near),
    first = at(start, y)
  if (first === null) return []
  const here: Tread = { from: start, to: start, a: first, b: first },
    list = [here]
  for (const way of [1, -1]) {
    const end = way > 0 ? to : back
    let t = here,
      s = start,
      high = first
    while ((end - s) * way > 1e-6) {
      const s1 = way > 0 ? Math.min(end, s + LOOK) : Math.max(end, s - LOOK),
        next = at(s1, high)
      if (next === null) break
      if (Math.abs(next - high) > EDGE) {
        // Where exactly it is.
        let [l, r] = [s, s1]
        for (let i = 0; i < 4; i++) {
          const m = (l + r) / 2,
            got = at(m, high)
          if (got === null || Math.abs(got - next) < Math.abs(got - high)) r = m
          else l = m
        }
        if (way > 0) {
          t.to = l
          t = { from: r, to: s1, a: next, b: next }
          list.push(t)
        } else {
          t.from = l
          t = { from: s1, to: r, a: next, b: next }
          list.unshift(t)
        }
      } else if (way > 0) {
        t.to = s1
        t.b = next
      } else {
        t.from = s1
        t.a = next
      }
      s = s1
      high = next
    }
  }
  return list
}
/** How high a tread is at a place along the way. */
export const level = (t: Tread, s: number) =>
  t.to - t.from < 1e-6 ? t.a : mix(t.a, t.b, clamp((s - t.from) / (t.to - t.from), 0, 1))

/**
 * Where to land: the place for a whole sole that is nearest to `want`, farther on than `least`, and no more than `most` higher or lower
 * than `y`. If all are farther up or down than that, the nearest one.
 */
export function foothold(treads: Tread[], want: number, least: number, y: number, most: number) {
  let best: { s: number; y: number; slope: number } | null = null,
    cost = Infinity
  for (const [i, t] of treads.entries()) {
    const before = treads.at(i - 1),
      after = treads[i + 1] as Tread | undefined,
      upTo = i > 0 && before!.b < t.a,
      walled = !!after && after.a > t.b,
      // A heel may stand out behind, on the way up, but does not go into the step that it came down from.
      low = i === 0 ? t.from : t.from + (upTo ? 0.03 : HEEL + SPARE),
      high = !after ? t.to - 0.02 : t.to - (walled ? TOE + SPARE : TOE - OUT)
    if (high < low - 0.02) continue
    // Better all of it.
    const good = [
        Math.min((low + high) / 2, t.from + HEEL + (upTo ? 0.015 : 0.055)),
        Math.max((low + high) / 2, walled ? high : high - OUT + 0.03),
      ],
      s = Math.max(clamp(want, good[0], good[1]), Math.min(high, least))
    if (s < least - 1e-6) continue
    const at = level(t, s),
      far = Math.max(0, Math.abs(at - y) - most),
      c = Math.abs(s - want) + far * 40
    if (c >= cost) continue
    cost = c
    best = { s, y: at, slope: Math.atan2(t.b - t.a, Math.max(0.2, t.to - t.from)) }
  }
  return best
}

/** Each new foothold is one step above the boot that carries the figure. Come close on the flat before reaching up. */
function upstairs(treads: Tread[], from: number, y: number, far: number) {
  const i = treads.findIndex(t => t.from > from && Math.abs(t.a - y) > EDGE)
  if (i < 0) return null
  const next = treads[i],
    after = treads[i + 1]
  if (next.to - next.from < 0.26) return null
  // Put a boot in a dip before climbing out. A running stride can otherwise miss the bottom and reach two steps too high.
  if (next.a < y && after && after.a > next.b && after.from < from + far)
    return { s: Math.min(next.to - TOE - SPARE, (next.from + next.to) / 2), y: next.a, slope: 0 }
  if (next.a - y < 0.11 || next.a - y > LEDGE + 0.04) return null
  // The outer boot takes a longer step when crossing a pair of tiles on the diagonal.
  if (next.from - from > 0.85) {
    const s = Math.min(next.from - 0.33, from + far),
      approach = treads.find(t => s >= t.from && s <= t.to)
    return approach && Math.abs(approach.b - y) < EDGE ? { s, y: level(approach, s), slope: 0 } : null
  }
  return { s: next.from + 0.05, y: next.a, slope: 0 }
}

/** Look just short of the riser at both sides of the lane. On a diagonal one side gets there first. */
function corner(ground: Ground, w: Lane, t: Tread) {
  const s = t.from - 0.018
  for (const d of [-0.11, 0.11]) {
    const y = ground(w.x + s * w.wx + d * w.wz, w.z + s * w.wz - d * w.wx, t.a)
    if (y !== null && Math.abs(t.a - y) < 0.03) return true
  }
  return false
}

/** Choose the next tread relative to the other foot, keeping enough reach to plant before the hips rise. */
export function planSteps(
  b: Boot,
  other: Boot,
  h: Hips,
  w: Lane,
  ground: Ground,
  speed: number,
  far: number,
  forward: number,
  rough = false,
) {
  const mate = other.down ? other : other.to,
    from = along(w, mate),
    off = along(w, b),
    hip = along(w, h),
    // Once on the stairs, look far enough to see an entire wide tread at an angle.
    end = Math.max(from + Math.max(other.way?.up ? 0.84 : 0.4, far), b.secs * speed + 0.2) + 0.45,
    treads = survey(ground, w, Math.min(from, off) - 0.16, from, end, mate.y)
  if (treads.length < 2) return false
  // Rough land is no staircase. At speed a step goes over as many of its treads as it takes, and is hardly shorter than on the level.
  const least = rough ? Math.max(0.12, 0.85 * far) : 0.12,
    stair = forward > 0.65 ? upstairs(treads, from, mate.y, far) : null,
    next = stair && (!rough || stair.s - from >= least) ? stair : null,
    f = next ?? foothold(treads, from + far, from + least, mate.y, 0.3 + 0.12 * speed)
  if (!f) return false
  const rise = (f.y - mate.y) / Math.max(0.1, f.s - from),
    ahead =
      next && rise > 0.1
        ? clamp((f.s - from) * 0.52, 0.292, 0.37)
        : mix(Math.min(0.21, far * 0.47), rise > 0 ? 0.17 : 0.12, ease(0.2, 0.6, Math.abs(rise)))
  b.way = {
    ...w,
    treads,
    off,
    on: f.s,
    ahead,
    hip,
    secs: Math.max(0.22, (1.3 * (f.s - ahead - hip)) / speed),
    up: !!next,
    skew: !!next && treads.some(t => t.from > off && t.from <= f.s && t.a > b.y + 0.1 && corner(ground, w, t)),
  }
  b.to = {
    x: w.x + w.wx * f.s,
    y: f.y,
    z: w.z + w.wz * f.s,
    yaw: h.yaw,
    slope: Math.abs(f.slope) < 0.02 ? 0 : f.slope * Math.sign(forward),
    ...WHOLE,
  }
  return true
}

/** How high the edge that a boot is tipped over has to be, for all of its sole to be above the treads: of its heel, or below 0 of its toe. */
function above({ treads, on }: Way, s: number, tip: number) {
  const lean = Math.tan(Math.min(1.2, Math.abs(tip))),
    [rear, front] = [
      s - (HEEL - 0.01) * (tip < 0 ? Math.cos(tip) : 1),
      s + (TOE - 0.01) * (tip > 0 ? Math.cos(tip) : 1),
    ]
  let high = -Infinity
  for (const [i, t] of treads.entries()) {
    if (t.from > front || (i && t.from > on)) break
    if (t.to < rear) continue
    const at = clamp(s, t.from, t.to),
      // What is under the raised end may be higher.
      room = tip < 0 ? front - t.to : t.from - rear
    high = Math.max(high, level(t, at) - Math.max(0, room) * lean)
  }
  return high
}

/**
 * Moves a boot on over the treads of its way, and says how far it is tipped. `u` is how much of the swing is done, and `hip` where the
 * hips are along the way, `top` how high it may be on the way down, and `gone` how much farther they get until it lands.
 */
export function over(b: Boot, w: Way, hip: number, gone: number, u: number, dt: number, speed: number, top: number) {
  if (w.up && b.to.y > b.from.y + 0.075) return liftOver(b, w, u)
  const { from, to } = b,
    { treads, off, on } = w,
    s0 = along(w, b),
    rise = to.y - from.y,
    u2 = u * u,
    u3 = u2 * u,
    // From the hips, it goes on backward for a little as it leaves the ground, and comes back a little before it lands.
    all = Math.max(0.1, (on - off) / 2),
    start = off - w.hip,
    end = on - hip - gone,
    tug = Math.min(0.14, all * 0.4)
  let s = hip + mix(start, end, 3 * u2 - 2 * u3) - tug * (u3 - 2 * u2 + u) - tug * 1.6 * (u3 - u2),
    tip: number
  if (rise < 0) {
    // Down, the heel is up until the boot is off its tread, and the toe comes down first.
    tip = -1.05 * ease(0, 0.22, u) * (1 - ease(0.3, 0.65, u)) - 0.3 * ease(0.3, 0.6, u) * (1 - ease(0.86, 1, u))
  } else {
    // Up, the toe rises in front of a riser, and passes over it first.
    const next = treads.findIndex((t, i) => i > 0 && t.a > treads[i - 1].b && t.from <= on && t.from > s - HEEL),
      gap = next < 0 ? 1 : treads[next].from - s - TOE
    tip = TIP * (1 - ease(0.02, 0.2, gap)) * (1 - ease(0.8, 1, u)) * ease(0.1, 0.35, u)
  }
  tip = clamp(tip, b.tip - ROLL * dt, b.tip + ROLL * dt)
  let y =
    from.y +
    rise * mix(u, rise > 0 ? ease(0, 0.85, u) : u2, 0.5) +
    Math.min(1, u / 0.25) * (1 - ease(0.62, 1, u)) * b.lift * (rise < 0 ? 0.5 : 1)
  // Up along the line over the edges ahead.
  const raised = Math.tan(Math.max(0, tip))
  for (let i = 1; i < treads.length && treads[i].from <= on; i++) {
    const { a, from: e } = treads[i]
    if (a > treads[i - 1].b)
      y = Math.max(y, a + SPARE - Math.max(0, e - s - TOE) - clamp(e - s + HEEL, 0, TOE + HEEL) * raised)
  }
  const fast = ease(2, 6, speed)
  // On the way up it does not sink again before it is past the middle.
  const sinks = rise > 0 && u < 0.6 ? 0 : mix(DROP[0], DROP[1], fast) * dt
  y = clamp(y, b.y - sinks, Math.max(b.y, from.y) + mix(PULL[0], PULL[1], fast) * dt)
  // Down, it falls with the hips, and does not stay up beside them.
  if (rise < 0) y = Math.min(y, Math.max(top, to.y))
  // A toe waits in front of a riser until it is above it.
  for (let i = 1; i < treads.length; i++) {
    const t = treads[i]
    if (t.a > treads[i - 1].b && t.from <= on && y + (TOE + HEEL) * raised < t.a && s0 + TOE <= t.from + 0.02)
      s = Math.min(s, Math.max(s0, t.from - TOE - 0.004))
  }
  return { s, y: Math.max(y, above(w, s, tip)), tip }
}

/** First draw up the heel, then advance the boot over the edge and settle the whole sole. */
function liftOver(b: Boot, w: Way, u: number) {
  const { from, to } = b,
    middle = w.treads.find(t => t.from > w.off && t.from < w.on && t.a > from.y + 0.1 && t.a < to.y - 0.1),
    tip = mix(0.19, 0.4, ease(0.28, 0.42, to.y - from.y)) * ease(0.1, 0.32, u) * (1 - ease(0.68, 0.96, u)),
    // The trailing foot can have two risers to clear. Lift earlier if the outside of the boot is near an edge.
    rise = middle
      ? mix(from.y, middle.a, ease(0, 0.34, u)) + (to.y - middle.a) * ease(0.4, 0.9, u)
      : mix(from.y, to.y, w.skew ? ease(0, 1, u) : ease(0.23, 0.9, u)),
    y = rise + 0.03 * Math.sin(Math.PI * u)
  let s = mix(w.off, w.on, ease(0, 1, u))
  for (const edge of w.treads) {
    if (edge.from > w.on) break
    if (edge.a <= from.y) continue
    const room = (edge.a - y) / Math.max(0.05, Math.tan(tip))
    if (room > 0) {
      const far = Math.max(edge.from - TOE - (w.skew ? 0.06 : 0), edge.from + HEEL - room - (w.skew ? SPARE : 0))
      s = Math.min(s, far)
    }
  }
  return { s, y: Math.max(y, above(w, s, tip)), tip }
}

/** Another place to land, for a boot that is on its way over treads: the hips are not getting as far as they were. */
function nearer(b: Boot, w: Way, hip: number, m: Spot | undefined) {
  const f = foothold(w.treads, hip + 0.2, m ? along(w, m) + 0.05 : hip, b.y - 0.1, 0.35)
  if (!f || f.s >= w.on - 0.05) return
  b.from = { ...b.from, y: b.y, yaw: b.yaw, slope: b.slope }
  b.to = { ...b.to, x: w.x + w.wx * f.s, y: f.y, z: w.z + w.wz * f.s }
  Object.assign(w, { off: along(w, b), on: f.s, secs: 0.2, hip })
  b.u = 0
}
/** Advances the swing. True when the whole sole is ready to stand on the chosen tread. */
export function advance(
  b: Boot,
  w: Way,
  h: Hips,
  last: Spot | undefined,
  s: number,
  dt: number,
  top: number,
  rough = false,
) {
  const hip = along(w, h),
    // On rough land it gets there no faster than a leg can swing, however long its toe had to wait.
    most = rough ? along(w, b) + (4.5 + 1.1 * s) * dt : Infinity
  if (!w.up && w.on - hip - s * (1 - b.u) * w.secs > 0.38) nearer(b, w, hip, last)
  const { from, to } = b,
    // Where the hips are held up, the boot goes ahead of them to its tread.
    left = clamp((w.on - w.ahead - hip) / s, (1 - b.u) * 0.11, (1 - b.u) * w.secs),
    u0 = b.u,
    // A rise slows the hips almost to a stop. Key the swing to distance traveled and limit catch-up on the crest.
    u = (b.u = w.up
      ? clamp(
          (hip - w.hip + s * dt) / Math.max(0.025, w.on - w.ahead - w.hip + s * dt),
          u0,
          Math.min(1, u0 + dt * Math.max(7, s / 0.32)),
        )
      : Math.min(1, u0 + ((1 - u0) * dt) / Math.max(dt, left)))
  b.secs = Math.max(0.11, left / Math.max(0.05, 1 - u0))
  // Sideways into its lane.
  const aside =
      ((b.x - w.x) * w.wz - (b.z - w.z) * w.wx) * ((1 - ease(0, 0.9, u)) / Math.max(1e-6, 1 - ease(0, 0.9, u0))),
    at = over(b, w, hip, Math.max(0, left - dt) * s, u, dt, s, top),
    go = ease(0, 1, u),
    late = at.s > most
  if (late) at.s = most
  b.x = w.x + w.wx * at.s + w.wz * aside
  b.z = w.z + w.wz * at.s - w.wx * aside
  b.y = at.y
  b.tip = at.tip
  b.yaw = from.yaw + wrap(to.yaw - from.yaw) * go
  b.slope = mix(from.slope, to.slope, go)
  if (late && u >= 1) b.u = 0.97
  return u >= 1 && !late
}

/** The height of the way that the hips take over the places where boots stand, `s` along it. It cuts the corners. */
export function route(points: { s: number; y: number }[], s: number) {
  const list = points.toSorted((a, b) => a.s - b.s),
    at = (s: number) => {
      const i = list.findIndex(p => p.s > s)
      if (i < 0) return list.at(-1)!.y
      if (!i) return list[0].y
      const [a, b] = [list[i - 1], list[i]]
      return mix(a.y, b.y, clamp((s - a.s) / Math.max(0.06, b.s - a.s), 0, 1))
    }
  let y = 0
  for (let i = -3; i <= 3; i++) y += at(s + i * CUT) / 7
  return { y, grade: (at(s + 3 * CUT) - at(s - 3 * CUT)) / (6 * CUT) }
}
