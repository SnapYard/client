import { div, text } from './labels.ts'

/** The truck comes from the right. Put bay one at the approach end, just as it is in the test camera. */
export class BayStrip {
  private cells = Array.from({ length: 6 }, (_, i) => div('rw-girder', text(String(i + 1))))
  private values: number[] = []
  private summary: boolean
  readonly root = div('rw-bays', ...this.cells.slice().reverse())
  constructor(summary = false) {
    this.summary = summary
    this.root.setAttribute('role', 'img')
    if (summary) for (const cell of this.cells) cell.append(text(''))
    this.update()
  }
  update(data?: readonly number[]) {
    let changed = false
    for (const [i, cell] of this.cells.entries()) {
      const v = data?.[i] ?? 0
      if (v === this.values[i]) continue
      changed = true
      this.values[i] = v
      cell.style.setProperty('--bend', Math.min(100, v) + '%')
      cell.dataset.load = v > 100 ? 'failure' : v >= 90 ? 'limit' : v > 0 ? 'loaded' : 'empty'
      if (this.summary) cell.lastElementChild!.textContent = v + '%'
    }
    if (changed)
      this.root.setAttribute('aria-label', this.values.map((n, i) => 'Bay ' + (i + 1) + ' at ' + n + '%').join(', '))
  }
}
