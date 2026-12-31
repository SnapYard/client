import {
  at,
  clamp,
  distance,
  diveNow,
  jumpNow,
  team,
  receiverPace,
  type Field,
  type Flight,
  type Point,
  type Runner,
} from './field.ts'

/** Show one cue at the ball. Routine, uncontested passes require no button. */
export function catchCue(s: Field, i: number) {
  const f = s.flight
  if (!f || f.target !== i || f.away) return ''
  if (diveNow(s, i)) return 'Dive'
  if (!jumpNow(s, i)) return ''
  if (f.high) return 'Jump'
  const t = Math.max(0, f.duration - f.age)
  for (const [n, d] of s.players.entries()) {
    if (team(n) === s.offense || d.move === 'down' || d.move === 'engaged' || d.move === 'spin' || d.move === 'pancake')
      continue
    if (Math.hypot(d.x + d.vx * t - f.to.x, d.y + d.vy * t - f.to.y) < 2.65) return 'Jump'
  }
  return ''
}

/** Match a pass in stride. A burst after the throw can otherwise carry
 * a runner past the catch point. Steering across or away still wins. */
export function track(w: Runner, f: Flight, stick: Point) {
  const time = f.duration - f.age
  if (time < 0.04 || f.tip || f.away) return stick
  const dx = f.to.x - w.x,
    dy = f.to.y - w.y,
    gap = Math.hypot(dx, dy),
    push = Math.hypot(stick.x, stick.y)
  const aim = (stick.x * dx + stick.y * dy) / Math.max(0.01, gap * push)
  if (aim <= 0.82) return stick
  const run = receiverPace(f.target) * (time + 0.3 * Math.min(time, w.boost))
  const stride = Math.min(1, push, Math.max(0, (gap - 0.32) / run))
  const assist = clamp((aim - 0.82) / 0.12, 0, 1)
  const keep = (1 - assist) / Math.max(1, push)
  const lead = (assist * stride) / Math.max(0.01, gap)
  return at(stick.x * keep + dx * lead, stick.y * keep + dy * lead)
}

/** Take the last step toward the ball before leaving the turf. A jump
 * can redirect the runner's momentum but cannot add a sprint in midair. */
export function plantJump(w: Runner, f: Flight) {
  const time = f.duration - f.age
  if (time < 0.09 || time > 0.42) return
  const gap = distance(w, f.to),
    speed = Math.hypot(w.vx, w.vy)
  if (gap < 0.01 || speed < 0.25) return
  const rate = Math.min(speed, Math.max(0, (gap - 0.28) / time)) / gap
  const dx = (f.to.x - w.x) * rate - w.vx,
    dy = (f.to.y - w.y) * rate - w.vy
  const push = Math.min(1, 3.4 / Math.max(0.01, Math.hypot(dx, dy)))
  w.vx += dx * push
  w.vy += dy * push
}
