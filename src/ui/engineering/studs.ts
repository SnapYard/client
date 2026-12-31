import { contracts } from '../../core/engineering/contracts.ts'
import type { Job } from '../../core/engineering/sites.ts'
import { click, div, text, icon } from './labels.ts'

type Box = { x: number; y: number; w: number; h: number }
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(v, b))

/** On a glancing angle, prefer the active stud to overlapping hit targets.
 * The tray is always available for a hidden or far-side fitting. */
export class Studs {
  readonly root = div('rw-studs')
  private mark = div('rw-target', div('rw-halo'), text(''))
  private buttons: HTMLButtonElement[] = []
  private count = 0
  private occupied: { x: number; y: number }[] = []
  private active = 0
  private title = 0
  start(j: Job, d: number[], index: number, select: (slot: number) => void) {
    const tray = contracts[j].tray
    this.mark.lastElementChild!.textContent = tray[index].name
    this.title = tray[index].name.length * 4.6 + 14
    this.root.replaceChildren(this.mark)
    this.active = index
    this.buttons = tray.map((socket, i) => {
      const b = click(
        'rw-stud' + (d[i] ? ' fixed' : ''),
        () => select(i),
        d[i] ? icon('check', 15) : text(String(i + 1)),
      )
      b.dataset.mount = String(i)
      b.title = socket.name
      b.setAttribute('aria-label', 'Select ' + socket.name.toLowerCase() + ' on the build')
      b.hidden = true
      if (i !== index) this.root.append(b)
      return b
    })
    return this.root
  }
  private put(item: HTMLElement, x: number, y: number) {
    const style = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0)'
    if (item.style.transform !== style) item.style.transform = style
    const at = (this.occupied[this.count] ??= { x, y })
    at.x = x
    at.y = y
    this.count++
  }
  place(i: number, x: number, y: number, b: Box) {
    const left = b.x,
      right = left + b.w,
      top = b.y,
      bottom = b.y + b.h
    if (i === this.active) {
      this.count = 0
      const tx = clamp(x, left + 21, right - 21)
      const ty = clamp(y, top + (x < left + 240 ? 98 : 56), bottom - 53)
      const dx = clamp(tx, left + this.title, right - this.title) - tx
      this.mark.style.setProperty('--label-x', dx.toFixed(1) + 'px')
      this.put(this.mark, tx, ty)
      return
    }
    const pin = this.buttons[i]
    let visible = x > left + 16 && x < right - 16 && y > top + (x < left + 224 ? 66 : 21) && y < bottom - 52
    for (let j = 0; j < this.count && visible; j++) {
      const o = this.occupied[j]
      const width = j === 0 ? this.title + 22 : 35
      const dy = y - o.y
      if (Math.abs(x - o.x) < width && dy < 32 && dy > (j === 0 ? -62 : -32)) visible = false
    }
    if (pin.hidden === visible) pin.hidden = !visible
    if (visible) this.put(pin, x, y)
  }
}
