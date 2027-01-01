import { el, svg } from '../../ui/dom.ts'

export const ruby = () =>
  svg(
    '<path d="M2 6h3V3h5v3h4V3h5v3h3v8h-3v3h-3v3h-3v2h-2v-2H8v-3H5v-3H2z" fill="#fe5574" stroke="#fff2d3" stroke-width="1.5"/><path d="M5 9h3" stroke="#fff" stroke-width="2"/>',
    25,
  )
const signs = {
  close: 'M6 6 18 18M6 18 18 6',
  back: 'M20 12H4m7-7-7 7 7 7',
  forward: 'M4 12h16m-7-7 7 7-7 7',
  down: 'M12 4v16m7-7-7 7-7-7',
  build: 'M3 8l9-5 9 5v9l-9 5-9-5zM3 8l9 5 9-5m-9 5v9m-4-12 9-5',
  shelf: 'M3 3v18h18V3M3 12h18M7 12V6h4v6m2 0V4h4v8M8 21v-5h8v5',
  brain:
    'M6 5a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM6 19a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM22 5a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM22 19a2 2 0 1 1-4 0 2 2 0 0 1 4 0ZM6 6l4 4m-4 8 4-4m4-4 4-4m-4 8 4 4',
  away: 'M3 5h18v5H3zM5 10v11h14V10m-9 4h4',
  roam: 'M2 20 10 6l4 7 3-4 5 11zm5-8 3 1 2-2M16 4h.2',
  undo: 'M4 10h10a6 5 0 1 1 0 10H9M9 5l-5 5 5 5',
  trash: 'M3 6h18m-15 0 1 15h10l1-15M9 6V3h6v3m-5 4v7m4-7v7',
  rename: 'm5 14 11-11 5 5L10 19l-7 2zm9-9 5 5',
  add: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  rotate: 'M10 5a8 8 0 1 0 8 3l-2-2m0 6V5h6',
  flip: 'M5 19V8a5 5 0 0 1 5-5h4a5 5 0 0 1 5 5v11m-4-4 4 5 4-5M1 11l4-5 4 5',
  done: 'm4 12 5 5L20 6',
  teach: 'M12 7Q8 3 2 5v14q6-2 10 2 4-4 10-2V5q-6-2-10 2zm0 0v14',
  call: 'M16 6h6v4l-8 3a6 6 0 1 1-6-6h4M6 3l1 1M3 5h1M10 2v1M10 13a2 2 0 1 1-4 0 2 2 0 0 1 4 0',
  eye: 'M2 12Q12 -3 22 12Q12 27 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
  castle: 'M3 21V4h3v3h3V4h6v3h3V4h3v17H3ZM9 21v-5a3 3 0 0 1 6 0v5M7 11v1m10-1v1',
  den: 'm2 11 10-8 10 8M5 9v12h14V9M9 21v-6a3 3 0 1 1 6 0v6',
  ride: 'M12 12Q9 5 2 4l3 8 7 7 7-7 3-8q-7 1-10 8Zm0 0v7',
  pause: 'M8 5v14m8 0v-14',
  follow: 'm12 4 10 16-10-4-10 4z',
  wheel: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0M12 8v8M8 12h8',
  dismount: 'M5 21V4h9v3M10 13h12m-4-4 4 4-4 4M4 21h11',
}
export type SymbolName = keyof typeof signs | 'heart'
export function sign(id: SymbolName) {
  return id === 'heart' ? ruby() : svg('<path d="' + signs[id] + '"/>')
}
export function button(name: string, act: () => void, ic?: SymbolName, style = '') {
  const b = el('button', { type: 'button', className: style, onclick: act })
  if (ic) b.append(sign(ic))
  b.append(el('span', {}, name))
  return b
}
export function small(name: string, act: () => void, ic: SymbolName) {
  return el('button', { type: 'button', className: 'pip-small', ariaLabel: name, title: name, onclick: act }, sign(ic))
}
export const alertLine = () => el('p', { className: 'pip-issue', role: 'alert' })
/** What scrolls says so: an arrow for its lower edge, until the end of it is in view. */
export function moreBelow(scroller: HTMLElement) {
  const end = el('i', { className: 'pip-end' }),
    cue = el('div', { className: 'pip-more', ariaHidden: 'true', hidden: true }, sign('down'))
  scroller.append(end)
  const look = (seen: IntersectionObserverEntry[]) => (cue.hidden = seen[seen.length - 1].isIntersecting)
  // The empty rim below the last line is not worth an arrow.
  new IntersectionObserver(look, { root: scroller, rootMargin: '0px 0px 4px' }).observe(end)
  return cue
}
/** A page of the window. Its title and what is pressed at the end of it stay in view, and the rest scrolls between them. */
export function sheetPage(top: HTMLElement, middle: Node[], foot: Node[] = []) {
  const scroller = el('div', { className: 'pip-scroll' }, ...middle),
    cue = moreBelow(scroller)
  return el('article', {}, top, scroller, cue, el('div', { className: 'pip-foot' }, ...foot))
}
export function header(title: string, back: () => void, close: () => void) {
  return el('header', {}, small('Back', back, 'back'), el('h2', {}, title), small('Close', close, 'close'))
}
