import { fortFacts, type KeptFort } from '../core/kept-fort.ts'
import { device } from './device.ts'
import { copy, el, guarded } from './dom.ts'
import { many } from './facts.ts'

interface Events {
  /** Keeps what stands on our plot in one of the places. */
  keep(n: number): void
  /** Puts a kept fort on our plot. */
  bring(n: number): void
  close(): void
  picture(fort: KeptFort, n: number): HTMLCanvasElement | null
}
/** What is in a place: a fort, something that this version cannot read, or nothing. */
type Inside = KeptFort | 'unknown' | null
type Deed = 'keep' | 'bring'

const when = (at: number) =>
  new Date(at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

/** The three places for forts that are kept from one siege to another. */
export class FortsWindow {
  readonly root = el('div', {
    className: 'saver kept-forts',
    role: 'dialog',
    ariaLabel: 'Kept forts',
    hidden: true,
    tabIndex: -1,
  })
  private readonly opened = guarded(this.root)
  private readonly does: Events
  private places: Inside[] = []
  /** Whether bringing one back takes something down. */
  private built = false
  /** What has to be answered first. */
  private asked: { n: number; deed: Deed } | null = null
  constructor(does: Events) {
    this.does = does
    this.root.onkeydown = e => this.key(e)
  }
  get isOpen() {
    return !this.root.hidden
  }
  open(places: Inside[], built: boolean) {
    document.body.classList.add('finding', 'saving')
    this.places = places
    this.built = built
    this.asked = null
    this.root.hidden = false
    this.opened()
    this.draw()
  }
  close() {
    this.root.hidden = true
  }
  private key(e: KeyboardEvent) {
    e.stopPropagation()
    const n = Number(/^Digit([1-9])$/.exec(e.code)?.[1]) - 1
    if (e.key === 'Escape' && this.asked) this.ask(null)
    else if (e.key === 'Escape' || (e.code === 'KeyP' && !e.repeat)) {
      e.preventDefault()
      this.does.close()
    } else if (e.key === 'Tab') {
      e.preventDefault()
      const all = [...this.root.querySelectorAll('button')],
        step = e.shiftKey ? all.length - 1 : 1,
        at = all.indexOf(e.target as HTMLButtonElement)
      all[at < 0 ? 0 : (at + step) % all.length].focus()
    } else if (n in this.places && !this.asked && !e.repeat) {
      if (e.shiftKey) this.want(n, 'keep')
      else if (this.places[n] && this.places[n] !== 'unknown') this.want(n, 'bring')
    }
  }
  /** Does it, or asks first if something would be lost. */
  private want(n: number, deed: Deed) {
    if (deed === 'keep' ? this.places[n] : this.built) this.ask({ n, deed })
    else this.does[deed](n)
  }
  private ask(asked: typeof this.asked) {
    this.asked = asked
    this.draw()
  }
  private draw() {
    this.root.replaceChildren(
      el(
        'div',
        { className: 'top' },
        el('h2', { textContent: 'Kept forts' }),
        this.button('Close', 'quiet', () => this.does.close(), 'Esc'),
      ),
      el('ol', {}, ...this.places.map((p, n) => this.place(p, n))),
    )
    const yes = this.root.querySelector<HTMLElement>('.yes')
    if (yes) yes.focus()
    else if (!device.touch) this.root.focus()
  }
  private place(inside: Inside, n: number) {
    const fort = inside === 'unknown' ? null : inside,
      picture = fort && this.does.picture(fort, n),
      facts = fort && fortFacts(fort),
      lines = fort
        ? [`${many(facts!.pieces, 'piece')}, ${many(facts!.coins, 'coin')}`, when(fort.at)]
        : [inside ? 'From another version' : 'Empty'],
      asked = this.asked?.n === n ? this.asked : null
    return el(
      'li',
      { className: inside ? '' : 'empty' },
      el('div', { className: 'face' }, ...(picture ? [copy(picture)] : [])),
      el(
        'div',
        { className: 'about' },
        el('strong', { textContent: `Fort ${n + 1}` }),
        ...lines.map(l => el('span', { textContent: l })),
      ),
      el('div', { className: 'acts' }, ...(asked ? this.question(asked) : this.choices(n, !!inside, !!fort))),
    )
  }
  private choices(n: number, taken: boolean, readable: boolean) {
    return [
      ...(readable ? [this.button('Bring back', 'take', () => this.want(n, 'bring'), `${n + 1}`)] : []),
      this.button(taken ? 'Replace' : 'Keep here', 'quiet', () => this.want(n, 'keep'), `Shift ${n + 1}`),
    ]
  }
  private question({ n, deed }: { n: number; deed: Deed }) {
    return [
      el('p', { textContent: deed === 'keep' ? `Replace Fort ${n + 1}?` : 'Take down what stands there?' }),
      this.button(deed === 'keep' ? 'Replace' : 'Bring back', 'take yes', () => this.does[deed](n)),
      this.button('Cancel', 'quiet', () => this.ask(null)),
    ]
  }
  private button(textContent: string, className: string, onclick: () => void, key = '') {
    const b = el('button', { className, onclick }, el('span', { textContent }))
    if (key) b.append(el('kbd', { textContent: key }))
    return b
  }
}
