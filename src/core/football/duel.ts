import { width, build } from './builds.ts'
import { at, base, clamp, distance, qb, SIDE, SIZE, type Field, type Point, type Runner } from './field.ts'
import { remember } from './moments.ts'

const openHands = (p: Runner) => p.move === 'idle' || p.move === 'cut' || p.move === 'setJump' || p.move === 'setDive'
/** Shoulder-to-shoulder racers compete for the inside lane. Preserve both
 * bodies' momentum along the route and only redirect the closing component. */
export function jockey(s: Field, dt: number) {
  const f = s.flight
  if (!f || f.tip || f.away || f.age > f.duration - 0.055) return
  const w = s.players[f.target]
  if (!openHands(w)) return
  const first = base(1 - s.offense)
  let best = -1,
    closest = 0.37
  for (let n = first; n < first + SIZE; n++) {
    const d = s.players[n]
    if (!openHands(d) || Math.abs(w.x - d.x) > 2.2 || Math.abs(w.y - d.y) > 2.2) continue
    const gap = distance(w, d) - width(s, f.target, n)
    if (gap < closest) {
      best = n
      closest = gap
    }
  }
  if (best < 0) return
  const d = s.players[best]
  const delta = Math.max(0.01, distance(w, d))
  const nx = (w.x - d.x) / delta,
    ny = (w.y - d.y) / delta
  const closing = Math.max(0, (d.vx - w.vx) * nx + (d.vy - w.vy) * ny)
  const leverage = clamp(
    (distance(d, f.to) - distance(w, f.to)) * 0.23 + (build(s, f.target).breadth - build(s, best).breadth) * 0.7,
    -0.44,
    0.44,
  )
  const force = dt * Math.min(29, 4 + closing * 4)
  w.link = best
  d.link = f.target
  w.vx += nx * force * (0.5 - leverage)
  w.vy += ny * force * (0.5 - leverage)
  d.vx -= nx * force * (0.5 + leverage)
  d.vy -= ny * force * (0.5 + leverage)
}
/** A glancing deflection is its own live ball. The first touch cannot
 * trigger another tip, or a second roll on the same contest. */
export function redirect(s: Field, i: number, b: Point & { h: number }) {
  const f = s.flight!,
    d = s.players[i]
  if (f.tip || b.h < 1.5 || f.age >= f.duration - 0.018 || f.age < 0.22 || (d.move !== 'swat' && d.move !== 'jump'))
    return false
  // With his palm stacked over a descending ball the defender can
  // drive it down. Only glancing touches should hang up in the air.
  if (d.move === 'swat' && d.action > 0.085 && d.action < 0.38 && b.h <= 2.68 && distance(d, b) < 1.74) return false
  const sign = Math.sign(b.x - d.x) || Math.sign(d.vx) || 1
  const side = sign * clamp(1.77 + Math.abs(b.x - d.x) * 1.94, 1.55, 4.8)
  const lateral = clamp(((f.to.x - f.from.x) / Math.max(0.3, f.duration)) * 0.174, -3.42, 3.42)
  const to = at(clamp(b.x + side + lateral + d.vx * 0.08, -27.5, 27.5), clamp(b.y + 1.45 + d.vy * 0.14, -9, 109))
  const duration = 0.45 + b.h * 0.095
  // Alert the nearest eligible teammate using where the ball will land.
  let target = f.target,
    score = Infinity
  for (let j = qb(s) + 1; j <= qb(s) + 5; j++) {
    const p = s.players[j],
      dist = distance(p, to)
    if (dist < score && p.move !== 'down' && p.move !== 'engaged') {
      target = j
      score = dist
    }
  }
  s.tipper = i
  s.flight = {
    from: at(b.x, b.y),
    to,
    duration,
    target,
    age: 0,
    loft: 0.85 + b.h * 0.13,
    high: false,
    tip: { by: i, height: b.h },
  }
  remember(s, 'Pass breakup', i, f.target)
  return true
}
/** Anybody may catch a pass that a defender has touched, a lineman and the passer too (8-1-5). They do not run after it. */
export const tippedTarget = (by: number, i: number, age: number) => i !== by || age > 0.42
/** The second foot must fit before the receiver crosses the paint.
 * A well timed leap lets him bring both feet underneath the ball. */
export function plant(w: Runner, b: Point, jump: boolean) {
  const room = SIDE - Math.abs(w.x)
  if (room >= 1.32) return 'field'
  const speed = Math.max(0, Math.sign(w.x) * w.vx)
  const stretch = Math.max(0, Math.abs(b.x) - Math.abs(w.x))
  const need = 0.21 + speed * (jump ? 0.022 : 0.054) + stretch * 0.09
  return room < need ? 'out' : 'toes'
}
