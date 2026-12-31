import { at, clamp, distance, END, LENGTH, qb, SIDE, team, type Field, type Finish, type Fumble } from './field.ts'
import { width } from './builds.ts'
import { remember } from './moments.ts'
import { carryGoal } from './goal.ts'
import { goesDown } from './own-goal.ts'

/** Only a rusher who can actually hit the passer during his windup qualifies.
 * A radius check for pressure alone would also count blockers and late hits. */
export function armContact(s: Field, horizon = 0) {
  const who = qb(s),
    q = s.players[who]
  return s.players.findIndex((d, i) => {
    if (team(i) === s.offense || !['idle', 'dive', 'swim', 'fill', 'rip'].includes(d.move)) return false
    const reach = d.move === 'dive' ? 0.56 : d.move === 'rip' ? 0.29 : 0.052
    const gap = distance(q, d)
    const touch = width(s, who, i) + reach
    if (gap <= touch) return true
    if (!horizon) return false
    // Reserve the windup only for a rusher who can close the gap in time,
    // allowing a half-step of acceleration. A projected hit cannot trigger the roll.
    const closing = ((q.x - d.x) * (d.vx - q.vx) + (q.y - d.y) * (d.vy - q.vy)) / gap
    return gap - touch <= Math.max(0, closing) * horizon + 0.55
  })
}

/** One decision on real impact, never once per frame or per helper.
 * Once the ball spills the rest of this down is the scramble and return. */
export function jarLoose(s: Field, hitter: number, arm: boolean, random: () => number) {
  const by = s.carrier,
    p = s.players[by],
    d = s.players[hitter]
  if (s.fumble || s.hold || s.flight || team(by) === team(hitter)) return false
  if (arm ? by !== qb(s) || p.move !== 'throw' || s.passed : d.move !== 'rip') return false
  if (random() >= (arm ? 0.1 : 0.03)) return false

  // A shoulder through the hands sends the ball out to the side. Preserve
  // some of each runner's momentum so a chase-down differs from a head-on hit.
  const sign = s.picked ? -1 : 1
  const side = Math.sign(p.x - d.x) || s.tuck * sign
  s.fumble = {
    by,
    hit: hitter,
    stripSack: arm,
    spot: p.y,
    side: p.x,
    won: -1,
    age: 0,
    x: p.x,
    y: p.y,
    h: arm ? 1.92 : 1.23,
    vx: clamp(p.vx * 0.27 + d.vx * 0.14 + side * 4.75, -8, 8),
    vy: clamp(p.vy * 0.33 + d.vy * 0.25 - sign * (arm ? 1.65 : 0.5), -7, 7),
    vz: arm ? 2.7 : 3.95,
  }
  s.passed = true
  s.exchange = s.lob = false
  s.fend = -1
  p.move = 'pancake'
  p.action = p.cool = 0.97
  p.vx = 0.24 * d.vx
  p.vy = 0.24 * d.vy
  p.link = hitter
  p.boost = d.boost = 0
  d.move = 'down'
  d.action = d.cool = 0.69
  d.vx *= 0.27
  d.vy *= 0.27
  remember(s, 'Fumble', hitter, by)
  return true
}

/** Aim slightly ahead of each skip. No player is chosen until he reaches it. */
export function chaseLoose(b: Fumble) {
  const lead = Math.min(0.22, Math.max(0, 0.66 - b.age))
  return at(b.x + b.vx * lead, b.y + b.vy * lead)
}

function bounce(b: Fumble, dt: number) {
  b.age += dt
  b.x += b.vx * dt
  b.y += b.vy * dt
  b.h += (b.vz - 10 * dt) * dt
  b.vz -= 20 * dt
  if (b.h > 0.21) return
  b.h = 0.21
  if (b.vz < -1.65) {
    // The points of the football kick the second bounce off-axis.
    const x = b.vx,
      y = b.vy
    const turn = Math.sin(b.age * 13) * 0.53
    b.vx = x * 0.53 - turn * y
    b.vy = y * 0.53 + turn * x
    b.vz *= -0.52
  } else {
    b.vz = 0
    const drag = Math.exp(-dt * 6)
    b.vx *= drag
    b.vy *= drag
  }
}

