import {
  at,
  base,
  captain,
  clamp,
  distance,
  END,
  LENGTH,
  pos,
  qb,
  returner,
  SIDE,
  team,
  type Field,
  type Finish,
  type Point,
  type Runner,
} from './field.ts'
import { separate, width } from './builds.ts'
import {
  escort,
  isReturner,
  kneelDown,
  landingTouchback,
  MIDFIELD,
  penaltySpot,
  pitch,
  readTime,
  release,
  released,
  tooShort,
} from './landing.ts'
import { remember } from './moments.ts'
import { atPosts, freeKick } from './match.ts'
import { deflect } from './blocked.ts'
import { clearPunter, handOnBall, luck, rushPath, rusher } from './rush.ts'
import {
  catchSpot,
  fieldHeight,
  fieldKick,
  kickPath,
  kickStart,
  ONSIDE_YARDS,
  onsideLine,
  onsideTouch,
  stride,
  through,
  trajectory,
} from './kicking.ts'

function run(p: Runner, to: Point, speed: number, dt: number) {
  const dx = to.x - p.x,
    dy = to.y - p.y
  const rate = speed / Math.max(1.55, Math.hypot(dx, dy))
  const lag = Math.min(1, dt * 14)
  p.vx += (dx * rate - p.vx) * lag
  p.vy += (dy * rate - p.vy) * lag
  p.x += p.vx * dt
  p.y += p.vy * dt
}
/** A returner who leaves a kick alone never follows it out in front of the landing zone. */
const SETTLE = 84
/** Who takes whom at the line of a place kick or a punt. The snapper has nobody over him. */
const BLOCK_MAN = [6, 7, 9, 10, 4, 8, 2, 3, 2, 1, 0]
const RUSH_MAN = [10, 9, 8, 7, 4, 5, 0, 1, 5, 2, 3]
function protect(s: Field, i: number, dt: number, roll: number) {
  const k = s.kick!,
    n = pos(i),
    off = team(i) === s.offense,
    p = s.players[i]
  if (off && n === 5 && s.unit !== 'punt') {
    p.move = 'holder'
    return
  }
  if (!off && i === rusher(s)) {
    const to = rushPath(s, roll)
    if (to) {
      const punt = s.unit === 'punt'
      p.link = -1
      run(p, to, punt ? 10.75 : 6.4, dt)
      const up = k.jump === i && k.leap > 0 && k.leap <= 0.54
      p.move = !up ? 'idle' : punt ? 'dive' : 'jump'
      if (up) p.action = punt ? k.leap * 0.52 : k.leap
      return
    }
  }
  const wing = s.unit === 'punt' && s.lane === 2
  const opposite = base(1 - team(i)) + (off ? (n === 3 && wing ? 5 : RUSH_MAN[n]) : n === 5 && wing ? 3 : BLOCK_MAN[n])
  const foe = s.players[opposite]
  if (!off && i === k.jump && k.leap > 0 && k.leap <= 0.54) {
    p.move = 'jump'
    p.action = k.leap
  } else if (distance(foe, p) <= 2.25 && (n !== 5 || (wing && !off)) && (off || n !== 10)) {
    p.link = opposite
    p.move = 'engaged'
  } else {
    p.link = -1
    p.move = 'idle'
  }
  const spot = kickStart(s, n, off)
  run(
    p,
    at(
      k.side + (spot.x - k.side) * (off ? 0.99 : 0.94),
      s.spot + (off ? -0.77 : 0.82) + Math.min(0.38, k.elapsed * 0.36),
    ),
    off ? 3 : 4.3,
    dt,
  )
}
function approach(s: Field, dt: number, roll: number) {
  const k = s.kick!,
    q = s.players[qb(s)]
  const t = 1 + k.elapsed / stride(s.unit)
  const punt = s.unit === 'punt'
  const start = kickStart(s, 0, true),
    foot = k.side - 0.195
  // A punter stands still for the snap and steps into the kick with the ball in hand.
  const plant = clamp(punt ? (k.elapsed + 0.8) / 0.56 : t * 1.19, 0, 1)
  q.x = start.x + (foot - start.x) * plant
  q.y = start.y + (k.from - 0.71 - start.y) * plant
  const seconds = !punt ? stride(s.unit) : plant > 0 ? 0.56 : Infinity
  q.vx = (foot - start.x) / seconds
  q.vy = (k.from - 0.78 - start.y) / seconds
  if (k.elapsed >= -0.235) {
    q.move = 'kick'
    q.action = 0.57 - k.elapsed
    q.vx = q.vy = 0
  }
  for (const [i, p] of s.players.entries()) {
    if (i === qb(s)) continue
    const off = team(i) === s.offense,
      n = pos(i)
    // Both lines of a kickoff stand still from the whistle until the ball lands.
    if (s.unit === 'kickoff') continue
    if (freeKick(s.unit)) {
      if (off) p.vx = p.vy = 0
    } else if (punt && ((off && [1, 2].includes(n)) || (!off && n > 5))) {
      if (n !== 10) run(p, at(p.x, s.spot + 29), off ? 9.26 : 6.51, dt)
    } else protect(s, i, dt, roll)
  }
  if (k.elapsed >= 0) k.stage = 'air'
}
/** Only the kicker and the two returners move while a kickoff is in the air. */
function kickoffFlight(s: Field, dt: number) {
  const k = s.kick!,
    { point, deep, out, time } = fieldKick(s),
    go = released(k),
    ball = kickPath(s, go ? k.elapsed + 0.18 : undefined)
  const spot = go ? ball : point
  const landing = at(clamp(spot.x, -SIDE + 0.64, SIDE - 0.64), Math.min(107.4, spot.y + 0.78))
  for (const [i, p] of s.players.entries()) {
    p.link = -1
    if (i === qb(s) && k.elapsed < 0.55) {
      p.move = 'kick'
      p.action = 0.57 - k.elapsed
      continue
    }
    p.move = 'idle'
    if (i === returner(s)) {
      if (deep || out) {
        const inside = Math.sign(landing.x || 1)
        run(p, at(landing.x - inside * 3.9, clamp(landing.y, SETTLE, LENGTH - 2.4)), 9, dt)
      } else if (k.elapsed > readTime(k)) {
        run(p, landing, 10.1, dt)
        if (!go && k.elapsed > time - 0.33) p.move = 'reach'
      }
    } else if (isReturner(s, i)) {
      if (k.elapsed > readTime(k)) run(p, escort(s, i, landing), 7.6, dt)
    } else if (go) run(p, release(s, i, ball), team(i) === s.offense ? 8.9 : 7.9, dt)
    else if (i === qb(s)) run(p, at(p.x, MIDFIELD - 3), 4.6, dt)
    else p.vx = p.vy = 0
  }
}
/** A computer returner reads the coverage late in the flight, and signals if it will be on top of him. */
function readCoverage(s: Field, landing: Point, left: number, dt: number) {
  if (s.unit !== 'punt' || captain(s, 1 - s.offense) >= 0 || left > 0.6 || left + dt <= 0.6) return
  for (let j = qb(s); j < qb(s) + 11; j++) {
    const p = s.players[j]
    if (distance(at(p.x + p.vx * left, p.y + p.vy * left), landing) < 4) s.kick!.fair = true
  }
}
function flight(s: Field, dt: number, roll: number) {
  const k = s.kick!,
    punt = s.unit === 'punt'
  const lane = s.lane === 2 ? 0 : s.lane
  const { point, time, deep, out } = fieldKick(s)
  const landing = at(clamp(point.x, -SIDE + 0.64, SIDE - 0.64), Math.min(punt ? 99.9 : 107.4, point.y + 0.78))
  for (const [i, p] of s.players.entries()) {
    const n = pos(i),
      off = team(i) === s.offense
    if (i === qb(s) && k.elapsed < 0.55) {
      p.move = 'kick'
      p.action = 0.57 - k.elapsed
      continue
    }
    if (
      (atPosts(s.unit) || (punt && k.elapsed < (!off && s.lane === 2 ? 1.9 : 0.4) && (off ? n > 2 : n < 6))) &&
      i !== qb(s)
    ) {
      protect(s, i, dt, roll)
      continue
    }
    p.move = 'idle'
    p.link = -1
    if (atPosts(s.unit)) continue
    if (i === returner(s)) {
      if (deep || out) {
        // Clear the flight lane on a touchback. Signal teammates away from the ball.
        const inside = Math.sign(landing.x || 1)
        run(p, at(landing.x - inside * 3.9, Math.min(LENGTH - 2.4, landing.y)), 10.9, dt)
      } else {
        readCoverage(s, landing, time - k.elapsed, dt)
        run(p, landing, 10.9, dt)
        if (k.elapsed > time - 0.33) p.move = 'reach'
        else if (k.fair) p.move = 'signal'
      }
    } else if (off) {
      const start = kickStart(s, n, true)
      const close = punt && n !== 0 && n < 3
      const fan = clamp((k.elapsed - 0.4) / k.hang, 0, 1)
      const x = clamp(
        k.side +
          (start.x - k.side) * (close ? 1.12 - fan * 0.85 : punt ? 1.88 : 0.82) +
          (landing.x - k.side) * (close ? fan : 0.67),
        -25,
        25,
      )
      const depth = n === 0 ? 8 : close ? 58 : 48
      const target = at(x, Math.min(s.spot + depth, landing.y - 1))
      const speed = close ? 9.68 : n === 0 ? 5 : (punt ? 8.47 : 8.94) - 0.34 * (n % 4)
      run(p, target, speed, dt)
    } else {
      // Pair the two outside blockers with the gunners. Sending the
      // return team after the punter leaves the returner without that help.
      if (punt && s.lane !== 2 && (n === 6 || n === 7)) {
        const gunner = s.players[qb(s) + (n === 6 ? 1 : 2)]
        const guide = lane === 0 ? 1 : lane === (n === 6 ? -1 : 1) ? 1.1 : 0.75
        run(p, at(gunner.x + gunner.vx * 0.13, Math.min(landing.y - 2.5, gunner.y + 2.38)), 9.39 * guide, dt)
        continue
      }
      const seam = clamp(landing.x + lane * 5.1, -19, 19)
      const gap = n < 7 ? (n - 3) * 5.6 : n === 7 ? -2 : n === 8 ? 2 : lane === 0 ? 5.8 : -lane * 4.5
      const x = clamp(seam * (n < 7 ? 0.72 : 1) + gap, -25, 25)
      const depth = n < 7 ? (punt ? 26 : 34) : punt ? 34 : 48
      const y = Math.min(landing.y - (n < 7 ? 10 : 4), s.spot + depth + (n % 2) * 1.9)
      run(p, at(x, y), n < 6 ? 7.17 : 9.16, dt)
    }
  }
}
/** Resolve the kick at the uprights, or against real coverage and return players.
 * A sideline crossing is measured at that point, never at the projected landing. */
