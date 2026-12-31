import { blockMoment } from '../../core/football/blocked.ts'
import { goalLength, team, TEAMS, type Field, type Moment } from '../../core/football/field.ts'
import { jersey, numberFor, positionFor } from '../../core/football/stats.ts'
import type { Shot } from '../../render/football/replay.ts'
import { periodName } from '../../core/football/match.ts'
import { el, svg } from '../dom.ts'
import { button, kbd } from './lineup.ts'
import { emblem } from './diagrams.ts'

function timeline(reel?: Shot['reel']) {
  if (!reel) return el('div', { className: 'bay-timeline' }, el('i'))
  const nav = el('nav', { className: 'bay-timeline bay-chapters', ariaLabel: 'Highlight selector' })
  for (let n = 1; n <= reel.total; n++) {
    const bar = el('span', {}, ...(n === reel.order ? [el('i')] : []))
    const b = button('Digit' + n, n < reel.order ? 'bay-watched' : '', 'Play highlight ' + n + ' of ' + reel.total, bar)
    if (n === reel.order) b.setAttribute('aria-current', 'step')
    nav.append(b)
  }
  return nav
}
export function replay(s: Field, m: Moment, reel?: Shot['reel']) {
  const won = m.kind === 'Fumble' ? (s.fumble?.won ?? -1) : -1
  const star = won >= 0 ? won : m.star
  const t = team(star),
    j = jersey(s, star),
    count = numberFor(t, j)
  const name = s.kick && t !== s.offense && j === 21 ? 'Returner' : positionFor(j)[1]
  const title =
    m.kind === 'Fumble'
      ? won >= 0
        ? TEAMS[t] + ' recover'
        : won === -2
          ? 'Out of bounds'
          : blockMoment(s, m)
            ? 'Blocked kick'
            : 'Forced fumble'
      : m.kind === 'Long field goal' || m.kind === 'Field goal'
        ? goalLength(s) + '-yard kick'
        : m.kind
  const tag = el(
    'span',
    { className: 'bay-replay-tag' },
    svg('<path d="M12 6L3 12L12 18ZM21 6L12 12L21 18Z" fill="currentColor" stroke="none"/>'),
    reel ? 'Highlights · ' + reel.order + ' / ' + reel.total : 'Replay',
  )
  return el(
    'section',
    { className: 'bay-replay side' + t, ariaLabel: 'Slow motion replay' },
    tag,
    el(
      'div',
      { className: 'bay-highlight' },
      emblem(t),
      el('div', {}, el('small', {}, '#' + count + ' · ' + name), el('h2', {}, title)),
    ),
    button(
      'Enter',
      'bay-btn',
      reel ? 'Next play' : 'Skip replay',
      kbd('Enter'),
      reel ? (reel.order === reel.total ? 'Done' : 'Next') : 'Skip',
      svg('<path d="M4 5L15 12L4 19ZM19 5V19" stroke-linejoin="round"/>'),
    ),
    ...(reel
      ? [
          el(
            'aside',
            { className: 'bay-backline' },
            el('strong', {}, s.clock.size ? periodName(s.clock) : 'Drive ' + (Math.floor(s.drive / 2) + 1)),
            el('span', {}, reel.result),
            el('b', {}, reel.score),
          ),
          button('KeyJ', 'bay-exit', 'Close highlights', svg('<path d="M6 6l12 12M6 18L18 6"/>')),
        ]
      : []),
    timeline(reel),
  )
}
