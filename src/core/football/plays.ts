import { kickStart } from './kicking.ts'
import { isKick } from './match.ts'
import { separate } from './builds.ts'
import { across, EDGE } from './hash.ts'
import { attack, defense, sets, type Pattern, type Coverage, type Offense } from './book.ts'
import { at, base, clamp, LENGTH, ownerSeat, pos, qb, SIDE, team, type Field, type Point } from './field.ts'

export const call = (s: Field) => attack[s.calls[s.offense]] ?? attack[0]
export const shell = (s: Field) => defense[s.calls[1 - s.offense]] ?? defense[0]
export const gap = (s: Field) => call(s).gap * s.wing[s.offense]
export const front = [-4.71, -2.34, 0, 2.34, 4.71]
export const edge = (n: number) => n === 6 || n === 10
/** A flip mirrors routes, pulling assignments and run fits, never the five bodies.
 * Keep the helmets in the line, with the tackles' feet staggered behind the guards. */
export function setPoint(n: number) {
  const x = front[n - 6]
  return at(x * (edge(n) ? 1.19 : 1), edge(n) ? -3.17 : n === 8 ? -1.15 : -1.55)
}
export const rush = (job: Coverage) => job === 'rush' || job === 'edge' || job === 'shoot' || job === 'contain'
export const individual = (job: Coverage) => job === 'man' || job === 'press' || job === 'trail' || job === 'bracket'
export const routeOptions: Pattern[] = ['go', 'slant', 'hitch', 'out', 'drag', 'post', 'wheel']
export const defOptions: Coverage[] = ['man', 'edge', 'spy', 'hook', 'flat', 'half', 'fit']
export function options(off: boolean, n: number) {
  if (!off) return ['Play call', 'Man', 'Blitz', 'QB spy', 'Hook', 'Flat', 'Deep', 'Run fit']
  if (!n) return []
  if (n <= 5) return ['Play call', 'Go', 'Slant', 'Hitch', 'Out', 'Drag', 'Post', 'Wheel']
  return ['Play call', 'Hold', 'Left', 'Right', 'Climb', 'Pull left', 'Pull right', 'Cut']
}
export function change(s: Field, i: number) {
  const a = ownerSeat(s, i)
  return a < 0 ? 0 : s.seats[a].change
}
export function pattern(s: Field, i: number): Pattern {
  return routeOptions[change(s, i) - 1] ?? call(s).routes[pos(i) - 1]
}
export function duty(s: Field, i: number): Coverage {
  return defOptions[change(s, i) - 1] ?? shell(s).jobs[pos(i)]
}
/** Align in yards relative to the ball. No route is allowed to leave the field. */
function marks(s: Field, path: number[][], flip = 1) {
  return path.map(([x, y]) => at(clamp(across(s, x * flip), -EDGE, EDGE), clamp(s.spot + y, -8, LENGTH + 8)))
}
export function handTime(play: Offense) {
  return play.run === 'draw'
    ? 1.13
    : play.run === 'counter'
      ? 0.86
      : play.run === 'power'
        ? 0.64
        : play.run === 'sweep'
          ? 0.56
          : 0.58
}
export function mesh(play: Offense) {
  const [, , , , , depth] = sets[play.set]
  if (play.run === 'sweep') return at(Math.sign(play.gap) * 2.66, depth - 0.22)
  return at(Math.sign(play.gap) * 0.84, play.set === 'Under' ? -3.42 : depth - 0.16)
}
function offense(s: Field, n: number) {
  const offense = call(s)
  const set = sets[offense.set]
  const d = set[5]
  const m = mesh(offense)
  const x = n === 0 ? 0 : n === 5 && offense.run === 'sweep' ? m.x * 0.38 : set[n - 1]
  const y =
    n === 0
      ? d
      : n === 5
        ? offense.set === 'Empty'
          ? -1.5
          : set[4] === 0
            ? -7.12
            : d - 0.7
        : n === 2
          ? -1.95
          : n === 4
            ? -1.49
            : -0.53
  const start = [x, y]
  const points = (...path: number[][]) => marks(s, [start, ...path], s.wing[s.offense])
  const sign = x < 0 ? -1 : 1
  const a = offense.gap
  if (!n) {
    if (offense.run)
      return points(
        [m.x * (offense.run === 'sweep' ? 0.68 : 0.46), m.y + 0.51],
        [-Math.sign(a) * 4, m.y - 1],
        [-Math.sign(a) * 8, 14],
      )
    return points([offense.roll * 0.5, d - 1.9], [offense.roll, d - 1.96])
  }
  if (n >= 6) {
    const w = front[n - 6],
      z = setPoint(n),
      g = gap(s)
    const start = [w, edge(n) ? -1.11 : n === 8 ? -0.46 : -0.73]
    const block = g ? [w + (w < g ? -1.15 : 1.15), 2.5] : [z.x, z.y]
    return marks(s, [start, block])
  }
  if (offense.run && n === 5) {
    const stem = offense.run === 'counter' ? [[-Math.sign(a) * 1.14, -6.37]] : []
    return points(...stem, [m.x, m.y], [a * 0.85, -1], [a, 1], [a * 1.22, 12])
  }
  if (offense.run && change(s, qb(s) + n) === 0) {
    if (Math.abs(a) > 5 && Math.sign(a) === sign) {
      const seal = Math.abs(x) < 10 ? a * 1.37 : a * 1.72
      return points([seal, 2.6], [seal, 7.4])
    }
    return points([x * 0.86, 4], [x * 0.7, 8])
  }
  return points(...cuts(pattern(s, qb(s) + n), x, y, sign))
}
function cuts(kind: Pattern, x: number, y: number, w: number) {
  const edge = w * (kind === 'out' || kind === 'sail' || kind === 'corner' || kind === 'fade' ? SIDE - 0.92 : 23)
  switch (kind) {
    case 'slant':
      return [
        [x, 3.4],
        [x - w * 14, 14],
        [x - w * 25, 24],
      ]
    case 'drag':
      return [
        [x, 2.5],
        [-w * 18, 4.3],
        [-w * 22, 8],
      ]
    case 'jet':
      return [
        [x, 4.6],
        [-w * 18, 6.5],
        [-w * 22, 12],
      ]
    case 'hitch':
      return [
        [x, 6.4],
        [x - w * 1.3, 4.8],
      ]
    case 'sit':
      return [
        [x, 3.6],
        [x - w * 1.4, 5.3],
      ]
    case 'speed':
      return [
        [x, 4.7],
        [w * 22, 6.5],
      ]
    case 'out':
      return [
        [x, 7.4],
        [edge, 7.6],
      ]
    case 'post':
      return [
        [x, 11.6],
        [x - w * 15, 27],
        [-w * 14, 50],
      ]
    case 'sail':
      return [
        [x, 7.3],
        [x + w * 8, 13.8],
        [edge, 14.6],
      ]
    case 'corner':
      return [
        [x, 9.3],
        [edge, 21],
        [edge, 34],
      ]
    case 'fade':
      return [
        [x + w * 3, 8],
        [edge, 32],
        [edge, 51],
      ]
    case 'wheel':
      return [
        [x + w * 5, Math.max(-1, y + 2)],
        [edge, 6],
        [edge, 49],
      ]
    case 'flat':
      return [
        [x + 3.4 * w, Math.max(-2, y + 1.7)],
        [edge, 1.2],
      ]
    case 'angle':
      return [
        [x + w * 4, 0],
        [x - w * 5, 9],
        [x - w * 7, 15],
      ]
    case 'arrow':
      return [
        [x + 4 * w, 3],
        [edge, 4.5],
      ]
    case 'hook':
      return [
        [x, 9.5],
        [x - w * 2, 7.9],
      ]
    case 'check':
      return [
        [x + 4 * w, -1.4],
        [x + w * 7, 2.4],
        [x + w * 6, 3.7],
      ]
    case 'swing':
      return [
        [x + w * 5, y - 1],
        [w * 17, -1.4],
        [w * 22, 3],
      ]
    case 'dig':
      return [
        [x, 13],
        [-w * 16, 13.5],
        [-w * 21, 19],
      ]
    case 'curl':
      return [
        [x, 13.9],
        [x - w * 2.7, 10.3],
      ]
    case 'over':
      return [
        [x, 7],
        [-w * 12, 19],
        [-w * 20, 20],
      ]
    case 'seam':
      return [
        [x * 0.83, 9],
        [x * 0.78, 49],
      ]
    case 'streak':
      return [
        [x, 9],
        [x + w * 1.7, 49],
      ]
    default:
      return [[x, 49]]
  }
}
const backfield = [
  [-5.9, 1],
  [-1.78, 1],
  [1.78, 1],
  [5.9, 1],
  [-8.75, 5.3],
  [0, 4.9],
  [8.75, 5.3],
  [-17.65, 5.8],
  [-7.1, 13.5],
  [7.1, 13.5],
  [17.65, 5.8],
]
/** Coverage assignments may adapt to a visible receiver split, never to the hidden route. */
export function matchup(s: Field, n: number) {
  // The defense mirrors across the formation. The two corners stay on their own side.
  const off = s.wing[s.offense],
    def = s.wing[1 - s.offense]
  const flank = off === def
  if (n === 7 || n === 10) return (n === 7) === flank ? 1 : 4
  if (n === 4 || n === 6) return (n === 4) === flank ? 2 : 3
  const jobs = shell(s).jobs
  // On a man blitz the safeties replace the linebackers who left.
  // One takes the back if the middle backer is coming, too.
  if (n === 8) {
    if (duty(s, base(1 - s.offense) + 8) === 'bracket') return 1
    if (!individual(jobs[4])) return flank ? 2 : 3
    if (!individual(jobs[5])) return 5
    return flank ? 2 : 3
  }
  if (n === 9) {
    if (!individual(jobs[6])) return flank ? 3 : 2
    if (!individual(jobs[5])) return 5
    return flank ? 3 : 2
  }
  return 5
}
export function defensive(s: Field, i: number) {
  const n = pos(i),
    job = duty(s, i),
    w = s.wing[1 - s.offense]
  let [x, y] = backfield[n]
  if (n < 4) x *= shell(s).width
  const sign = x < 0 ? -1 : 1
  if (job === 'shoot') {
    x = n === 5 ? 1.22 : sign * (n === 4 ? 1.15 : 3.8)
    // Stagger the second A-gap rusher so both can get through the
    // crease, at the cost of giving the QB time to throw hot.
    y = n === 5 && shell(s).jobs[4] === 'shoot' ? 4.32 : 2.85
  }
  if (job === 'edge') {
    x = sign * 8.2
    y = 2.85
  }
  if (job === 'contain' && n >= 4) {
    x = sign * 8.15
    y = 3.7
  }
  if (job === 'force') {
    x = sign * 9.42
    y = 8.7
  }
  if (job === 'fit') y = n >= 8 ? 6.4 : 3.75
  if (individual(job) && job !== 'bracket') {
    const r = sets[call(s).set][matchup(s, n) - 1] * s.wing[s.offense] * w
    x = r + (Math.abs(r) < 5 ? 0 : Math.sign(r) * 0.56)
    if (n === 5 || n === 9 || n === 8) y = 6.8
    else y = job === 'press' ? 1.58 : job === 'trail' ? 3.6 : 5.65
  }
  if (n === 8 && job === 'bracket') x = sets[call(s).set][0] * s.wing[s.offense] * w * 0.74
  if (n === 9 && job === 'half' && shell(s).jobs[8] === 'bracket') x *= s.wing[s.offense] * w
  if (n === 8 && job === 'deep') {
    x = -2
    y = 14
  }
  const end = zone(job, n, x)
  return marks(s, [[x, y], end], w)
}
/** The same landmarks drive diagrams and the zone defenders. */
function zone(job: Coverage, n: number, x: number) {
  const sign = x < 0 ? -1 : 1
  switch (job) {
    case 'flat':
      return [sign * 18, 5]
    case 'hook':
      return [x === 0 ? -4 : sign * 5.8, 8.6]
    case 'curl':
      return [sign * 11, 8.1]
    case 'middle':
      return [0, 10.6]
    case 'robber':
      return [0, 7]
    case 'deep':
      return [0, 21]
    case 'half':
      return [sign * 12, 20]
    case 'third':
      return [sign * 17, 18]
    case 'quarter':
      return [sign * (n === 7 || n === 10 ? 18 : 6), 17]
    case 'spy':
      return [0, 3.7]
    case 'press':
    case 'man':
    case 'trail':
    case 'bracket':
      return [x, 11]
    case 'edge':
      return [sign * 3.8, -4.7]
    case 'contain':
      return [sign * 7, -3.6]
    case 'force':
      return [sign * 10.32, 4.1]
    case 'fit':
      return [x * 0.45, 1]
    default:
      return [x * 0.55, -4.8]
  }
}
export function route(s: Field, i: number): Point[] {
  return team(i) === s.offense ? offense(s, pos(i)) : defensive(s, i)
}
export function align(s: Field) {
  for (const [i, p] of s.players.entries()) {
    const start = isKick(s.unit) ? kickStart(s, pos(i), team(i) === s.offense) : route(s, i)[0]
    p.x = start.x
    p.y = start.y
  }
  separate(s, s.players, true)
}
export function defaults(s: Field, pick: (n: number) => number) {
  const toGo = s.line - s.spot,
    short = toGo <= 3,
    long = toGo >= 9 && s.down >= 3
  const pool = short
    ? [0, 1, 4, 16, 17, 18, 19, 21, 23]
    : long
      ? [5, 6, 7, 8, 9, 10, 12, 13, 14, 15]
      : [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23]
  const d =
    s.spot >= 94
      ? [2, 3, 7, 11, 12, 13, 14, 15, 15]
      : short
        ? [2, 3, 8, 11, 12, 13, 14]
        : long
          ? [0, 1, 3, 4, 5, 6, 7, 9, 16, 19]
          : defense.map((_, i) => i).filter(i => i !== 15)
  s.calls[s.offense] = pool[pick(pool.length)]
  s.calls[1 - s.offense] = d[pick(d.length)]
  s.wing = [pick(2) ? 1 : -1, pick(2) ? 1 : -1]
}
