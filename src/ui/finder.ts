import { CATEGORIES, COLORS, def, type Category, type PartDef } from '../core/catalog.ts'
import type { Kit } from '../core/kit.ts'
import { isBrickwork } from '../core/price.ts'
import { named, search } from '../core/search.ts'
import { Ask } from './ask.ts'
import { kitFacts, type SaveWindow } from './builds.ts'
import { device, words } from './device.ts'
import { composing, copy, el, svg, wandering } from './dom.ts'
import { facts, many } from './facts.ts'
import { icon } from './icons.ts'
import type { UiEvents } from './ui.ts'

/** Gives pictures of pieces, once the models are there to photograph. */
export type Thumb = () => ((d: PartDef | Kit, color: number) => HTMLCanvasElement) | null
/** Draws a piece at an angle. */
export type Spin = (d: PartDef | Kit, color: number, angle: number, into: HTMLCanvasElement) => void

/** The shelf of saved builds, right under All. */
const MINE = 'My builds',
  SHELVES = [null, MINE, ...CATEGORIES] as const
const picture: Record<Category | typeof MINE | 'All', Parameters<typeof icon>[0]> = {
  All: 'all',
  [MINE]: 'builds',
  Bricks: 'brick',
  Plates: 'plate',
  Tiles: 'tile',
  Slopes: 'slope',
  Stairs: 'stairs',
  Round: 'round',
  Special: 'special',
  Panels: 'panels',
  Wheels: 'wheel',
  Racing: 'car',
  Flying: 'plane',
  Boats: 'boat',
  Machines: 'machine',
}

