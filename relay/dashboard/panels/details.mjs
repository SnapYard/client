// The numbers in full, a box for each kind. Another box is another function in BOXES: it is given everything that status.ts says.
import { box, table } from '../cards.mjs'
import { $, el } from '../dom.mjs'
import { ENDED, LIMITS, REFUSED } from '../names.mjs'
import { bytes, count, many, percent, time } from '../words.mjs'

const limits = s =>
  box(
    'Limits',
    table(
      ['', 'Now', 'Limit', 'Used'],
      s.limits.map(l => {
        const [name, say] = LIMITS[l.name] ?? [l.name, count]
        return [name, say(l.used), say(l.most), percent(l.used / l.most)]
      }),
    ),
  )

function released(name) {
  const m = name.match(/^(\d{4})(\d\d)(\d\d)(\d\d)(\d\d)(\d\d)-(\w+)$/)
  if (!m) return 'Not a deployed release'
  const at = new Date(Date.UTC(m[1], m[2] - 1, m[3], m[4], m[5], m[6]))
  return `${m[7]}, sent ${at.toLocaleString('en', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`
}
const ms = n => `${n < 10 ? n.toFixed(1) : count(n)} ms`
const server = ({ uptime, release, cells, process, machine, reports, history }) =>
  box(
    'The relay and its server',
    table(
      ['', ''],
      [
        ['Running for', time(uptime)],
        ['Release', released(release)],
        // Only a router says this: its numbers are those of all its relays together.
        ...(cells
          ? [['Relays behind the router', `${count(cells.all)}, ${count(cells.draining)} of them draining`]]
          : []),
        ['Memory of the relay', bytes(process.memory)],
        ['Busy, of one processor', percent(process.busy)],
        ['Usual delay before it gets to a message', ms(process.delay.usual)],
        ['Longest delay in the last minute or two', ms(process.delay.worst)],
        [`Load of the machine, of ${many(machine.cores, 'processor')}`, machine.load.map(n => n.toFixed(2)).join(', ')],
        ['Free memory of the machine', `${bytes(machine.free)} of ${bytes(machine.total)}`],
        ['Bug reports kept', reports ? `${count(reports.kept)} of ${count(reports.most)}` : 'Not taken here'],
        ['This history', history.kept ? 'Kept on disk' : 'Only in memory: a restart loses it'],
      ],
    ),
  )

/** Reasons with how often each came up, those of the last hour first. */
function whys(title, names, list) {
  const rows = list
    .filter(r => r.all)
    .sort((a, b) => b.hour - a.hour || b.all - a.all)
    .map(r => [names[r.why] ?? r.why, count(r.hour), count(r.all)])
  return box(
    title,
    rows.length
      ? table(['Why', 'Last hour', 'Since the start'], rows)
      : el('p', 'under', 'None since the relay started.'),
  )
}
const refused = s => whys('Calls refused', REFUSED, s.refused)
const ended = s => whys('Connections ended by the relay', ENDED, s.ended)

const spread = ({ now }) =>
  box(
    'Players in each world',
    table(
      ['', 'Worlds'],
      now.spread
        .map((n, players) => [players ? many(players, 'player') : 'Nobody right now', n])
        .filter(([, n], i) => i || n)
        .map(([name, n]) => [name, count(n)]),
    ),
  )

const BOXES = [limits, server, refused, ended, spread]
export const drawDetails = s => $('details').replaceChildren(...BOXES.map(make => make(s)))
