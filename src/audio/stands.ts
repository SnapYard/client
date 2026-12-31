import { lastStand, scoring } from '../core/football/stats.ts'
import { atPosts } from '../core/football/match.ts'
import { overtime, touchdown, type Field } from '../core/football/field.ts'
/** Name, in point, length, loop overlap (seconds) and optional second take [name, in point, gain]. */
export const TAKES = {
  warm: ['warm', 0.48, 2.8, 0.42],
  early: ['early', 8.08, 5.02, 0.61],
  hush: ['hush', 0.15, 9.34, 1.08],
  charge: ['charge', 5.29, 5.61, 0.88],
  stand: ['stand', 4.08, 5.72, 0.94],
  pulse: ['early', 3.29, 4.49, 0],
  rising: ['warm', 3.75, 7.87, 0],
  claps: ['claps', 0.04, 2.61, 0],
  gain: ['gain', 0.02, 3.05, 0],
  chains: ['chains', 0.03, 3.92, 0],
  break: ['break', 0.04, 4.19, 0],
  flight: ['flight', 0, 3.14, 0],
  miss: ['miss', 0.03, 3.32, 0],
  denied: ['denied', 0, 2.84, 0],
  hit: ['hit', 0.08, 3.34, 0],
  stop: ['stop', 0, 4.64, 0],
  pick: ['pick', 0.06, 4.88, 0],
  convert: ['convert', 0.04, 5.34, 0],
  score: ['score', 0, 6.56, 0],
  paydirt: ['paydirt', 0, 6.61, 0],
  winner: ['winner', 0, 8.24, 0],
  overtime: ['overtime', 0, 6.21, 0],
  snap: ['snap', 0.067, 0.58, 0],
  pads: ['pads', 0.098, 0.9, 0],
  scrum: ['scrum', 0.468, 0.78, 0],
  catch: ['catch', 0.134, 0.47, 0],
  drive: ['drive', 0.013, 0.79, 0],
  whistle: ['whistle', 0, 0.69, 0],
  cut: ['cut', 0, 0.6, 0],
  release: ['release', 0.174, 0.62, 0],
  placekick: ['placekick', 0, 0.83, 0],
  punt: ['punt-laces', 0.331, 0.48, 0, ['punt-boom', 0.088, 0.63]],
  upright: ['upright', 0.024, 2.09, 0],
  swat: ['swat', 0.006, 0.56, 0],
  pancake: ['pancake', 0.216, 1.11, 0],
} as const
export type Cue = keyof typeof TAKES
export const sounds = Object.keys(TAKES) as Cue[]
let start = 0.3
export const CROWD = Object.fromEntries(
  sounds.map(name => {
    const length = TAKES[name][2],
      cue = { start, length }
    start = Math.round((start + length + 0.21) * 1000) / 1000
    return [name, cue]
  }),
) as Record<Cue, { start: number; length: number }>
export const duration = start + 0.3

