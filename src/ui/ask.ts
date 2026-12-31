import { NAME, tidyName, type Kit } from '../core/kit.ts'
import { composing, el, wandering } from './dom.ts'
import type { UiEvents } from './ui.ts'

/** Renaming or deleting a saved build, asked where the chosen piece is shown. */
export class Ask {
  readonly root = el('div', { className: 'ask', hidden: true })
  private readonly panel: HTMLElement
  private readonly events: UiEvents
  private readonly choose: (kit: Kit) => void
  private readonly back: () => void
  private readonly changed: () => void
  /** `choose` shows a build as the chosen one, `back` is for when there is an answer, `changed` for when a build is different or gone. */
  constructor(panel: HTMLElement, events: UiEvents, choose: (kit: Kit) => void, back: () => void, changed: () => void) {
    this.panel = panel
    this.events = events
    this.choose = choose
    this.back = back
    this.changed = changed
  }
  get asking() {
    return !this.root.hidden
  }
  answer() {
    if (!this.asking) return
    this.root.hidden = true
    this.panel.classList.remove('asking')
    this.back()
  }
  /** Keys while it asks, wherever in the finder the last click was. */
  key(e: KeyboardEvent) {
    const buttons = [...this.root.querySelectorAll('button')],
      at = buttons.indexOf(e.target as HTMLButtonElement)
    if (e.key === 'Escape' || (e.key === 'Tab' && at < 0)) {
      e.preventDefault()
      this.answer()
    } else if (e.key === 'Tab') {
      e.preventDefault()
      buttons[(at + 1) % buttons.length].focus()
    } else if (wandering(e)) this.root.querySelector('input')?.focus()
  }
  private question(kit: Kit, ...kids: HTMLElement[]) {
    this.choose(kit)
    this.root.replaceChildren(...kids)
    this.root.hidden = false
    this.panel.classList.add('asking')
  }
  name(kit: Kit) {
    const input = el('input', {
        type: 'text',
        value: kit.name,
        maxLength: NAME,
        spellcheck: false,
        autocomplete: 'off',
        ariaLabel: `New name for ${kit.name}`,
      }),
      no = el('button', { className: 'quiet', textContent: 'Cancel' }),
      yes = el('button', { className: 'quiet', textContent: 'Rename' })
    const done = () => {
      const name = tidyName(input.value)
      if (!name) {
        input.focus()
        return
      }
      this.answer()
      if (name !== kit.name) {
        this.events.rename(kit, name)
        this.changed()
      }
    }
    input.onkeydown = e => {
      e.stopPropagation()
      if (composing(e)) return
      if (e.key === 'Enter') done()
      else if (e.key === 'Escape' || e.key === 'Tab') {
        e.preventDefault()
        this.answer()
      }
    }
    yes.onclick = done
    no.onclick = () => this.answer()
    this.question(kit, el('div', { className: 'find' }, input), el('span', { className: 'sure' }, no, yes))
    input.focus()
    input.select()
  }
  gone(kit: Kit) {
    const no = el('button', { className: 'quiet', textContent: 'Keep it' }),
      yes = el('button', { className: 'danger', textContent: 'Delete it' })
    yes.onclick = () => {
      this.answer()
      this.events.forget(kit)
      this.changed()
    }
    no.onclick = () => this.answer()
    this.question(
      kit,
      el('strong', { textContent: `Delete ${kit.name}?` }),
      el('p', { textContent: 'Ones you have already put down stay where they are.' }),
      el('span', { className: 'sure' }, no, yes),
    )
    no.focus()
  }
}
