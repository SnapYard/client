// A card that holds one chart, with its grid, and its values read out where somebody points or with the arrow keys.
import { $, el, svg } from './dom.mjs'
import { bars, lines } from './marks.mjs'

/** How high a drawing is, and the room in it for what is written below and to the left. */
const H = 170,
  FOOT = 22,
  LEFT = 58

/** A round number at or above n that divides well into the grid's lines. */
const roof = n => {
  if (n <= 4) return 4
  const ten = 10 ** Math.floor(Math.log10(n))
  return [1, 2, 3, 4, 5, 6, 8, 10].map(m => m * ten).find(most => most >= n && most % 2 === 0)
}
/** Shows a value beside a place on the screen, or nothing any more. */
const tip = (at, x, y) => {
  const t = $('tip')
  t.hidden = !at
  if (!at) return
  t.replaceChildren(...at.values.map(v => el('b', '', v)), el('span', '', at.when))
  const { width, height } = t.getBoundingClientRect()
  const left = Math.max(6, Math.min(innerWidth - width - 6, x + 14)),
    top = y - height - 12
  t.style.transform = `translate(${left}px, ${top < 6 ? y + 18 : top}px)`
}
/** The grid with its values, and what `ticks` says stands below it. */
function grid(drawing, W, most, { x, y }, ticks, say) {
  for (const part of [0, 0.5, 1]) {
    const at = y(most * part)
    drawing.append(
      svg('line', { x1: LEFT, x2: W, y1: at, y2: at, class: part ? 'grid' : 'axis' }),
      svg('text', { x: LEFT - 8, y: at + 4, 'text-anchor': 'end' }, part ? say(most * part) : '0'),
    )
  }
  for (const [i, text] of ticks(Math.floor((W - LEFT) / 58))) {
    const end = x(i) > W - 24
    drawing.append(svg('text', { x: end ? W : x(i), y: H - 4, 'text-anchor': end ? 'end' : 'middle' }, text))
  }
}

/**
 * Makes the card, and gives what draws the chart again: that takes the data, and what stands beside the title. It also draws itself again
 * when its width changes. `how.say` writes a value, and with `how.bars` it has bars. The data are `rows`, with null where there is nothing,
 * the names in a row that make its `series`, `label` with the words for a row, and `ticks` with the rows to name when there is room for so many.
 */
export function chart(into, title, how) {
  const drawing = svg('svg', { role: 'img', tabindex: 0 }),
    side = el('span'),
    top = el('div', 'top', el('h3', '', title), side)
  into.append(el('div', 'card', top, drawing))
  let data = null,
    mark = () => {},
    held = -1
  const point = i => {
    held = i
    mark(i)
  }
  const draw = () => {
    const W = drawing.clientWidth
    if (!data || !W) return
    const { rows, series, label, ticks } = data,
      slot = (W - LEFT) / rows.length,
      highest = Math.max(0, ...rows.flatMap(r => (r ? series.map(s => r[s]) : []))),
      most = roof(highest),
      x = i => LEFT + (i + 0.5) * slot,
      y = v => H - FOOT - (v / most) * (H - FOOT - 12),
      within = i => Math.max(0, Math.min(rows.length - 1, i))
    drawing.setAttribute('viewBox', `0 0 ${W} ${H}`)
    drawing.setAttribute('height', H)
    drawing.setAttribute('aria-label', `${title}. Highest: ${how.say(highest)}. The arrow keys read out each value.`)
    drawing.replaceChildren()
    grid(drawing, W, most, { x, y }, ticks, how.say)
    mark = (how.bars ? bars : lines)(drawing, rows, series, { x, y, slot })
    if (held >= 0) point(Math.min(held, rows.length - 1))
    drawing.onpointermove = drawing.onpointerdown = e => {
      const box = drawing.getBoundingClientRect(),
        i = within(Math.floor((e.clientX - box.left - LEFT) / slot))
      point(i)
      tip(label(i), e.clientX, e.clientY)
    }
    drawing.onkeydown = e => {
      const step = { ArrowLeft: -1, ArrowRight: 1 }[e.key]
      if (!step) return
      e.preventDefault()
      const i = within((held < 0 ? rows.length : held) + step),
        box = drawing.getBoundingClientRect(),
        said = label(i)
      point(i)
      tip(said, box.left + x(i), box.top + 40)
      drawing.setAttribute('aria-label', `${title}. ${said.when}: ${said.values.join(', ')}`)
    }
  }
  const leave = () => {
    point(-1)
    tip(null)
  }
  drawing.addEventListener('pointerleave', leave)
  drawing.addEventListener('blur', leave)
  let width = 0
  new ResizeObserver(() => {
    if (drawing.clientWidth !== width) {
      width = drawing.clientWidth
      draw()
    }
  }).observe(drawing)
  return (next, ...aside) => {
    data = next
    side.replaceChildren(...aside)
    draw()
  }
}
