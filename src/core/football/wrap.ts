import { build, separate, width } from './builds.ts'
import { base, clamp, distance, lineman, pos, qb, SIZE, team, type Field, type Finish, type Hold } from './field.ts'
import { remember } from './moments.ts'
import { ballSpan, carryGoal, inOwnEndZone, outOfBounds } from './goal.ts'
import { call } from './plays.ts'

const direction = (s: Field) => (s.picked ? -1 : 1)
export function tied(s: Field, i: number) {
  return !!s.hold && (s.carrier === i || s.players[i].move === 'wrap')
}
function bind(s: Field, i: number) {
  const d = s.players[i]
  d.link = s.carrier
  d.boost = d.action = 0
  d.move = 'wrap'
}
/** Share the incoming momentum. The shoulder which makes contact matters:
 * a hit from behind carries the runner forward, a square hit arrests him. */
export function latch(s: Field, i: number, escaped: boolean) {
  const p = s.players[s.carrier],
    d = s.players[i],
    sign = direction(s)
  const run = Math.hypot(p.vx, p.vy)
  const dx = d.x - p.x,
    dy = (d.y - p.y) * sign
  // On a called run the quarterback is a runner like any other.
  const sack = !s.fumble && !s.picked && s.carrier === qb(s) && p.y < s.spot && !call(s).run
  const kind = sack ? 'sack' : d.move === 'rip' ? 'hit' : d.move === 'dive' ? 'ankles' : dy < -0.45 ? 'drag' : 'pads'
  const side = Math.abs(dx) / Math.max(0.1, distance(d, p))
  const muscle = build(s, s.carrier).breadth / build(s, i).breadth
  const tackle = kind === 'hit' || sack
  const weight = clamp(0.52 + (muscle - 1) * 0.37 + side * 0.16 - (tackle ? 0.21 : 0), 0.24, 0.79)
  const ink = kind === 'ankles' ? 0.36 : 0.51
  const span = tackle ? 0.36 : 0.56 + 0.12 * side + (0.04 * run) / 9
  s.hold = { kind, lead: i, second: -1, third: -1, age: 0, span, mark: p.y, drive: false, finish: false }
  if (sack) remember(s, escaped ? 'Swim & sack' : 'Sack', i, s.carrier)
  else if (kind === 'hit' && Math.hypot(p.vx - d.vx, p.vy - d.vy) > 12) remember(s, 'Big hit', i, s.carrier)
  p.vx = clamp(p.vx * weight + d.vx * (1 - weight) * ink, -5.3, 5.3)
  p.vy = clamp(p.vy * weight + d.vy * (1 - weight) * ink, -5.6, 5.6)
  if (kind === 'ankles') {
    p.vx *= 0.72
    p.vy *= 0.72
  }
  if (!['high', 'snag', 'reach', 'pin', 'toes'].includes(p.move)) p.move = 'churn'
  p.link = i
  p.boost = 0
  bind(s, i)
  d.vx = p.vx
  d.vy = p.vy
  s.exchange = false
  join(s, s.hold)
}
/** The extra push is a single commitment. A helper must actually get both hands
 * on the runner before being able to finish it. */
