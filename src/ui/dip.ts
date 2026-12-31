import { el } from './dom.ts'

/** A soft dusk over the picture for a moment, while the view goes somewhere else. */
export class Dip {
  readonly root = el('div', { className: 'dip', hidden: true })
  private shown = 0
  /** From 0, nothing, to 1. */
  set(k: number) {
    if (k === this.shown) return
    this.shown = k
    this.root.hidden = !k
    this.root.style.opacity = k.toFixed(3)
  }
}