/** The window for finding a piece or a saved build: search, shelves, colors, and the chosen one turning on its stage. */
export class Finder {
  readonly panel = el('div', { className: 'panel pieces', role: 'dialog', ariaLabel: 'Pieces', hidden: true })
  private readonly input = el('input', {
    type: 'text',
    ariaLabel: 'Search pieces',
    enterKeyHint: 'search',
    spellcheck: false,
    autocomplete: 'off',
  })
  private readonly garage = el(
    'button',
    { className: 'open-garage', hidden: true, title: 'Open the 3D garage', ariaLabel: '3D garage' },
    icon('builds'),
    el('span', {}, '3D garage'),
  )
  private readonly tabs = el('div', { className: 'tabs', role: 'group', ariaLabel: 'Categories' })
  private readonly paint = el('div', { className: 'paint', role: 'group', ariaLabel: 'Piece color' })
  private readonly grid = el('div', { className: 'parts' })
  private readonly count = el('span', { className: 'count', role: 'status' })
  private readonly face = el('canvas', { className: 'face', width: 384, height: 384 })
  private readonly name = el('strong')
  private readonly facts = el('div', { className: 'facts' })
  private readonly hue = el('div', { className: 'hue' })
  private readonly take = el(
    'button',
    { className: 'take', tabIndex: -1 },
    'Take it',
    el('kbd', { textContent: 'Enter' }),
  )
  private readonly ask: Ask
  private readonly events: UiEvents
  private readonly thumb: Thumb
  private readonly spin: Spin
  private category: Category | null | typeof MINE = null
  /** Builds the player has saved, newest first. */
  kits: Kit[] = []
  /** What pieces cost, where they cost anything. */
  price: ((d: PartDef) => number) | null = null
  private color = 0
  private results: (PartDef | Kit)[] = []
  private at = 0
  private buttons: HTMLElement[] = []
  private queue: number[] = []
  private drawn = new Uint8Array(0)
  private marked?: HTMLElement
  private recent: string[] = []
  private shown: PartDef | Kit | null = null
  /** While the mouse looks at other pieces: the one that was chosen, which is chosen again when the mouse goes to the colors. */
  private chosen: number | null = null
  private angle = 0.65
  private readonly still = matchMedia('(prefers-reduced-motion: reduce)').matches
  constructor(events: UiEvents, thumb: Thumb, spin: Spin) {
    this.events = events
    this.thumb = thumb
    this.spin = spin
    this.ask = new Ask(
      this.panel,
      events,
      kit => {
        this.chosen = null
        this.at = this.results.indexOf(kit)
        this.mark()
      },
      () => {
        if (this.finding) this.type()
      },
      () => this.shelve(),
    )
    const close = el(
      'button',
      { className: 'close', title: 'Back to building (Tab)', ariaLabel: 'Close' },
      icon('close'),
    )
    const clear = el(
      'button',
      { className: 'clear-search', ariaLabel: 'Clear search', title: 'Clear search' },
      icon('close'),
    )
    clear.onclick = () => {
      this.input.value = ''
      this.refresh()
      this.type()
    }
    close.onclick = () => this.events.closePanel()
    for (const c of SHELVES) {
      const name = c ?? 'All',
        b = el('button', {}, icon(picture[name]), name)
      b.onclick = () => {
        // A name is looked for among all the pieces, so a shelf of pieces can only be shown without one.
        if (c && c !== MINE && search(this.input.value).asked) this.input.value = ''
        this.category = c
        this.refresh()
        this.type()
      }
      this.tabs.append(b)
    }
    COLORS.forEach((c, i) => {
      const b = el('button', { title: c.name, ariaLabel: c.name, className: c.clear ? 'clear' : '' })
      b.style.setProperty('--c', `#${c.hex.toString(16).padStart(6, '0')}`)
      b.onclick = () => {
        // A swatch takes precedence over a color you typed. Keep the rest of the search.
        const typed = this.input.value ? search(this.input.value) : null
        if (typed?.said && typed.color !== i) {
          const match = new RegExp(`(^|\\s)${typed.said}(?=\\s|$)`, 'i')
          this.input.value = this.input.value.replace(match, `$1${c.name.toLowerCase()}`)
        }
        this.events.color(i)
        this.type()
      }
      this.paint.append(b)
    })
    // One row of colors where there is room, and two where there is not: the style sheets take both numbers from here.
    this.panel.style.setProperty('--colors', String(COLORS.length))
    this.panel.style.setProperty('--colors-half', String(Math.ceil(COLORS.length / 2)))
    this.take.onclick = () => this.pickCurrent(false)
    this.garage.onclick = events.showroom
    this.panel.append(
      el(
        'div',
        { className: 'top' },
        el('h2', { textContent: 'Pieces' }),
        this.garage,
        el('div', { className: 'find' }, icon('search'), this.input, clear, this.count),
        close,
      ),
      this.paint,
      el('div', { className: 'shelves' }, this.tabs, this.grid),
      el(
        'div',
        { className: 'chosen' },
        this.face,
        el('div', { className: 'about' }, this.name, this.facts, this.hue),
        this.take,
        this.ask.root,
      ),
    )
    this.input.oninput = () => this.refresh()
    this.grid.onscroll = () => this.enqueueVisible()
    // On its way to a color the mouse crosses pieces that nobody meant: the color is for the one that was chosen.
    this.paint.onmouseenter = () => {
      const back = this.chosen
      this.chosen = null
      if (back === null || back >= this.results.length || this.ask.asking) return
      this.at = back
      this.mark(false)
    }
    // A click on an empty part gives the panel the keyboard, so that its keys go on working.
    this.panel.tabIndex = -1
    this.panel.onkeydown = e => this.key(e)
    new ResizeObserver(() => this.enqueueVisible()).observe(this.grid)
  }
  private key(e: KeyboardEvent) {
    e.stopPropagation()
    if (this.ask.asking) {
      this.ask.key(e)
      return
    }
    if (e.target !== this.input) {
      if (!wandering(e)) return
      this.input.focus()
    }
    if (composing(e)) return
    const wide = Math.max(1, getComputedStyle(this.grid).gridTemplateColumns.split(' ').length),
      n = this.results.length
    // Left and right go through the pieces with a name typed too, so the caret stays at its end.
    const move = { ArrowDown: wide, ArrowUp: -wide, ArrowRight: 1, ArrowLeft: -1 }[e.key]
    if (move !== undefined) {
      e.preventDefault()
      if (n) {
        this.chosen = null
        this.at = Math.min(n - 1, Math.max(0, this.at + move))
        this.mark()
      }
    } else if (e.key === 'Enter') this.pickCurrent(e.shiftKey)
    else if (e.key === 'Escape' || e.key === 'Tab') {
      e.preventDefault()
      this.events.closePanel()
    }
  }
  /** What it costs, to go on its tile. */
  tag(d: PartDef | Kit) {
    return this.price && !('edges' in d) && this.price(d)
      ? [el('em', { className: 'price', textContent: String(this.price(d)) })]
      : []
  }
  /** Redraws the pieces after the saved builds have changed. */
  shelve() {
    this.buttons = []
    const at = this.at,
      top = this.grid.scrollTop
    this.refresh(false)
    this.at = Math.max(0, Math.min(at, this.results.length - 1))
    this.mark(false)
    this.grid.scrollTop = top
  }
  /** The color something is shown in: the one it would come in. */
  private dye(d: PartDef | Kit) {
    return 'edges' in d ? this.color : this.events.comes(d, this.color)
  }
  private pickCurrent(stay: boolean) {
    const d = this.results[this.at]
    if (d) this.events.pick(d, this.color, stay)
  }
  /** Ready to type, but without bringing up a phone's keyboard over the pieces. */
  private type() {
    if (!device.touch) this.input.focus()
  }
  heartTool(button: HTMLButtonElement) {
    this.garage.before(button)
  }
  get finding() {
    return !this.panel.hidden
  }
  /**
   * What is in hand is the one that is chosen, and the piece that was used last: a color goes to the piece in hand, so that
   * is the piece Enter must give. A shelf that does not have it gives way to all of them.
   */
  open(saved = false, held?: PartDef | Kit | null) {
    this.panel.hidden = false
    if (saved) this.category = MINE
    document.body.classList.add('finding')
    this.input.value = ''
    if (held && !('edges' in held)) this.used(held.id)
    this.refresh()
    if (held && !saved && !('edges' in held) && this.category && !this.results.includes(held)) {
      this.category = null
      this.refresh()
    }
    const at = held ? this.results.indexOf(held) : -1
    if (at > 0) {
      this.at = at
      this.mark()
    }
    this.tabs.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    this.type()
  }
  close() {
    this.ask.answer()
    this.panel.hidden = true
    document.body.classList.remove('finding', 'saving')
    this.input.blur()
    this.queue = []
  }
  setColor(i: number) {
    this.color = i
    ;[...this.paint.children].forEach((b, k) => b.setAttribute('aria-pressed', String(k === i)))
    if (this.finding) this.refresh(false)
  }
  used(id: string) {
    this.recent = [id, ...this.recent.filter(r => r !== id)].slice(0, 8)
  }