export function effort(s: Field, i: number) {
  const h = s.hold
  if (!h || h.age > h.span - 0.1) return
  if (i === s.carrier && h.kind !== 'sack' && h.kind !== 'hit' && !h.drive) {
    h.drive = true
    const p = s.players[i]
    p.vy += direction(s) * (h.second < 0 ? 1.93 : 0.74)
  } else if (s.players[i].move === 'wrap' && !h.finish) {
    h.finish = true
    h.span = Math.max(h.age + 0.15, h.span - 0.136)
    s.players[s.carrier].vy *= 0.62
  }
}
function join(s: Field, h: Hold) {
  const p = s.players[s.carrier],
    first = base(1 - team(s.carrier))
  for (let i = first; i < first + SIZE && h.third < 0; i++) {
    const d = s.players[i]
    if (
      d.move === 'wrap' ||
      d.move === 'engaged' ||
      d.move === 'spin' ||
      d.move === 'down' ||
      d.move === 'pancake' ||
      d.move === 'layout' ||
      d.move === 'jump' ||
      d.move === 'swat'
    )
      continue
    if (distance(p, d) > width(s, s.carrier, i) + (d.move === 'dive' || d.move === 'rip' ? 0.32 : 0.09)) continue
    bind(s, i)
    if (h.second < 0) h.second = i
    else h.third = i
    const press = h.third < 0 ? 0.59 : 0.35
    p.vx = p.vx * press + d.vx * 0.084
    p.vy = p.vy * press + d.vy * 0.084
    h.span = Math.min(h.span, h.age + 0.32)
  }
}
function follow(s: Field, i: number, dt: number) {
  if (i < 0) return
  const p = s.players[s.carrier],
    d = s.players[i]
  const r = distance(p, d)
  const pull = clamp((r - width(s, s.carrier, i)) * 17, 0, 6.4) / Math.max(0.1, r)
  d.vx = p.vx + (p.x - d.x) * pull
  d.vy = p.vy + (p.y - d.y) * pull
  d.x += d.vx * dt
  d.y += d.vy * dt
}
function slip(s: Field, h: Hold) {
  // An arm tackle off the outside hip can slide free. Head-on tackles,
  // linemen with their feet set and a second set of hands are decisive.
  if (h.finish || h.second >= 0 || h.age < 0.235 || h.kind === 'ankles' || h.kind === 'hit' || h.kind === 'sack')
    return false
  const p = s.players[s.carrier],
    d = s.players[h.lead]
  const pad = build(s, s.carrier).breadth / build(s, h.lead).breadth
  const trailing = (p.y - d.y) * direction(s)
  const leverage = trailing > 0.62 || Math.abs(p.x - d.x) > 1.02
  const downhill = pos(s.carrier) === 5 && !s.picked
  const speed = p.vy * direction(s)
  if (
    !leverage ||
    lineman(s, h.lead) ||
    speed < 1.55 ||
    (!h.drive && !(downhill && pad > 1.09 && trailing > 0.9 && speed > 2.81))
  )
    return false
  if (s.carrier === qb(s) || p.cool > 0.53 || s.moment?.kind === 'Second effort') return false
  d.move = 'down'
  d.action = 0.69
  d.cool = 1.24
  d.vx *= 0.31
  d.vy *= 0.31
  p.move = 'stumble'
  p.action = 0.47
  p.cool = 1.58
  p.link = d.link = -1
  s.hold = null
  remember(s, 'Second effort', s.carrier, h.lead)
  return true
}
export function finishHold(s: Field, h: Hold): Finish {
  const mark = h.mark
  if (inOwnEndZone(s, mark)) return 'Safety'
  if (s.picked) return 'Interception'
  const yard = Math.floor(ballSpan(s, mark).front)
  if (h.kind === 'sack' && yard < s.spot) return 'Sack'
  if (s.down === 4 && yard < s.line) remember(s, 'Fourth-down stop', h.lead, s.carrier)
  else if (h.third >= 0 && s.down >= 3) remember(s, 'Gang tackle', h.lead, s.carrier)
  return 'Tackle'
}
export function struggle(s: Field, dt: number): Finish | null {
  const h = s.hold!,
    p = s.players[s.carrier],
    sign = direction(s)
  h.age += dt
  if (h.age > 0.105 || p.action <= 0) p.move = 'churn'
  join(s, h)
  const force = h.drive && !h.finish ? (h.second < 0 ? 1.67 : 0.56) : 0
  const drag = 2.78 + (h.second >= 0 ? 2.83 : 0) + (h.finish || h.kind === 'hit' ? 1.86 : 0)
  const loss = Math.min(1, dt * drag)
  p.vx *= 1 - loss
  p.vy += (sign * force - p.vy) * loss
  p.x += p.vx * dt
  p.y += p.vy * dt
  follow(s, h.lead, dt)
  follow(s, h.second, dt)
  follow(s, h.third, dt)
  separate(s, s.players)
  h.mark = sign > 0 ? Math.max(h.mark, p.y) : Math.min(h.mark, p.y)
  const score = carryGoal(s, dt)
  if (score) return score
  if (h.age >= h.span || outOfBounds(p)) return finishHold(s, h)
  slip(s, h)
  return null
}
