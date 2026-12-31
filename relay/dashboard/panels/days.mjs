// The last 30 days as charts, by the day in UTC.
import { chart } from '../chart.mjs'
import { $ } from '../dom.mjs'
import { bytes, count, date, rate } from '../words.mjs'

const DAYS = 30
/** Each chart: its title, how it writes a value, and what else it says of one day. */
const CHARTS = {
  players: { title: 'Most players at once', say: count },
  worlds: { title: 'Most worlds at once', say: count },
  out: { title: 'Traffic sent in the day', say: bytes, more: r => [`Busiest minute: ${rate(r.peak / 60)}`] },
  refused: { title: 'Calls refused in the day', say: count },
}
let charts = null

export function drawDays({ days, now }) {
  charts ??= Object.entries(CHARTS).map(([name, c]) => ({
    name,
    ...c,
    draw: chart($('days'), c.title, { say: c.say, bars: true }),
  }))
  const today = Math.floor(now / 1440),
    first = today - DAYS + 1,
    rows = Array(DAYS).fill(null)
  for (const d of days) if (d.at >= first && d.at <= today) rows[d.at - first] = d
  const ticks = room => {
    const every = [2, 5, 7, 10, 15].find(n => DAYS / n <= room) ?? 15,
      out = []
    for (let i = DAYS - 1; i >= 0; i -= every) out.push([i, date(first + i)])
    return out
  }
  for (const { name, say, more = () => [], draw } of charts) {
    const top = Math.max(0, ...rows.map(r => r?.[name] ?? 0)),
      label = i => ({
        values: rows[i] ? [say(rows[i][name]), ...more(rows[i])] : ['Nothing kept'],
        when: date(first + i),
      })
    draw({ rows, series: [name], label, ticks }, `Highest: ${say(top)}`)
  }
}