/** A close finish or an elimination down gets the loudest reaction. */
export function stakes(s: Field, drives: number) {
  const late = s.clock.size ? s.clock.period >= 4 && s.clock.time <= 120 : s.drive >= drives * 2 - 2,
    close = Math.abs(s.points[0] - s.points[1]) <= 7
  const distance = s.line - s.spot
  const goal = s.line === 100 && !s.kick
  const specialist = s.unit === 'field goal' || s.unit === 'two'
  const extra = overtime(s, { drives, huddle: 0 })
  const big = specialist || extra || (late && close) || s.down === 4 || (goal && s.down >= 3)
  const din = clamp01(
    0.08 +
      (s.down - 1) * 0.15 +
      (s.down > 1 && distance >= 8 ? 0.14 : 0) +
      (late && close ? 0.23 : 0) +
      (goal ? 0.14 : 0) +
      (extra ? 0.44 : 0) +
      (specialist ? 0.21 : 0) +
      (s.clock.size && s.clock.period === 2 && s.clock.time <= 35 ? 0.13 : 0) +
      (s.kick?.stage === 'return' && s.kick.caught - s.players[s.carrier].y > 22 ? 0.31 : 0),
  )
  return { late, close, distance, extra, big, din, goal }
}
const clamp01 = (n: number) => Math.max(0, Math.min(1, n))
export function ambience(s: Field, drives: number) {
  const { big, din } = stakes(s, drives)
  if (s.phase === 'lobby' || s.phase === 'over') return 'warm'
  if (s.phase === 'set' && atPosts(s.unit)) return 'hush'
  if (s.phase === 'huddle' && big) return 'hush'
  if (s.phase === 'huddle') return s.down === 1 ? 'early' : 'warm'
  return din > 0.71 || s.down === 4 ? 'stand' : din > 0.39 ? 'charge' : s.down === 1 ? 'early' : 'hush'
}
export function reaction(s: Field, drives: number): { pool: Cue[]; volume: number } {
  const { big, late, extra, distance } = stakes(s, drives)
  const r = s.result
  const team = scoring(s)?.side ?? (s.picked ? 1 - s.offense : s.offense)
  if (lastStand(s))
    return {
      pool: !s.clock.time || s.clock.period === 5 ? ['winner', 'stop', 'overtime'] : ['stop', 'pick', 'hit'],
      volume: !s.clock.time || s.clock.period === 5 ? 0.89 : 0.74,
    }
  const ahead = s.points[team] - s.points[1 - team]
  if (touchdown(s)) {
    const swing = late && ahead >= 0 && ahead <= 7
    if (extra || swing) return { pool: ['winner', 'overtime'], volume: 0.91 }
    return { pool: ['score', 'paydirt', 'rising'], volume: big ? 0.79 : 0.66 }
  }
  if (r === 'Onside recovered') return { pool: ['pick', 'overtime', 'convert'], volume: 0.71 }
  if (r === 'Kick secured') return { pool: ['gain', 'chains', 'claps'], volume: 0.33 }
  if (r === 'Blocked kick') return { pool: ['pick', 'stop', 'overtime'], volume: big ? 0.79 : 0.57 }
  if (r === 'Field goal' || r === 'Extra point' || r === 'Two points' || r === 'Defensive two') {
    if (extra || (late && ahead >= 0 && ahead <= 3)) return { pool: ['winner', 'overtime', 'paydirt'], volume: 0.89 }
    if (r === 'Extra point') return { pool: ['gain', 'claps', 'chains'], volume: 0.23 }
    return { pool: ['convert', 'score', 'chains'], volume: r === 'Two points' || s.spot <= 70 ? 0.61 : 0.43 }
  }
  if (atPosts(s.unit) || r === 'Try failed')
    return { pool: r === 'Off the post' ? ['hit', 'denied'] : ['miss', 'denied'], volume: big ? 0.55 : 0.28 }
  if (r === 'Kick return' || r === 'Punt return') {
    if (s.gain >= (s.unit === 'punt' ? 18 : 30)) return { pool: ['rising', 'break', 'chains'], volume: 0.47 }
    return { pool: ['claps', 'gain'], volume: 0.2 }
  }
  if (r === 'Downed punt' || r === 'Punt out')
    return { pool: ['stop', 'gain', 'claps'], volume: s.next <= 10 ? 0.42 : 0.17 }
  if (r === 'Kick out of bounds' || r === 'Short') return { pool: ['gain', 'claps', 'chains'], volume: 0.26 }
  if (r === 'Touchback' || r === 'Fair catch' || r === 'Spike' || r === 'Kneel')
    return { pool: ['claps', 'gain'], volume: 0.14 }
  if (s.picked || r === 'Safety') return { pool: ['stop', 'pick', 'hit'], volume: 0.59 }
  if (r === 'Turnover on downs' || (s.ended && s.down === 4))
    return { pool: ['stop', 'convert', 'rising'], volume: 0.68 }
  if (r === 'Sack' || s.gain < 0) return { pool: ['hit', 'pick', 'denied'], volume: big ? 0.61 : 0.38 }
  if (r === 'Incomplete' || r === 'Intentional grounding')
    return { pool: ['miss', 'denied', 'flight'], volume: big ? 0.43 : 0.26 }
  if (r === 'First down' || s.gain >= distance) {
    if (s.down > 2 || s.gain > 24) return { pool: ['convert', 'rising', 'pulse'], volume: big ? 0.64 : 0.49 }
    return { pool: ['break', 'chains', 'gain'], volume: 0.35 }
  }
  if (!s.gain) return { pool: ['claps', 'miss', 'denied'], volume: big ? 0.34 : 0.13 }
  return { pool: ['claps', 'gain', 'break'], volume: big ? 0.36 : 0.13 + clamp01(s.gain / 12) * 0.115 }
}
