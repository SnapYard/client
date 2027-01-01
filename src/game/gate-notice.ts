import { el } from '../ui/dom.ts'

const PLACE = 'position:fixed;z-index:1000000;color:#fffce3;font:600 17px/1.35 system-ui;',
  /** Beside the page that is still on its way, and over the one that will never come. */
  CORNER =
    'top:calc(20px + env(safe-area-inset-top));left:calc(20px + env(safe-area-inset-left));max-width:min(320px,calc(100vw - 40px - env(safe-area-inset-left) - env(safe-area-inset-right)));',
  WHOLE =
    'inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:24px;text-align:center;background:#12363d;'

/** The way back while the page behind the gate has not come, and why it is there. */
export class GateNotice {
  private readonly words = el('p', { role: 'status' })
  private readonly back: HTMLButtonElement
  readonly root: HTMLElement
  private readonly guest: boolean
  constructor(guest: boolean, leave: () => void) {
    this.guest = guest
    this.back = el('button', { textContent: guest ? 'Leave visit' : 'Back to the pier', onclick: leave })
    this.back.style.cssText =
      'background:#14384a;color:#fffce3;border:2px solid #fffce355;border-radius:16px;padding:12px 18px;font:inherit;cursor:pointer'
    this.words.style.cssText = 'margin:0 0 12px;max-width:440px;text-shadow:0 1px 3px #0009'
    this.root = el('div', { hidden: true }, this.words, this.back)
  }
  /** Whether it had not been said yet. */
  private say(words: string, where: string) {
    if (this.words.textContent === words) return false
    this.words.textContent = words
    this.root.style.cssText = PLACE + where
    this.root.hidden = false
    return true
  }
  /** It may come yet: a phone on a poor line needs minutes. */
  slow() {
    this.say(
      `The mountain is taking a long time to open. You can wait, or ${this.guest ? 'leave the visit' : 'go back to the pier'}. Nothing you built is lost.`,
      CORNER,
    )
  }
  /** The browser would not show it, or could not fetch it. Waiting is no use. */
  refused() {
    const next = this.guest
        ? 'You can leave the visit and try again later.'
        : 'Go back to the pier. You can try the gate again there, or play on.',
      fresh = this.say(`The mountain could not be opened here. ${next} Nothing you built is lost.`, WHOLE)
    if (fresh) this.back.focus({ preventScroll: true })
  }
  hide() {
    this.root.hidden = true
    this.root.style.cssText = ''
    this.words.textContent = ''
  }
}
