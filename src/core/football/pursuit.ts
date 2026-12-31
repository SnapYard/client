import {
  at,
  base,
  captain,
  back,
  clamp,
  distance,
  LENGTH,
  LIMIT,
  pos,
  qb,
  SIDE,
  SIZE,
  targets,
  team,
  throwing,
  type Field,
  type Point,
  type Runner,
} from './field.ts'
import { across, beside } from './hash.ts'
import { COVER_LINE } from './landing.ts'
import { defensive, duty, gap, individual, matchup, rush } from './plays.ts'
import { downhill, flank, lean, mayThrow, meet, stepUp } from './rollout.ts'
/** The timing of a read is separate from how well a bot anticipates a route.
 * These clocks run in seconds of live football. */
const opponents = {
  easy: { skill: 0, interval: 0.171, reaction: 0.306 },
  medium: { skill: 0.92, interval: 0.146, reaction: 0.251 },
  hard: { skill: 1.68, interval: 0.11, reaction: 0.195 },
}
const support = { skill: 1, interval: 0.143, reaction: 0.245 }

export const skill = (s: Field) => opponents[s.level].skill
/** Solo and co-op keep a consistent supporting cast while the opponent
 * scales. When both teams have a human, apply the same bot level to both. */
export function coaching(s: Field, i: number) {
  const t = team(i)
  return captain(s, t) >= 0 && captain(s, 1 - t) < 0 ? support : opponents[s.level]
}
export const ability = (s: Field, i: number) => coaching(s, i).skill
/** Lead a moving target, with a ceiling on how far the runner commits to a guess. */
export function pursuit(p: Point, r: Runner, max = 0.94) {
  const t = clamp(distance(p, r) / 13, 0.08, max)
  return at(r.x + r.vx * t, r.y + r.vy * t)
}

export function threat(s: Field, i: number) {
  const p = s.players[i],
    a = base(1 - team(i))
  let best = -1,
    near = 1e4
  for (let j = a; j < a + SIZE; j++) {
    const d = s.players[j]
    if (d.move === 'down' || d.move === 'spin' || d.move === 'engaged') continue
    const dist = distance(p, d)
    if (dist < near) {
      best = j
      near = dist
    }
  }
  return { best, near }
}
/** Carry the ball toward the assigned gap. Outside runs press the edge
 * from depth so the runner can turn the corner behind the lead block. */
