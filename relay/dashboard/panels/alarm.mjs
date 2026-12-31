// The first thing on the page: whether any limit is near, in sentences.
import { levelOf } from '../cards.mjs'
import { $, el } from '../dom.mjs'
import { LIMITS } from '../names.mjs'
import { count, percent } from '../words.mjs'

export function drawAlarm({ limits }) {
  const lines = []
  for (const l of limits) {
    const level = levelOf(l),
      [name, say, result] = LIMITS[l.name] ?? [l.name, count, '']
    if (!level || !(l.most > 0)) continue
    const how = `${name}: ${say(l.used)} of ${say(l.most)}`
    const at = level === 'full' ? 'At' : 'Near'
    // One household at its own limit is no trouble for the relay.
    if (l.each) lines.push(['one', `${at} the limit for one address, not for the relay. ${how}.`])
    else if (level === 'full') lines.push([level, `At the limit. ${how}. ${result}`])
    else lines.push([level, `Near a limit. ${how}, which is ${percent(l.used / l.most)}.`])
  }
  if (!lines.some(([level]) => level !== 'one')) {
    const top = limits.filter(l => !l.each).sort((a, b) => b.used / b.most - a.used / a.most)[0],
      name = LIMITS[top.name]?.[0] ?? top.name
    lines.unshift(['', `All is well. Closest to its limit is “${name}”, at ${percent(top.used / top.most)}.`])
  }
  const shown = lines.map(([level, text]) => el('p', '', el('span', `dot ${level}`), el('span', '', text)))
  // Only when it says something new, or a screen reader would read it out every few seconds.
  if ($('alarm').textContent !== lines.map(l => l[1]).join('')) $('alarm').replaceChildren(...shown)
}
