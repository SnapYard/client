import { TEAMS, winner, type Field } from '../../core/football/field.ts'
import { impact, numberFor, positionFor, starPlayer, type BoxScore, type Line } from '../../core/football/stats.ts'
import type { Film } from '../../render/football/replay.ts'
import { periodName, readTime } from '../../core/football/match.ts'
import { el, svg } from '../dom.ts'
import { emblem } from './diagrams.ts'
import { button, kbd } from './lineup.ts'

const littleChart = () => svg('<path d="M4 20h16M6 16v-5m6 5V4m6 12V8" stroke-width="3.1"/>')
const movie = () => svg('<path d="M4 4v16m5-16v16l13-8Z" fill="currentColor" />')
function feats(l: Line) {
  const text: string[] = []
  if (l.attempts) text.push(l.complete + '/' + l.attempts + ' for ' + l.passing + ' yd')
  if (l.scores) text.push(l.scores + ' pass TD')
  if (l.picks) text.push(l.picks + ' INT thrown')
  if (l.catches || l.targets)
    text.push(l.catches + ' rec · ' + l.receiving + ' yd' + (l.after > 0 ? ' · ' + l.after + ' after catch' : ''))
  if (l.carries) text.push(l.carries + ' rush · ' + l.rushing + ' yd')
  if (l.td) text.push(l.td + ' TD')
  if (l.sacks) text.push(l.sacks + (l.sacks === 1 ? ' sack' : ' sacks'))
  if (l.interceptions) text.push(l.interceptions + ' INT')
  if (l.forced) text.push(l.forced + ' forced fumble' + (l.forced === 1 ? '' : 's'))
  if (l.recoveries) text.push(l.recoveries + (l.recoveries === 1 ? ' recovery' : ' recoveries'))
  if (l.lost) text.push(l.lost + ' fumble' + (l.lost === 1 ? '' : 's') + ' lost')
  if (l.blocks) text.push(l.blocks + ' blocked kick' + (l.blocks === 1 ? '' : 's'))
  if (l.tackles) text.push(l.tackles + (l.tackles === 1 ? ' tackle' : ' tackles'))
  if (l.assists) text.push(l.assists + (l.assists === 1 ? ' assist' : ' assists'))
  if (l.tips) text.push(l.tips + (l.tips === 1 ? ' tip' : ' tips'))
  if (l.pancakes) text.push(l.pancakes + (l.pancakes === 1 ? ' pancake' : ' pancakes'))
  if (l.returns || l.returning) text.push(l.returning + ' return yd')
  if (l.kicks) text.push(l.made + '/' + l.kicks + ' FG' + (l.long ? ' · ' + l.long + ' yd long' : ''))
  if (l.tries) text.push(l.extra + '/' + l.tries + ' extra pts')
  if (l.punts)
    text.push(l.punts + (l.punts === 1 ? ' punt' : ' punts') + ' · ' + (l.punting / l.punts).toFixed(1) + ' yd avg')
  if (l.pinned) text.push(l.pinned + ' inside the 20')
  return text
}
const name = (t: number, j: number) => '#' + numberFor(t, j) + ' ' + positionFor(j)[0]
function starLine(l: Line) {
  const best = [
    l.passing > 0 ? l.passing + ' pass yd' : '',
    l.rushing + l.receiving > 0 ? l.rushing + l.receiving + ' yd' : '',
    l.returning > 0 && l.td ? l.returning + ' return yd' : '',
    l.td + l.scores > 0 ? l.td + l.scores + ' TD' : '',
    l.interceptions ? l.interceptions + ' INT' : '',
    l.sacks ? l.sacks + (l.sacks === 1 ? ' sack' : ' sacks') : '',
    l.tackles > 1 ? l.tackles + ' tackles' : '',
  ].filter(Boolean)
  return (best.length ? best : feats(l)).slice(0, 2).join(' · ')
}
function standout(s: Field, stats: BoxScore) {
  const best = starPlayer(stats, winner(s))
  if (!best) return []
  const { team, jersey, line } = best
  return [
    el(
      'div',
      { className: 'bay-honor side' + team },
      emblem(team),
      el('b', {}, (s.phase === 'over' ? 'MVP' : 'Leader') + ' · ' + name(team, jersey)),
      el('span', {}, starLine(line)),
    ),
  ]
}
function leaders(stats: BoxScore, t: number) {
  const board = el('div', { className: 'bay-lines side' + t })
  const group = stats[t].players.map((line, i) => ({ line, i, what: feats(line) })).filter(p => p.what.length)
  group.sort((a, b) => impact(b.line) - impact(a.line))
  for (const p of group) {
    board.append(
      el('div', { className: 'bay-stat-row' }, el('b', {}, name(t, p.i)), el('span', {}, p.what.join(' · '))),
    )
  }
  if (!group.length) board.append(el('p', {}, 'Stats appear after the first play.'))
  return board
}
function overview(s: Field, stats: BoxScore) {
  const root = el('div', { className: 'bay-summary' })
  const card = el('div', { className: 'bay-split' })
  const periods = s.clock.size ? (s.clock.period === 5 ? ['1', '2', '3', '4', 'OT'] : ['1', '2', '3', '4']) : []
  card.style.gridTemplateColumns = '1fr repeat(' + (periods.length + 1) + ', minmax(1.96em,auto))'
  card.append(
    el('span', {}, s.phase === 'over' ? 'Final' : 'Score'),
    ...periods.map(n => el('span', {}, n)),
    el('span', {}, 'Pts'),
  )
  for (let j = 0; j < 2; j++) {
    card.append(
      el('strong', { className: 'side' + j }, emblem(j), TEAMS[j]),
      ...periods.map((_, k) => el('span', {}, k >= s.clock.period ? '–' : String(stats[j].points[k]))),
      el('b', {}, String(s.points[j])),
    )
  }
  const a = stats[0].team,
    b = stats[1].team
  const row = (label: string, x: number | string, y: number | string) =>
    el('div', {}, el('b', {}, String(x)), el('span', {}, label), el('b', {}, String(y)))
  root.append(
    card,
    ...standout(s, stats),
    el(
      'div',
      { className: 'bay-matchup' },
      row('Plays', a.plays, b.plays),
      row('Total yards', s.yards[0], s.yards[1]),
      row('Net passing', a.pass, b.pass),
      row('Rushing', a.rush, b.rush),
      row('First downs', a.downs, b.downs),
      row('Third down', a.converted + '/' + a.third, b.converted + '/' + b.third),
      row('Fourth down', a.kept + '/' + a.fourth, b.kept + '/' + b.fourth),
      row('Turnovers', a.turnovers, b.turnovers),
    ),
  )
  return root
}
function scoringLog(s: Field, book: BoxScore, film: Film, close: () => void) {
  const list = el('section', { className: 'bay-scores', ariaLabel: 'Scoring plays, newest first' })
  const events = book.flatMap((b, t) => b.scoring.map(e => ({ ...e, t }))).sort((a, b) => b.snap - a.snap)
  if (!events.length) list.append(el('p', {}, 'Scoring plays will appear here.'))
  for (const e of events) {
    const { period, time, kind, yards, t, shirt, snap, home, away } = e
    const clock = period ? (period === 5 ? 'OT' : 'Q' + period) + ' · ' + readTime(time) : 'Drive ' + time
    const caption = TEAMS[t] + (shirt < 0 ? '' : ' · #' + numberFor(t, shirt))
    const score = el(
      'b',
      { className: 'bay-running' },
      el('strong', { className: 'side0' }, String(home)),
      ' – ',
      el('strong', { className: 'side1' }, String(away)),
    )
    const play = el(
      'div',
      { className: 'bay-event side' + t },
      emblem(t),
      el('div', {}, el('small', {}, clock + ' · ' + caption), el('b', {}, (yards ? yards + ' yd ' : '') + kind)),
      score,
    )
    if (s.phase === 'over' && film.hasClip(snap)) {
      const label = 'Watch ' + caption + ' · ' + kind + ' · ' + clock
      play.append(
        el(
          'button',
          {
            className: 'bay-scoring-film',
            title: label,
            ariaLabel: label,
            onclick: () => {
              close()
              film.showHighlights(s, snap)
            },
          },
          movie(),
        ),
      )
    }
    list.append(play)
  }
  return list
}

