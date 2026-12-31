import { build, width } from './builds.ts'
import { catchGoal } from './goal.ts'
import {
  ball,
  clamp,
  distance,
  LENGTH,
  lineman,
  ownerSeat,
  pos,
  qb,
  receiverPace,
  SIDE,
  team,
  throwing,
  type Field,
  type Finish,
  type Move,
  type Runner,
} from './field.ts'
import { remember } from './moments.ts'
import { ability } from './pursuit.ts'
import { plant, redirect, tippedTarget } from './duel.ts'
import { LIMIT } from './field.ts'
import { latch } from './wrap.ts'
import { jarLoose } from './fumble.ts'
import { goesDown } from './own-goal.ts'
import { call } from './plays.ts'
export function animation(p: Runner, move: Move, duration: number, rest = duration) {
  p.action = duration
  p.move = move
  p.cool = rest
}
/** Put the ball in the far arm before a cut or a strike. Local right is
 * reversed on a return and turns with a runner cutting across the field. */
export function protect(s: Field, opponent: number) {
  s.fend = opponent
  if (opponent < 0) return
  const carrier = s.players[s.carrier],
    defender = s.players[opponent]
  const dx = defender.x - carrier.x,
    dy = defender.y - carrier.y,
    speed = Math.hypot(carrier.vx, carrier.vy)
  const side = speed > 1 ? (dx * carrier.vy - dy * carrier.vx) / speed : dx * (s.picked ? -1 : 1)
  if (Math.abs(side) > 0.08) s.tuck = side > 0 ? -1 : 1
}
/** How far off, in yards, a tackler gets his arms around a runner. The ball is spotted at its front, ahead of the runner's
 * middle, and this takes about as much off the average run as that adds. A passer in the pocket is reached as before. */
export const ARMS = 0.3
export function tackle(s: Field, escaped?: Float32Array, random?: () => number): Finish | null {
  const p = s.players[s.carrier]
  for (let i = 0; i < s.players.length; i++) {
    const d = s.players[i]
    if (
      team(i) === team(s.carrier) ||
      d.move === 'down' ||
      d.move === 'pancake' ||
      d.move === 'spin' ||
      d.move === 'engaged' ||
      d.move === 'layout' ||
      Math.abs(p.x - d.x) > 2.43 ||
      Math.abs(p.y - d.y) > 2.43
    )
      continue
    const r = distance(p, d),
      dive = d.move === 'dive',
      hit = d.move === 'rip'
    const reach = width(s, i, s.carrier) + (dive ? 0.56 : hit ? 0.29 : 0.052) + (throwing(s, s.carrier) ? 0 : ARMS)
    if (r > reach) continue
    const forward = (d.y - p.y) * (s.picked ? -1 : 1)
    const shoulder = Math.abs(p.x - d.x)
    // A cut must be underway, moving away from the tackler. A runner
    // can't shrug off a second hit or juke through a waiting defender.
    if (
      p.move === 'juke' &&
      p.action > 0.058 &&
      p.action < 0.27 &&
      !hit &&
      Math.sign(p.vx) * (p.x - d.x) > 0.37 &&
      Math.abs(p.vx) > 5.6 &&
      !s.flight
    ) {
      protect(s, i)
      animation(d, 'spin', 0.73, 1.27)
      p.action = 0.05
      p.boost = 0
      if (s.players[s.carrier].y >= s.spot - 3 || s.picked) remember(s, 'Breakaway', s.carrier, i)
      continue
    }
    if (
      p.move === 'power' &&
      p.action > 0.095 &&
      p.action < 0.396 &&
      !hit &&
      forward > -0.32 &&
      (shoulder > 0.45 || (pos(s.carrier) === 5 && p.boost > 0 && !lineman(s, i))) &&
      (!lineman(s, i) || (shoulder > 0.72 && p.boost > 0))
    ) {
      // Strike one defender with the outside arm. A gang tackle still wins.
      protect(s, i)
      d.vx = (d.x - p.x) * 4
      d.vy = (d.y - p.y) * 4
      animation(d, 'down', 0.66, 1.08)
      p.move = 'through'
      p.boost = 0
      p.vx *= 0.61
      p.vy *= 0.61
      p.action = 0.31
      remember(s, 'Stiff arm', s.carrier, i)
      continue
    }
    if (hit && random && jarLoose(s, i, false, random)) return null
    latch(s, i, !!escaped && escaped[i] > 0)
    return null
  }
  return null
}
const wave = (t: number) => Math.sin(Math.PI * clamp(t, 0, 1))
/** Reach changes during each move. The apex of a jump is about a quarter second
 * after takeoff. A horizontal dive sacrifices height, and leaves him on the ground with the ball. */