export function crease(s: Field, p: Point) {
  const aim = gap(s),
    w = Math.abs(aim),
    b = s.hash,
    out = Math.abs(beside(s, p.x))
  if (w > 7) {
    const flare = Math.sign(aim)
    if (out < w + 0.5) return at(b + aim + flare * 3.4, s.spot - 2.3)
    return at(b + aim + flare * 5.26, s.spot + 3.4)
  }
  if (w > 5 && out < w - 0.62) {
    return at(b + aim + 0.55 * Math.sign(aim), s.spot - 1.36)
  }
  return at(b + aim * (w > 5 ? 1.18 : p.y < s.spot - 2 ? 0.96 : 1.055), s.spot + 2.6)
}
/** Choose a running lane based on the defenders upfield. */
export function lane(s: Field, i: number) {
  const p = s.players[i],
    f = s.picked ? -1 : 1,
    a = base(1 - team(i))
  if (i === back(s) && p.y < s.spot + 0.55) {
    const aim = gap(s)
    if (aim) return crease(s, p)
  }
  let best = -Infinity,
    cut = 0
  for (const x of [0, -2.7, 2.7, -5.4, 5.4, -8, 8]) {
    if (Math.abs(p.x + x) > SIDE - 0.38) continue
    let cost = Math.abs(x) * 0.41
    for (let j = a; j < a + SIZE; j++) {
      const d = s.players[j],
        ahead = (d.y - p.y) * f
      if (ahead < -1.7 || ahead > 10 || d.move === 'down' || d.move === 'spin' || d.move === 'engaged') continue
      const dx = Math.abs(p.x + clamp(ahead / 6, 0.25, 1) * x - (d.x + 0.14 * d.vx))
      cost += Math.max(0, 4.9 - dx) * (1.37 - ahead * 0.1)
    }
    if (-cost > best) {
      best = -cost
      cut = x
    }
  }
  return at(clamp(p.x + cut, 1 - SIDE, SIDE - 1), p.y + 6 * f)
}
export function leadBlock(s: Field, i: number) {
  const leader = s.players[s.carrier],
    p = s.players[i],
    f = s.picked ? -1 : 1
  const a = base(1 - team(i))
  let best = -1,
    near = 1e4
  for (let j = a; j < a + SIZE; j++) {
    const d = s.players[j]
    if (d.move === 'down' || d.move === 'spin' || d.move === 'engaged' || (d.y - leader.y) * f < -2.3) continue
    const score = distance(p, d) + 0.5 * distance(leader, d)
    if (score < near) {
      near = score
      best = j
    }
  }
  if (best === -1) return at(p.x * 0.98, leader.y + 3 * f)
  const d = s.players[best]
  return at(d.x + (leader.x - d.x) * 0.1, d.y + (leader.y - d.y) * 0.14)
}
// The predicted step can be several yards away from the player it defends.
// Keep the actual shirt and zone with the read for the field indicator.
interface CoverageStep extends Point {
  mark?: number
  zone?: Point
}
function matchZone(s: Field, i: number, spot: Point, deep: boolean): CoverageStep {
  const z = lean(s, i, spot, deep)
  const p = s.players[i],
    k = ability(s, i)
  let target = -1,
    nearest = deep ? 15 : 10.6
  for (const r of targets) {
    const j = qb(s) + r,
      w = s.players[j],
      d = distance(w, z)
    if (deep && w.y < s.spot + 2.4) continue
    const diff = deep ? Math.abs(w.x + w.vx * 0.19 - z.x) - clamp((w.y - s.spot) * 0.49 + w.vy * 0.37, 0, 12) : d
    if (diff < nearest) {
      target = j
      nearest = diff
    }
  }
  if (target < 0) return { ...z, zone: z }
  const w = s.players[target]
  const chase = pursuit(p, w, 0.09 + 0.08 * k)
  if (deep) {
    // Keep top leverage over a vertical route. Don't bite on a shorter
    // crossing route or backpedal into the end line on a short field.
    const cushion = 2.5 + clamp(w.vy * 0.15, 0, 1.35)
    return {
      x: clamp(chase.x, z.x - 10.5, z.x + 10.5),
      y: Math.min(107, Math.max(z.y - 5, chase.y + cushion)),
      zone: z,
      mark: target,
    }
  }
  const mix = clamp(0.93 - nearest * 0.078 + 0.06 * k, 0.22, 0.96)
  return { x: z.x + (chase.x - z.x) * mix, y: z.y + (chase.y - z.y) * mix - 1.15, zone: z, mark: target }
}
/** Pass off two deep crossing routes in man coverage. The corner stays
 * outside and the slot's defender takes the flanker breaking inside.
 * Use visible movement so the guest's arrow can make the same switch. */