export function box(s: Field, book: BoxScore, film: Film) {
  const dialog = el('dialog', { className: 'bay-box', ariaLabel: 'Game stats' })
  const close = el(
    'button',
    { className: 'bay-close', ariaLabel: 'Back to game', onclick: () => dialog.close() },
    svg('<path d="M5 5l14 14M5 19L19 5"/>'),
  )
  const title =
    s.phase === 'over' ? 'Final' : s.clock.size ? periodName(s.clock) + ' · ' + readTime(s.clock.time) : 'Quick Play'
  const body = el('div', { className: 'bay-tables' })
  const bar = el('nav', { ariaLabel: 'Box score' })
  const tabs = ['Overview', 'Scoring', ...TEAMS].map((name, j) =>
    el(
      'button',
      { className: j < 2 ? '' : 'side' + (j - 2), onclick: () => select(j) },
      j >= 2 ? emblem(j - 2) : j ? svg('<path d="M8 3v18M16 3v18M3 8h18M3 16h18" stroke-width="2.5"/>') : littleChart(),
      name,
    ),
  )
  function select(i: number) {
    body.replaceChildren(
      i === 1 ? scoringLog(s, book, film, () => dialog.close()) : i ? leaders(book, i - 2) : overview(s, book),
    )
    body.scrollTop = 0
    tabs.forEach((tab, n) => tab.setAttribute('aria-pressed', String(n === i)))
  }
  bar.append(...tabs)
  dialog.append(el('header', {}, el('h2', {}, 'Game stats'), el('span', {}, title), close), bar, body)
  select(0)
  dialog.onkeydown = e => {
    e.stopPropagation()
    if (e.code === 'KeyG') dialog.close()
  }
  dialog.onclose = () => dialog.remove()
  return dialog
}
export function recap(root: HTMLElement, s: Field, stats: BoxScore, total: number) {
  const actions = el(
    'div',
    { className: 'bay-recap' },
    ...standout(s, stats),
    button('KeyG', 'bay-btn', 'Game stats', littleChart(), 'Stats', kbd('G')),
  )
  if (total)
    actions.append(
      button(
        'KeyJ',
        'bay-btn bay-playcuts',
        'Play highlights',
        movie(),
        'Highlights',
        el('b', {}, String(total)),
        kbd('J'),
      ),
    )
  root.append(actions)
  return root
}
