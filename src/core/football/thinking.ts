import { distance, diveNow, eligible, loose, qb, team, throwing } from './field.ts'
import { quits } from './yield.ts'
import { lying } from './ground.ts'
import { ability, threat } from './pursuit.ts'
import { covering } from './rollout.ts'

import type { Snap } from './snap.ts'

/** The buttons that somebody nobody plays would press now. */
export function think(snap: Snap, i: number) {
  const s = snap.s,
    p = s.players[i],
    leader = s.players[s.carrier],
    k = ability(s, i),
    t = snap.time
  if (p.move !== 'idle' || loose(s)) return
  if (throwing(s, i)) {
    const { pocket, escape } = snap
    if (escape.runs) {
      if (escape.dumps(k)) snap.throwBall(-1)
      return
    }
    const target = pocket.decide(s, t, k, snap.paths, snap.index, snap.random, n => snap.manual(n))
    snap.next[i] = Math.min(snap.next[i], pocket.next)
    if (target > 0) snap.throwBall(target)
    else if (!pocket.set && !escape.takesOff(t, k) && escape.dumps(k)) snap.throwBall(-1)
    return
  }
  if (!s.passed && !s.exchange && t < 0.35 && team(i) === s.offense && eligible(s, i) && !p.cool) {
    // Try to beat a visible jam with a release off the line.
    if (threat(s, i).near < 2.37 && snap.random() < 0.36 + k * 0.18) snap.act(i, 'skill')
    return
  }
  if (t < snap.reaction[i]) return
  if (s.flight) {
    if (!snap.reads.seen(i, t)) return
    const f = s.flight,
      time = f.duration - f.age
    if ((f.target === i || team(i) !== s.offense) && time < 0.336 && time > 0.085 && distance(p, f.to) < 3.7) {
      if (f.target === i && diveNow(s, i)) snap.act(i, 'skill')
      else if (f.target === i && f.high) snap.act(i, 'main')
      else if (f.target === i) {
        if (snap.random() < 0.26 + k * 0.16) snap.act(i, 'main')
      } else if (snap.random() < (f.high ? 0.37 : 0.128) + k * 0.074)
        snap.act(i, snap.random() < 0.48 ? 'skill' : 'main')
    }
    return
  }
  if (i === s.carrier) {
    if (quits(s, i)) return snap.ground.giveUp()
    const { near } = threat(s, i)
    if (near < 2.72 && snap.random() < 0.086 + k * 0.085) snap.act(i, snap.random() > 0.62 ? 'skill' : 'main')
    if (!p.rest && near < 7 && p.y > s.spot) snap.act(i, 'burst')
  } else if (team(i) === team(s.carrier)) {
    if (s.passed && distance(p, leader) < 9 && i !== qb(s)) snap.act(i, 'main')
  } else if (!lying(s)) {
    const d = distance(p, leader)
    if (d < 3.15 && t > 0.56 && !covering(s, i) && snap.random() < 0.16 + 0.13 * k) {
      const squared = s.passed && (p.y - leader.y) * (s.picked ? -1 : 1) > 0.58 && Math.abs(p.x - leader.x) < 1.19
      snap.act(i, squared && snap.random() < 0.43 + 0.15 * k ? 'skill' : 'main')
    }
    if (!throwing(s, s.carrier) && d > 4 && d < 17 && t > 1.3 && p.y < leader.y + 2) snap.act(i, 'burst')
  }
}