function result(s: Field, dt: number, roll: number): Finish | null {
  const k = s.kick!,
    b = trajectory(k)
  if (handOnBall(s, k, roll)) {
    deflect(s, luck(s, roll))
    return null
  }
  if (atPosts(s.unit)) {
    if (b.y < LENGTH + END - 0.001 && k.elapsed < k.hang) return null
    k.stage = 'down'
    const grade = through(k)
    if (grade === 'Good') return s.unit === 'point' ? 'Extra point' : 'Field goal'
    return grade
  }
  if (s.unit === 'kickoff') return landed(s, dt)
  s.next = clamp(Math.floor(LENGTH - b.y), 1, 99)
  if (Math.abs(b.x) >= SIDE) {
    k.stage = 'down'
    return b.y >= 100 ? 'Touchback' : 'Punt out'
  }
  const { deep, point, time } = fieldKick(s)
  if (deep) {
    // Keep the real arc until the ball hits the ground or leaves the end zone.
    return b.y >= LENGTH + END || k.elapsed >= k.hang ? 'Touchback' : null
  }
  if (k.elapsed < k.hang * 0.64 || b.h > fieldHeight) return null
  const who = returner(s),
    p = s.players[who]
  if (distance(p, b) > 2.64 && b.h > 0.01) return null
  if (distance(p, b) > 2.64) {
    k.stage = 'down'
    return 'Downed punt'
  }
  // Without a signal the ball is live, however close the coverage is.
  if (k.fair) {
    k.stage = 'down'
    // Do not let the last fraction of a physics step carry a catch across the line.
    if (k.elapsed - dt <= time && distance(p, point) <= 2.64) k.elapsed = time
    k.caught = trajectory(k).y
    if (k.caught >= LENGTH) return 'Touchback'
    s.next = catchSpot(k.caught)
    return 'Fair catch'
  }
  bringOut(s, who, b.y)
  return null
}
function bringOut(s: Field, who: number, yard: number) {
  const k = s.kick!,
    p = s.players[who]
  k.stage = 'return'
  k.caught = yard
  s.picked = true
  s.carrier = who
  // A kickoff starts the clock when it is touched in the field of play, or once it is brought out there.
  s.clock.running = !(s.unit === 'kickoff' && yard >= LENGTH)
  p.vx = (s.lane === 2 ? 0 : s.lane) * 3
  // He starts upfield, unless he is still running back for the ball. Then his momentum carries him on.
  if (p.vy < 2) p.vy = -4.2
  p.move = 'reach'
  p.action = 0.23
}
/** A kickoff has to come down in the landing zone and be returned. Too short
 * or out of bounds is a penalty. In the end zone it can be left or downed. */