function boundary(s: Field, b: Fumble): Finish {
  b.won = -2
  b.x = clamp(b.x, -SIDE, SIDE)
  b.y = clamp(b.y, -END, LENGTH + END)
  if (s.picked ? b.y <= 0 : b.y >= LENGTH) return 'Touchback'
  const mark = progressAtWhistle(s)
  if (s.picked ? mark >= LENGTH : mark <= 0) return 'Safety'
  fartherBack(s, b)
  return 'Out of bounds'
}

/** Of the spot of a fumble and the place the ball got to, the one farther back is where the next play starts. */
function fartherBack(s: Field, b: Fumble) {
  const forward = s.picked ? b.y < b.spot : b.y > b.spot
  s.aside = forward ? (b.side ?? b.x) : b.x
  return forward ? b.spot : b.y
}

/** On fourth down until the ball changes hands, after the two-minute warning and on a try, nobody on the fumbler's side but the
 * fumbler may carry the ball on. A teammate who falls on it saves it, at the spot of the fumble or behind it. */
function onlyFumbler(s: Field, b: Fumble) {
  const c = s.clock
  // A ball loose from the kicker's side of a kick was blocked. That is no fumble, and any of them may run with it.
  if (s.kick && b.by === qb(s)) return false
  return s.unit === 'two' || (s.down === 4 && !s.kick && team(b.by) === s.offense) || c.warned
}

export function scramble(s: Field, dt: number): Finish | null {
  const b = s.fumble!
  bounce(b, dt)
  if (Math.abs(b.x) >= SIDE || b.y <= -END || b.y >= LENGTH + END) return boundary(s, b)
  if (b.age < 0.63 || b.h > 0.95) return null
  let best = -1,
    near = 1.22
  for (const [i, p] of s.players.entries()) {
    if (p.move !== 'idle' && p.move !== 'cut' && p.move !== 'stumble') continue
    const gap = distance(p, b)
    if (gap < near) {
      best = i
      near = gap
    }
  }
  if (best < 0) return null
  b.won = s.carrier = best
  s.picked = team(best) !== s.offense
  const p = s.players[best]
  p.link = -1
  p.move = 'reach'
  p.cool = p.action = 0.19
  s.tuck = p.x > b.x ? -1 : 1
  if (best !== b.by && team(best) === team(b.by) && onlyFumbler(s, b)) {
    s.mark = fartherBack(s, b)
    return (s.picked ? s.mark >= LENGTH : s.mark <= 0) ? 'Safety' : 'Tackle'
  }
  // A recovery itself can score. A ball merely bouncing over the plane cannot.
  if (s.picked ? b.y <= 0 : b.y >= LENGTH) return s.picked ? 'Pick six' : 'Touchdown'
  if (team(best) !== team(b.by) && (s.picked ? b.y >= LENGTH : b.y <= 0) && goesDown(s, best)) return 'Touchback'
  return carryGoal(s)
}

export function lostFumble(s: Field) {
  const b = s.fumble
  if (!b || b.won === -1) return false
  if (b.won === -2) return team(b.by) === s.offense ? b.y >= LENGTH : b.y <= 0
  return team(b.won) !== team(b.by)
}

export function progressAtWhistle(s: Field) {
  const b = s.fumble
  if (s.mark !== null) return s.mark
  // Keep the ball where it went out in the replay. Spot a forward fumble
  // where it was lost so it can't manufacture a first down.
  if (b?.won === -2) return s.picked ? Math.max(b.spot, b.y) : Math.min(b.spot, b.y)
  return s.hold?.mark ?? s.players[s.carrier].y
}

/** A lost fumble ends the original series even if it followed an
 * interception or a kick and the side that snapped the ball gets it back. */
export function turnoverScore(s: Field, raw: Finish, points: number): Finish {
  const b = s.fumble!
  const owner = 1 - team(b.by)
  const yard = progressAtWhistle(s)
  s.ended = true
  s.next = raw === 'Touchback' ? 20 : clamp(Math.floor(owner === s.offense ? yard : LENGTH - yard), 1, 99)
  // Credit the original play only to where the ball came out.
  s.gain = team(b.by) === s.offense ? clamp(Math.floor(b.spot), 0, LENGTH) - s.spot : 0
  s.yards[s.offense] += s.gain
  if (raw === 'Pick six' || raw === 'Touchdown') {
    s.points[owner] += points
    return 'Fumble TD'
  }
  if (raw === 'Safety') {
    s.points[1 - owner] += 2
    return raw
  }
  return raw === 'Touchback' ? raw : 'Fumble lost'
}