function liveMatchup(s: Field, n: number) {
  const original = matchup(s, n)
  if (s.phase !== 'live' || (original !== 2 && original !== 4)) return original
  const side = s.wing[s.offense],
    slot = s.players[qb(s) + 2],
    flanker = s.players[qb(s) + 4]
  // A shallow cross or an out underneath a vertical route stays man-to-man.
  // Wait for the flanker to turn, then compare the next stride of each route.
  if (Math.min(slot.y, flanker.y) < s.spot + 8 || side * beside(s, slot.x) < 8) return original
  if (side * beside(s, flanker.x) > 8 && side * flanker.vx > -1.5) return original
  if (side * (slot.x - flanker.x + (slot.vx - flanker.vx) * 0.23) < 0) return original

  const first = base(1 - s.offense),
    same = side === s.wing[1 - s.offense],
    corner = same ? 10 : 7,
    backer = same ? 4 : 6
  // A blitz can rotate a safety onto the slot. Keep the original assignment
  // if an adjustment has left either defender without a man to trade.
  const inside = individual(duty(s, first + backer)) ? backer : same ? 8 : 9
  if (!individual(duty(s, first + corner)) || !individual(duty(s, first + inside)) || matchup(s, inside) !== 2)
    return original
  return n === corner ? 2 : n === inside ? 4 : original
}
/** Backpedal to a landmark or match a man. Only break toward a throw once the ball has left. */
export function coverage(s: Field, i: number, z: Point): CoverageStep {
  const p = s.players[i],
    job = duty(s, i),
    q = s.players[qb(s)],
    t = s.phase === 'set' ? 0 : LIMIT - s.left,
    k = ability(s, i)
  const n = pos(i),
    sign = flank(s, i),
    b = s.hash,
    out = beside(s, q.x)
  // On Force wide the safety comes downhill outside the linebacker.
  // Committing to run support leaves him late to turn and cover a seam.
  if (job === 'force') {
    if (t < 0.88) return z
    return matchZone(s, i, at(across(s, sign * 10.2), Math.min(106, s.spot + 13.5)), true)
  }
  if (rush(job)) {
    if (job === 'contain' && n >= 4 && t < 0.85) return at(across(s, sign * 10.58), s.spot + 0.52)
    const inside = q.y < s.spot - 1.8 && Math.abs(out) < 4
    // Only the edge he rolls toward goes after him. The far one keeps the flat.
    const away = mayThrow(s) && out * sign <= -4
    if (job === 'contain' && n >= 4 && t > 0.81 && (inside || away))
      return matchZone(s, i, at(b + sign * 9.2, Math.min(105, s.spot + 5.1)), false)
    if (job === 'contain' && Math.abs(out) < 5.4 && t < 2.05 && q.y < s.spot - 1.4)
      return at(b + sign * 6.9, Math.max(s.spot - 4.2, q.y + 1))
    if (job === 'edge' && t < 0.56) return at(b + sign * 7.14, s.spot - 2.45)
    if (job === 'shoot' && p.y > s.spot - 0.65) return at(z.x, s.spot - 2.7)
    if (n < 4 && t < 0.47) return at(b + beside(s, p.x) * 0.86, s.spot - 3)
    return pursuit(p, q, 0.23 + 0.05 * k)
  }
  // A run fit belongs to a gap, not to the quarterback's starting
  // point. Keep the middle free of the guards and do not chase the
  // same play fake with both linebackers.
  if (job === 'fit') {
    const mark = stepUp(s) === i || (Math.abs(out) < 4 && q.y >= s.spot - 0.4)
    if (mark) return { ...pursuit(p, q, 0.3), mark: qb(s) }
    if (t > 0.83 && !s.exchange && (q.y < s.spot - 1.8 || Math.abs(out) >= 4)) {
      const hook = n === 5 ? 0 : sign * (n >= 7 ? 9.4 : 6.44)
      return matchZone(s, i, at(b + hook, Math.min(105, s.spot + (n >= 7 ? 9.6 : 6.1))), false)
    }
    if (n === 5) return at(b + clamp(out * 0.78, -2.1, 2.1), s.spot + 2.65)
    if (n >= 7) return at(b + sign * 4.36, s.spot + 2.3)
    return at(b + sign * (t < 0.44 ? 4.7 : 2.88), s.spot + (t < 0.52 ? 3.6 : 1.35))
  }
  const takingOff = (q.y >= s.spot - 1.5 && q.vy > 2) || (Math.abs(out) > 7 && q.vy > 1)
  // Stay square to the QB until the runner commits. Running at his
  // hands too early lets a free climbing center pick off the spy.
  if (job === 'spy') {
    const climbing = q.vy > 3.4 && q.y > s.spot - 3.25
    const slot = b + clamp(out + q.vx * (climbing ? 0.31 : 0.17), -14, 14)
    if (climbing || takingOff) return at(slot, Math.max(s.spot + 1.26, q.y + 0.34))
    return at(slot, s.spot + 3.92)
  }
  if (individual(job)) {
    const mark = qb(s) + liveMatchup(s, n),
      w = s.players[mark]
    const next = pursuit(p, w, 0.13 + 0.054 * k)
    const release = job === 'press' && t < 0.82
    const cushion = job === 'bracket' ? 3.1 : job === 'trail' ? 0.06 : release ? 0 : 1.92
    next.x += sign * (job === 'bracket' ? -1.2 : 0.58)
    next.y += cushion
    if (!release && job !== 'trail') next.y = Math.max(next.y, s.spot + Math.max(0, 4.85 - 3.7 * t))
    return { ...next, mark }
  }
  const deep = ['deep', 'half', 'third', 'quarter'].includes(job)
  if (stepUp(s) === i) return { ...meet(s), mark: qb(s) }
  return matchZone(s, i, z, deep)
}
export interface Assignment {
  kind: 'cover' | 'zone' | 'spy' | 'rush' | 'contain' | 'fit' | 'force' | 'stop'
  /** Absolute shirt index, or -1 for an unoccupied area. */
  shirt: number
  landmark: Point | null
}

/** Use the defender's own call and the visible players. A guest cannot
 * see the opponent's play or any of its receiver adjustments. */