function landed(s: Field, dt: number): Finish | null {
  const k = s.kick!,
    b = kickPath(s),
    down = k.elapsed >= k.hang
  if (Math.abs(b.x) >= SIDE || (down && tooShort(k))) {
    s.next = b.y >= LENGTH ? landingTouchback(k) : penaltySpot(s, b.y)
    return b.y >= LENGTH ? 'Touchback' : Math.abs(b.x) >= SIDE ? 'Kick out of bounds' : 'Short'
  }
  s.next = landingTouchback(k)
  // Nobody took it out of the air, and it came down behind the goal line.
  if (b.y >= LENGTH + END || (down && pitch(k).y >= LENGTH)) return 'Touchback'
  const { deep, out, point, time } = fieldKick(s)
  if (deep || out) return null
  if (k.elapsed < k.hang * 0.64 || b.h > fieldHeight) return null
  const who = returner(s),
    p = s.players[who]
  if (distance(p, b) > (down ? 1.5 : 2.2) && k.elapsed < k.hang + 4) return null
  if (b.y >= LENGTH && kneelDown(s, b)) {
    k.stage = 'down'
    if (!down && k.elapsed - dt <= time) k.elapsed = time
    k.caught = down ? b.y : point.y
    p.vx = p.vy = 0
    p.move = 'kneel'
    s.carrier = who
    return 'Touchback'
  }
  bringOut(s, who, b.y)
  return null
}
/** The hands team covers one lane early. Other lanes have to redirect.
 * The kicker's teammates may only recover after ten yards. */
