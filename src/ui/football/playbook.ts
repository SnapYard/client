import { blockedKick } from '../../core/football/blocked.ts'
import {
  control,
  distance,
  captain,
  job,
  LENGTH,
  overtime,
  pos,
  side as which,
  shared,
  solo,
  team,
  TEAMS,
  type Field,
  type FootballSpec,
} from '../../core/football/field.ts'
import {
  downTitle,
  period,
  role as gameRole,
  specialPanel,
  special,
  teamTabs,
  management,
  nextLabel,
} from './special.ts'
import { jersey, numberFor, scoring } from '../../core/football/stats.ts'
import { touchdown } from '../../core/football/field.ts'
import { possession } from '../../core/football/drives.ts'
import { onsideLine } from '../../core/football/kicking.ts'
import { book, pages, labels, defensiveNumbers } from '../../core/football/book.ts'
import { call, options } from '../../core/football/plays.ts'
import { words } from '../device.ts'
import { el, svg } from '../dom.ts'
import { icon } from '../icons.ts'
import { diagram, emblem } from './diagrams.ts'
import { button, kbd } from './lineup.ts'

const down = ['', '1st', '2nd', '3rd', '4th']
const place = (s: Field) =>
  s.spot === 50 ? 'Midfield' : TEAMS[s.spot > 50 ? 1 - s.offense : s.offense] + ' ' + Math.min(s.spot, LENGTH - s.spot)
export function score(s: Field, i: number, spec: FootballSpec) {
  const extra = overtime(s, spec)
  const side = (t: number) =>
    el(
      'div',
      { className: 'bay-score-team side' + t },
      emblem(t),
      el('span', {}, TEAMS[t]),
      el('b', {}, String(s.points[t])),
      ...(s.clock.size
        ? [
            el(
              'div',
              { className: 'bay-stops', ariaLabel: s.clock.breaks[t] + ' timeouts' },
              ...[0, 1, 2].map(k => el('i', { className: k < s.clock.breaks[t] ? 'ready' : '' })),
            ),
          ]
        : []),
    )
  const yards = s.line === 100 ? 'Goal' : String(s.line - s.spot)
  const drive = extra ? 'Overtime' : 'Drive ' + (Math.floor(s.drive / 2) + 1) + ' / ' + spec.drives
  const middle = el(
    'div',
    { className: 'bay-down' },
    el('b', {}, s.clock.size ? downTitle(s) : extra ? '1 try' : down[s.down] + ' & ' + yards),
    el('span', {}, s.clock.size ? place(s) : place(s) + ' · ' + drive),
  )
  const t = which(i)
  const off = t === s.offense,
    role = pos(control(s, i))
  const specialJob = gameRole(s, i)
  const name = specialJob ?? labels(off)[role][1],
    number = defensiveNumbers[t][role]
  const cycle = !specialJob && !off && s.phase === 'huddle'
  const details = el(
    'span',
    { className: 'bay-assignment' },
    el('b', {}, specialJob ? name : off ? 'Offense' : (cycle ? 'Switch' : 'Defense') + ' · #' + number),
    el('small', {}, specialJob ? TEAMS[t] : name),
  )
  const you = cycle
    ? button(
        'NextDefender',
        'bay-job bay-cycle side' + t,
        'Switch defender · #' + number + ' ' + name,
        emblem(t),
        details,
        kbd('Tab'),
      )
    : el('div', { className: 'bay-job side' + t }, emblem(t), details)
  return el(
    'div',
    { className: 'bay-ribbon' },
    you,
    el(
      'div',
      { className: 'bay-score' + (s.clock.size ? ' bay-timed' : '') },
      ...(s.phase === 'huddle' || s.phase === 'dead'
        ? [button('KeyG', 'bay-open-stats', words('View game stats · G', 'View game stats'))]
        : []),
      side(0),
      middle,
      ...(s.clock.size ? [period(s)] : []),
      side(1),
    ),
    ...(s.clock.size ? [management(s, i)] : []),
  )
}

