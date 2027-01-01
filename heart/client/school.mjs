// Review an actual decision without changing it. The only place to give
// Pip an example is out on the course, when he stops to ask for one.
import { forkBalance, forkMask } from '../sim/lock-layout.mjs'
import { $ } from './input.mjs'
import { icon } from './marks.mjs'
import { brainView } from './trace.mjs'
import { advice, bonus, scenes, socketLesson, lessonAt, remembered, where } from '../sim/examples.mjs'
import { insight } from './insights.mjs'
import { sites } from '../sim/recollection.mjs'
import { feel, feelings, signals, traits } from '../sim/personality.mjs'
import { gain, lastUpdate, mindMap } from './mind-map.mjs'

// A qualitative reading of this moment, never a probability or a gate name.
// Keep a small gap either side of the center tick so close calls read on phones.
function feelingHere(index, net) {
  const balance = forkBalance(index, feel(net, forkMask(index)).values)
  const [left, right] = traits[index ? 3 : 0]
  const lean = balance > 0 ? right : left
  const position = (0.5 + balance) * 100 + '%'
  const marker = balance > 0 ? `clamp(50% + 11px, ${position}, 100% - 9px)` : `clamp(9px, ${position}, 50% - 11px)`
  const description = Math.abs(balance) < 0.06 ? 'a little ' : ''
  return `<div class="forkFeeling" role="img" aria-label="I feel ${description}${lean.toLowerCase()} here.">
    <b>How I feel here</b>
    <div><span>${left}</span><i style="--lean:${marker}">${icon('heart')}</i><span>${right}</span></div>
  </div>`
}

export function school(app) {
  const page = document.createElement('dialog')
  page.id = 'mindReader'
  page.setAttribute('aria-labelledby', 'mindTitle')
  page.innerHTML = `
    <div class="mindHeading"><h2 id="mindTitle"></h2><button id="backToWorld" aria-label="Back to game">${icon('close')}</button></div>
    <p id="mindScene"></p>
    <div id="observed"></div>
    <div id="temperTrace" hidden></div>
    <div id="mindDetail"></div>
    <div class="mindFooter"><button id="inspectNetwork">Inspect connections</button><button id="replaceLesson">${icon('undo')} Change advice</button></div>
    <div id="exampleHistory"></div>`
  document.body.append(page)
  const open = document.createElement('button')
  open.id = 'train'
  open.innerHTML = icon('brain') + '<span>Brain</span>'
  open.title = 'See how your companion thinks (N)'
  open.setAttribute('aria-label', 'Brain · View personality network')
  open.setAttribute('aria-keyshortcuts', 'N')
  open.hidden = true
  document.querySelector('header .tools').prepend(open)
  let trace = null
  let reviewed = null
  function hintAtFork(turn) {
    open.classList.toggle('brainHint', turn != null && turn !== reviewed && !open.hidden)
  }
  const reduced = matchMedia('(prefers-reduced-motion:reduce)')
  const fast = () => reduced.matches || app.storage?.getItem('snapyard.lost-heart.fast') === '1'
  const close = () => {
    if (page.open) page.close()
  }
  page.onclose = () => {
    trace?.pause()
    trace = null
    app.input.clear()
    app.hud = 0
  }
  $('backToWorld').onclick = close
  $('replaceLesson').onclick = () => {
    close()
    app.rethink.revise()
  }
  function showHabits(mask = null, fact = null) {
    if (app.preview || app.answering || !app.me || app.state?.waking) return
    const id = app.book.identity
    const net = id.personality
    const current = where(app.link.info)
    const last = lastUpdate(id)
    const fork = app.state?.locks
    if (fork) {
      reviewed = fork.turn
      hintAtFork(null)
      mask = forkMask(fork.index)
    }
    if (mask == null && !fact && app.me.mind?.idea?.transfer) fact = app.me.mind.idea
    const recall = fact?.rev === net.rev ? fact.transfer : null
    if (recall) mask = recall.mask
    const old = !fork && last && !recall && (mask == null || mask === last.scene) ? last : null
    mask ??= old?.scene ?? app.me.mind?.idea?.mask ?? scenes[current]?.options[0].mask ?? 0
    const sense = feelings.filter((_, i) => mask & signals[i]).join(' + ') || 'Resting'
    const place = fact?.site ? sites[fact.site] : null
    $('mindTitle').textContent = id.name + '’s brain'
    $('mindScene').textContent =
      fact?.line ||
      (old
        ? (old.ex.site === 'socket' ? socketLesson : scenes[old.level]).place + ' · ' + gain(old)
        : place
          ? place + ' · ' + sense
          : 'What changes when I see ' + sense.toLowerCase() + '?')
    if (fork)
      $('mindScene').textContent = fork.index ? 'The keeper calls. Will I answer?' : 'Will I move before the bell?'
    const message = $('mindDetail')
    const explanation = () => {
      if (fork) {
        message.textContent = fork.index
          ? 'The heart shows how my habits mix. I find it easier to speak up when I’m curious or feel close to you.'
          : 'The heart shows how my habits mix. Even when I feel bold, I may slow down to explore or stay close to you.'
        return
      }
      message.textContent = recall
        ? insight(recall, id).reason
        : old
          ? 'The white marks show my old scores. The gold lines show which connections changed.'
          : 'The lit senses feed six neurons. They work together to shape four habits. I learn from what you tell me at each obstacle.'
    }
    explanation()
    const diagram = $('observed')
    diagram.innerHTML = mindMap(net, mask, old, recall)
    if (fork) diagram.insertAdjacentHTML('beforeend', feelingHere(fork.index, net))
    diagram.hidden = false
    const inspect = $('inspectNetwork')
    const tools = $('temperTrace')
    tools.hidden = true
    inspect.textContent = 'Inspect connections'
    inspect.onclick = () => {
      tools.hidden = !tools.hidden
      diagram.hidden = !tools.hidden
      inspect.textContent = tools.hidden ? 'Inspect connections' : 'Back to overview'
      if (tools.hidden) {
        trace?.pause()
        trace = null
        explanation()
        return
      }
      trace = brainView(tools, message, fast, app.storage)
      trace.paint(net, mask, old, false)
    }
    $('replaceLesson').hidden = !app.rethink.canRedo()
    $('replaceLesson').innerHTML = icon('undo') + (remembered(id.examples, current) ? ' Change advice' : ' Give advice')
    const history = $('exampleHistory')
    history.replaceChildren()
    for (const row of id.examples?.rows || []) {
      const ex = lessonAt(row.level, row.pick)
      const line = document.createElement('div')
      line.textContent = advice(ex, id.name) + '  ·  +' + bonus(ex)
      history.prepend(line)
    }
    app.input.clear()
    if (!page.open) page.showModal()
    page.scrollTop = 0
  }
  open.onclick = () => showHabits(app.me?.mind?.yard?.scene)
  return {
    get active() {
      return page.open
    },
    showHabits,
    hintAtFork,
    close,
    draw() {
      trace?.tick()
    },
    info(info, changed, mine) {
      if (changed || info.waking || info.cleared || (info.fork && info.deliveredBy !== app.link.id)) close()
      if (changed || !info.fork || info.deliveredBy !== app.link.id) {
        reviewed = null
        hintAtFork(null)
      }
      open.hidden = info.waking || (info.fork ? info.deliveredBy !== app.link.id : mine.design.cells.length < 2)
    },
  }
}
