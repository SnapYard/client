import { words } from './device.ts'
import { el } from './dom.ts'
import { icon } from './icons.ts'

/** Among the round buttons at the top right of an open world: back to the start, by pressing it twice. */
export class HomeButton {
  readonly root = el(
    'button',
    { className: 'round go-home', title: 'Back to the start', ariaLabel: 'Back to the start', hidden: true },
    icon('home'),
    el('span', { className: 'word', textContent: 'Home' }),
  )
  /** `press` is given what to ask before going. */
  constructor(press: (asks: string) => void) {
    this.root.onclick = () =>
      press(words('Click Home again to go back to the start', 'Tap Home again to go back to the start'))
    this.root.onmousedown = e => e.preventDefault() // keeps the keyboard where it was
  }
  /** `here` is whether this world has a start to go back to, and `armed` whether the next press goes. */
  show(here: boolean, armed: boolean) {
    this.root.hidden = !here
    this.root.classList.toggle('armed', armed)
  }
}
