import { base, assigned, side, type Field, type Point } from '../../core/football/field.ts'
import { call, duty, individual, route, rush } from '../../core/football/plays.ts'
import { COLORS, MARKS } from '../../render/football/paint.ts'
import { svg } from '../dom.ts'

export function emblem(t: number) {
  const v = svg(
    `<g transform="scale(.24)" stroke="none"><path d="${MARKS[t][0]}" fill="${COLORS[t][1]}"/><path d="${MARKS[t][1]}" fill="white"/></g>`,
  )
  return v
}

/** Draw the exact formation and mirrored landmarks used by this call. */
export function diagram(field: Field, seat: number, n: number, own = false) {
  const t = side(seat),
    off = t === field.offense,
    first = base(t)
  const s: Field = { ...field, spot: 40, hash: 0, calls: [...field.calls], seats: field.seats.map(p => ({ ...p })) }
  if (own) s.seats[seat].change = n
  else s.calls[t] = n
  const play = call(s)
  const active = own ? assigned(s, seat) : off ? first + play.primary : assigned(s, seat)
  const line = off ? 81 : 86
  const x = (p: number) => Math.round(100 + p * 3.89)
  const y = (p: number) => Math.round(Math.max(8, Math.min(112, line - (p - 40) * (off ? 3.33 : 3.64))))
  const dot = (p: Point) => x(p.x) + ',' + y(p.y)
  let marks = '',
    routes = '',
    zones = '',
    top = ''
  for (let id = first; id < first + 11; id++) {
    const star = id === active
    const path = route(s, id),
      start = path[0],
      end = path.at(-1)!,
      prev = path.at(-2)!
    const pass = off && id - first > 0 && id - first <= 5
    const job = off ? 'rush' : duty(s, id)
    const zone = !off && !rush(job) && !individual(job) && job !== 'fit'
    const shade = star
      ? '#ffe460'
      : off
        ? pass
          ? '#81e7ff'
          : '#abd9ed'
        : rush(job) || job === 'fit'
          ? '#ff9274'
          : individual(job)
            ? '#e6f8ff'
            : '#80d4ff'
    if (zone)
      zones +=
        '<ellipse cx="' +
        x(end.x) +
        '" cy="' +
        y(end.y) +
        '" rx="16" ry="10" fill="' +
        shade +
        '" fill-opacity=".22" stroke="' +
        shade +
        '" stroke-width="1.3"/>'
    if ((star || !off || pass || play.run) && (!own || star || (!off && zone))) {
      const angle = (Math.atan2(y(end.y) - y(prev.y), x(end.x) - x(prev.x)) * 180) / Math.PI
      const line =
        '<polyline points="' +
        path.map(dot).join(' ') +
        '" fill="none" stroke="' +
        shade +
        '" stroke-width="' +
        (star ? 4.2 : 2.3) +
        '" opacity="' +
        (star ? 1 : 0.88) +
        '"/>' +
        (zone
          ? ''
          : '<path d="M5 0-4 4-3 0-4-4Z" transform="translate(' +
            dot(end) +
            ')rotate(' +
            angle +
            ')" fill="' +
            shade +
            '" stroke="' +
            shade +
            '"/>')
      if (star) top = line
      else routes += line
    }
    const px = x(start.x),
      py = y(start.y)
    marks += off
      ? '<circle cx="' +
        px +
        '" cy="' +
        py +
        '" r="' +
        (star ? 4.8 : 3.04) +
        '" fill="' +
        (star ? shade : '#102c49') +
        '" stroke="' +
        shade +
        '" stroke-width="2"/>'
      : '<path d="M-3 -3L3 3M3 -3L-3 3" transform="translate(' +
        px +
        ',' +
        py +
        ')" stroke="' +
        shade +
        '" stroke-width="' +
        (star ? 3.8 : 2.44) +
        '"/>'
  }
  const v = svg(
    '<path d="M0 24h200M0 60h200M0 96h200" stroke="#c0e3ff" opacity=".12" stroke-width="1"/>' +
      '<path d="M42 0v118M158 0v118" stroke="white" opacity=".29" stroke-dasharray="1 8" stroke-width="4"/>' +
      '<path d="M0 ' +
      line +
      'h200" stroke="#248fff" opacity=".69" stroke-width="2"/>' +
      zones +
      routes +
      top +
      marks,
  )
  v.setAttribute('viewBox', '0 0 200 120')
  v.classList.add('chalk')
  return v
}
