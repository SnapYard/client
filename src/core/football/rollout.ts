import { at, base, clamp, distance, pos, qb, SIZE, targets, team, throwing, type Field, type Point } from './field.ts'
import { beside } from './hash.ts'
import { call, defensive, duty, individual, matchup, rush } from './plays.ts'

/** The quarterback has the ball, stands behind the line and has not thrown it yet. */
export const mayThrow = (s: Field) => throwing(s, qb(s)) && !s.exchange

const underneath = ['flat', 'curl', 'hook', 'middle', 'robber', 'fit']
const beaten = ['engaged', 'down', 'spin', 'pancake']

/** The side of the field a defender lines up on. */
export function flank(s: Field, i: number) {
  const n = pos(i),
    wing = s.wing[team(i)]
  return n === 0 || n === 1 || n === 4 || n === 7 || n === 8 ? -wing : wing
}
/** Whether a rusher, the contain player or a spy stands between the quarterback and the line. */
function met(s: Field) {
  const q = s.players[qb(s)],
    first = base(1 - s.offense)
  for (let i = first; i < first + SIZE; i++) {
    const job = duty(s, i),
      p = s.players[i]
    if (beaten.includes(p.move)) continue
    if (job === 'spy' && Math.abs(p.x - q.x) < 9) return true
    if (rush(job) && p.y > q.y - 0.6 && distance(p, q) < 8) return true
  }
  return false
}
/** When nobody else can meet a quarterback running at the line, one underneath
 * defender with no receiver near his zone may step up. Otherwise -1. */
export function stepUp(s: Field) {
  const q = s.players[qb(s)]
  if (!mayThrow(s) || q.y < s.spot - 1.5 || q.vy <= 2 || met(s)) return -1
  const first = base(1 - s.offense)
  // A receiver with a man on him needs no help from the zone he runs through.
  const manned = new Set<number>()
  for (let n = 0; n < SIZE; n++) if (individual(duty(s, first + n))) manned.add(matchup(s, n))
  let best = -1,
    near = 14
  for (let i = first; i < first + SIZE; i++) {
    const p = s.players[i]
    if (!underneath.includes(duty(s, i)) || beaten.includes(p.move)) continue
    const d = distance(p, q)
    if (d >= near) continue
    const zone = defensive(s, i)[1]
    const idle = targets.every(r => {
      const w = s.players[qb(s) + r]
      return manned.has(r) || (distance(w, zone) > 7 && distance(w, p) > 5)
    })
    if (idle) {
      best = i
      near = d
    }
  }
  return best
}
/** Wait square in front of him at the line, where he can still be tackled if he keeps the ball. */
export function meet(s: Field): Point {
  const q = s.players[qb(s)]
  return at(q.x + q.vx * 0.2, Math.max(s.spot + 0.9, q.y + 0.6))
}
/** Whether the passer, with a rusher `time` seconds away, gets to the line ahead of him, and nobody free stands in the way there. */
export function openLane(s: Field, time: number) {
  const q = s.players[qb(s)],
    first = base(1 - s.offense)
  if (time > 1.3 || (s.spot - q.y) / 7 > time + 0.1) return false
  for (let i = first; i < first + SIZE; i++) {
    const p = s.players[i]
    if (!beaten.includes(p.move) && Math.abs(p.x - q.x) < 4 && p.y > q.y - 0.5 && p.y < s.spot + 4) return false
  }
  return true
}
/** Defenders who owe their eyes to the receivers for as long as a pass can come. */
export function covering(s: Field, i: number) {
  if (!mayThrow(s) || team(i) === s.offense) return false
  const job = duty(s, i)
  if (rush(job) || job === 'spy') return false
  // A run fit in the middle still owns the gap in front of him.
  if (job === 'fit' && Math.abs(beside(s, s.players[qb(s)].x)) < 4) return false
  return stepUp(s) !== i
}
/** Seconds before a defender sees that the quarterback has crossed the line. A man
 * running upfield with his receiver has his back turned. A zone defender, or a man
 * covering a short route nearby, already has the quarterback in view. */
export function tuckRead(s: Field, i: number, reaction: number) {
  const job = duty(s, i),
    p = s.players[i]
  if (rush(job) || job === 'spy') return 0
  if (p.vy > 4.2) return reaction + 0.125
  const inView = !individual(job) || distance(p, s.players[qb(s)]) < 10
  return inView ? reaction * 0.57 : reaction
}
/** Zones slide with a rollout. The robber mirrors him from the inside, wherever he goes. */
export function lean(s: Field, i: number, z: Point, deep: boolean) {
  if (!mayThrow(s)) return z
  const x = beside(s, s.players[qb(s)].x)
  const wide = Math.sign(x) * Math.max(0, Math.abs(x) - 6)
  const shift = duty(s, i) === 'robber' ? wide * 1.15 : wide * (deep ? 0.15 : 0.3)
  return at(clamp(z.x + shift, s.hash - 21, s.hash + 21), z.y)
}
/** On a scramble the nearer safety runs downhill and the other stays over the top. */
export function downhill(s: Field, i: number) {
  if (s.carrier !== qb(s) || s.picked || s.fumble || call(s).run) return false
  const q = s.players[s.carrier],
    first = base(team(i)),
    other = s.players[first + (pos(i) === 8 ? 9 : 8)]
  return distance(s.players[i], q) < distance(other, q)
}
