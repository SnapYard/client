// The charts as tables, for whoever opens them.
import { table } from '../cards.mjs'
import { $, el } from '../dom.mjs'
import { span, steps } from '../history.mjs'
import { bytes, count, date, rate } from '../words.mjs'

export function drawTables({ days, now }) {
  if (!$('table').open) return
  const hourly = steps(60, now)
  const hours = hourly.rows.map((r, i) => [
    span(hourly, i),
    ...(r ? [count(r.players), count(r.worlds), rate(r.out), rate(r.in), count(r.refused)] : ['–', '–', '–', '–', '–']),
  ])
  $('tables').replaceChildren(
    el(
      'div',
      '',
      table(['Hour', 'Players', 'Worlds', 'Sent, at most', 'Received, at most', 'Refused'], hours.reverse()),
    ),
    el(
      'div',
      '',
      table(
        ['Day', 'Players', 'Worlds', 'Sent', 'Received', 'Refused'],
        days
          .map(d => [date(d.at), count(d.players), count(d.worlds), bytes(d.out), bytes(d.in), count(d.refused)])
          .reverse(),
      ),
    ),
  )
}
