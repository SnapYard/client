// The last 48 hours as charts.
import { chart } from '../chart.mjs'
import { $, el } from '../dom.mjs'
import { hourTicks, span, steps } from '../history.mjs'
import { count, many, rate } from '../words.mjs'

/** Minutes in one step of a line. Bars are by the hour. */
const STEP = 10

const highest = (rows, name) => [`Highest: ${count(Math.max(0, ...rows.map(r => r[name])))}`]
/** Each chart: its title, how it writes a value, what it says of one row, what stands beside its title, and the lines in it if not one of its own name. */
const CHARTS = {
  players: {
    title: 'Players online',
    say: count,
    row: r => [many(r.players, 'player')],
    aside: rows => highest(rows, 'players'),
  },
  worlds: {
    title: 'Worlds open',
    say: count,
    row: r => [many(r.worlds, 'world')],
    aside: rows => highest(rows, 'worlds'),
  },
  out: {
    title: 'Traffic',
    say: rate,
    series: ['out', 'in'],
    row: r => [`${rate(r.out)} sent`, `${rate(r.in)} received`],
    aside: () => [el('i', 'key'), 'Sent', el('i', 'key two'), 'Received'],
  },
  refused: {
    title: 'Calls refused, by the hour',
    say: count,
    bars: true,
    row: r => [`${count(r.refused)} refused`],
    aside: rows => [`${count(rows.reduce((s, r) => s + r.refused, 0))} in all`],
  },
}
let charts = null

export function drawHours({ now }) {
  charts ??= Object.entries(CHARTS).map(([name, c]) => ({ name, ...c, draw: chart($('hours'), c.title, c) }))
  const fine = steps(STEP, now),
    hourly = steps(60, now)
  for (const { name, series = [name], bars, row, aside, draw } of charts) {
    const from = bars ? hourly : fine,
      label = i => ({ values: from.rows[i] ? row(from.rows[i]) : ['Not running'], when: span(from, i) })
    draw({ rows: from.rows, series, label, ticks: hourTicks(from) }, ...aside(from.rows.filter(Boolean)))
  }
}
