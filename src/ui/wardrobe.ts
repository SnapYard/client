import {
  DESERT_OUTFITS,
  fresh,
  OUTFITS,
  paletteOf,
  sameLook,
  shuffle,
  SLOTS,
  slotOf,
  TABS,
  type Choice,
  type Look,
  type SlotId,
  type Tab,
} from '../core/look.ts'
import { worn, type Prize } from '../core/prizes.ts'
import { copy, el, svg } from './dom.ts'
import { icon } from './icons.ts'

export interface WardrobeEvents {
  /** Puts a look on the figure. */
  wear(l: Look): void
  close(): void
  /** Which part to look at. */
  show(tab: Tab): void
  rotate(quarter: number): void
  tick(): void
  outfits(list: Look[]): void
}
export interface Photos {
  item(l: Look, slot: SlotId, c: Choice): HTMLCanvasElement
  outfit(l: Look): HTMLCanvasElement
}
const MOST = 12
const SYMBOLS = {
  Outfits: 'outfit',
  Head: 'head',
  Hair: 'hair',
  Face: 'face',
  Clothes: 'shirt',
  Armor: 'armor',
  Back: 'pack',
  Glider: 'wings',
  Hands: 'hand',
} as const

/** The window for choosing what the figure looks like. The figure itself stands beside it. */
export class Wardrobe {
  readonly root = el('div', { className: 'panel wardrobe', hidden: true, role: 'dialog', ariaLabel: 'Wardrobe' })
  private readonly section = el('span', { className: 'current-tab' })
  private readonly tabs = el('div', { className: 'tabs', role: 'group', ariaLabel: 'Choose what to wear' })
  private readonly shelf = el('div', { className: 'racks' })
  private readonly dyes = el('div', { className: 'dyes' })
  private readonly back = el('button', { className: 'quiet', ariaLabel: 'Undo', title: 'Undo' }, icon('undo'), 'Undo')
  private readonly events: WardrobeEvents
  private readonly photos: () => Photos | null
  private tab: Tab = 'Outfits'
  private slot: SlotId | null = null
  private second = false
  private past: Look[] = []
  /** Colors you chose for an item come back with it. */
  private readonly kept = new Map<string, Choice>()
  private queue: { into: HTMLElement; draw: () => HTMLCanvasElement }[] = []
  look: Look
  saved: Look[]
  /** Shows the desert suits first. */
  desert = false
  /** Outfits earned out at sea. */
  earned: Prize[] = []

  constructor(look: Look, saved: Look[], events: WardrobeEvents, photos: () => Photos | null) {
    this.look = look
    this.saved = saved
    this.events = events
    this.photos = photos
    const close = el('button', { className: 'close', title: 'Done (O)', ariaLabel: 'Close' }, icon('close'))
    close.onclick = () => events.close()
    const dice = el(
      'button',
      { className: 'quiet shuffle', title: 'Surprise me', ariaLabel: 'Surprise me' },
      icon('dice'),
      'Surprise me',
    )
    dice.onclick = () => this.change(shuffle(), true)
    this.back.onclick = () => {
      const l = this.past.pop()
      if (l) {
        this.look = l
        events.wear(l)
        events.tick()
        this.render()
      }
    }
    for (const t of TABS) {
      const b = el('button', { title: t }, icon(SYMBOLS[t]), t)
      b.onclick = () => this.turn(t)
      this.tabs.append(b)
    }
    const spin = (side: 'left' | 'right') => {
      const label = 'Turn figure ' + side
      const button = el('button', { title: label, ariaLabel: label }, icon(side))
      button.onclick = () => events.rotate(side === 'left' ? 1 : -1)
      return button
    }
    this.root.append(
      el(
        'div',
        { className: 'top' },
        el('h2', {}, el('span', { textContent: 'Wardrobe' }), this.section),
        dice,
        this.back,
        close,
      ),
      el('div', { className: 'shelves' }, this.tabs, this.shelf),
      this.dyes,
      el('div', { className: 'turn-figure', role: 'group', ariaLabel: 'Rotate preview' }, spin('left'), spin('right')),
    )
    new ResizeObserver(() => {
      if (!this.isOpen) return
      this.near()
      this.keepTab()
    }).observe(this.shelf)
    this.shelf.onscroll = () => this.near()
    addEventListener(
      'keydown',
      e => {
        if (this.root.hidden) return
        if (e.code === 'Escape' || e.code === 'KeyO') {
          e.preventDefault()
          e.stopImmediatePropagation()
          events.close()
        }
      },
      true,
    )
  }
  showOutfits() {
    this.tab = 'Outfits'
  }
  get isOpen() {
    return !this.root.hidden
  }
  open() {
    this.root.hidden = false
    document.body.classList.add('finding', 'dressing')
    this.past = []
    this.turn(this.tab, false)
    ;(this.tabs.children[TABS.indexOf(this.tab)] as HTMLElement).focus()
  }
  close() {
    this.root.hidden = true
    document.body.classList.remove('finding', 'dressing')
    this.queue = []
  }
  private turn(t: Tab, tick = true) {
    this.tab = t
    this.root.dataset.tab = t
    this.section.textContent = t
    this.slot = SLOTS.find(s => s.tab === t && s.items.length > 1)?.id ?? null
    this.second = false
    if (tick) this.events.tick()
    this.events.show(t)
    this.render(true)
    this.keepTab()
  }
  private keepTab() {
    this.tabs.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }

  private change(l: Look, redraw = false) {
    if (sameLook(l, this.look)) return
    this.past.push(this.look)
    if (this.past.length > 60) this.past.shift()
    this.look = l
    this.events.wear(l)
    this.events.tick()
    if (redraw) this.render()
    else this.refresh()
  }
  private put(slot: SlotId, c: Choice) {
    this.kept.set(`${slot}|${c[0]}`, c)
    this.change({ ...this.look, [slot]: c })
  }
  /** The item in the colors it would be put on with. */
  private offered(slot: SlotId, id: string): Choice {
    const now = this.look[slot]
    if (now[0] === id) return now
    const c = this.kept.get(`${slot}|${id}`)
    if (c) return c
    // Hair, brows and beards keep to the color you already have.
    if (slotOf.get(slot)!.palette === 'hair') {
      const own = (['hair', 'beard', 'brows'] as const).map(s => this.look[s]).find(h => h[0] !== 'none')
      return [id, now[0] !== 'none' ? now[1] : (own?.[1] ?? now[1]), fresh(slot, id)[2]]
    }
    return fresh(slot, id)
  }

  private tiles: {
    b: HTMLElement
    on: () => boolean
    key: () => string
    draw: () => HTMLCanvasElement
    was: string
  }[] = []
  private render(top = false) {
    const at = top ? 0 : this.shelf.scrollTop
    ;[...this.tabs.children].forEach((b, i) => b.setAttribute('aria-pressed', String(TABS[i] === this.tab)))
    this.tiles = []
    this.queue = []
    const rows: HTMLElement[] = []
    if (this.tab === 'Outfits') {
      const save = el(
        'button',
        { className: 'tile tall add' },
        el('i', { textContent: '+' }),
        el('span', { textContent: 'Save this outfit' }),
      )
      save.onclick = () => {
        this.saved = [structuredClone(this.look), ...this.saved].slice(0, MOST)
        this.events.outfits(this.saved)
        this.events.tick()
        this.render()
      }
      const mine = this.saved.map((l, i) => {
        const bin = el('button', { className: 'bin', title: 'Delete this outfit', ariaLabel: `Delete outfit ${i + 1}` })
        bin.replaceChildren(svg('<path d="M6 6l12 12M18 6 6 18"/>', 14))
        bin.onclick = () => {
          this.saved = this.saved.filter(o => o !== l)
          this.events.outfits(this.saved)
          this.events.tick()
          this.render()
        }
        return el(
          'div',
          { className: 'own' },
          this.tile(
            `Outfit ${this.saved.length - i}`,
            () => sameLook(l, this.look),
            () => 'x',
            () => this.photos()!.outfit(l),
            () => this.change(structuredClone(l)),
            true,
          ),
          bin,
        )
      })
      // Changing clothes leaves you with the glider you chose.
      const own = (l: Look): Look => ({ ...structuredClone(l), glider: this.look.glider })
      const suits = (title: string, list: typeof OUTFITS) => [
        el('h3', { textContent: title }),
        el(
          'div',
          { className: 'rack' },
          ...list.map(o =>
            this.tile(
              o.name,
              () => sameLook(own(o.look), this.look),
              () => 'x',
              () => this.photos()!.outfit(o.look),
              () => this.change(own(o.look)),
              true,
            ),
          ),
        ),
      ]
      rows.push(
        el('h3', { textContent: 'Your outfits' }),
        el('div', { className: 'rack' }, ...(this.saved.length < MOST ? [save] : []), ...mine),
        ...[...new Set(this.earned.map(p => p.place))].flatMap(place =>
          suits(
            place,
            this.earned.filter(p => p.place === place),
          ),
        ),
        ...(this.desert
          ? [suits('For the desert', DESERT_OUTFITS), suits('Ready to wear', OUTFITS)]
          : [suits('Ready to wear', OUTFITS), suits('For the desert', DESERT_OUTFITS)]
        ).flat(),
      )
    }
    for (const s of SLOTS.filter(s => s.tab === this.tab)) {
      if (s.items.length === 1) {
        for (const second of s.items[0].dyes === 2 ? [false, true] : [false])
          rows.push(el('h3', { textContent: s.labels[second ? 1 : 0] }), this.swatches(s.id, second))
        continue
      }
      const rack = el(
        'div',
        { className: 'rack' },
        ...s.items
          .filter(i => !i.prize || worn(this.earned, s.id, i.id))
          .map(i =>
            i.id === 'none'
              ? this.none(s.id)
              : this.tile(
                  i.name,
                  () => this.look[s.id][0] === i.id,
                  () => this.offered(s.id, i.id).join(),
                  () => this.photos()!.item(this.look, s.id, this.offered(s.id, i.id)),
                  () => {
                    this.slot = s.id
                    if (i.dyes < 2) this.second = false
                    this.put(s.id, this.offered(s.id, i.id))
                    this.colors()
                  },
                ),
          ),
      )
      rows.push(el('h3', { textContent: s.name }), rack)
    }
    this.shelf.replaceChildren(...rows)
    this.shelf.scrollTop = at
    this.refresh()
    this.colors()
  }
  private none(slot: SlotId) {
    const b = el(
      'button',
      { className: 'tile none-tile' },
      el('i'),
      el('span', { textContent: slot === 'gloves' ? 'Bare' : 'None' }),
    )
    ;(b.firstChild as HTMLElement).replaceChildren(
      svg('<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/>', 44),
    )
    b.onclick = () => {
      this.put(slot, ['none', this.look[slot][1], this.look[slot][2]])
      this.colors()
    }
    this.tiles.push({ b, on: () => this.look[slot][0] === 'none', key: () => '', draw: () => el('canvas'), was: '' })
    return b
  }
  private tile(
    name: string,
    on: () => boolean,
    key: () => string,
    draw: () => HTMLCanvasElement,
    pick: () => void,
    tall = false,
  ) {
    const b = el(
      'button',
      { className: tall ? 'tile tall' : 'tile', title: name },
      el('i'),
      el('span', { textContent: name }),
    )
    b.onclick = pick
    this.tiles.push({ b, on, key, draw, was: '' })
    return b
  }
  /** Marks what is worn, and queues new pictures where colors changed. */
  private refresh() {
    this.back.disabled = !this.past.length
    for (const t of this.tiles) {
      const on = t.on()
      t.b.classList.toggle('on', on)
      t.b.setAttribute('aria-pressed', String(on))
    }
    for (const b of this.shelf.querySelectorAll<HTMLElement>('.paint button'))
      b.setAttribute(
        'aria-pressed',
        String(this.look[b.dataset.slot as SlotId][b.dataset.second ? 2 : 1] === b.dataset.dye),
      )
    this.near()
  }
  private near() {
    const top = this.shelf.scrollTop - 200,
      end = top + this.shelf.clientHeight + 500
    for (const t of this.tiles) {
      const k = t.key()
      if (!k || k === t.was) continue
      const y = (t.b.offsetParent === this.shelf ? t.b : t.b.parentElement!).offsetTop
      if (y > end || y + 160 < top) continue
      t.was = k
      this.queue.push({ into: t.b, draw: t.draw })
    }
  }
  /** Takes waiting pictures until the given time. */
  work(until: number) {
    if (!this.photos()) return
    do {
      const j = this.queue.shift()
      if (!j) return
      if (j.into.isConnected) j.into.firstElementChild!.replaceWith(copy(j.draw()))
    } while (performance.now() < until)
  }