function reach(s: Field, i: number, b: ReturnType<typeof ball>, home: boolean) {
  const p = s.players[i],
    size = build(s, i).height
  const jump = p.move === 'jump' ? wave(p.action / 0.52) : 0
  const swat = p.move === 'swat' ? wave(p.action / 0.47) : 0
  const dive = p.move === 'layout' ? wave(p.action / 0.49) : 0
  const height = (home ? 2.02 : 1.92) * size + jump * 1.36 + swat * 1.63 - dive * 0.46
  if (b.h > height || (p.move === 'layout' && (p.action < 0.036 || p.action > 0.44))) return -Infinity
  const extension = jump * (home ? 0.73 : 0.59) + swat * 0.86 + dive * 1.57
  const d = distance(p, b)
  const toward = (b.x - p.x) * p.vx + (b.y - p.y) * p.vy
  if (dive && toward < -0.72) return -Infinity
  return (home ? 1.38 : 1.06) + extension - d + 0.22 * (size - 1)
}
function free(p: Runner) {
  return (
    p.move !== 'pancake' &&
    p.move !== 'down' &&
    p.move !== 'spin' &&
    p.move !== 'engaged' &&
    p.move !== 'dive' &&
    Math.abs(p.x) < SIDE
  )
}
/** At first contact, count defenders who can play the ball or hit the arms
 * before the receiver secures it. A beaten safety outside the catch point,
 * a blocked rusher and a defender on the ground exert no pressure. */
