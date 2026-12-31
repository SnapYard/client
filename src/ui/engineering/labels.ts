import { staff } from '../../core/engineering/crew.ts'
import type { Job } from '../../core/engineering/sites.ts'
import type { Portraits } from '../../render/portraits.ts'
import type { Thumbnails } from '../../render/parts/thumbnails.ts'
import { copy, el, svg } from '../dom.ts'

const marks = {
  crane:
    '<path d="M2 7h20m-17 0 6-5 8 5M8 21V7m5 14V7M5 21h11M8 9l5 4-5 4 5 4m7-14v5c2 2 0 5-2 3" stroke-width="1.9"/>',
  arrow: '<path d="M3 12h17m-7-7 7 7-7 7"/>',
  back: '<path d="M21 12H4m7-7-7 7 7 7"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  pause: '<path d="M8 5v14M16 5v14" stroke-width="4"/>',
  replay: '<path d="M4 4v6h6M4.2 10a8 8 0 1 1 .6 6"/>',
  play: '<path fill="currentColor" d="M6 4.5 19 12 6 19.5z"/>',
  star: '<path fill="currentColor" stroke-width="1.5" d="m12 2 3.06 6.36 6.94.92-5.08 4.94 1.3 7.13L12 17.94l-6.22 3.41 1.3-7.13L2 9.28l6.94-.92Z"/>',
  check: '<path d="m4 12 5 5L20 6"/>',
  pin: '<path d="M19.5 10c0 5.3-7.5 11.5-7.5 11.5S4.5 15.3 4.5 10a7.5 7.5 0 1 1 15 0Z"/><circle cx="12" cy="10" r="2.5"/>',
  kit: '<path d="m2 9 10-5 10 5v8l-10 5-10-5Zm0 0 10 5 10-5m-10 5v8m-5.5-6.4v-1.2m10.8 1.2v-1.2" stroke-width="2.1"/><path d="M8 7.2v-.8m4 2.8v-.8m4-1.2v-.8"/>',
  map: '<path stroke-width="2.2" d="m2 5 6-2 8 2 6-2v16l-6 2-8-2-6 2V5Zm6-2v16M16 5v16"/>',
  wrench:
    '<path d="m14.8 3.6-3 3 5.6 5.6 3-3a6.4 6.4 0 0 1-8.1 5.4l-6.2 6.1a2.2 2.2 0 0 1-3.1-3.1l6.1-6.2a6.4 6.4 0 0 1 5.7-7.8Z" stroke-width="2.2"/>',
  flag: '<path d="M5 21V4m0 1c7-6 8 5 15 0v10c-6 5-8-6-15 0" stroke-width="2.1"/>',
  turn: '<path d="M15 9c4 .5 7 2 7 4 0 2.4-4.48 4.6-10 4.6S2 15.4 2 13c0-2.1 3-3.9 8.3-4.2M8 5l3 3.8-3.8 3.1"/>',
  undo: '<path d="M4 8h9c11 0 10 13-2 11H8m0-15L4 8l4 4"/>',
  reset: '<path d="M4 9a8.4 8.4 0 1 1 0 6m-.8-11v5.6h5.6"/>',
  stop: '<rect x="5" y="5" width="14" height="14" rx="2" fill="currentColor"/>',
  plus: '<path d="M12 4v16M4 12h16"/>',
  less: '<path d="M4 12h16"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-5m0-3v-.1"/>',
}
export type Mark = keyof typeof marks
export const icon = (k: Mark, n = 22) => svg(marks[k], n)
export const div = (className: string, ...kids: (Node | string)[]) => el('div', { className }, ...kids)
export const text = (value: string, className = '') => el('span', { className }, value)
export const heading = (value: string) => el('h2', {}, value)
export const click = (className: string, fn: () => void, ...kids: (Node | string)[]) =>
  el('button', { className, onclick: fn, type: 'button' }, ...kids)
export function tool(label: string, mark: Mark, fn: () => void) {
  const b = click('rw-tool', fn, icon(mark))
  b.title = label
  b.setAttribute('aria-label', label)
  return b
}
export function stars(n: number, large = false) {
  const row = div('rw-stars' + (large ? ' large' : ''))
  for (let i = 1; i <= 3; i++) {
    const s = icon('star', large ? 50 : 17)
    if (i <= n) s.classList.add('won')
    row.append(s)
  }
  row.setAttribute('aria-label', n + ' of 3 stars')
  return row
}
export type WorkshopUIEvents = {
  cranes: () => void
  tower: (index: number) => void
  route: (bay: number) => void
  replay: () => void
  results: () => void
  rewards: () => void
  notes: () => void
  first: () => void
  map: () => void
  home: () => void
  visit: (job: Job) => void
  explore: () => void
  build: () => void
  test: () => void
  abort: () => void
  undo: () => void
  clear: () => void
  recall: () => void
  select: (n: number) => void
  preview: (n: number) => void
  fit: (n: number) => void
  orbit: (x: number, y: number) => void
  recenter: () => void
  zoom: (n: number) => void
  next: () => void
  again: () => void
}
export type Images = { photos: Portraits; thumbs: Thumbnails }
export function face(a: Images, n: number) {
  const mug = div('rw-face', copy(a.photos.outfit(staff[n].look, 190, 242)))
  mug.dataset.person = String(n)
  return mug
}
