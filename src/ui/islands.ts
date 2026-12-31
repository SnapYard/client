import { ISLANDS, type Island } from '../core/island.ts'
import { device } from './device.ts'
import { el } from './dom.ts'
import { icon } from './icons.ts'
import { KINDS, kindOf, pictureOf } from './kinds.ts'

const pictures = import.meta.glob<string>('./previews/*.webp', { query: '?url', import: 'default', eager: true })
export const picture = (w: Island, view: 'hero' | 'tall' | 'thumb') =>
  pictures[`./previews/${view}-${w.id}.webp`] ?? pictureOf(w)
const portrait = '(max-width:799px) and (orientation:portrait), (max-aspect-ratio:10/11)'
const motion = () => (matchMedia('(prefers-reduced-motion:reduce)').matches ? 'instant' : 'smooth')
const number = new Intl.NumberFormat()
export const blurb = (w: Island) => w.about + (/[.!?]$/.test(w.about) ? '' : '.')

/** Pictures are the only part of a different island that selection needs. The small card covers a slow picture load. */
export function showIsland(scene: HTMLElement, w: Island) {
  const high = el('img', { alt: '', decoding: 'async', fetchPriority: 'high', draggable: false })
  const photo = el('picture', {}, el('source', { media: portrait, srcset: picture(w, 'tall') }), high)
  high.onload = () => photo.classList.add('ready')
  high.src = picture(w, 'hero')
  const low = el('img', { alt: '', src: picture(w, 'thumb') })
  low.onerror = () => (low.hidden = true)
  scene.replaceChildren(low, photo)
}

