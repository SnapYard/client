import { ISLANDS } from '../core/island.ts'
import { isFull } from '../net/full.ts'
import { MOST } from '../net/messages.ts'
import { device } from './device.ts'
import { el } from './dom.ts'
import { icon } from './icons.ts'
import { picture } from './islands.ts'
import { KINDS, kindOf } from './kinds.ts'

/** A world on the list. Its words have been checked, but a stranger chose them. */
export interface OpenWorld {
  code: string
  /** Its island, if it is one we know. */
  id: string | null
  island: string
  host: string
  state: string
  /** Nothing has begun yet, so you would miss nothing. */
  waiting: boolean
  free: number
  /** Whether the account of a friend says they are the host. */
  friend: boolean
}
export interface GamesEvents {
  /** Looks for worlds that anyone may join. */
  look(): Promise<{ rooms: OpenWorld[]; counts: Map<string, number> }>
  join(code: string): void
  /** Opens a game of our own on an island, for everyone. */
  host(island: string): void
}
/** Seconds between looks at the list while it can be seen. */
const AGAIN = 30
const ORDERS: [string, (w: OpenWorld) => number][] = [
  ['Starting soon', w => (w.waiting ? 0 : 10) + w.free],
  ['Most players', w => w.free],
  ['Most room', w => -w.free],
]
const places = (n: number) => `${n} ${n === 1 ? 'place' : 'places'} left`

/** The games anyone may join: a button on the menu that says how many, and a window to choose one or host another. */
export class OpenGames {
  /** The number here is games with a free seat. Island cards count everyone in public games. */
  readonly strip = el('button', { className: 'opens nav-button' })
  activity: (counts: Map<string, number> | null) => void = () => {}
  readonly window = el('dialog', { className: 'games', ariaLabel: 'Open games' })
  private readonly events: GamesEvents
  private readonly count = el('b', { textContent: '…' })
  private readonly kinds = el('div', { className: 'kinds', role: 'group', ariaLabel: 'Type of game' })
  private readonly orders = el('div', { className: 'choice', role: 'group', ariaLabel: 'Order' })
  private readonly list = el('div', { className: 'worlds' })
  private readonly hosting = el('h2', { textContent: 'Host a public game' })
  private readonly own = el('div', { className: 'hosts' })
  /** Null until the first answer. */
  private all: OpenWorld[] | null = null
  /** Why there is no list, in words for the player, or an empty text. */
  private failed = ''
  private kind = ''
  private order = 0
  private looked = -1e9
  private shown = ''

