import { device } from './device.ts'
import { el, svg } from './dom.ts'

/** Words with keys among them, or the names of buttons where there are no keys. */
export type Words = readonly (string | { key: string })[]
export interface Line {
  says: Words
  look: 'done' | 'now' | 'later'
}
/** Seconds that it takes to fade: `.steps` in style/steps.css. */
export const FADE = 0.6

/** The box of first steps. With keys it has every line, and with fingers a tick for each and the words of the one they are at. */
export class StepsBox {
  readonly root = el('section', { className: 'steps', ariaLabel: 'First steps', hidden: true })
  private readonly skip: () => void
  private shown = ''
  /** Which lines were done when it was last drawn. */
  private ticked: boolean[] = []

  constructor(skip: () => void) {
    this.skip = skip
  }
  /** Whether it is there to be read. */
  get up() {
    return !this.root.hidden && !this.root.classList.contains('gone')
  }
  show(lines: Line[]) {
    this.root.hidden = false
    const now = JSON.stringify([device.touch, lines])
    if (now === this.shown) return
    this.shown = now
    const was = this.ticked
    this.ticked = lines.map(l => l.look === 'done')
    const tick = ({ look }: Line, i: number) =>
      el(
        'i',
        { className: `tick ${look}${look === 'done' && was[i] === false ? ' fresh' : ''}` },
        svg('<path d="m5 12 5 5 9-10" stroke-width="4"/>', 13),
      )
    this.root.replaceChildren(...(device.touch ? this.strip(lines, tick) : this.list(lines, tick)))
  }
  private list(lines: Line[], tick: (l: Line, i: number) => HTMLElement) {
    return [
      el(
        'header',
        {},
        el('h2', { textContent: 'First steps' }),
        el('span', { className: 'skip' }, el('kbd', { textContent: 'Enter' }), 'Skip'),
      ),
      el(
        'ol',
        {},
        ...lines.map((l, i) => {
          const line = el('li', { className: l.look }, tick(l, i), el('span', {}, ...spell(l.says, 'kbd')))
          if (l.look === 'now') line.setAttribute('aria-current', 'step')
          return line
        }),
      ),
    ]
  }
  private strip(lines: Line[], tick: (l: Line, i: number) => HTMLElement) {
    const now = lines.find(l => l.look === 'now'),
      shut = el(
        'button',
        { className: 'skip', ariaLabel: 'Skip', tabIndex: -1 },
        svg('<path d="m5 5 14 14M19 5 5 19"/>', 13),
      )
    shut.onclick = () => this.skip()
    return [
      el('header', {}, el('h2', { textContent: 'First steps' }), ...lines.map(tick)),
      el('p', {}, ...(now ? spell(now.says, 'b') : ['All done'])),
      shut,
    ]
  }
  hide() {
    this.root.hidden = true
  }
  fade() {
    this.root.classList.add('gone')
  }
}
const spell = (says: Words, tag: 'kbd' | 'b') =>
  says.map(w => (typeof w === 'string' ? w : el(tag, { textContent: w.key })))