/** Popular shows up to six islands. The full browser is grouped by activity, however many islands are added. */
export class Islands {
  readonly rail = el('section', { className: 'island-rail', ariaLabel: 'Popular Islands' })
  readonly catalog = el('section', { className: 'catalog', ariaLabel: 'Browse all islands' })
  private readonly popular = el('div', { className: 'rail-list' })
  private readonly query = el('input', {
    type: 'search',
    placeholder: 'Search islands or activities',
    ariaLabel: 'Search islands or activities',
    autocomplete: 'off',
    spellcheck: false,
  })
  private readonly reset = el('button', { className: 'reset-search', ariaLabel: 'Clear search' }, icon('close'))
  private readonly groups = el('div', { className: 'island-groups' })
  private readonly filters = el('div', { className: 'island-filters', role: 'group', ariaLabel: 'Categories' })
  private readonly found = el('span', { className: 'island-sr', role: 'status' })
  private readonly sheet: HTMLElement
  private readonly pick: (w: Island) => void
  private readonly start: HTMLButtonElement
  private current: Island
  private counts?: Map<string, number> | null
  private kind = ''
  private ranked = ''
  constructor(sheet: HTMLElement, start: HTMLButtonElement, world: Island, pick: (w: Island) => void) {
    this.sheet = sheet
    this.start = start
    this.current = world
    this.pick = pick
    const browse = el('button', { className: 'browse' }, icon('search'), 'Browse all', icon('down'))
    this.rail.append(
      el('div', { className: 'rail-head' }, el('h2', { textContent: 'Popular Islands' }), browse),
      this.popular,
    )
    this.popular.onkeydown = e => {
      const b = e.target
      if (!(b instanceof HTMLButtonElement)) return
      if (!e.key.startsWith('Arrow')) return
      const columns = getComputedStyle(this.popular).gridTemplateColumns.split(' ').length
      const move: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1, ArrowUp: -columns, ArrowDown: columns }
      const next = this.popular.children[[...this.popular.children].indexOf(b) + move[e.key]]
      if (next instanceof HTMLButtonElement) {
        e.preventDefault()
        next.focus()
        next.click()
      }
    }
    const back = el('button', { className: 'back-top' }, icon('up'), 'Back to top')
    this.catalog.append(
      el(
        'header',
        { className: 'catalog-top' },
        el('h2', { textContent: 'All islands' }),
        el('div', { className: 'island-search' }, icon('search'), this.query, this.reset),
        back,
      ),
      this.filters,
      this.found,
      this.groups,
      el('p', {
        className: 'activity-note',
        textContent: 'Player counts include full public games. Private games stay private.',
      }),
    )
    browse.onclick = () => {
      this.sheet.scrollTo({ top: this.catalog.offsetTop, behavior: motion() })
      if (!device.touch) this.query.focus({ preventScroll: true })
    }
    back.onclick = () => this.top()
    this.reset.onclick = () => {
      this.query.value = ''
      this.filter()
      this.query.focus({ preventScroll: true })
    }
    this.query.oninput = () => this.filter()
    this.query.onkeydown = e => {
      // Moving focus to Start must not also press it with this same Enter.
      if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault()
        if (!e.repeat) this.groups.querySelector<HTMLButtonElement>('.result')?.click()
      }
      if (e.key === 'Escape' && !this.query.value) this.top()
    }
    for (const label of ['', ...KINDS.filter(k => ISLANDS.some(k.of)).map(k => k.name)]) {
      const b = el('button', { textContent: label || 'All' })
      b.dataset.kind = label
      b.onclick = () => {
        this.kind = label
        this.filter()
      }
      this.filters.append(b)
    }
    this.rank()
    this.filter()
  }
  private top() {
    this.sheet.scrollTo({ top: 0, behavior: motion() })
    this.start.focus({ preventScroll: true })
  }
  /** Keep focus and the scrolled position when the players change, including while someone is choosing. */
  activity(counts: Map<string, number> | null) {
    this.counts = counts
    if (!this.popular.contains(document.activeElement) && !this.popular.matches(':hover')) this.rank()
    for (const root of [this.rail, this.groups])
      for (const tag of root.querySelectorAll<HTMLElement>('[data-players]')) this.count(tag)
  }
  private rank() {
    const n = (w: Island) => this.counts?.get(w.id) ?? 0
    const first = ISLANDS.slice()
        .sort((a, b) => n(b) - n(a))
        .slice(0, 6),
      signature = first.map(w => w.id).join()
    if (signature === this.ranked) return
    this.ranked = signature
    this.popular.replaceChildren(...first.map(w => this.button(w, true)))
  }
  private count(tag: HTMLElement) {
    const n = this.counts?.get(tag.dataset.players!) ?? 0
    tag.hidden = !n
    tag.textContent = n ? number.format(n) + (n === 1 ? ' player' : ' players') : ''
  }
  private button(w: Island, strip: boolean) {
    const photo = el('img', { src: picture(w, 'thumb'), draggable: false, alt: '', loading: strip ? 'eager' : 'lazy' })
    photo.onerror = () => (photo.hidden = true)
    const players = el('span', { className: 'player-count', title: 'Players in public games' })
    players.dataset.players = w.id
    this.count(players)
    const b = el('button', { className: strip ? 'place' : 'result' }, photo)
    b.dataset.island = w.id
    b.setAttribute('aria-pressed', String(w === this.current))
    if (strip)
      b.append(
        el('span', { className: 'island-name', textContent: w.name }),
        players,
        el('span', { className: 'island-mark' }, icon('check')),
      )
    else
      b.append(
        el(
          'span',
          {},
          el('strong', { textContent: w.name }),
          el('span', { className: 'desc', textContent: blurb(w) }),
          players,
        ),
        icon('right'),
      )
    b.onclick = () => {
      this.select(w)
      if (!strip) this.top()
      else if (this.sheet.scrollTop > 0) this.sheet.scrollTo({ top: 0, behavior: motion() })
    }
    return b
  }
  select(w: Island) {
    this.current = w
    for (const b of this.sheet.querySelectorAll<HTMLElement>('[data-island]'))
      b.setAttribute('aria-pressed', String(b.dataset.island === w.id))
    this.pick(w)
  }
  private filter() {
    const tokens = this.query.value.toLowerCase().trim().split(/\s+/)
    const matches = ISLANDS.filter(w => {
      const kind = kindOf(w),
        phrase = [w.name, w.about, kind, w.search, w.id].join(' ').toLowerCase()
      return (!this.kind || this.kind === kind) && tokens.every(t => phrase.includes(t))
    })
    this.reset.hidden = !this.query.value
    for (const b of this.filters.querySelectorAll('button'))
      b.setAttribute('aria-pressed', String(this.kind === b.dataset.kind))
    this.found.textContent = matches.length + (matches.length === 1 ? ' island' : ' islands')
    this.groups.replaceChildren()
    const groups = KINDS.map(k => ({ title: k.name, row: matches.filter(k.of) })).filter(g => g.row.length)
    for (const { title, row } of groups.sort((a, b) => b.row.length - a.row.length)) {
      const wide = row.length > 2 || this.kind || groups.length === 1
      this.groups.append(
        el(
          'section',
          { className: wide ? 'group wide-group' : 'group' },
          el('h3', { textContent: title }),
          ...row.map(w => this.button(w, false)),
        ),
      )
    }
    if (!matches.length) {
      const clear = el('button', { textContent: 'Show all islands', className: 'clear-all' })
      clear.onclick = () => {
        this.kind = ''
        this.reset.click()
      }
      this.groups.append(
        el(
          'div',
          { className: 'no-results' },
          el('h3', { textContent: 'No islands found' }),
          el('p', { textContent: 'Try a different name or activity.' }),
          clear,
        ),
      )
    }
  }
}