  constructor(events: GamesEvents, visiting: boolean) {
    this.events = events
    this.strip.hidden = visiting
    this.strip.append(icon('globe'), 'Open games', this.count)
    this.strip.onclick = () => this.open()
    const shut = el('button', { className: 'shut', title: 'Close (Esc)', ariaLabel: 'Close' }, icon('close'))
    shut.onclick = () => this.window.close()
    this.window.append(
      el('header', {}, el('h1', { textContent: 'Open games' }), this.orders, shut),
      this.kinds,
      this.list,
      this.hosting,
      this.own,
    )
    // The keys of the game and of the page stay out of it.
    this.window.onkeydown = e => e.stopPropagation()
    this.window.onclick = e => {
      if (e.target !== this.window) return
      const r = this.window.getBoundingClientRect()
      if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) this.window.close()
    }
    this.show()
    if (!visiting) {
      requestAnimationFrame(() => void this.look())
      setInterval(() => void this.look(), 1000)
    }
  }
  open() {
    this.kind = ''
    this.show()
    this.window.showModal()
    void this.look(4)
  }
  /** While friends are visiting our own island, there is nowhere to go. */
  busy(on: boolean) {
    this.strip.hidden = on
    if (on) this.window.close()
  }
  private async look(after = AGAIN) {
    if (document.hidden || !(this.window.open || this.strip.parentElement?.offsetParent)) return
    if (performance.now() - this.looked < after * 1000) return
    this.looked = performance.now()
    try {
      const { rooms, counts } = await this.events.look()
      this.all = rooms
      this.failed = ''
      this.activity(counts)
    } catch (e) {
      this.all = []
      this.failed =
        e instanceof Error && isFull(e.message)
          ? e.message
          : 'The list can’t be reached right now. Trying again in a moment.'
      this.activity(null)
    }
    this.show()
  }
  private kindOf(w: OpenWorld) {
    const known = ISLANDS.find(x => x.id === w.id)
    return known ? kindOf(known) : ''
  }
  private show() {
    // A phone stops as soon as its screen locks, and the game of everybody who joined it with it.
    const may = !device.touch,
      sign = JSON.stringify([this.all, this.failed, this.kind, this.order, may])
    if (sign === this.shown) return
    this.shown = sign
    const all = [...(this.all ?? [])].sort(
        (a, b) => Number(b.friend) - Number(a.friend) || ORDERS[this.order][1](a) - ORDERS[this.order][1](b),
      ),
      n = all.length
    this.strip.classList.toggle('some', n > 0)
    this.count.textContent = this.failed ? '–' : this.all ? String(n) : '…'
    this.strip.title = this.failed
      ? isFull(this.failed)
        ? this.failed
        : 'Open games can’t be reached'
      : !this.all
        ? 'Looking for open games'
        : n
          ? `${n} open ${n === 1 ? 'game' : 'games'}`
          : 'No open games right now'
    this.hosting.hidden = this.own.hidden = !may
    // A redraw must not take the keyboard away from whoever is choosing with it.
    const held = (document.activeElement as HTMLElement | null)?.dataset.key
    this.filters(all)
    const some = all.filter(w => !this.kind || this.kindOf(w) === this.kind)
    this.list.replaceChildren(...(some.length ? some.map(w => this.row(w)) : [this.none(may)]))
    this.own.replaceChildren(
      ...ISLANDS.filter(w => !this.kind || kindOf(w) === this.kind).map(w => {
        const b = el(
          'button',
          { title: `Host a public game on ${w.name}` },
          el('img', { src: picture(w, 'thumb'), alt: '', width: 112, height: 63, draggable: false }),
          el('strong', { textContent: w.name }),
        )
        b.dataset.key = `host ${w.id}`
        b.onclick = () => {
          this.window.close()
          this.events.host(w.id)
        }
        return b
      }),
    )
    if (held) [...this.window.querySelectorAll<HTMLElement>('[data-key]')].find(b => b.dataset.key === held)?.focus()
  }
  private filters(all: OpenWorld[]) {
    const choose = (key: string, on: boolean, act: () => void, ...inside: (Node | string)[]) => {
      const b = el('button', {}, ...inside)
      b.dataset.key = key
      b.setAttribute('aria-pressed', String(on))
      b.onclick = () => {
        act()
        this.show()
      }
      return b
    }
    this.kinds.replaceChildren(
      ...['', ...KINDS.map(k => k.name)].map(k => {
        const n = k ? all.filter(w => this.kindOf(w) === k).length : all.length
        return choose(
          `kind ${k}`,
          this.kind === k,
          () => (this.kind = k),
          k || 'All',
          el('b', { textContent: String(n), className: n ? 'some' : '' }),
        )
      }),
    )
    this.orders.replaceChildren(
      ...ORDERS.map(([name], i) => choose(`order ${i}`, this.order === i, () => (this.order = i), name)),
    )
  }
  private none(may: boolean) {
    if (!this.all) return el('p', { className: 'none', textContent: 'Looking for open games…' })
    if (this.failed) return el('p', { className: 'none', textContent: this.failed })
    const filtered = !!this.kind && this.all.length > 0
    return el(
      'div',
      { className: 'none invite-to-play' },
      el('h2', { textContent: filtered ? 'No games of this type' : 'No open games yet' }),
      el('p', {
        textContent: filtered
          ? may
            ? 'Try another type, or host a game below.'
            : 'Try another type of game.'
          : may
            ? 'Choose an island below to host a public game. Anyone can join.'
            : 'Games appear here as soon as someone opens one.',
      }),
    )
  }
  private row(w: OpenWorld) {
    const known = ISLANDS.find(x => x.id === w.id),
      taken = Math.max(1, MOST - w.free),
      b = el(
        'button',
        { className: 'world' },
        known
          ? el('img', { src: picture(known, 'thumb'), alt: '', width: 112, height: 63, draggable: false })
          : el('i'),
        el(
          'span',
          {},
          el('strong', { textContent: w.island }),
          el('span', { textContent: [w.host && `With ${w.host}`, this.kindOf(w)].filter(Boolean).join(', ') }),
        ),
        ...(w.friend ? [el('u', { className: 'friend', textContent: 'Friend' })] : []),
        el('u', { className: w.waiting ? 'soon' : '', textContent: w.state }),
        el(
          'small',
          {},
          el('span', {}, ...Array.from({ length: MOST }, (_, i) => el('i', { className: i < taken ? 'in' : '' }))),
          places(w.free),
        ),
        el('em', { textContent: 'Join' }),
      )
    b.dataset.key = w.code
    b.onclick = () => this.events.join(w.code)
    return b
  }
}
