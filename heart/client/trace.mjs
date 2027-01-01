import { percent, change } from './wiring.mjs'
import { signals, traits, feelings } from '../sim/personality.mjs'
import { inspectWeights } from '../sim/lesson-trace.mjs'
import { icon } from './marks.mjs'

const name = traits.map(([, right]) => right)
const signed = n => (n < 0 ? '−' : '+') + Math.abs(n).toFixed(Math.abs(n) > 0 && Math.abs(n) < 0.005 ? 4 : 2)
const label = w => (w.i != null ? feelings[w.i] + ' → ' + (w.j + 1) : w.j + 1 + ' → ' + name[w.k])
const ink = '#092a37',
  gold = '#ffcf67',
  coral = '#ff9787',
  mint = '#8cf1db'
const sy = i => 20 + 36 * i,
  hy = j => 24 + 41 * j,
  ty = k => 36 + 60 * k
const link = w => {
  const x = w.i != null ? 99 : 213,
    y = w.i != null ? sy(w.i) : hy(w.j)
  const endX = w.i != null ? 213 : 315,
    endY = w.i != null ? hy(w.j) : ty(w.k)
  return 'M' + x + ' ' + y + ' C' + (x + 45) + ' ' + y + ' ' + (endX - 45) + ' ' + endY + ' ' + endX + ' ' + endY
}
const node = (content, x, y, w, h, key, text, kind) =>
  '<g class="unit ' +
  kind +
  '" data-node="' +
  key +
  '" role="button" tabindex="0" aria-label="' +
  text +
  '"><rect x="' +
  x +
  '" y="' +
  y +
  '" width="' +
  w +
  '" height="' +
  h +
  '" rx="10" fill="transparent"/>' +
  content +
  '</g>'
