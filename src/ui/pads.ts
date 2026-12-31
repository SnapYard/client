import { el, svg } from './dom.ts'

const ICONS = {
  sword: '<path d="M20 4 9 15M20 4h-5L7 12l5 5 8-8zM5 13l6 6M8 16l-4 4"/>',
  shield: '<path d="M12 3 5 6v6c0 4.500 3 7.500 7 9 4-1.500 7-4.500 7-9V6z"/>',
  jump: '<path d="M12 19V6M6 11l6-6 6 6"/>',
  drop: '<path d="M12 5v13M6 13l6 6 6-6"/>',
  dodge: '<path d="M4 12h13M12 6l6 6-6 6M4 7h4M4 17h4"/>',
  place: '<path d="m5 12.500 5 5L20 7"/>',
  brake: '<circle cx="12" cy="12" r="8"/><path d="M12 7v6M12 16.500v.1"/>',
  boost: '<path d="M12 21c-4 0-6-2.500-6-6C6 10 11 9 11 3c5 3 7 7 7 12 0 3.500-2 6-6 6z"/>',
  left: '<path d="M4 5v6h6M4.500 11A8 8 0 1 1 6 17.500"/>',
  right: '<path d="M20 5v6h-6M19.500 11A8 8 0 1 0 18 17.500"/>',
  pull: '<path d="M12 4v12M6 11l6 6 6-6M5 21h14"/>',
  west: '<path d="m15 6-6 6 6 6"/>',
  east: '<path d="m9 6 6 6-6 6"/>',
  gas: '<path d="M8 20 11 4h5l-1 16zM10 9h5M9.500 13h5"/>',
  brick: '<path d="M3 10h18v9H3zM6 10V7h4v3M14 10V7h4v3"/>',
} as const
export type PadIcon = keyof typeof ICONS

/** One thing a finger can do right now. */
export interface Pad {
  id: string
  /** `main` is the big one under the right thumb, `side` sits around it, `chip` is a labeled button, `wheel` is one of the two arrows that steer a car, and `note` cannot be pressed. */
  kind: 'main' | 'side' | 'chip' | 'wheel' | 'note'
  text: string
  icon?: PadIcon
  /** The way it turns a craft. */
  turns?: 'left' | 'right'
  /** Lit, because it is on. */
  on?: boolean
  down?(): void
  /** `cut` if the finger did not let go by itself: a menu opened under it, or the browser took it away. */
  up?(cut: boolean): void
  /** Dragging it looks around as well, so you can aim while you hold it. */
  look?: boolean
  /** Dragging it does this instead: how far the finger has gone from where it came down. */
  drag?(dx: number, dy: number): void
}

/** How far from the right edge the places around the big button are, in the order they fill: `.around` in style/pads.css. */
const PLACES = [108, 82, 8, 154]
/** The same buttons, but what turns a craft left is further left than what turns it right. */
function leftFirst(pads: Pad[]) {
  const sides = pads.filter(p => p.kind === 'side'),
    turning = sides.filter(p => p.turns),
    places = turning.map(p => sides.indexOf(p)).sort((a, b) => PLACES[b] - PLACES[a])
  turning.sort((a, b) => +(a.turns === 'right') - +(b.turns === 'right')).forEach((p, i) => (sides[places[i]] = p))
  return pads.map(p => (p.kind === 'side' ? sides.shift()! : p))
}
/** What a button is drawn from. */
const looks = (p: Pad) => `${p.kind}|${p.text}|${p.icon}`

/** The buttons for thumbs, and the stick. What they are is decided in `game/touch.ts`. */
export class Pads {
  readonly root = el('div', { className: 'pads', hidden: true })
  private readonly boxes = {
    main: el('div', { className: 'thumb' }),
    side: el('div', { className: 'around' }),
    chip: el('div', { className: 'chips' }),
    note: el('div', { className: 'chips' }),
    wheel: el('div', { className: 'wheels' }),
  }
  private readonly knob = el('i')
  private readonly tips = [0, 1].map(() => el('div', { className: 'tip', hidden: true }))
  private readonly ring = el('div', { className: 'stick' }, this.knob)
  private shown = ''
  private readonly now = new Map<string, Pad>()
  /** What each finger is holding down. */
  private readonly held = new Map<
    number,
    { pad: Pad; button: HTMLButtonElement; x: number; y: number; x0: number; y0: number }
  >()
  private readonly turn: (dx: number, dy: number) => void

