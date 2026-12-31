// What panels are built from: a titled box, a table, and a bar that fills up.
import { el } from './dom.mjs'

/** How much of a limit is used before the page says so. */
const NEAR = 0.8

export const box = (title, ...inside) => el('div', 'card', el('div', 'top', el('h3', '', title)), ...inside)
/** The first of each row is what the row is about. */
export const table = (heads, rows) =>
  el(
    'table',
    '',
    el('thead', '', el('tr', '', ...heads.map(h => el('th', '', h)))),
    el(
      'tbody',
      '',
      ...rows.map(([first, ...rest]) => el('tr', '', el('th', '', first), ...rest.map(c => el('td', '', c)))),
    ),
  )
/** How close a limit is: '', 'near' or 'full'. */
export const levelOf = l => (l.used >= l.most ? 'full' : l.used >= l.most * NEAR ? 'near' : '')
export const meter = (part, level) => {
  const i = el('i')
  i.style.width = `${Math.min(100, Math.max(part > 0 ? 1 : 0, part * 100))}%`
  return el('div', `meter ${level}`, i)
}
