import { el, draw } from '../../ui/dom.ts'
import {
  type Moment,
  type Learned,
  explainMoment,
  animateChange,
  traitDisplay,
  yardScenes,
} from '../../../heart/facade.mjs'
import { alertLine, button, header, sheetPage, sign } from './tools.ts'
import type { Panel } from './station.ts'
import './lessons.css'

function graph(map: string) {
  const net = el('div', { className: 'pip-network' })
  draw(net, map)
  return el(
    'div',
    { className: 'pip-graph' },
    el(
      'div',
      { className: 'pip-captions' },
      el('span', {}, 'Senses'),
      el('span', {}, 'Connections'),
      el('span', {}, 'Habits'),
    ),
    net,
  )
}
// Offer a natural follow-up using the same cues as ordinary play.
// Repeating an activity only observes the result. It never trains a second time.
function tryIt(panel: Panel, moment: Moment) {
  const { friend, commands, book, g } = panel
  if (moment.site === 'greeting')
    return button(
      'Call ' + book.who.name,
      () => {
        panel.close()
        const person = g.sim.character
        friend.call(person.pos, person.yaw)
        commands.watch(4)
      },
      'call',
      'pip-call',
    )
  if (moment.site === 'wheels')
    return button(
      'Throw wheel',
      () => {
        panel.close()
        commands.toss(false)
      },
      'wheel',
      'pip-call',
    )
  if (moment.site === 'outings')
    return button(
      'Free roam',
      () => {
        panel.close()
        friend.roam()
        commands.watch()
      },
      'roam',
      'pip-call',
    )
  return button('Back to play', panel.close, 'done', 'pip-call')
}

function result(panel: Panel, moment: Moment, change: Learned) {
  const { book } = panel
  const view = explainMoment(book.who, moment.mask, change),
    example = yardScenes[moment.site]
  const diagram = graph(view.map)
  const again = () => teach(panel, moment)
  const content = sheetPage(
    header('Lesson learned', again, panel.close),
    [
      el('div', { className: 'pip-quote' }, sign('heart'), el('b', {}, example.effect[change.goal])),
      el('div', { className: 'pip-shift' }, el('b', {}, view.received || ''), el('span', {}, example.place)),
      diagram,
      el('p', { className: 'pip-detail' }, view.detail),
      el('p', {}, 'The lines light up backward as the connections change. White ticks mark the old scores.'),
    ],
    [el('div', { className: 'pip-actions' }, button('Change advice', again), tryIt(panel, moment))],
  )
  panel.show('learn', content, again)
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const paint = animateChange(diagram, change),
      start = performance.now()
    const tick = (now: number) => {
      if (diagram.isConnected && !paint((now - start) / 1000)) requestAnimationFrame(tick)
    }
    tick(start)
  }
}

export function teach(panel: Panel, selected?: Moment) {
  const { friend, book } = panel,
    rows = friend.moments.recent.slice()
  const moment = selected || rows[0]
  const top = header('Teach ' + book.who.name, panel.home, panel.close)
  if (!moment) {
    const wait = el('p', {}, 'Call your companion over or go for a short walk together first.')
    return panel.show('lesson', sheetPage(top, [wait], [button('Go back', panel.home, 'back', 'pip-new')]), panel.home)
  }
  const current = yardScenes[moment.site]
  const picker = el('select', { ariaLabel: 'Recent moment' })
  for (const m of rows) picker.append(new Option(yardScenes[m.site].place, m.site, false, m.site === moment.site))
  picker.onchange = () => teach(panel, rows[picker.selectedIndex])
  const opts = el('div', { className: 'pip-examples' }),
    why = alertLine()
  for (const goal of [0, 1]) {
    const text = current.choices[goal].replace('@', () => book.who.name)
    const option = button(text, () => {
      const learned = friend.teach(moment, goal)
      if (typeof learned === 'string') why.textContent = learned
      else result(panel, moment, learned)
    })
    option.append(el('strong', {}, '+ ' + traitDisplay[current.trait][goal]))
    opts.append(option)
  }
  const content = sheetPage(
    top,
    [
      el('label', { className: 'pip-when' }, 'Recent moment', picker),
      el('div', { className: 'pip-quote' }, sign('heart'), el('b', {}, current.ask)),
      opts,
      el('footer', {}, 'Choose one example. You can change your advice anytime.'),
    ],
    [why],
  )
  panel.show('lesson', content, panel.home)
}
export function brain(panel: Panel) {
  const { friend, book } = panel,
    away = book.log.away
  const indicator = el('div', { className: 'pip-sense' })
  const graphBox = el('div')
  const evidence = el('p', { className: 'pip-observation' })
  const history = el('div', { className: 'pip-records' })
  let mask = -1
  function refresh() {
    const snapshot = away ? (book.who.story?.lessons.at(-1)?.mask ?? 0) : friend.moments.mask
    if (mask === snapshot) return
    mask = snapshot
    const info = explainMoment(book.who, mask)
    indicator.replaceChildren(
      el('strong', {}, away ? 'Last memory' : book.who.name + ' right now'),
      el('span', {}, info.count + ' lesson' + (info.count === 1 ? '' : 's')),
    )
    graphBox.replaceChildren(graph(info.map))
    evidence.textContent = info.high.filter(t => t !== 'Even').join('  ·  ') || 'No strong lean in this situation.'
    if (!history.childElementCount && info.history.length) {
      history.append(el('h3', {}, 'Recent lessons'))
      for (const r of info.history.slice(0, 4))
        history.append(el('div', {}, el('span', {}, r.place), el('b', {}, r.habit), el('span', {}, r.progress)))
    }
  }
  refresh()
  const key = el(
    'p',
    {},
    'Lit senses show what ' +
      book.who.name +
      ' noticed. Each bar shows a habit in this situation. Low Friendly means shy.',
  )
  const content = sheetPage(
    header('Brain', panel.home, panel.close),
    [indicator, graphBox, evidence, key, history],
    away ? [] : [button('Teach ' + book.who.name, () => teach(panel), 'teach', 'pip-call pip-new')],
  )
  panel.show('brain', content, panel.home)
  if (!away) {
    const update = () => {
      if (graphBox.isConnected) {
        refresh()
        setTimeout(update, 220)
      }
    }
    update()
  }
}
