// Passive, measured view of the very same forward pass used by the animal.
// Only the separate inspector has hit targets. Nothing here is a toggle.
import { feelings, traits } from '../sim/personality.mjs'
import { inspectWeights } from '../sim/lesson-trace.mjs'
import { lessonAt, demonstrate } from '../sim/examples.mjs'

export const pct = n => Math.round(n * 100) + '%'
export function lastUpdate(who) {
  const book = who?.examples
  if (!book?.rows?.length || !book.base || book.rows.length === book.settled) return null
  let net = book.base
  for (const row of book.rows.slice(book.settled || 0, -1)) {
    net = demonstrate(net, lessonAt(row.level, row.pick), who.seed)
  }
  const row = book.rows.at(-1)
  const ex = lessonAt(row.level, row.pick)
  return { net, expected: who.personality, k: ex.trait, goal: ex.goal, scene: ex.mask, level: row.level, ex }
}
const lit = '#76f5d3',
  glow = '#ffd36b',
  dim = '#557682',
  pale = '#afc8cb'
const label = (x, y, line, color, anchor = 'start', detail = '') =>
  '<text ' +
  detail +
  ' x="' +
  x +
  '" y="' +
  (y + 4) +
  '" fill="' +
  color +
  '" text-anchor="' +
  anchor +
  '">' +
  line +
  '</text>'
const dot = (x, y, r, c, detail = '') =>
  '<circle ' + detail + ' cx="' + x + '" cy="' + y + '" r="' + r + '" fill="' + c + '"/>'
const input = i => 11 + 19 * i,
  hidden = j => 20.5 + 19 * j,
  output = k => 22 + 30 * k
export function mindMap(net, mask, change = null, recall = null) {
  const { live, from, wires, trained, focus } = inspectWeights(net, mask, change)
  const parts = [],
    high = [],
    lights = []
  const wiring = wires
    .map((w, index) => {
      const left = w.i !== undefined
      const x1 = left ? 80 : 150,
        x2 = left ? 150 : 220
      const y1 = left ? input(w.i) : hidden(w.j),
        y2 = left ? hidden(w.j) : output(w.k)
      const active = trained ? Math.abs(w.change) > 0.002 : Math.abs(w.contribution) > 0.0001
      const strength = trained ? Math.abs(w.change) : Math.abs(w.contribution)
      const curve = 'M' + x1 + ' ' + y1 + 'C' + (x1 + 27) + ' ' + y1 + ' ' + (x2 - 27) + ' ' + y2 + ' ' + x2 + ' ' + y2
      const weight = index === focus ? 2.3 : Math.min(1.8, 0.65 + strength * 2)
      const ink = trained ? glow : lit
      if (active) {
        high.push(
          '<path d="' +
            curve +
            '" stroke-width="' +
            weight +
            '" opacity="' +
            (index === focus ? 1 : Math.min(0.6, 0.25 + strength * 0.45)) +
            '"/>',
        )
        if (index === focus || (left ? live.x[w.i] && strength > (trained ? 0.002 : 0.14) : strength > 0.065))
          lights.push('<path d="' + curve + '" pathLength="100" class="' + (left ? 'in' : 'out') + '"/>')
      }
      return '<path d="' + curve + '" stroke="' + (active ? ink : dim) + '" opacity=".22"/>'
    })
    .join('')
  live.x.forEach((v, i) => {
    const y = input(i)
    parts.push(label(67, y, feelings[i], v ? lit : pale, 'end'), dot(80, y, v ? 5 : 3, v ? lit : dim))
  })
  live.h.forEach((h, j) => {
    const y = hidden(j)
    parts.push(
      dot(150, y, 6.3, '#163c4a'),
      '<circle cx="150" cy="' + y + '" r="6" fill="none" stroke="' + lit + '" opacity=".60"/>',
      dot(150, y, 1.2 + Math.abs(h) * 4.2, lit, 'data-neuron="' + j + '"'),
    )
  })
  const accessible = []
  live.values.forEach((n, k) => {
    const y = output(k),
      selected = trained ? k === change.k : recall?.k === k
    const inverse = selected && !(trained ? change.goal : recall.goal)
    const value = inverse ? 1 - n : n
    const old = from && (inverse ? 1 - from.values[k] : from.values[k])
    const accent = trained ? glow : lit
    const ink = selected ? accent : '#ffffff',
      title = traits[k][inverse ? 0 : 1]
    accessible.push(title + ' ' + pct(value))
    parts.push(
      dot(220, y, 5, selected ? accent : lit),
      label(232, y - 2, title, ink),
      label(340, y - 2, pct(value), ink, 'end', 'data-score="' + k + '"'),
      '<rect x="232" y="' + (y + 7) + '" width="108" height="4" rx="2" fill="#39606c"/>',
      '<rect data-meter="' +
        k +
        '" x="232" y="' +
        (y + 7) +
        '" width="' +
        108 * value +
        '" height="4" rx="2" fill="' +
        (selected ? accent : lit) +
        '"/>',
    )
    if (from)
      parts.push(
        '<path class="oldScore" stroke="#fff" stroke-width="1.7" d="M' + (232 + old * 108) + ' ' + (y + 5) + 'v8"/>',
      )
  })
  return (
    '<svg class="mindMap' +
    (trained ? ' learned' : '') +
    '" viewBox="0 0 346 137" role="img" aria-label="Seven senses, six neurons. ' +
    accessible.join(', ') +
    '"><g fill="none">' +
    wiring +
    '<g stroke="' +
    (trained ? glow : lit) +
    '">' +
    high.join('') +
    '</g><g stroke="#fff" stroke-width="1.8" class="pathLights">' +
    lights.join('') +
    '</g></g>' +
    parts.join('') +
    '</svg>'
  )
}
export function gain(change) {
  const { ex, k, goal } = change
  const { from, live } = inspectWeights(change.expected, change.scene, change)
  const show = step => pct(goal ? step.values[k] : 1 - step.values[k])
  if (show(from) === show(live)) return ex.name + ' · Already at ' + show(live)
  return ex.name + '  ' + show(from) + ' → ' + show(live)
}

// Interpolate only the drawing. The host has already learned, and the old
// ticks and final positions are exact responses to the same sensory input.
export function animateChange(view, change) {
  const { live, from } = inspectWeights(change.expected, change.scene, change)
  const bars = [...view.querySelectorAll('[data-meter]')]
  const labels = view.querySelectorAll('[data-score]')
  const hidden = view.querySelectorAll('[data-neuron]')
  const ramp = x => (x <= 0 ? 0 : x >= 1 ? 1 : x * x * (3 - 2 * x))
  return time => {
    const body = ramp((time - 0.3) / 0.72),
      result = ramp((time - 0.62) / 0.9)
    hidden.forEach((el, j) => {
      const value = from.h[j] + (live.h[j] - from.h[j]) * body
      el.setAttribute('r', 1.2 + Math.abs(value) * 4.2)
    })
    bars.forEach((el, k) => {
      const score = from.values[k] + (live.values[k] - from.values[k]) * result
      const value = k === change.k && !change.goal ? 1 - score : score
      el.setAttribute('width', 108 * value)
      const s = pct(value)
      if (labels[k].textContent !== s) labels[k].textContent = s
    })
    return result === 1
  }
}
