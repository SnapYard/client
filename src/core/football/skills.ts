import { distance, skillFor, team, clamp, pos, qb, base, eligible, SIDE, type Field } from './field.ts'
import { duty, matchup } from './plays.ts'
import { width } from './builds.ts'
import { animation, protect } from './contact.ts'
import { threat } from './pursuit.ts'

/** Leaves his feet for the runner. Far from a passer it is only a move to get off a block. */
export function lunge(s: Field, i: number) {
  const p = s.players[i],
    to = s.players[s.carrier],
    d = distance(p, to)
  if (!s.passed && d > 3.82) return animation(p, 'shed', 0.43, 1.04)
  const scale = 11.8 / Math.max(0.1, d)
  p.vx = (to.x - p.x) * scale
  p.vy = (to.y - p.y) * scale
  animation(p, 'dive', 0.28, 1.45)
}
/** Cuts away from the nearest tackler, from the sideline, or where the stick says. Returns the side he goes to. */
export function juke(s: Field, i: number, stick: { x: number } | null) {
  const p = s.players[i],
    { best } = threat(s, i)
  let side = best < 0 || s.players[best].x > p.x ? -1 : 1
  if (stick && Math.abs(stick.x) > 0.4) side = Math.sign(stick.x)
  else if (Math.abs(p.x) > SIDE - 4) side = -Math.sign(p.x)
  protect(s, best)
  animation(p, 'juke', 0.34, 2.4)
  return side
}
/** A corner who presses gets one bump on his receiver at the line. */
export function jam(s: Field, i: number, bumped: Float64Array) {
  const n = pos(i)
  if (team(i) === s.offense || bumped[i] || duty(s, i) !== 'press') return
  const w = s.players[qb(s) + matchup(s, n)],
    p = s.players[i]
  if (p.move === 'idle' && w.move === 'idle' && distance(w, p) < width(s, i, qb(s) + matchup(s, n)) + 0.11) {
    bumped[i] = 1
    w.vy *= 0.24
    animation(w, 'spin', 0.16)
    animation(p, 'block', 0.29)
  }
}
/** One secondary button, assigned by position and phase of the down.
 * Committing early has a cost, especially when a receiver sells a fake. */
export function technique(s: Field, i: number) {
  const p = s.players[i],
    kind = skillFor(s, i)
  if (!kind) return
  if (kind === 'Lob') {
    s.lob = !s.lob
    return
  }
  const toward = (x: number, y: number, speed: number) => {
    const vx = x - p.x,
      vy = y - p.y,
      scale = speed / Math.max(0.01, Math.hypot(vx, vy))
    p.vx = vx * scale
    p.vy = vy * scale
  }
  if (kind === 'Dive') {
    const f = s.flight!
    const gap = distance(p, f.to)
    const time = clamp(f.duration - f.age, 0.11, 0.41)
    toward(f.to.x, f.to.y, clamp((gap - 0.74) / time, 5.2, 13.3))
    animation(p, 'layout', 0.49, 1.52)
  } else if (kind === 'Swat') {
    animation(p, 'swat', 0.47, 0.96)
  } else if (kind === 'Truck' || kind === 'Stiff arm') {
    protect(s, threat(s, i).best)
    animation(p, 'power', 0.465, 2.76)
  } else if (kind === 'Swim') {
    animation(p, 'swim', 0.48, 1.34)
  } else if (kind === 'Seal') {
    animation(p, 'punch', 0.46, 1.33)
  } else if (kind === 'Release') {
    animation(p, 'cut', 0.47, 1.12)
    p.boost = Math.max(0.4, p.boost)
  } else if (kind === 'Press') {
    let other = -1,
      near = 2.7
    for (let n = qb(s) + 1; n <= qb(s) + 5; n++) {
      const w = s.players[n],
        d = distance(w, p)
      if (d < near && w.move === 'idle' && w.y < s.spot + 5 && eligible(s, n)) {
        other = n
        near = d
      }
    }
    if (other >= 0) {
      const w = s.players[other]
      animation(w, 'spin', 0.36, 0.44)
      w.vy *= 0.1
      w.vx = Math.sign(w.x || 1) * 3.1
    }
    animation(p, 'press', 0.36, 1.3)
  } else if (kind === 'Hard tackle') {
    const target = s.players[s.carrier]
    toward(target.x, target.y, 13.6)
    animation(p, 'rip', 0.23, 1.56)
  } else if (kind === 'Fill gap') {
    const runner = s.players[s.carrier]
    toward(p.x + clamp((s.exchange ? s.players[qb(s) + 5].x : runner.x) - p.x, -1.92, 1.92), p.y - 4, 11)
    animation(p, 'fill', 0.34, 1.86)
  } else if (kind === 'Break') {
    // Safeties break downhill toward the closest underneath threat.
    let mark = s.players[base(1 - team(i))]
    let close = Infinity
    for (let n = qb(s) + 1; n <= qb(s) + 5; n++) {
      const w = s.players[n],
        d = distance(p, w)
      if (d < close) {
        mark = w
        close = d
      }
    }
    toward(mark.x + mark.vx * 0.27, mark.y + mark.vy * 0.27, 11.8)
    animation(p, 'fill', 0.31, 1.47)
  }
}
