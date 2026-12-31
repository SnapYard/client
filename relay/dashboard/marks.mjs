// What a chart draws its numbers with: bars, or lines. Each gives what marks the value that somebody points at, or none of them for -1.
// `scale` says where things go: `x` of a row, `y` of a value, and `slot`, how wide one row is.
import { svg } from './dom.mjs'

export function bars(drawing, rows, [name], { x, y, slot }) {
  const wide = Math.max(1, Math.min(24, slot - 2)),
    floor = y(0)
  const all = rows.map((r, i) => {
    if (!r?.[name]) return null
    const top = Math.min(y(r[name]), floor - 2),
      round = Math.min(4, wide / 2, floor - top),
      l = x(i) - wide / 2
    const b = svg('path', {
      class: 'bar',
      d: `M${l} ${floor}V${top + round}q0 ${-round} ${round} ${-round}h${wide - 2 * round}q${round} 0 ${round} ${round}V${floor}z`,
    })
    drawing.append(b)
    return b
  })
  return i => all.forEach((b, n) => b?.classList.toggle('lit', n === i))
}

/** One line. Where the relay was not running there is nothing to draw, which is not the same as nobody playing. */
function line(drawing, rows, name, { x, y }, two, alone) {
  let run = []
  const flush = () => {
    if (!run.length) return
    const path = run.map(([a, b]) => `${a.toFixed(1)} ${b.toFixed(1)}`).join('L')
    if (alone)
      drawing.append(svg('path', { class: 'wash', d: `M${run[0][0]} ${y(0)}L${path}L${run.at(-1)[0]} ${y(0)}z` }))
    drawing.append(svg('path', { class: `line${two}`, d: `M${path}${run.length === 1 ? 'h0.1' : ''}` }))
    run = []
  }
  rows.forEach((r, i) => (r ? run.push([x(i), y(r[name])]) : flush()))
  flush()
}
export function lines(drawing, rows, series, scale) {
  const { x, y } = scale,
    cross = svg('line', { class: 'cross', y1: 8, y2: y(0), visibility: 'hidden' })
  drawing.append(cross)
  const spots = series.map((name, n) => {
    const two = n ? ' two' : ''
    line(drawing, rows, name, scale, two, series.length === 1)
    const spot = svg('circle', { class: `spot${two}`, r: 5, visibility: 'hidden' })
    drawing.append(spot)
    return spot
  })
  return i => {
    spots.forEach((spot, n) => {
      spot.setAttribute('visibility', rows[i] ? 'visible' : 'hidden')
      if (!rows[i]) return
      spot.setAttribute('cx', x(i))
      spot.setAttribute('cy', y(rows[i][series[n]]))
    })
    cross.setAttribute('visibility', i < 0 ? 'hidden' : 'visible')
    if (i < 0) return
    cross.setAttribute('x1', x(i))
    cross.setAttribute('x2', x(i))
  }
}
