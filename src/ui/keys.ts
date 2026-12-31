import type { FlyKey, FlyKeys } from '../core/build.ts'
import { device, words } from './device.ts'
import { el } from './dom.ts'

const KEYS: FlyKey[] = ['w', 'a', 's', 'd']
/** Which channel each driving key works in the air. Worked from the keyboard; the numbers and Space still fly while it is open. */
export class KeysWindow {
  readonly root = el('div', { className: 'flykeys tray', hidden: true })
  /** The key waiting for numbers. */
  key: FlyKey | null = null
  private readonly rows = KEYS.map(k => ({
    row: el('div', { className: 'line' }),
    says: el('span'),
    n: el('strong'),
    k,
  }))
  private readonly hint = el('p')
  private last = ''
  constructor() {
    for (const r of this.rows) {
      r.row.dataset.press = `Key${r.k.toUpperCase()}`
      r.row.dataset.way = { w: 'Forward', a: 'Left', s: 'Back', d: 'Right' }[r.k]
    }
    const shut = el('button', { className: 'close', textContent: '×', ariaLabel: 'Close' })
    shut.dataset.press = 'KeyJ'
    const digits = Array.from({ length: 10 }, (_, i) => {
      const n = (i + 1) % 10,
        b = el('button', { textContent: n ? String(n) : 'Auto' })
      b.dataset.press = `Digit${n}`
      return b
    })
    for (const r of this.rows) r.row.append(el('kbd', { textContent: r.k.toUpperCase() }), r.n, r.says)
    this.root.append(
      el('h2', { textContent: 'Flight keys' }),
      ...this.rows.map(r => r.row),
      el('div', { className: 'digits' }, ...digits),
      this.hint,
      shut,
    )
  }
  get isOpen() {
    return !this.root.hidden
  }
  toggle(on = !this.isOpen) {
    this.root.hidden = !on
    this.key = null
    this.last = ''
  }
  show(at: Record<FlyKey, number[]>, chosen: FlyKeys, does: (channels: number[]) => string) {
    const now = JSON.stringify([at, chosen, this.key, KEYS.map(k => does(at[k]))])
    if (now === this.last) return
    this.last = now
    for (const { row, says, n, k } of this.rows) {
      row.setAttribute('aria-current', String(k === this.key))
      n.textContent = at[k].join(' + ') || (k === this.key ? '?' : '–')
      says.textContent = !at[k].length
        ? k === this.key
          ? words('Press a number', 'Tap a number')
          : 'Nothing pushes that way'
        : (does(at[k]) || 'Nothing on this channel') + (chosen[k] ? '' : ' (automatic)')
    }
    this.root.classList.toggle('choosing', !!this.key)
    this.hint.textContent = device.touch
      ? this.key
        ? 'Tap a number to add that channel or take it off.'
        : 'Tap a direction to change what it does.'
      : this.key
        ? `1 to 9 adds a channel to ${this.key.toUpperCase()} or takes it off. 0 makes it automatic. ${this.key.toUpperCase()} again when done.`
        : 'Press W, A, S or D to change it. J closes this.'
  }
}
