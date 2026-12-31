import type { Engineering } from '../../core/engineering.ts'
import { contracts, cost } from '../../core/engineering/contracts.ts'
import { staff } from '../../core/engineering/crew.ts'
import { jobs, kitJobs, totalStars, type Job } from '../../core/engineering/sites.ts'
import { el } from '../dom.ts'
import { click, div, face, heading, icon, stars, text, tool, type WorkshopUIEvents, type Images } from './labels.ts'

const positions = [
  [25.6, 57.6],
  [23.65, 43.81],
  [35.84, 26.7],
  [20.92, 23.24],
  [68.14, 29.63],
  [79.56, 48.9],
  [77.8, 66],
  [44.88, 62.09],
]

function link(root: HTMLElement, pin: HTMLButtonElement, item: HTMLButtonElement) {
  const show = (on: boolean) => {
    root.classList.toggle('hover', on)
    for (const k of [pin, item]) k.classList.toggle('on', on)
  }
  for (const k of [pin, item]) {
    k.onpointerenter = () => show(true)
    k.onpointerleave = k.onblur = () => show(false)
    k.onfocus = () => show(true)
  }
}

export function chart(state: Engineering, images: Images, on: WorkshopUIEvents) {
  const score = div('rw-total', icon('star'), text(state.score + ' / ' + totalStars))
  const art = div(
    'rw-relief',
    el('img', {
      src: new URL('../previews/works-map.webp', import.meta.url).href,
      alt: 'Rivet Works. The canyon lies west, High Ridge north, the shipyard east and the bay south.',
      draggable: false,
    }),
  )
  const list = div('rw-list')
  const next = state.next
  for (const [i, job] of kitJobs.entries()) {
    const spec = contracts[job],
      crew = staff[spec.giver],
      p = state.at(job),
      busy = p.run && !p.run.done
    if (i % 2 === 0) list.append(div('rw-district', face(images, spec.giver), text(crew.area)))
    const num = String(i + 1),
      go = () => on.visit(job)
    const pin = click('rw-pin' + (p.stars ? ' solved' : job === next ? ' next' : ''), go, text(num))
    pin.style.left = positions[i][0] + '%'
    pin.style.top = 50 + ((positions[i][1] - 50) * 2) / 3 + '%'
    pin.title = spec.name
    pin.setAttribute('aria-label', 'Go to ' + spec.name)
    art.append(pin)
    const row = click(
      'rw-row' + (job === next ? ' next' : ''),
      go,
      text(num, 'rw-index'),
      text(spec.name),
      busy ? text('Testing', 'rw-testing') : stars(p.stars),
    )
    row.dataset.job = job
    if (!busy && (p.stars || cost(job, p.design)))
      row.title = p.stars
        ? 'Best • ' + p.stars + '★' + (p.record ? ' · ' + p.best + ' pieces' : '')
        : 'Design saved at this bench'
    list.append(row)
    link(art, pin, row)
  }
  const home = click('rw-hq', on.home, icon('wrench', 16), 'Rivet')
  art.append(home)
  const legend = div(
    'rw-map-title',
    div('', heading('Rivet Works'), text(state.completed + ' of ' + jobs.length + ' jobs done')),
    score,
  )
  const lesson = state.at('delivery')
  const learn = click(
    'rw-lesson' + (next === 'delivery' ? ' next' : ''),
    () => on.visit('delivery'),
    icon('kit', 19),
    text(contracts.delivery.name),
    lesson.run && !lesson.run.done ? text('Testing', 'rw-testing') : stars(lesson.stars),
  )
  learn.dataset.job = 'delivery'
  const parcel = click(
    'rw-pin rw-parcel' + (lesson.stars ? ' solved' : next === 'delivery' ? ' next' : ''),
    () => on.visit('delivery'),
    icon('kit', 22),
  )
  parcel.title = contracts.delivery.name
  parcel.setAttribute('aria-label', 'Go to ' + contracts.delivery.name)
  art.append(parcel)
  link(art, parcel, learn)
  const sidebar = div('rw-book', legend, learn, list)
  const poster = div('rw-paper', div('rw-chart', art), sidebar, tool('Close jobs', 'close', on.explore))
  return div('rw-fog', poster)
}

