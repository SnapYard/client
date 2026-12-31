import { EMOTES, MOVES, type Emote } from '../core/emotes.ts'
import type { Look } from '../core/look.ts'
import type { Portraits } from '../render/portraits.ts'
import { el, svg } from './dom.ts'

const smile = () =>
  svg(
    '<circle cx="12" cy="12" r="9.6" stroke-width="2.1"/><path d="M8.7 9v1m6.6-1v1M7.9 14a4.8 4.8 0 0 0 8.2 0" stroke-width="2.1"/>',
    26,
  )

/** A tap, a number, or a short flick while holding the shortcut. */
export class EmoteWheel {
  readonly button = el(
    'button',
    { className: 'round emote-key', title: 'Emotes (.)', ariaLabel: 'Emotes', ariaHasPopup: 'dialog', hidden: true },
    smile(),
    el('kbd', {}, '.'),
  )
  private readonly title = el('strong')
  private readonly hint = el('span')
  private readonly middle = el('button', { className: 'emote-hub', autofocus: true }, smile(), this.title, this.hint)
  private readonly dial = el('div', { className: 'emote-dial' })
  readonly root = el('dialog', { className: 'emote-wheel', ariaLabel: 'Choose an emote' }, this.dial)
  private readonly wedges: HTMLButtonElement[] = []
  private readonly pictures: HTMLElement[] = []
  private outfit = ''
  private selected = -1
  private preview: ((i: number) => void) | null = null
  private animation = 0
  private current: Emote | null = null
  private held = 0
  private pick: (move: Emote | null | undefined) => void = () => {}

  constructor() {
    this.root.oncancel = e => {
      e.preventDefault()
      this.pick(undefined)
    }
    this.root.onclick = e => {
      if (e.target === this.root) this.pick(undefined)
    }
    this.middle.onclick = () => this.pick(this.current ? null : undefined)
    this.middle.onpointerenter = () => this.highlight(-1)
    this.middle.onfocus = () => this.highlight(-1)
    this.dial.append(this.middle)
    for (const [i, move] of MOVES.entries()) {
      const picture = el('div', { className: 'emote-portrait' })
      const label = el('span', {}, el('kbd', {}, String(i + 1)), EMOTES[move].name)
      const b = el('button', { className: 'emote-choice', ariaLabel: EMOTES[move].name })
      // Only the hit targets rotate. Keep text and portraits on the pixel grid.
      const art = el('div', { className: 'emote-art', ariaHidden: true }, picture, label)
      const angle = (i * Math.PI) / 4
      art.style.left = 50 + 34 * Math.sin(angle) + '%'
      art.style.top = 48.5 - 33 * Math.cos(angle) + '%'
      b.dataset.move = move
      b.style.setProperty('--angle', i * 45 + 'deg')
      b.onclick = () => this.pick(move)
      b.onpointerenter = () => this.highlight(i)
      b.onfocus = () => this.highlight(i)
      this.wedges.push(b)
      this.pictures.push(picture)
      this.dial.append(b, art)
    }
    this.dial.onpointerleave = () => this.highlight(-1)
    this.root.onpointermove = e => {
      if (e.pointerType === 'mouse') return
      const at = document.elementFromPoint(e.clientX, e.clientY)?.closest('button')
      this.highlight(this.wedges.findIndex(b => b === at))
    }
    this.root.onpointerup = e => {
      if (e.pointerType !== 'mouse' && this.selected >= 0) {
        const item = this.wedges[this.selected]
        if (!item.contains(e.target as Node)) this.pick(MOVES[this.selected])
      }
    }
  }
  get isOpen() {
    return this.root.open
  }
  private highlight(index: number) {
    if (index === this.selected) return
    cancelAnimationFrame(this.animation)
    this.wedges[this.selected]?.classList.remove('hot')
    this.selected = index
    this.wedges[index]?.classList.add('hot')
    this.preview?.(index)
  }
  show(available: boolean, playing: Emote | null) {
    if (this.button.hidden === available) this.button.hidden = !available
    if (this.current === playing) return
    this.current = playing
    this.button.classList.toggle('performing', !!playing)
    if (this.isOpen) this.center()
  }
  private center() {
    const playing = this.current
    this.title.textContent = playing ? EMOTES[playing].name : 'Emotes'
    this.hint.textContent = playing ? 'Stop' : 'Cancel'
    this.middle.classList.toggle('stop', !!playing)
    this.middle.ariaLabel = playing ? 'Stop ' + EMOTES[playing].name : 'Cancel'
    this.wedges.forEach((b, i) => b.classList.toggle('performing', MOVES[i] === playing))
  }
  open(photos: Portraits, l: Look, key: boolean, pick: typeof this.pick) {
    this.pick = pick
    this.highlight(-1)
    this.center()
    this.held = key ? performance.now() : 0
    this.root.showModal()
    // Run one preview after a deliberate hover, on the selected toy only.
    let restore: (() => void) | undefined
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
      this.preview = i => {
        restore?.()
        restore = undefined
        if (i < 0 || !this.outfit) return
        const move = MOVES[i],
          portrait = this.pictures[i],
          still = portrait.firstChild!
        const start = performance.now() + 240
        let last = 0
        restore = () => portrait.replaceChildren(still)
        const animate = (now: number) => {
          const t = (now - start) / 1000
          if (t >= Math.min(2, EMOTES[move].seconds)) {
            restore?.()
            return
          }
          if (t >= 0 && now - last >= 50) {
            last = now
            portrait.replaceChildren(photos.emote(l, move, t))
          }
          this.animation = requestAnimationFrame(animate)
        }
        this.animation = requestAnimationFrame(animate)
      }
    // Reuse the lit portrait on later visits. Spread first-time readbacks over frames.
    const keyOfLook = JSON.stringify(l)
    if (this.outfit === keyOfLook) return
    this.outfit = ''
    for (const frame of this.pictures) frame.replaceChildren()
    let i = 0
    const draw = () => {
      if (!this.isOpen || this.pick !== pick) return
      const image = photos.emote(l, MOVES[i])
      if (this.pictures[i].firstChild !== image) this.pictures[i].replaceChildren(image)
      if (++i < this.pictures.length) requestAnimationFrame(draw)
      else {
        this.outfit = keyOfLook
        if (this.selected >= 0) this.preview?.(this.selected)
      }
    }
    draw()
  }
  close() {
    this.highlight(-1)
    this.preview = null
    this.root.close()
    this.held = 0
  }
  release() {
    if (this.held && performance.now() - this.held > 220 && this.selected >= 0) this.pick(MOVES[this.selected])
    this.held = 0
  }
  key(e: KeyboardEvent) {
    if (e.code === 'Tab') return
    e.preventDefault()
    if (e.repeat && !e.code.startsWith('Arrow')) return
    const n = /^(Digit|Numpad)([1-8])$/.exec(e.code)
    if (n) this.pick(MOVES[Number(n[2]) - 1])
    else if (e.code === 'Escape' || e.code === 'Period') this.pick(undefined)
    else if (e.code === 'Enter' || e.code === 'NumpadEnter' || e.code === 'Space') {
      if (this.selected >= 0) this.pick(MOVES[this.selected])
      else this.middle.click()
    } else if (e.code.startsWith('Arrow')) {
      const back = e.code === 'ArrowLeft' || e.code === 'ArrowUp'
      const index = this.selected < 0 ? (back ? 7 : 0) : (this.selected + (back ? 7 : 1)) % 8
      this.wedges[index].focus()
      this.highlight(index)
    }
  }
}