export function contest(s: Field, b: ReturnType<typeof ball>, target = s.flight!.target) {
  const w = s.players[target]
  let close = 0,
    help = 0,
    nearest = -1
  for (let n = 0; n < s.players.length; n++) {
    const p = s.players[n]
    if (team(n) === s.offense || !free(p)) continue
    const body = distance(p, w),
      lane = distance(p, b)
    const challenge = p.move === 'jump' || p.move === 'swat'
    if ((body > 3.04 || lane > 3.84) && lane > (challenge ? 2.28 : 1.85)) continue
    // Once beaten, a trailing defender has to close the gap before
    // the receiver tucks the ball. Proximity alone cannot strip it.
    if (body > 2.04 && lane > (challenge ? 2.28 : 1.85)) {
      const dx = (w.x - p.x) / body,
        dy = (w.y - p.y) / body
      const stride = w.vx * dx + w.vy * dy
      const closing = p.vx * dx + p.vy * dy - stride
      if (stride > 4 && body - 0.14 * Math.max(0, closing) > 2.04) continue
    }
    // A defender between the receiver and the football has more leverage
    // than one chasing the same receiver from behind.
    const strength = clamp(
      (3.9 - Math.min(body * 0.68 + lane * 0.32, lane + 0.18)) / 2.6 + (challenge ? 0.12 : 0),
      0.08,
      1,
    )
    if (strength > close) {
      close = strength
      nearest = n
    }
    help++
  }
  if (!help) return { chance: 1, nearest, help }
  const timing = w.move === 'jump' ? wave(w.action / 0.52) : 0
  const high = timing * (b.h > 2.38 ? 0.15 : 0.08)
  const reach = clamp((distance(w, b) - 1.05) * 0.11, 0, 0.12)
  const first = clamp(1 - close * 0.48 + high - reach, 0.22, 0.97)
  // Each additional defender can strip the ball even after a well timed jump.
  const chance = help === 1 ? first : first * (0.36 - 0.1 * close) * Math.pow(0.2, help - 2)
  return { chance, nearest, help }
}
function breakup(s: Field, i: number): Finish | null {
  const p = s.players[i]
  if (p.move === 'swat' || p.move === 'jump') remember(s, 'Pass breakup', i, s.flight!.target)
  else if (p.move === 'idle') animation(p, 'reach', 0.22)
  return redirect(s, i, ball(s.flight!)) ? null : 'Incomplete'
}
export function receive(s: Field, dt: number, random: () => number): Finish | null {
  const f = s.flight!
  f.age += dt
  const b = ball(f)
  if (f.age < Math.min(0.16, f.duration * 0.46)) return null
  if (f.away) {
    if (f.age >= f.duration) return 'Incomplete'
    if (Math.abs(b.x) >= SIDE) return null
  } else if (Math.abs(b.x) >= SIDE || b.y >= LENGTH + 10) return 'Incomplete'
  let def = -1,
    target = f.target,
    offense = -Infinity,
    defense = -Infinity
  for (let i = 0; i < s.players.length; i++) {
    const p = s.players[i],
      home = team(i) === s.offense
    if (!free(p)) continue
    if (f.tip) {
      if (!tippedTarget(f.tip.by, i, f.age) || f.age < 0.21) continue
    } else if (home && (f.away || i !== f.target || f.age < f.duration * 0.55)) continue
    // Nobody takes away a ball thrown out of bounds unless he is squarely in its path.
    const margin = reach(s, i, b, home) - (f.away ? 0.4 : 0)
    if (home) {
      if (margin > offense) {
        target = i
        offense = margin
      }
    } else if (margin > defense) {
      defense = margin
      def = i
    }
  }
  if (Math.max(offense, defense) >= 0) {
    // A swat must touch the ball, an interception must beat the receiver to it.
    // Resolve exactly once on the host, never roll again on a later tick.
    const picked = defense >= 0 && (offense < 0 || defense > offense + 0.14)
    if (defense >= 0 && s.players[def].move === 'swat') return breakup(s, def)
    const best = picked ? def : target
    const p = s.players[best]
    const leap = p.move === 'jump',
      dive = p.move === 'layout',
      span = distance(p, b)
    // Where a diver comes down is for the ground to tell.
    const sideline = dive ? 'field' : plant(p, b, leap)
    if (sideline === 'out') return 'Incomplete'
    let hands = 0,
      opponent = -1
    if (picked) {
      if (s.players[def].move !== 'jump' && random() > (offense >= -0.38 ? 0.29 : 0.63)) return breakup(s, def)
    } else {
      const { chance, nearest, help } = contest(s, b, target)
      hands = help
      opponent = nearest
      if (nearest >= 0 && random() >= chance) return breakup(s, nearest)
    }
    s.flight = null
    s.catch = {
      who: best,
      opponent: picked ? target : opponent,
      yard: p.y,
      time: LIMIT - s.left,
      hands,
      sideline: sideline === 'toes',
    }
    s.carrier = best
    s.picked = team(best) !== s.offense
    if (s.picked) remember(s, 'Interception', best, target)
    else if (f.tip) remember(s, 'Tipped catch', best, f.tip.by)
    else if (dive) remember(s, 'Diving catch', best, opponent)
    else if (sideline === 'toes') remember(s, 'Toe tap', best, opponent)
    else if (leap && (f.high || b.h > 2.48 || span > 1.62)) remember(s, 'High point', best, opponent)
    else if (span > 1.28 && p.y - s.spot > 11) remember(s, 'One-handed catch', best, opponent)
    else if (hands >= 2 || (hands > 0 && p.y >= s.line && s.down > 2)) remember(s, 'Contested catch', best, opponent)
    if (dive) return null
    if (sideline === 'toes') {
      animation(p, 'toes', 0.33, 0.33)
      p.vx = -Math.sign(p.x) * 0.45
      p.vy *= 0.2
    } else if (leap) animation(p, 'high', 0.28, 0.11)
    else if (span > 1.28 && p.y - s.spot > 11) animation(p, 'snag', 0.31, 0.17)
    else if (hands > 0) animation(p, 'pin', 0.29, 0.18)
    else animation(p, 'reach', 0.21, 0.11)
    if (s.picked && p.y >= LENGTH && goesDown(s, best)) return 'Interception'
    const score = catchGoal(s, f, b.y)
    if (score) return score
    return null
  }
  return f.age >= f.duration + (f.tip ? 0 : 0.075) ? 'Incomplete' : null
}
export function accelerate(p: Runner, s: Field, i: number, t: number) {
  const defender = team(i) !== s.offense,
    line = lineman(s, i),
    n = pos(i)
  let speed = line ? (defender ? 7.45 : 6.87) : defender ? (n >= 7 ? 9.51 : 8.68) : receiverPace(i)
  if (s.carrier === i && !s.flight) {
    speed = i === qb(s) ? 7.52 : 9.17
    // The wide handoff gives the back a running start at the edge. Burst still
    // has the same top speed, so tapping it immediately trades distance for time.
    if (pos(i) === 5 && !s.picked && call(s).run === 'sweep' && p.y < s.spot && !p.boost) speed = 10.16
    if (throwing(s, i)) speed = call(s).roll ? 7.6 : 6.68
  } else if (ownerSeat(s, i) < 0) {
    speed *= 0.949 + ability(s, i) * 0.033
  }
  if (defender && line && !s.passed && t < 0.5) speed *= 1.04
  // Get the feet down before accelerating out of a high catch.
  if (p.move === 'stumble') speed *= 0.46 + 0.47 * (1 - p.action / 0.47)
  else if (p.move === 'high' || p.move === 'pin' || p.move === 'snag') speed *= 0.65
  else if (p.boost > 0 && p.move !== 'reach') speed *= 1.3
  return speed
}
