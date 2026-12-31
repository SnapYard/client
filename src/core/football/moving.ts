import { width } from './builds.ts'
import { accelerate, animation } from './contact.ts'
import {
  at,
  back,
  clamp,
  distance,
  LENGTH,
  lineman,
  loose,
  qb,
  SIDE,
  team,
  throwing,
  type Point,
  type Runner,
} from './field.ts'
import { tied } from './wrap.ts'
import { lying, toGround } from './ground.ts'
import { call, gap, mesh } from './plays.ts'
import { breakOnPass, chase, coverage, crease, lane, leadBlock } from './pursuit.ts'
import { track } from './receiver.ts'
import { chaseLoose } from './fumble.ts'

import type { Snap } from './snap.ts'
import { think } from './thinking.ts'

/** Where whoever has the ball runs with it. */
function carry(snap: Snap, i: number, p: Runner) {
  const s = snap.s
  if (snap.assigned[i] < 0) return lane(s, i)
  // A handoff starts through its designed crease. Steering always overrides it.
  if (s.kick && s.picked && s.kick.caught - p.y < 9 && Math.abs(s.lane) === 1) return at(p.x + s.lane * 3.12, p.y - 6)
  if (i === back(s) && gap(s) && p.y < s.spot + 1.33) return crease(s, p)
  if (i === qb(s) && call(s).run && p.y < s.spot + 0.75) return at(s.hash - Math.sign(gap(s)) * 5.64, s.spot + 1.24)
  return at(p.x, p.y + (s.picked ? -6 : 6))
}
/** Where a player wants to be: on the route, at a block, at the ball or after whoever has it. */
function follow(snap: Snap, i: number): Point {
  const s = snap.s,
    p = s.players[i],
    path = snap.paths[i],
    off = team(i) === s.offense
  const free = loose(s)
  if (free) return chaseLoose(free)
  if (s.flight) {
    const f = s.flight
    if (i === f.target && !f.away) {
      if (snap.improvised || f.tip || f.duration - f.age < 0.38 || snap.index[i] === path.length - 1) return f.to
    } else if (!off) {
      if (!snap.reads.seen(i, snap.time)) {
        if (p.vy > 4.2 && distance(p, s.players[f.target]) < 4.4) return at(p.x + p.vx * 0.36, p.y + p.vy * 0.36)
        return snap.bracket?.cover(s, i) ?? coverage(s, i, path[1])
      }
      return breakOnPass(s, i, snap.assigned[i] >= 0, snap.bracket?.watches(i) ?? false)
    } else if (i === qb(s)) return p
    else if (lineman(s, i)) return snap.front.target(i, snap.time)
    else if (!f.tip && f.duration <= 0.85 && snap.assigned[i] < 0) {
      // Clear the intended receiver's path when two routes cross.
      const w = s.players[f.target]
      if (distance(p, w) < width(s, i, f.target) + 0.9) return at(p.x + (p.x - w.x), p.y + (p.y - w.y))
    }
  } else if (i === s.carrier && !throwing(s, i)) return carry(snap, i, p)
  else if (team(i) !== team(s.carrier) && lying(s)) return toGround(s, i)
  else if (team(i) !== team(s.carrier))
    return s.passed && !snap.reads.fooled(i, snap.time)
      ? chase(s, i)
      : (snap.bracket?.cover(s, i) ?? coverage(s, i, path[1]))
  else if (lineman(s, i) && !s.picked) return snap.front.target(i, snap.time)
  else if (s.passed) return leadBlock(s, i)
  else if (s.exchange && i === qb(s)) return path[1]
  else if (s.exchange && i === back(s)) {
    const play = call(s),
      m = mesh(play)
    if (play.run === 'counter' && snap.time < 0.23) return path[1]
    if (play.run === 'draw' && snap.time < 0.58) return path[0]
    return at(s.hash + m.x * s.wing[s.offense], s.spot + m.y)
  }
  if (i === back(s) && !s.passed && !s.exchange && snap.assigned[i] < 0) {
    const block = snap.front.check(snap.time)
    if (block) return block
  }
  if (snap.escape.runs && i === qb(s) && throwing(s, i) && snap.assigned[i] < 0) return lane(s, i)
  while (snap.index[i] < path.length - 1 && distance(p, path[snap.index[i]]) < 0.92) snap.index[i]++
  return path[snap.index[i]]
}
/** One step of a player: the timers, what the hands and the feet are at, and the way there. */
export function move(snap: Snap, i: number, p: Runner, dt: number) {
  const s = snap.s,
    t = snap.time,
    human = snap.assigned[i] >= 0
  p.boost = Math.max(0, p.boost - dt)
  p.rest = Math.max(0, p.rest - dt)
  p.cool = Math.max(0, p.cool - dt)
  p.ask = Math.max(0, p.ask - dt)
  p.action = Math.max(0, p.action - dt)
  if (p.move === 'engaged' || tied(s, i)) return
  if (p.move === 'setJump' || p.move === 'setDive') {
    if (s.flight?.target !== i || s.flight.tip) p.action = p.cool = 0
    else if (!p.action) snap.act(i, p.move === 'setJump' ? 'main' : 'skill')
  }
  if (!p.action) {
    if (p.move === 'layout' && i === s.carrier && !s.flight) snap.ground.land()
    else if (p.move === 'dive' || p.move === 'layout' || p.move === 'rip') animation(p, 'down', 0.52, 0.87)
    else p.move = 'idle'
    if (p.move === 'idle') p.link = -1
  }
  if (i === s.carrier && lying(s)) return snap.ground.slip(p, dt, snap.manual(i))
  if (p.move === 'toes') {
    p.x += p.vx * dt
    p.y += p.vy * dt
    return
  }
  if (t >= snap.next[i] || loose(s)) {
    snap.next[i] = t + (human ? 0.05 : snap.interval[i])
    if (!human) think(snap, i)
    const target = follow(snap, i)
    snap.targets[i].x = target.x
    snap.targets[i].y = target.y
  }
  const exchanging = s.exchange && (i === back(s) || i === qb(s))
  const stick = exchanging ? null : snap.manual(i),
    target = snap.targets[i]
  const planted = p.move !== 'jump' && p.move !== 'swat'
  if (planted && p.move !== 'dive' && p.move !== 'layout' && p.move !== 'fill' && p.move !== 'rip') {
    const steer =
      s.flight?.target === i && (stick || snap.improvised)
        ? track(p, s.flight, stick ?? at(target.x - p.x, target.y - p.y))
        : stick
    let x = steer ? steer.x : target.x - p.x,
      y = steer ? steer.y : target.y - p.y
    const d = Math.max(1, Math.hypot(x, y)),
      speed = accelerate(p, s, i, t)
    x = (x / d) * speed
    y = (y / d) * speed
    if (p.move === 'swim' && p.action > 0.34) {
      x = clamp(p.vx * 1.04, -6.43, 6.43)
      y = -4.36
    }
    if (p.move === 'juke') {
      x = snap.cut[i] * 11.4
      y = s.picked ? -6.95 : 6.95
    }
    if (p.move === 'down' || p.move === 'pancake' || p.move === 'spin' || (!human && t < snap.reaction[i] * 0.33))
      x = y = 0
    const speedChange = Math.min(1, (p.move === 'juke' ? 31 : lineman(s, i) ? 12 : 13.5) * dt)
    p.vx += (x - p.vx) * speedChange
    p.vy += (y - p.vy) * speedChange
  }
  const edge = i === s.carrier && !s.flight ? SIDE + 0.2 : SIDE - 0.35
  p.x = clamp(p.x + p.vx * dt, -edge, edge)
  p.y = clamp(p.y + p.vy * dt, -9, LENGTH + 9)
}