export function assignment(s: Field, i: number): Assignment | null {
  const passer = qb(s)
  if (
    (s.phase !== 'set' && s.phase !== 'live') ||
    team(i) === s.offense ||
    !throwing(s, passer) ||
    s.fumble ||
    s.picked
  )
    return null
  const job = duty(s, i)
  if (job === 'spy') return { kind: 'spy', shirt: passer, landmark: null }
  const landmark = defensive(s, i)[1]
  const step = coverage(s, i, landmark)
  if (step.zone)
    return {
      kind: 'zone',
      shirt: s.phase === 'set' ? -1 : (step.mark ?? -1),
      landmark: step.zone,
    }
  if (step.mark !== undefined)
    return { kind: step.mark === passer ? 'stop' : 'cover', shirt: step.mark, landmark: null }
  if (job === 'force' || job === 'fit' || job === 'contain')
    return { kind: job, shirt: -1, landmark: s.phase === 'set' ? landmark : step }
  return { kind: 'rush', shirt: passer, landmark: null }
}
export function chase(s: Field, i: number) {
  const p = s.players[i],
    leader = s.players[s.carrier],
    k = ability(s, i),
    away = s.picked ? -1 : 1
  const d = distance(p, leader)
  if (s.unit === 'kickoff' && s.picked && !s.fumble) {
    // The kicker is the last man back and another stays in the middle in
    // front of him. They wait for the runner, then step up to him.
    const last = pos(i) === 0,
      cushion = last ? 17 : 8
    if ((last || pos(i) === 5) && leader.y > (last ? 54 : 70) && d > cushion * 0.6 && p.y < leader.y)
      return at(leader.x * 0.85, Math.min(leader.y - cushion, COVER_LINE))
  }
  if (!s.picked && pos(i) >= 4 && duty(s, i) === 'contain' && leader.y < s.spot && Math.abs(beside(s, leader.x)) < 10) {
    const side = (pos(i) === 4 ? -1 : 1) * s.wing[team(i)]
    if (side * leader.vx > 3.5) return at(across(s, side * 12.7), s.spot - 0.7)
  }
  if (!s.picked && duty(s, i) === 'force' && leader.y < s.spot + 1.12 && d > 2.66) {
    // The linebacker takes the outside shoulder. Stay square behind him
    // with room to close the cutback or chase a sweep past the block.
    const side = (pos(i) === 8 ? -1 : 1) * s.wing[team(i)]
    const x = beside(s, leader.x) * side
    const speed = leader.vx * side
    if (x > 1 && x < 11.4) {
      const alley = clamp(x + 0.27 * speed, 5.8, 11.4)
      return at(across(s, side * alley), s.spot + (x < 7 ? 3.24 : 1.79))
    }
  }
  const to = pursuit(p, leader, 0.56 + 0.12 * k)
  // Leave one deep tackler over the top and take a flatter angle from
  // the inside. Otherwise the whole defense piles up behind a cut.
  const safety = pos(i) === 8 || pos(i) === 9
  if (d > 8 && !s.picked && p.y - leader.y > 2 && safety && duty(s, i) !== 'force' && !downhill(s, i)) {
    to.y = clamp(to.y + away * Math.min(4, d * 0.18), -7, LENGTH + 7)
  }
  if (d > 5 && (p.y - leader.y) * away > 1.7) {
    const inside = Math.sign(p.x - leader.x)
    to.x += inside * Math.min(1.15, d * 0.051)
    to.y = clamp(to.y + away * Math.min(4, d * 0.11), -7, LENGTH + 7)
  }
  return to
}

/** Take the ball away at the catch point. The last safety should stay
 * goal side of a short pass instead of running past a potential tackle. */
export function breakOnPass(s: Field, i: number, human: boolean, bracket: boolean) {
  const p = s.players[i],
    f = s.flight!,
    to = f.to
  // A human defender keeps his leverage while the stick is at rest.
  if (human) {
    const w = s.players[f.target]
    return at(w.x + w.vx * 0.085, w.y + w.vy * 0.085)
  }
  if (bracket && !f.tip) {
    // A safety rotates toward the flight path. His underneath
    // partner contests the hip, rather than chasing the same dot.
    const safety = pos(i) === 8 || pos(i) === 9
    const u = clamp((f.to.y - f.from.y) / 28, 0, 1)
    const x = f.to.x - Math.sign(f.to.x) * (safety ? 0.88 : 0.24)
    return at(x, f.to.y - (safety ? 0.35 : 1.98) * u)
  }

  const deep = pos(i) === 8 || pos(i) === 9
  const ahead = p.y - to.y,
    d = distance(p, to)
  if (deep && ahead > 4 && d > 7) return at(to.x + (p.x - to.x) * 0.12, to.y + 3)
  const dy = clamp((p.y - to.y) * 0.06, -0.4, 0.4)
  return at(to.x, to.y + dy)
}
