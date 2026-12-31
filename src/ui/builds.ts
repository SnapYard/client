import { NAME, suggest, tidyName, weight, type Kit, type KitBuild } from '../core/kit.ts'
import { device } from './device.ts'
import { composing, el, wandering } from './dom.ts'

const kilos = (n: number) => (n < 1000 ? `${Math.round(n)} kg` : `${(n / 1000).toFixed(1)} t`)
export const kitFacts = (k: KitBuild) => {
  const n = k.parts.filter(p => p.def !== 'jack').length
  return [`${n} piece${n === 1 ? '' : 's'}`, kilos(weight(k))]
}

/** Names a build and saves it. */
export class SaveWindow {
  readonly root = el('div', { className: 'saver', role: 'dialog', ariaLabel: 'Save this build', hidden: true })
  private readonly face = el('canvas', { className: 'face', width: 256, height: 256 })
  private readonly input = el('input', {
    type: 'text',
    maxLength: NAME,
    spellcheck: false,
    autocomplete: 'off',
    ariaLabel: 'Name',
  })
  private readonly facts = el('div', { className: 'facts' })
  private readonly hint = el('p')
  private readonly go = el('button', { className: 'take' })
  private kits: Kit[] = []
  kit: Kit | null = null
  constructor(save: (name: string, over: Kit | null) => void, close: () => void) {
    const no = el('button', { className: 'quiet', textContent: 'Cancel' }),
      done = () => {
        const name = tidyName(this.input.value)
        if (name) save(name, this.over(name))
        else this.input.focus()
      }
    this.go.onclick = done
    no.onclick = close
    this.input.oninput = () => this.tell()
    // A click on an empty part gives the window the keyboard, so that its keys go on working.
    this.root.tabIndex = -1
    this.root.onkeydown = e => {
      e.stopPropagation()
      if (e.target !== this.input) {
        if (!wandering(e)) return
        this.input.focus()
      }
      if (composing(e)) return
      if (e.key === 'Enter') done()
      else if (e.key === 'Escape' || e.key === 'Tab') {
        e.preventDefault()
        close()
      }
    }
    this.root.append(
      el('h2', { textContent: 'Save this build' }),
      el('div', { className: 'stagelet' }, this.face, this.facts),
      el('div', { className: 'find' }, this.input),
      this.hint,
      el('div', { className: 'ends' }, no, this.go),
    )
  }
  get isOpen() {
    return !this.root.hidden
  }
  open(build: KitBuild, kits: Kit[], was: Kit | null) {
    this.kits = kits
    this.kit = { ...build, id: 'new', at: Date.now(), name: '' }
    this.facts.replaceChildren(...kitFacts(build).map(f => el('span', { textContent: f })))
    this.root.hidden = false
    this.input.value =
      was?.name ??
      suggest(
        build,
        kits.map(k => k.name),
      )
    this.tell()
    // It has a name already, and a phone's keyboard would hide half the window.
    if (device.touch) return
    this.input.focus()
    this.input.select()
  }
  close() {
    this.root.hidden = true
    this.kit = null
    this.input.blur()
  }
  private over(name: string) {
    return this.kits.find(k => k.name.toLowerCase() === name.toLowerCase()) ?? null
  }
  private tell() {
    const old = this.over(tidyName(this.input.value))
    this.go.replaceChildren(old ? 'Replace' : 'Save', el('kbd', { textContent: 'Enter' }))
    this.hint.textContent = old
      ? `This takes the place of the ${old.name} you saved before.`
      : 'You can put it down again on any island.'
  }
  /** Keeps the build turning. */
  turn(draw: (kit: Kit, into: HTMLCanvasElement) => void) {
    if (this.kit) draw(this.kit, this.face)
  }
}