  private swatches(slot: SlotId, second: boolean) {
    const s = slotOf.get(slot)!
    return el(
      'div',
      { className: 'paint' },
      ...paletteOf(s, second).map(d => {
        const b = el('button', { title: d.name, ariaLabel: d.name, className: d.finish ?? '' })
        b.style.setProperty('--c', `#${d.hex.toString(16).padStart(6, '0')}`)
        Object.assign(b.dataset, { slot, dye: d.id, ...(second ? { second: '1' } : {}) })
        b.setAttribute('aria-pressed', String(this.look[slot][second ? 2 : 1] === d.id))
        b.onclick = () => {
          const c = [...this.look[slot]] as Choice
          c[second ? 2 : 1] = d.id
          this.put(slot, c)
          if (!this.shelf.contains(b)) this.colors()
        }
        return b
      }),
    )
  }
  /** The color tray for the item last chosen. */
  private colors() {
    const s = this.slot && slotOf.get(this.slot)!,
      item = s && s.items.find(i => i.id === this.look[s.id][0])
    this.dyes.hidden = !item?.dyes
    if (!s || !item?.dyes) return
    const which = el(
      'div',
      { className: 'which' },
      el('strong', { textContent: item.name }),
      ...(item.about ? [el('em', { textContent: item.about })] : []),
    )
    if (item.dyes === 2) {
      const pick = el(
        'div',
        { className: 'choice', role: 'group' },
        ...[false, true].map(v => {
          const b = el('button', { textContent: s.labels[v ? 1 : 0] })
          b.setAttribute('aria-pressed', String(v === this.second))
          b.onclick = () => {
            this.second = v
            this.colors()
          }
          return b
        }),
      )
      which.append(pick)
    } else {
      this.second = false
      which.append(el('span', { textContent: s.labels[0] }))
    }
    this.dyes.replaceChildren(which, this.swatches(s.id, this.second))
  }
}
