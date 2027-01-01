import { device } from './device.ts'
import { el } from './dom.ts'
import { icon } from './icons.ts'

const TITLE = 'Back to the start'

/** Among the round buttons at the top right of an open world: back to the start, by pressing it twice. */
export class HomeButton {
  /** The letter that does the same, for whoever plays with the mouse captured. */
  private readonly key = el('kbd', { textContent: 'U', hidden: true })
  readonly root = el(
    'button',
    { className: 'round go-home', title: TITLE, ariaLabel: TITLE, hidden: true },
    icon('home'),
    el('span', { className: 'word', textContent: 'Home' }),
    this.key,
  )
  /** `press` is given what to ask before going. */
  constructor(press: (asks: string) => void) {
    this.root.onclick = () =>
      press(`${device.touch ? 'Tap Home' : this.key.hidden ? 'Click Home' : 'Press U'} again to go back to the start`)
    this.root.onmousedown = e => e.preventDefault() // keeps the keyboard where it was
  }
  /** `here` is whether this world has a start to go back to, `armed` whether the next press goes, and `letter` whether U is a press now. */
  show(here: boolean, armed: boolean, letter: boolean) {
    this.root.hidden = !here
    this.root.classList.toggle('armed', armed)
    if (this.key.hidden !== letter) return
    this.key.hidden = !letter
    this.root.title = letter ? `${TITLE} (U)` : TITLE
  }
}