function welcome(state: Engineering) {
  if (!state.completed) return 'Start with First Delivery or meet Dash. Finish every job to earn my golden wrench.'
  if (state.carried && state.outfits > state.prizes) {
    const kept =
      state.outfits === 2 ? 'Your golden wrench and helmet are yours to keep.' : 'Your golden wrench is yours to keep.'
    return (
      kept +
      (state.complete ? ' Try for all ' + totalStars + ' stars.' : ' First Delivery now counts toward your stars.')
    )
  }
  if (!state.complete) {
    if (state.next === 'delivery') return 'One job left! Finish First Delivery to earn my golden wrench.'
    if (state.completed === 1 && state.at('delivery').stars)
      return 'Nice delivery! Finish the crew jobs to earn my golden wrench.'
    return 'Your parts stay at each workbench. Pick up right where you left off.'
  }
  if (state.priorPrizes === state.prizes)
    return 'This crew finished every job before you arrived. Try their machines or earn your own wrench back home.'
  if (state.priorPrizes === 1)
    return 'Together you earned the winged helmet! Finish every job back home for a golden wrench.'
  if (state.score === totalStars)
    return 'Every job, every star! The golden wrench and my winged clockwork helmet are yours.'
  return 'The crews are back at work! You’ve earned my golden wrench. Get ' + totalStars + ' stars to win my helmet.'
}

export function briefing(state: Engineering, j: Job | null, a: Images, on: WorkshopUIEvents) {
  const spec = j ? contracts[j] : null,
    n = spec?.giver ?? 0
  const name = staff[n].name
  const page = div('rw-card rw-pitch')
  const complete = state.complete
  const rewarded = state.outfits > 0
  const lesson = !state.completed
  const visitingFinished = complete && state.priorPrizes === state.prizes
  if (j && spec) {
    const p = state.at(j)
    const bits = div('rw-facts', div('', icon('kit', 18), text(spec.starter)), text(spec.max + ' pieces', 'rw-tag'))
    page.append(
      div('rw-byline', face(a, n), text(name), stars(p.stars)),
      heading(spec.name),
      div('rw-quote', spec.pitch),
      bits,
      div('rw-goal', icon('flag', 20), text(spec.goal)),
      click('rw-primary', on.build, icon('wrench'), cost(j, p.design) ? 'Continue building' : 'Start building'),
    )
  } else {
    page.append(
      div('rw-byline', icon('wrench', 22), text(name)),
      heading(rewarded && !visitingFinished ? 'Master Engineer' : 'Rivet Works'),
      div('rw-quote', welcome(state)),
      div('rw-progress', ...jobs.map(job => div(state.at(job).stars ? 'done' : ''))),
      div(
        'rw-tally',
        text(state.completed + ' of ' + jobs.length + ' jobs done'),
        div('rw-total', icon('star', 18), text(state.score + ' / ' + totalStars)),
      ),
      click(
        'rw-primary',
        lesson ? () => on.visit('delivery') : visitingFinished ? on.explore : rewarded ? on.rewards : on.first,
        lesson ? 'Learn to build' : visitingFinished ? 'Explore the island' : rewarded ? 'See outfits' : 'Next job',
        icon('arrow'),
      ),
    )
  }
  if (!j && lesson)
    page.append(
      div(
        'rw-skip',
        click('rw-link', on.first, 'Meet Dash'),
        click('rw-link', on.map, icon('map', 18), 'All ' + jobs.length + ' jobs'),
      ),
    )
  else {
    if (!j && rewarded && !complete) page.append(click('rw-link', () => on.visit('delivery'), 'First Delivery'))
    const map = click('rw-link', on.map, icon('map', 18), 'All ' + jobs.length + ' jobs')
    if (j === 'lift' && state.freight.available)
      page.append(div('rw-skip', click('rw-link rw-open-cranes', on.cranes, icon('crane', 18), 'Run cranes'), map))
    else page.append(map)
  }
  return page
}