export interface Selection {
  page: number
  special?: boolean
  own: boolean
  unit: 'attack' | 'defend' | null
}
export function selection(s: Field, i: number, choice: Selection) {
  const side = which(i),
    off = side === s.offense,
    lead = captain(s, side) === i,
    n = job(s, i)
  const locked = off && n === 5 && !!call(s).run
  const own = !lead || !!(choice.own && !locked && (!off || n !== 0))
  const groups = own ? (off ? (n > 5 ? ['Blocks', 'Pulls'] : ['Routes', 'Breaks']) : ['Match', 'Coverage']) : pages(off)
  return { side, off, own, lead, locked, groups, n }
}
function cards(s: Field, i: number, choice: Selection) {
  const { side, off, own, n, locked } = selection(s, i, choice)
  const group = own
    ? options(off, n).map((name, j) => ({ name, tip: j === 0 ? 'Follow the team call.' : 'Change your assignment.' }))
    : book(off)
  const plays = Array.from({ length: 4 }, (_, k) => {
    const m = choice.page * 4 + k
    const { name, tip } = group[m]
    const b = button(
      'Digit' + (k + 1),
      'call-card',
      name,
      diagram(s, i, m, own),
      el('strong', {}, kbd(String(k + 1)), name),
      el('span', {}, tip),
    )
    b.setAttribute('aria-pressed', String((own ? s.seats[i].change : s.calls[side]) === m))
    return b
  })
  if (locked && own)
    return el(
      'div',
      { className: 'bay-book bay-give' },
      diagram(s, i, 0, true),
      el(
        'div',
        {},
        el('strong', {}, 'Take the handoff'),
        el('p', {}, 'Meet your quarterback, then cut through the open lane.'),
      ),
    )
  return el('div', { className: 'bay-book' }, ...plays)
}
function actions(s: Field, i: number, choice: Selection, change: boolean) {
  const { side, lead, off, own, n, locked } = selection(s, i, choice)
  const list = []
  if (change && s.seats.some((p, m) => which(m) !== side && p.owner < 0))
    list.push(button('KeyT', 'bay-btn', 'Switch team', kbd('T'), 'Join ' + TEAMS[1 - side]))
  if (!off || !solo(s, i))
    list.push(
      button('KeyR', 'bay-btn', 'Choose position', kbd('R'), s.seats[i ^ 1].swap === +!off ? 'Swap?' : 'Position'),
    )
  if (lead) {
    if (!locked && (!off || n !== 0))
      list.push(button('KeyB', 'bay-btn', 'Personal adjustment', kbd('B'), own ? 'Team play' : 'Adjust'))
    const flip = button(
      'KeyF',
      'bay-btn',
      'Flip play',
      kbd('F'),
      svg('<path d="M3 8h17l-5-5M21 16H4l5 5" stroke-linejoin="round"/>'),
      'Flip',
    )
    flip.classList.add('bay-flip')
    flip.setAttribute('aria-pressed', String(s.wing[side] < 0))
    list.push(flip)
  }
  return list
}
export function huddle(s: Field, i: number, names: string[], choice: Selection, change: boolean) {
  const { side, off, own, n, groups, locked } = selection(s, i, choice)
  const mine = s.seats[i],
    mate = s.seats[i ^ 1],
    current = book(off)[s.calls[side]]
  const offense = off && !own,
    runs = choice.page >= 4
  if (special(s) || (choice.special && offense && s.unit === 'regular')) {
    const join = change ? actions(s, i, choice, change).filter(b => b.dataset.code === 'KeyT') : []
    return specialPanel(s, i, !!choice.special, join)
  }
  const mode = (name: string, on: boolean) => {
    const b = button('Pick' + name, 'bay-tab', name, name)
    if (!on) b.append(kbd('X'))
    b.setAttribute('aria-pressed', String(on))
    return b
  }
  const tabs = groups
    .map((name, k) => {
      const b = button('Page' + k, 'bay-tab', name, name)
      b.setAttribute('aria-pressed', String(k === choice.page))
      return b
    })
    .filter((_, k) => !offense || runs === k >= 4)
  const chosen = mine.change ? options(off, n)[mine.change] : labels(off)[n][0]
  const status = mine.ready
    ? 'Waiting for ' + s.seats.filter(p => p.owner >= 0 && !p.ready).length + ' more'
    : own
      ? chosen
      : current.tip
  const partner =
    mate.owner < 0
      ? []
      : [
          el(
            'span',
            { className: 'call-together' },
            el('b', {}, names[i ^ 1]),
            ' · ' + (mate.change ? options(off, job(s, i ^ 1))[mate.change] : labels(off)[job(s, i ^ 1)][0]),
            ...(mate.ready ? [icon('check')] : []),
          ),
        ]
  const lock = mine.ready ? 'Change play' : 'Ready'
  return el(
    'section',
    { className: 'bay-huddle side' + side },
    el(
      'header',
      {},
      ...(offense
        ? [
            el('div', { className: 'bay-tabs bay-modes' }, mode('Pass', !runs), mode('Run', runs), ...teamTabs(s)),
            el('h2', { className: 'bay-call-name' }, current.name),
          ]
        : [el('h2', {}, own ? 'Your assignment' : 'Defense', el('span', {}, current.name))]),
      ...partner,
      ...(shared(s) || s.clock.size
        ? [el('b', { className: 'bay-time' }, icon('timer'), el('span', {}, String(Math.ceil(s.left))))]
        : []),
    ),
    ...(own && locked ? [] : [el('div', { className: 'bay-tabs' }, kbd('Q'), ...tabs, kbd('E'))]),
    cards(s, i, choice),
    el(
      'footer',
      {},
      ...actions(s, i, choice, change),
      el('span', { className: 'bay-help', role: 'status' }, el('span', { className: 'bay-pick' }, status)),
      button('Enter', 'bay-primary', lock, kbd('Enter'), lock, icon(mine.ready ? 'undo' : 'check')),
    ),
  )
}
function incomplete(s: Field) {
  const f = s.flight
  if (f?.away && s.result !== 'Incomplete')
    return s.result === 'Safety' ? 'Grounding in the end zone' : 'Under pressure, nobody near the throw'
  if (s.result !== 'Incomplete' || !f) return ''
  if (f.away) return 'Thrown away'
  if (f.tip) return 'Deflected'
  if (s.moment?.kind === 'Pass breakup' || s.players.some((p, i) => team(i) !== s.offense && p.move === 'reach'))
    return 'Broken up'
  if (f.age < f.duration) return ''
  const w = s.players[f.target],
    gap = distance(w, f.to)
  if (f.high && gap < 1.8) return 'High ball'
  if (gap > 1.38 && gap < 3.1) return 'Out of reach'
  return ''
}
export function outcome(s: Field, spec: FootballSpec, upcoming: boolean) {
  const action = upcoming ? 'Skip replay' : 'Continue'
  const b = s.fumble
  const reason = !b
    ? incomplete(s)
    : b.won < 0
      ? (blockedKick(s) ? 'Ball' : 'Fumble') + ' out of bounds'
      : '#' + numberFor(team(b.won), jersey(s, b.won)) + ' recovers for ' + TEAMS[team(b.won)]
  const credit = scoring(s)
  const t = credit?.side ?? team(s.carrier)
  if (touchdown(s)) {
    const num = numberFor(t, jersey(s, s.carrier))
    return el(
      'div',
      { className: 'bay-result bay-score-call side' + t, role: 'status' },
      emblem(t),
      el('div', {}, el('p', {}, TEAMS[t] + ' · #' + num), el('h2', {}, s.result ?? 'Touchdown')),
      el('b', {}, '+' + credit?.points),
      ...(shared(s) ? [] : [button('Enter', 'bay-btn', action, kbd('Enter'), action, icon('right'))]),
    )
  }
  if (s.clock.size) {
    const r = s.result
    const pts = credit?.points
    const gain = !pts && s.gain ? (s.gain > 0 ? '+' : '') + s.gain + ' yd · ' : ''
    const short = r === 'Kick secured' && s.kick?.onside && s.kick.caught < onsideLine(s)
    const name = short
      ? 'Short of 10 yd'
      : r === 'Short' && s.unit === 'kickoff'
        ? 'Short of the landing zone'
        : r === 'End of quarter' && s.clock.period === 5
          ? 'End of the period'
          : r === 'Field goal'
            ? 117 - s.spot + ' yd field goal'
            : r
    return el(
      'div',
      { className: 'bay-result side' + t, role: 'status' },
      el('h2', {}, name + (pts ? ' +' + pts : '')),
      el('p', {}, (reason ? reason + ' · ' : gain) + nextLabel(s)),
      ...(shared(s) ? [] : [button('Enter', 'bay-btn', action, kbd('Enter'), action, icon('right'))]),
    )
  }
  const scored = s.result === 'Safety'
  const add = scored ? ' +2' : ''
  const next = possession(s, spec)
  const lead = s.ended
    ? !next
      ? 'Final'
      : next.drive >= spec.drives * 2
        ? 'Overtime · ' + TEAMS[next.team] + ' ball'
        : TEAMS[next.team] +
          (s.result === 'Pick six' || s.result === 'Fumble TD' ? ' receive at their 25' : ' take over')
    : s.next >= s.line
      ? 'New set of downs'
      : down[s.down + 1] + ' & ' + (s.line === 100 ? 'Goal' : s.line - s.next)
  const info = [
    scored ? TEAMS[t] : '',
    reason || (s.picked ? '' : (s.gain > 0 ? '+' : '') + s.gain + ' yd'),
    s.result === 'Fumble lost' && next && next.drive < spec.drives * 2 ? '' : lead,
  ].filter(Boolean)
  return el(
    'div',
    { className: 'bay-result side' + t, role: 'status' },
    el('h2', {}, s.result + add),
    el('p', {}, info.join(' · ')),
    ...(shared(s) ? [] : [button('Enter', 'bay-btn', action, kbd('Enter'), action, icon('right'))]),
  )
}