function scramble(s: Field, dt: number, bobble: number): Finish | null {
  const k = s.kick!,
    b = trajectory(k)
  const eligible = b.y >= onsideLine(s)
  const end = trajectory(k, k.hang),
    t = k.elapsed / k.hang
  const choice = clamp(Math.round(end.x / 6.2), -1, 1)
  const covered = choice === s.lane
  const mark = at(clamp(end.x, -20, 20), end.y)
  const ready = k.leap > 0 && k.leap < 0.56
  const dive = clamp(1 - Math.abs(k.leap - 0.26) / 0.26, 0, 1)
  for (const [i, p] of s.players.entries()) {
    const off = team(i) === s.offense,
      n = pos(i)
    if (i === qb(s)) continue
    const a = kickStart(s, n, off),
      gap = a.x - mark.x
    const late = !off && Math.abs(gap) > 3 && !covered
    if (!off && t < (late ? 0.41 : 0.25)) continue
    const close = Math.abs(gap) < (off ? 3.68 : 4.77) && (off || n < 7)
    const x = close ? mark.x * (off ? 0.954 : 0.93) + gap * 0.11 : mark.x + gap * (off ? 0.68 : 0.71)
    const y =
      mark.y + (close ? (off ? 1.69 : -0.97 - (covered ? 0.48 : 0) - 0.42 * dive) : off ? -2.74 : n >= 7 ? 4.3 : 2.17)
    const speed = off ? (close ? 9.66 : 8.16) : 4.9 + (covered ? 1.57 : 0) + (ready ? 2 : 0)
    // Slow down at a short kick so the receiving side has room to field it.
    const braking = off && !eligible ? Math.min(y, mark.y - 1.1 + Math.max(0, k.range - ONSIDE_YARDS) * 0.68) : y
    const chase = !off && t > 1 && close
    run(p, at(chase ? mark.x : x, chase ? mark.y : braking), speed, dt)
    if (close && !off && ready && t > 0.58) {
      p.move = 'reach'
      p.action = 0.12 + 0.09 * dive
    }
    if (close && off && t > 0.74 && b.h > 1.4) {
      p.move = 'jump'
      p.action = clamp((1.084 - t) * k.hang, 0.01, 0.51)
    }
  }
  separate(s, s.players)
  if (t < 0.88 || (t < 1 && (b.h > 1.52 || !eligible))) return null
  const best = [-1, -1],
    nearest = [Infinity, Infinity]
  for (const [i, p] of s.players.entries()) {
    const a = Number(team(i) !== s.offense)
    if (i === qb(s)) continue
    const gap = distance(p, b)
    if (gap < nearest[a]) {
      best[a] = i
      nearest[a] = gap
    }
  }
  const touch = onsideTouch(k)
  const race = nearest[0] - nearest[1]
  const hands = (covered ? 0.58 : 0) + dive * 0.84 - (k.jump >= 0 && !ready ? 0.1 : 0)
  // A kick that barely rolls ten yards gives the hands team time to
  // fall on it. A pronounced last hop rewards a well struck kick.
  const low = clamp((0.626 - k.power) / 0.17, 0, 1)
  // Even a clean high hop is a long shot against the hands team.
  const chance = clamp(0.15 + touch * 0.12 - race * 0.1 - hands * 0.18 - low * 0.24, 0, 0.32)
  const keep = eligible && nearest[0] < 1.34 && bobble < chance
  const [winner, other] = keep ? best : [best[1], best[0]]
  if (nearest[Number(!keep)] > 1.34 && t < 1.41) return null
  s.carrier = winner
  s.picked = !keep
  const p = s.players[winner]
  k.stage = 'return'
  k.caught = b.y
  p.move = 'layout'
  p.action = 0.31
  p.vx = p.vy = 0
  if (distance(p, s.players[other]) < 2.08) {
    const d = s.players[other]
    d.move = 'dive'
    d.action = 0.16
  }
  if (keep) remember(s, 'Onside recovery', winner, other)
  return keep ? 'Onside recovered' : 'Kick secured'
}
export function kickStep(s: Field, dt: number, bobble: number): Finish | null {
  const k = s.kick!
  k.elapsed += dt
  k.leap = Math.max(0, k.leap - dt)
  if (k.stage === 'approach') approach(s, dt, bobble)
  else if (s.unit === 'onside') return scramble(s, dt, bobble)
  else if (s.unit === 'kickoff') kickoffFlight(s, dt)
  else flight(s, dt, bobble)
  separate(s, s.players)
  // Nobody runs into the punter: that would be a foul, and the rusher has a way around him.
  if (s.unit === 'punt' && s.lane === 2 && k.elapsed < 0.7) {
    const q = qb(s)
    clearPunter(s.players[rusher(s)], s.players[q], width(s, rusher(s), q) + 0.1)
  }
  if (k.stage !== 'air') return null
  const end = result(s, dt, bobble)
  if (end) k.stage = 'down'
  return end
}
export function clockPlay(s: Field, dt: number): Finish | null {
  const q = s.players[qb(s)]
  const spike = s.unit === 'spike'
  const t = 15 - s.left
  run(q, at(s.hash, s.spot - (spike ? 1.55 : 1.08)), 8, dt)
  separate(s, s.players)
  if (t > 0.2) q.move = spike ? 'spike' : 'kneel'
  if (t < (spike ? 0.62 : 0.88)) return null
  return spike ? 'Spike' : 'Kneel'
}
