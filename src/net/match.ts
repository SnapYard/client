import { Vector3 } from 'three'
import { LEVELS } from '../core/levels.ts'
import type { Match, Phase, Place } from '../core/match.ts'
import type { Siege } from '../core/siege.ts'
import type { Sim } from '../core/sim.ts'
import { tidyPerson } from './messages.ts'

// What is said about a match. The pieces go the way all building does; this is who plays, the clock, the points and the catapults.

const r = Math.round
const PHASES: Phase[] = ['lobby', 'build', 'play', 'over'],
  NEWS = ['phase', 'fire', 'out', 'hurt'] as const
/** How a match stands, in whole numbers: `g` the phase, level, round and clock, `p` the places with their guns, `n` who has them, and `e` what has just happened. */
export interface Score {
  g: number[]
  p: number[][]
  n: string[]
  e: number[][]
}
const numbers = (a: unknown, least: number): a is number[] =>
  Array.isArray(a) && a.length >= least && a.every(v => typeof v === 'number' && Math.abs(v) < 1e10)

/** Tells everybody how the match on this computer stands. */
export class MatchHost {
  private readonly match: Match
  private readonly sim: Sim
  private last: Match['news'][number] | null = null
  private events: number[][] = []
  private wait = 0
  private said = ''
  constructor(sim: Sim) {
    this.sim = sim
    this.match = sim.match!
  }
  /** Notes what has happened. Call after every advance, before anyone else takes the news. */
  watch() {
    const { news } = this.match
    for (const n of news.slice(this.last ? news.lastIndexOf(this.last) + 1 : 0))
      if (this.events.length < 60)
        this.events.push([
          NEWS.indexOf(n.type),
          n.place?.n ?? -1,
          n.by?.n ?? -1,
          ...(n.at ? n.at.toArray().map(v => r(v * 100)) : []),
        ])
    this.last = news.at(-1) ?? this.last
  }
  forget() {
    this.events = []
    this.said = ''
  }
  /** How it stands. With `news`, what has happened since goes with it, once: that is for everybody, so somebody who has only just come is told none of it. */
  say(owner: string, news = false): Score {
    const m = this.match,
      siege = m.rules as Siege,
      { time } = this.sim
    return {
      g: [PHASES.indexOf(m.phase), LEVELS.indexOf(m.level), m.round, r(m.left * 10)],
      p: m.places.map(p => {
        const g = siege.guns[p.n]
        return [
          p.id,
          +p.bot | (+p.ready << 1),
          p.points,
          p.wins,
          p.out === null ? -1 : r((time - p.out) * 10),
          r(siege.health[p.n]),
          siege.frogs[p.n]?.id ?? 0,
          r(g.yaw * 100),
          r(g.wait * 10),
          r(Math.min(99, time - g.fired) * 100),
        ]
      }),
      n: m.places.map(p => (p.id ? p.name : owner)),
      e: news ? this.events.splice(0) : [],
    }
  }
  /** How it stands, if it is time to say so and there is anything to say. */
  tick(dt: number, owner: string): Score | null {
    if ((this.wait -= dt) > 0 && !this.events.length) return null
    this.wait = 0.2
    const s = this.say(owner, true),
      // Clocks run by themselves, so they are no news.
      sign = JSON.stringify([s.g.slice(0, 3), r(s.g[3] / 50), s.p.map(p => p.slice(0, 8).concat(+!!p[8])), s.n])
    if (sign === this.said && !s.e.length) return null
    this.said = sign
    return s
  }
}

/** Makes a copy of a match stand as its owner says. On `entering` the game takes us to our place itself, so the phase we find is no news. */
export function hearMatch(sim: Sim, s: Score, entering = false) {
  const m = sim.match!,
    siege = m.rules as Siege,
    was = `${m.phase} ${m.round}`
  if (!s || !numbers(s.g, 4) || !Array.isArray(s.p) || !Array.isArray(s.n) || !Array.isArray(s.e)) return
  m.phase = PHASES[s.g[0]] ?? m.phase
  m.level = LEVELS[s.g[1]] ?? m.level
  m.round = s.g[2]
  if (Math.abs(m.left - s.g[3] / 10) > 0.5 || !s.g[3]) m.left = s.g[3] / 10
  m.places.forEach((p, i) => {
    const row = s.p[i]
    if (!numbers(row, 10)) return
    p.id = row[0]
    p.bot = !!(row[1] & 1)
    p.ready = !!(row[1] & 2)
    p.points = row[2]
    p.wins = Math.max(0, Math.min(99, r(row[3]))) // a star is drawn for each
    p.out = row[4] < 0 ? null : (p.out ?? sim.time - row[4] / 10)
    p.name = p.id === m.me ? 'You' : tidyPerson(s.n[i]) || `Player ${i + 1}`
    siege.health[i] = row[5]
    siege.frogs[i] = sim.build.parts.get(row[6]) ?? null
    const g = siege.guns[i]
    if (p.id !== m.me) g.yaw = row[7] / 100
    g.wait = row[8] / 10
    const fired = sim.time - row[9] / 100
    if (row[9] < 9900 && Math.abs(fired - g.fired) > 0.3) g.fired = fired
  })
  // After a dropped connection the phase may be another one, and the word that said so is lost.
  const told = s.e.some(e => numbers(e, 3) && NEWS[e[0]] === 'phase')
  if (!entering && !told && `${m.phase} ${m.round}` !== was) m.news.push({ type: 'phase' })
  for (const e of s.e.slice(0, 60)) {
    if (!numbers(e, 3) || !NEWS[e[0]]) continue
    const place: Place | undefined = m.places[e[1]],
      at = e.length > 5 ? new Vector3(e[3], e[4], e[5]).multiplyScalar(0.01) : undefined,
      type = NEWS[e[0]]
    if (type !== 'phase' && !place) continue
    if ((type === 'fire' || type === 'out') && !at) continue
    m.news.push({ type, place, by: m.places[e[2]] ?? null, at })
  }
}
/** The clocks of a copied match, between one word and the next. */
export function runMatch(sim: Sim, dt: number) {
  const m = sim.match!
  if (m.phase === 'build' || m.phase === 'play') m.left = Math.max(0, m.left - dt)
  if (m.phase === 'play') for (const g of (m.rules as Siege).guns) g.wait = Math.max(0, g.wait - dt)
}
