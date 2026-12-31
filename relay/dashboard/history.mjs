// The last 48 hours, by the minute, as the relay has told us of them so far.
import { clock, weekday } from './words.mjs'

const HOURS = 48
let minutes = []

/** The relay sends its history as rows of numbers, with the names of the columns once. */
export const named = (columns, rows) => rows.map(r => Object.fromEntries(columns.map((c, i) => [c, Number(r[i])])))
/** Adds what is new. A minute can come again after a restart, with more in it. */
export function remember(news) {
  minutes = minutes
    .filter(m => m.at < (news[0]?.at ?? Infinity))
    .concat(news)
    .slice(-HOURS * 60)
}
/** The minute after which the relay is to tell us more, or nothing to be told everything. The last one again, because it grows if the relay started afresh in it. */
export const since = () => (minutes.length > 2 ? minutes.at(-1).at - 1 : undefined)

/** The history in steps of so many minutes, with nothing where the relay was not running. */
export function steps(size, to) {
  const n = (HOURS * 60) / size,
    last = Math.floor(to / size),
    first = last - n + 1,
    rows = Array(n).fill(null)
  for (const m of minutes) {
    const i = Math.floor(m.at / size) - first
    if (i < 0 || i >= n) continue
    const r = (rows[i] ??= { players: 0, worlds: 0, out: 0, in: 0, refused: 0 })
    r.players = Math.max(r.players, m.players)
    r.worlds = Math.max(r.worlds, m.worlds)
    r.out = Math.max(r.out, m.out / 60)
    r.in = Math.max(r.in, m.in / 60)
    r.refused += m.refused
  }
  return { rows, first, size }
}
export const span = ({ first, size }, i) =>
  `${weekday((first + i) * size)} ${clock((first + i) * size)} to ${clock((first + i + 1) * size)}`
/** Which hours to name below a chart, with as many as there is room for. */
export const hourTicks =
  ({ first, size, rows }) =>
  room => {
    const every = [3, 6, 12, 24].find(h => HOURS / h <= room) ?? 24,
      out = []
    for (let i = 0; i < rows.length; i++) {
      const d = new Date((first + i) * size * 6e4)
      if (d.getMinutes() < size && d.getHours() % every === 0)
        out.push([i, d.getHours() ? d.toLocaleTimeString([], { hour: 'numeric' }) : weekday((first + i) * size)])
    }
    return out
  }