  private sold(q: ReturnType<typeof search>) {
    return this.price ? { ...q, parts: q.parts.filter(isBrickwork) } : q
  }
  private refresh(fresh = true) {
    this.ask.answer()
    this.chosen = null
    const mine = this.category === MINE,
      everywhere = search(this.input.value, null, this.recent),
      // A name is looked for among all the pieces, whichever shelf is open, and the shelf is back when the name is gone.
      // A color alone asks nothing of the pieces, and saved builds have a search of their own.
      shelf = mine || !everywhere.asked ? this.category : null,
      found = this.sold(shelf && !mine ? search(this.input.value, shelf as Category) : everywhere),
      kits = this.price ? [] : named(this.input.value, this.kits)
    this.garage.hidden = !mine
    this.paint.hidden = mine
    this.input.placeholder = mine ? 'Search my builds' : 'Try red 2x4 or wheel'
    ;[...this.tabs.children].forEach((b, i) => {
      b.setAttribute('aria-pressed', String(SHELVES[i] === shelf))
      ;(b as HTMLElement).hidden =
        !!this.price && ['My builds', 'Wheels', 'Racing', 'Flying', 'Boats', 'Machines'].includes(SHELVES[i] ?? '')
    })
    if (!mine && found.color !== null && found.color !== this.color) {
      this.events.color(found.color)
      if (!fresh) return
    }
    const last = this.results,
      was = last[this.at]
    // Typing finds your own builds from any shelf.
    this.results = mine ? kits : this.input.value.trim() ? [...kits, ...found.parts] : found.parts
    if (!this.input.value && !this.category) {
      const r = this.recent.map(def).filter(p => !p.game)
      this.results = [...r, ...found.parts.filter(p => !r.includes(p))]
    }
    // The one that is chosen stays chosen where the pieces have changed places: the one just taken is now the first of them.
    if (fresh) this.at = 0
    else if (this.results.includes(was)) this.at = this.results.indexOf(was)
    this.at = Math.max(0, Math.min(this.at, this.results.length - 1))
    this.queue = []
    // A new color repaints the pieces where they are, so the tray never blinks.
    const same =
      this.buttons.length > 0 && last.length === this.results.length && last.every((d, i) => d === this.results[i])
    if (!same) {
      this.buttons = this.results.map((d, i) => {
        const kit = 'edges' in d ? d : null,
          b = el(
            kit ? 'div' : 'button',
            { className: kit ? 'part mine' : 'part', tabIndex: -1 },
            el('i'),
            el('span', { textContent: d.name }),
            ...this.tag(d),
          )
        if (kit)
          for (const [name, icon, does] of [
            ['Rename', '<path d="m4 20 1-4.500L16.500 4 20 7.500 8.500 19z"/>', () => this.ask.name(kit)],
            ['Delete', '<path d="M4 7h16M9 7V4h6v3M6.500 7l1 13h9l1-13"/>', () => this.ask.gone(kit)],
          ] as const) {
            const t = el('button', { className: 'tool', title: name, ariaLabel: `${name} ${kit.name}` })
            t.replaceChildren(svg(icon, 16))
            t.onclick = e => {
              e.stopPropagation()
              does()
            }
            b.append(t)
          }
        b.onclick = e => {
          this.chosen = null
          this.events.pick(d, this.color, e.shiftKey)
        }
        b.onmousemove = () => {
          if (this.at !== i && !this.ask.asking) {
            this.chosen ??= this.at
            this.at = i
            this.mark(false)
          }
        }
        return b
      })
      this.grid.replaceChildren(...this.buttons)
      if (!this.results.length && mine && !this.kits.length)
        this.grid.append(
          el(
            'div',
            { className: 'none' },
            el('strong', { textContent: 'No saved builds yet' }),
            words(
              'Put something on a jack, point at it and press P. It will wait here, ready to put down whole.',
              'Put something on a jack, tap it and choose Save this build. It will wait here, ready to put down whole.',
            ),
          ),
        )
      else if (!this.results.length)
        this.grid.append(
          el(
            'div',
            { className: 'none' },
            el('strong', { textContent: mine ? 'No saved build has that name' : 'No piece matches that' }),
            mine ? 'Clear the search to see them all.' : 'Try a size like 2x4, or a word like wheel, slope or glass.',
          ),
        )
    }
    this.drawn = new Uint8Array(this.results.length)
    this.count.textContent = many(this.results.length, mine ? 'build' : 'piece')
    if (fresh) this.grid.scrollTop = 0
    this.mark(fresh)
    this.enqueueVisible()
    this.work(performance.now() + 14)
  }
  private enqueueVisible() {
    if (!this.finding || !this.buttons.length) return
    // A flick or a rotation can make the whole waiting list stale. Draw the new view before its neighbors.
    const top = this.grid.scrollTop,
      bottom = top + this.grid.clientHeight,
      visible: number[] = [],
      nearby: number[] = []
    for (let i = 0; i < this.buttons.length; i++) {
      if (this.drawn[i]) continue
      const b = this.buttons[i],
        y = b.offsetTop,
        end = y + b.offsetHeight
      if (y > bottom + 240) break
      if (end > top && y < bottom) visible.push(i)
      else if (end >= top - 160) nearby.push(i)
    }
    this.queue = visible.concat(nearby)
  }
  /** Keeps the chosen piece turning on its stage. */
  turn(dt: number, saver: SaveWindow) {
    if (!this.still) this.angle += dt * 0.7
    if (saver.isOpen) {
      saver.turn((k, into) => this.spin(k, 0, this.angle, into))
      return
    }
    const d = this.results[this.at]
    if (!d) return
    this.spin(d, this.dye(d), this.angle, this.face)
  }
  /** Draws waiting visible thumbnails until the given time. */
  work(until: number) {
    while (this.queue.length && performance.now() < until) {
      const i = this.queue[0],
        c = this.thumb()?.(this.results[i], this.dye(this.results[i]))
      if (!c) break
      this.queue.shift()
      this.buttons[i].firstElementChild!.replaceWith(copy(c))
      this.drawn[i] = 1
    }
  }
  private mark(scroll = true) {
    this.marked?.classList.remove('on')
    this.marked?.removeAttribute('aria-current')
    this.marked = this.buttons[this.at]
    this.marked?.classList.add('on')
    this.marked?.setAttribute('aria-current', 'true')
    if (scroll) this.marked?.scrollIntoView({ block: 'nearest' })
    const d = this.results[this.at]
    this.panel.classList.toggle('empty', !d)
    if (!d) return
    const color = COLORS[this.dye(d)]
    if (d !== this.shown) {
      this.shown = d
      this.angle = 0.65
      this.face.getAnimations().forEach(a => a.cancel())
      if (!this.still)
        this.face.animate([{ transform: 'translateY(-26px)' }, { transform: 'translateY(0)' }], {
          duration: 230,
          easing: 'cubic-bezier(.4, 1.9, .6, 1)',
        })
    }
    // Give dark or blue plastic a brighter backdrop.
    const kit = 'edges' in d ? d : null
    this.hue.hidden = !!kit
    this.panel.dataset.stage =
      !kit &&
      (color.clear || ['Sky', 'Blue', 'Navy', 'Teal', 'Purple', 'Brown', 'Black', 'Dark Gray'].includes(color.name))
        ? 'bright'
        : 'normal'
    this.name.textContent = d.name
    this.facts.replaceChildren(...(kit ? kitFacts(kit) : facts(d as PartDef)).map(f => el('span', { textContent: f })))
    this.hue.textContent = color.name
    this.hue.style.setProperty('--c', `#${color.hex.toString(16).padStart(6, '0')}`)
  }
}
