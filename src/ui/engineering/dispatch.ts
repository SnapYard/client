import type { Freight } from '../../core/engineering/freight.ts'
import { cycle, trip } from '../../core/engineering/freight.ts'
import { click, div, text, icon, type WorkshopUIEvents } from './labels.ts'

const names = ['Quay', 'Stack', 'Ship']

function action(t: number) {
  if (t < cycle.close) return 'Hook down'
  if (t < cycle.raise) return 'Locked'
  if (t < cycle.swing) return 'Lifting'
  if (t < cycle.lower) return 'In transit'
  if (t < cycle.land) return 'Lowering'
  return 'Delivered'
}

/** Stable buttons let a touch or keyboard focus survive a change of phase. */
export class DispatchDesk {
  readonly root = div('rw-dispatch')
  private strips = div('rw-yard-choices')
  private where = text('')
  private message = text('')
  private fill = div('')
  private step = text('')
  private pins: HTMLButtonElement[] = []
  private bays: HTMLButtonElement[] = []
  private tabs: HTMLButtonElement[] = []
  private last = ''
  constructor(on: WorkshopUIEvents) {
    const nav = div('rw-gantry')
    for (const [i, side] of ['West', 'East'].entries()) {
      const tab = click('rw-tower', () => on.tower(i), text('', 'rw-crane-color'), text(side + ' crane'))
      this.tabs.push(tab)
      nav.append(tab)
    }
    const line = div('rw-signal', this.step, icon('arrow', 16), this.where)
    const status = div('rw-shipping', line, div('rw-shipment', this.fill))
    this.message.setAttribute('aria-live', 'polite')
    this.root.append(nav, status, div('rw-berths', this.message, this.strips))
    for (const [i, place] of names.entries()) {
      const send = () => on.route(i)
      const number = String(i + 1)
      const pin = click('rw-berth', send, number)
      pin.tabIndex = -1
      pin.title = 'Bay ' + number + ' · ' + place
      pin.setAttribute('aria-label', pin.title)
      const bay = click('rw-order', send, text(number), text(place))
      bay.dataset.bay = number
      this.pins.push(pin)
      this.bays.push(bay)
      this.root.append(pin)
      this.strips.append(bay)
    }
  }
  update(f: Freight, index: number) {
    const a = f.arms[index]
    const label = action(a.phase)
    this.fill.style.transform = 'scaleX(' + (a.phase / trip).toFixed(3) + ')'
    const now = [index, label, a.from, a.to, a.stop, a.target, a.manual].join('/')
    if (now === this.last) return
    this.last = now
    this.root.classList.toggle('west', index === 0)
    this.tabs.forEach((b, i) => b.setAttribute('aria-pressed', String(i === index)))
    this.where.textContent = names[a.to]
    this.step.textContent = label
    const next = a.pickup === a.to
    this.message.textContent = a.manual
      ? (next ? 'Next load to ' : 'Sending to ') + names[a.target]
      : next
        ? 'Send next load to'
        : 'Send this load to'
    for (let i = 0; i < names.length; i++) {
      const chosen = a.target === i
      for (const b of [this.pins[i], this.bays[i]]) {
        b.disabled = i === a.pickup
        b.setAttribute('aria-pressed', String(chosen))
      }
    }
  }
  place(i: number, x: number, y: number) {
    const b = this.pins[i]
    const pos = 'translate3d(' + Math.round(x) + 'px,' + Math.round(y) + 'px,0)'
    if (b.style.transform !== pos) b.style.transform = pos
  }
}
