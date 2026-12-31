import {
  boxScore,
  individual,
  totals,
  PUNTER,
  kinds,
  scoreLimit,
  type BoxScore,
  type Line,
} from '../core/football/stats.ts'
import type { Phase } from '../core/football/field.ts'

const scoreWidth = 8
const columns = Object.keys(individual()) as (keyof Line)[]
const headers = Object.keys(totals()) as (keyof ReturnType<typeof totals>)[]
/** Leave the 22 moving bodies all the bandwidth during a live play.
 * Send only non-zero figures at the whistle and in the playbook. */
export const summaryTime = (phase: Phase) => phase === 'dead' || phase === 'huddle' || phase === 'over'
export function statSheet(book: BoxScore) {
  const v: number[] = []
  for (const { team, points, players, scoring } of book) {
    v.push(...points, ...headers.map(k => team[k]))
    for (const [j, row] of players.entries())
      for (const [n, key] of columns.entries()) {
        const value = row[key]
        if (value) v.push(j * columns.length + n, value)
      }
    v.push(-1, scoring.length)
    for (const p of scoring) v.push(p.snap, p.period, p.time, kinds.indexOf(p.kind), p.yards, p.shirt, p.home, p.away)
  }
  return v
}
export function readSheet(v: unknown) {
  const limit = (PUNTER + 1) * columns.length
  if (
    !Array.isArray(v) ||
    v.length > 2 * (7 + headers.length + 2 * limit + scoreLimit * scoreWidth) ||
    !v.every(n => Number.isSafeInteger(n) && Math.abs(n) <= 100000)
  )
    return null
  const book = boxScore()
  let i = 0
  for (const b of book) {
    if (i + 5 + headers.length >= v.length) return null
    for (let p = 0; p < 5; p++) {
      if (v[i] < 0) return null
      b.points[p] = v[i++]
    }
    for (const key of headers) b.team[key] = v[i++]
    let last = -1
    while (i < v.length && v[i] !== -1) {
      const entry = v[i++]
      if (entry <= last || entry >= limit || i >= v.length) return null
      last = entry
      const row = b.players[Math.floor(entry / columns.length)]
      row[columns[entry % columns.length]] = v[i++]
    }
    if (v[i++] !== -1 || i >= v.length) return null
    const count = v[i++]
    if (count < 0 || count > scoreLimit || i + count * scoreWidth > v.length) return null
    for (let j = 0; j < count; j++) {
      const [snap, period, time, kind, yards, shirt, home, away] = v.slice(i, i + scoreWidth)
      if (
        snap < (b.scoring.at(-1)?.snap ?? 0) ||
        period < 0 ||
        period > 5 ||
        time < 0 ||
        (period >= 1 && period <= 4 && time > 300) ||
        !kinds[kind] ||
        yards < 0 ||
        yards > 110 ||
        shirt < -1 ||
        shirt > PUNTER ||
        home < 0 ||
        away < 0
      )
        return null
      b.scoring.push({ snap, period, time, kind: kinds[kind], yards, shirt, home, away })
      i += scoreWidth
    }
  }
  return i === v.length ? book : null
}
