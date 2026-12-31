import { labels, numbers, defensiveNumbers } from '../../core/football/book.ts'
import { side, solo, type Field } from '../../core/football/field.ts'
import { words } from '../device.ts'
import { el } from '../dom.ts'
import { button, kbd, banner } from './lineup.ts'
import { icon } from '../icons.ts'

// Column and row in a formation, from the view behind our own line.
const attack = [
  [4, 3],
  [1, 1],
  [2, 2],
  [7, 1],
  [6, 2],
  [4, 4],
  [2, 1],
  [3, 1],
  [4, 1],
  [5, 1],
  [6, 1],
]
const defend = [
  [2, 1],
  [3, 1],
  [5, 1],
  [6, 1],
  [2, 2],
  [4, 2],
  [6, 2],
  [1, 3],
  [3, 4],
  [5, 4],
  [7, 3],
]
export function positions(s: Field, i: number, names: string[], unit: 'attack' | 'defend') {
  const off = unit === 'attack',
    t = side(i),
    locked = off && solo(s, i)
  const digits = (off ? numbers : defensiveNumbers)[t],
    list = labels(off),
    a = s.seats[i],
    b = s.seats[i ^ 1],
    n = a[unit],
    k = b[unit]
  const asking = a.swap === +!off,
    offered = b.swap === +!off
  const tab = (name: string, on: boolean) => {
    const btn = button('Unit' + name, 'bay-tab', name, name)
    btn.setAttribute('aria-pressed', String(on))
    return btn
  }
  const shirt = list.map(([code, name], j) => {
    const mine = j === n,
      mate = j === k && !solo(s, i)
    const label = mate ? (offered ? 'Accept trade' : asking ? 'Cancel trade' : names[i ^ 1]) : mine ? 'You' : name
    const btn = button(
      'Role' + j,
      'bay-shirt',
      name + ' #' + digits[j] + (mate ? ' · ' + label : ''),
      el('b', {}, code),
      el('small', {}, label),
    )
    const [col, row] = (off ? attack : defend)[j]
    btn.style.gridArea = row + ' / ' + col
    if (off && j >= 6) btn.style.transform = 'translateY(' + (j === 6 || j === 10 ? 19 : j === 8 ? -5 : 5) + '%)'
    btn.disabled = locked && !mine
    btn.setAttribute('aria-pressed', String(mine))
    btn.classList.toggle('mate', mate)
    return btn
  })
  const info = locked
    ? 'Playing solo? You start each snap at quarterback.'
    : offered
      ? names[i ^ 1] + ' wants to swap. Pick their position to accept.'
      : asking
        ? 'Waiting for ' + names[i ^ 1] + ' to accept.'
        : solo(s, i)
          ? 'Choose a starter. ' + words('Press Tab', 'Tap Switch') + ' before the snap to change defenders.'
          : 'Select a free position or tap your teammate to offer a swap.'
  const box = el(
    'section',
    { className: 'bay-choice side' + t, role: 'dialog', ariaLabel: 'Choose positions' },
    el(
      'header',
      {},
      banner(t),
      ...(s.phase === 'lobby'
        ? [el('div', { className: 'bay-tabs' }, tab('Offense', off), tab('Defense', !off))]
        : [el('b', {}, off ? 'Offense' : 'Defense')]),
    ),
    el('div', { className: 'bay-formation' }, ...shirt),
    el(
      'footer',
      {},
      el('div', {}, el('h2', {}, '#' + digits[n] + '  ' + list[n][1]), el('p', {}, info)),
      button('KeyR', 'bay-primary', 'Done', kbd('Enter'), 'Done', icon('check')),
    ),
  )
  return el('div', { className: 'bay-curtain' }, box)
}