  constructor(turn: (dx: number, dy: number) => void) {
    this.turn = turn
    this.boxes.note = this.boxes.chip
    this.root.append(...this.tips)
    this.root.append(this.ring, this.boxes.wheel, this.boxes.chip, this.boxes.side, this.boxes.main)
  }
  /** Shows these and no others. A button under a finger stays until it is let go. */
  show(pads: Pad[], stick: boolean) {
    this.root.hidden = false
    this.ring.hidden = !stick
    this.now.clear()
    pads = leftFirst(pads)
    for (const p of pads) this.now.set(p.id, p)
    const sign = pads.map(p => `${p.kind}${p.id}${p.text}${p.icon}${p.on}`).join('|')
    if (sign === this.shown) return
    this.shown = this.held.size ? '' : sign // looked at again once the finger is off
    const holding = new Set([...this.held.values()].map(h => h.pad.id))
    for (const [kind, box] of Object.entries(this.boxes)) {
      if (kind === 'note') continue
      const want = pads.filter(p => (p.kind === 'note' ? 'chip' : p.kind) === kind),
        old = new Map([...box.children].map(e => [(e as HTMLElement).dataset.id!, e as HTMLElement]))
      // A button under a finger must stay where it is on the page, or the browser takes the finger off it.
      for (const [id, e] of old) if (!holding.has(id) && !want.some(p => p.id === id)) e.remove()
      let i = 0
      for (const p of want) {
        let e = old.get(p.id)
        if (e && holding.has(p.id)) {
          while (box.children[i] && box.children[i] !== e && !holding.has((box.children[i] as HTMLElement).dataset.id!))
            box.children[i].remove()
        } else {
          if (!e || e.dataset.looks !== looks(p)) {
            e?.remove()
            e = this.button(p)
          }
          if (box.children[i] !== e) box.insertBefore(e, box.children[i] ?? null)
        }
        e.classList.toggle('on', !!p.on)
        i++
      }
    }
  }
  /** A word by the stick and one over the middle, for somebody new to this. */
  tell(...words: [string, string]) {
    words.forEach((w, i) => {
      this.tips[i].hidden = !w
      if (this.tips[i].textContent !== w) this.tips[i].textContent = w
    })
  }
  hide() {
    if (this.root.hidden) return
    this.drop()
    this.root.hidden = true
    this.shown = ''
  }
  /** Lets go of everything, as when the menu opens under your thumbs. */
  drop() {
    for (const id of [...this.held.keys()]) this.release(id)
    this.stick(null)
  }
  /** How much larger than on a phone everything is drawn. */
  get scale() {
    return Number(getComputedStyle(this.root).zoom) || 1
  }
  /** Puts the stick under the thumb and its knob where the thumb has gone, or both back to rest. */
  stick(at: { x: number; y: number; dx: number; dy: number } | null) {
    this.ring.classList.toggle('held', !!at)
    const z = this.scale
    this.ring.style.left = at ? `${at.x / z}px` : ''
    this.ring.style.top = at ? `${at.y / z}px` : ''
    this.knob.style.transform = at ? `translate(${(at.dx / z).toFixed(0)}px, ${(at.dy / z).toFixed(0)}px)` : ''
  }
  private button(p: Pad) {
    const b = p.kind === 'note' ? el('span', { className: 'say', textContent: p.text }) : this.press(p)
    b.dataset.id = p.id
    b.dataset.looks = looks(p)
    return b
  }
  private press(p: Pad) {
    const b = el('button', { className: `pad ${p.kind} ${p.id}`, tabIndex: -1, ariaLabel: p.text })
    if (p.icon) b.replaceChildren(svg(ICONS[p.icon], p.kind === 'main' || p.kind === 'wheel' ? 38 : 26))
    if (p.kind !== 'wheel') b.append(el('span', { textContent: p.text }))
    b.onpointerdown = e => {
      e.preventDefault()
      e.stopPropagation()
      const pad = this.now.get(p.id)
      if (!pad || [...this.held.values()].some(h => h.pad.id === p.id)) return
      try {
        b.setPointerCapture(e.pointerId)
      } catch {
        // the finger has already gone
      }
      b.classList.add('pressed')
      const hold = { pad, button: b, x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY }
      this.held.set(e.pointerId, hold)
      pad.down?.()
    }
    b.onpointermove = e => {
      const h = this.held.get(e.pointerId)
      h?.pad.drag?.(e.clientX - h.x0, e.clientY - h.y0)
      if (!h?.pad.look) return
      this.turn(e.clientX - h.x, e.clientY - h.y)
      h.x = e.clientX
      h.y = e.clientY
    }
    b.onpointerup = e => this.release(e.pointerId, false)
    b.onpointercancel = b.onlostpointercapture = e => this.release(e.pointerId)
    return b
  }
  private release(id: number, cut = true) {
    const h = this.held.get(id)
    if (!h) return
    h.button.classList.remove('pressed')
    this.held.delete(id)
    h.pad.up?.(cut)
  }
}