// Neither inspecting a wire nor stepping through a lesson changes a weight.
// The backward pulse shows the derivative of this example. Weight deltas
// below include all optimization steps and any rehearsal of older examples.
export function brainView(el, note, fast, store) {
  let report,
    selection,
    output = 1,
    step,
    start = 0,
    play = false,
    quick = fast()
  const detail = () => el.querySelector('#connection')
  const connect = n => {
    const { wires, from } = report
    const w = wires[n]
    detail().textContent =
      label(w) + '   ' + (from && w.old !== w.weight ? signed(w.old) + ' → ' : '') + signed(w.weight)
  }
  function select(key) {
    if (step !== 2) showPhase(2)
    selection = key
    const { live, wires, from, trained } = report
    const v = Number(key.slice(1)),
      what = key[0]
    const hide = what === 'e'
    if (what === 'o') output = v
    if (hide && wires[v].k != null) output = wires[v].k
    for (const e of el.querySelectorAll('[data-node]')) {
      e.classList.toggle('selected', key === e.dataset.node)
      e.classList.toggle('readout', e.dataset.node === 'o' + output)
    }
    const count = el.querySelectorAll('[data-link]')
    for (let n = 0; n < count.length; n++) {
      const w = wires[n]
      const active = hide ? n === v : what === 's' ? w.i === v : what === 'h' ? w.j === v : w.k === v
      count[n].classList.toggle('studied', active)
      count[n].classList.toggle('other', !active)
    }
    if (what === 'e') {
      const w = wires[v]
      connect(v)
      note.textContent = trained
        ? 'First gradient ' + signed(w.gradient) + ' · Weight change ' + signed(w.change)
        : 'Signal ' + signed(w.value) + ' × weight ' + signed(w.weight) + ' = ' + signed(w.contribution)
    } else if (what === 'h') {
      detail().textContent = 'Neuron ' + (v + 1) + '  ·  ' + (from ? signed(from.h[v]) + ' → ' : '') + signed(live.h[v])
      note.textContent = 'Each middle neuron mixes all seven signals. Tap a line to inspect its weight.'
    } else if (what === 's') {
      detail().textContent = feelings[v] + '  ·  ' + (live.x[v] ? 'On  1' : 'Off  0')
      note.textContent = live.x[v]
        ? 'This signal sends its weight to each middle neuron.'
        : 'An inactive signal adds zero. It has no influence on this pass.'
    } else {
      detail().textContent =
        name[v] + '  ·  ' + (from ? change(from.values[v], live.values[v]) : percent(live.values[v]))
      note.textContent = 'Each habit can grow independently. A lower score favors the opposite trait.'
    }
  }
  function pause() {
    play = false
    el.querySelector('.wires')?.classList.remove('pulsing')
  }
  function showPhase(which) {
    const { live, from, trained, prior, error, wires, focus } = report
    const w = wires[focus]
    selection = null
    step = which
    if (trained) output = prior.k
    const svg = el.querySelector('.wires')
    svg.dataset.step = String(which)
    svg.classList.toggle('pulsing', play)
    for (const node of svg.querySelectorAll('[data-node]')) {
      node.classList.toggle('readout', node.dataset.node === 'o' + output)
      node.classList.remove('selected')
    }
    for (const edge of svg.querySelectorAll('[data-link]')) edge.classList.remove('other', 'studied')
    for (const button of el.querySelectorAll('[data-stage]'))
      button.setAttribute('aria-pressed', String(+button.dataset.stage === step))
    const look = trained && which < 2 ? from : live
    for (const e of el.querySelectorAll('[data-score]')) e.textContent = percent(look.values[+e.dataset.score])
    const caption = detail()
    if (trained) {
      const k = prior.k
      const goal = traits[k][prior.goal]
      if (which === 0) {
        caption.textContent =
          'Teach ' +
          goal +
          '  ·  ' +
          name[k] +
          ' ' +
          percent(from.values[k]) +
          ' → target ' +
          (prior.goal ? '100%' : '0%')
        note.textContent = 'The gap between the old score and your goal tells the Heart how to learn.'
      } else if (which === 1) {
        caption.textContent = name[k] + ' error   ' + signed(error)
        note.textContent = 'Backpropagation traces the error back to the connections that contributed.'
      } else {
        connect(focus)
        note.textContent =
          Math.abs(w.change) > 0
            ? name[k] + ' ' + change(from.values[k], live.values[k]) + ' · The gold link changed most.'
            : 'This habit is strong already. No connection needed to change.'
      }
    } else {
      if (which === 0) {
        const n = live.x.reduce((a, b) => a + b, 0)
        caption.textContent = n + ' of ' + signals.length + ' signals on'
        note.textContent = 'Each sight sends a 1 when present and a 0 when absent.'
      } else if (which === 1) {
        const j = live.h.reduce((best, n, i) => (Math.abs(n) > Math.abs(live.h[best]) ? i : best), 0)
        caption.textContent = 'Neuron ' + (j + 1) + '   ' + signed(live.h[j])
        note.textContent = 'The six middle neurons mix sights in different proportions.'
      } else {
        connect(focus)
        note.textContent = from
          ? 'Same lesson, new sights. Compare the four scores.'
          : 'Tap a line to see its weight, or a neuron to trace its connections.'
      }
    }
  }
  function tick() {
    if (!play || !report || selection) return
    const elapsed = performance.now() - start
    const stage = Math.min(2, Math.floor(elapsed / (report.trained ? 1230 : 880)))
    if (stage !== step) showPhase(stage)
    if (stage === 2 && elapsed > 3600) pause()
  }
  function paint(net, mask, previous, showOld, preferred = 1) {
    pause()
    report = inspectWeights(net, mask, showOld ? null : previous)
    const { live, trained, wires, prior, focus } = report
    const preview = trained && prior
    const levels = trained ? ['Goal', 'Error', 'Update'] : ['Senses', 'Mix', 'Habits']
    output = preview ? prior.k : preferred
    const paths = [],
      hits = []
    for (const [index, w] of wires.entries()) {
      const value = prior ? w.change : w.contribution
      const d = link(w)
      const active = Math.abs(value) > 0.0001
      const color = index === focus ? gold : (prior ? w.change : w.weight) > 0 ? mint : coral
      const flow = trained ? Math.abs(w.gradient) > 0.00001 : active
      const tier = w.i != null ? 'in' : 'out'
      paths.push(
        '<path data-link="' +
          index +
          '" class="strand ' +
          tier +
          (index === focus ? ' prime' : '') +
          '" d="' +
          d +
          '" stroke="' +
          color +
          '" stroke-width="' +
          (index === focus ? 3.4 : Math.min(2.65, 0.87 + 1.05 * Math.abs(w.weight))) +
          '" opacity="' +
          (index === focus ? 1 : active ? 0.44 : 0.115) +
          '"/>',
      )
      if (flow)
        paths.push(
          '<path d="' +
            d +
            '" pathLength="1" class="spark ' +
            tier +
            '" stroke="' +
            (trained ? gold : mint) +
            '" stroke-width="2.25"/>',
        )
      hits.push(
        '<path data-wire="' +
          index +
          '" d="' +
          d +
          '" stroke="transparent" stroke-width="9"><title>' +
          label(w) +
          ' ' +
          signed(w.weight) +
          '</title></path>',
      )
    }
    const senses = feelings
      .map((s, i) =>
        node(
          '<g fill="' +
            (live.x[i] ? mint : '#9fb8bc') +
            '"><text x="86" y="' +
            (sy(i) + 5) +
            '" text-anchor="end">' +
            s +
            '</text><circle cx="99" cy="' +
            sy(i) +
            '" r="5.3"/></g>',
          0,
          sy(i) - 17,
          110,
          34,
          's' + i,
          s + ' ' + (live.x[i] ? 'on' : 'off'),
          'input',
        ),
      )
      .join('')
    const middle = live.h
      .map((v, j) =>
        node(
          '<circle cx="213" cy="' +
            hy(j) +
            '" r="14" stroke="' +
            (v > 0 ? mint : coral) +
            '" stroke-width="2" fill="' +
            ink +
            '"/><text x="213" y="' +
            (hy(j) + 5) +
            '" text-anchor="middle">' +
            (j + 1) +
            '</text>',
          192,
          hy(j) - 19.5,
          42,
          39,
          'h' + j,
          'Neuron ' + (j + 1),
          'neuron',
        ),
      )
      .join('')
    const end = live.values
      .map((v, k) =>
        node(
          '<circle cx="315" cy="' +
            ty(k) +
            '" r="5.7" fill="' +
            mint +
            '"/><text x="328" y="' +
            (ty(k) + 5) +
            '">' +
            name[k] +
            '</text><text x="448" y="' +
            (ty(k) + 5) +
            '" data-score="' +
            k +
            '" text-anchor="end" fill="' +
            mint +
            '">' +
            percent(v) +
            '</text>',
          304,
          ty(k) - 20,
          151,
          40,
          'o' + k,
          traits[k].join(' or ') + ', ' + percent(v),
          'output',
        ),
      )
      .join('')
    el.innerHTML =
      '<div id="tracingSteps">' +
      levels
        .map((title, i) => '<button data-stage="' + i + '"><small>' + (i + 1) + '</small>' + title + '</button>')
        .join('') +
      '<button id="quickTrace" title="Instant results" aria-label="Instant results" aria-pressed="' +
      quick +
      '">' +
      icon('next') +
      icon('next') +
      '</button></div>' +
      '<svg class="wires ' +
      (trained ? 'backward' : 'forward') +
      '" viewBox="0 0 459 256" role="group" aria-label="Seven signals, six hidden neurons and four independent habits"><g fill="none">' +
      paths.join('') +
      hits.join('') +
      '</g><g fill="white">' +
      senses +
      middle +
      end +
      '</g></svg>' +
      '<p id="connection"></p>'
    el.onclick = e => {
      const target = e.target.closest('[data-node],[data-wire],button')
      if (!target || !el.contains(target)) return
      pause()
      if (target.dataset.stage !== undefined) return showPhase(+target.dataset.stage)
      if (target.id === 'quickTrace') {
        quick = !quick
        try {
          store?.setItem('snapyard.lost-heart.fast', quick ? '1' : '0')
        } catch {}
        target.setAttribute('aria-pressed', String(quick))
        play = !quick
        start = performance.now()
        showPhase(quick ? 2 : 0)
        return
      }
      select(target.dataset.node || 'e' + target.dataset.wire)
    }
    el.onkeydown = e => {
      if (e.target.dataset.node && [' ', 'Enter'].includes(e.key)) {
        e.preventDefault()
        pause()
        select(e.target.dataset.node)
      }
    }
    start = performance.now()
    play = !quick
    showPhase(quick ? 2 : 0)
  }
  return { paint, tick, pause }
}
