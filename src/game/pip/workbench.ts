import { HeartStand } from '../../render/heart-stand.ts'
import { draw, el } from '../../ui/dom.ts'
import { YardJack, supply, scaleNames, signature, type BodyPlan } from '../../../heart/facade.mjs'
import { alertLine, button, moreBelow, small } from './tools.ts'
import type { Panel } from './station.ts'
import { gestures } from './gestures.ts'
import { shelf } from './shelf.ts'
import { sound } from '../page.ts'
import './workbench.css'

const scale = (at: number) => scaleNames[at]
const undoHint = 'Undo (Z)'
const lengthLabel = (n: number) => Number(n.toFixed(2)) + ' studs'
export class Workbench {
  private readonly picture = new HeartStand()
  readonly stand: YardJack
  readonly frame = el('div', { className: 'pip-frame', ariaLabel: 'Drag to turn. Tap a brick to build.' })
  private readonly panel: Panel
  private readonly back: () => void
  private readonly root = el('div', { className: 'pip-studio' })
  private readonly options = el('div', { className: 'pip-kit' })
  private readonly tools = el('div', { className: 'pip-left' })
  private readonly size = el('div', { className: 'pip-sizes' })
  private readonly title = el('h2')
  private readonly fresh = button('New', () => this.change('clear'), 'add')
  private readonly undo = small(undoHint, () => this.change('undo'), 'undo')
  private readonly usage = el('span')
  private readonly count = el('progress')
  private readonly hint = el('span')
  private readonly heading = el('span', { className: 'pip-front' })
  private readonly hintBox = el('div', { className: 'pip-instruction', role: 'status' }, this.hint)
  private readonly load = el('span', { className: 'pip-mass' })
  private readonly hintFit = el('p', { className: 'pip-fit' })
  private readonly warning = alertLine()
  private readonly done = button('Save & wake', () => this.chooseName(true), 'heart', 'pip-call')
  private readonly keep = button('Save', () => this.chooseName(false), 'shelf')
  private readonly slider = el('input', { type: 'range', step: 0.05, ariaLabel: 'Joint length' })
  private readonly output = el('output')
  private readonly range = el('label', { className: 'pip-length' }, 'Length', this.slider, this.output)
  private readonly lengths: Record<string, number> = {}
  private readonly shade = el('div', { className: 'pip-shade', hidden: true })
  private timer = 0
  private mode = 'brick'
  private message = ''
  private hover?: [number, number]
  constructor(panel: Panel, b?: BodyPlan, back = panel.home) {
    this.panel = panel
    this.back = back
    const flip = small('Flip view', () => this.stand.flip(), 'flip')
    const view = el(
      'div',
      { className: 'pip-viewpad' },
      flip,
      small('Zoom in', () => this.stand.zoom(0.78), 'add'),
      small('Zoom out', () => this.stand.zoom(1.285), 'minus'),
    )
    const alter = button('Rotate', () => this.select('rotate'), 'rotate')
    const erase = button('Remove', () => this.select('erase'), 'trash')
    alter.title = 'Tap a piece or press R while pointing at it'
    erase.title = 'Point at a piece and press X to remove it'
    alter.dataset.part = 'rotate'
    erase.dataset.part = 'erase'
    this.tools.append(alter, erase)
    const stage = el(
      'section',
      { className: 'pip-piece-view' },
      this.frame,
      this.tools,
      view,
      this.heading,
      this.hintBox,
    )
    const tray = el('div', { className: 'pip-tray' })
    const top = el(
      'header',
      {},
      small('Back', () => this.close(), 'back'),
      this.title,
      this.undo,
    )
    for (let i = 0; i < scaleNames.length; i++) {
      const tab = button(scale(i), () => this.change(i))
      tab.dataset.frame = String(i)
      this.size.append(tab)
    }
    for (const item of supply) {
      const btn = button(item.label, () => this.select(item.id))
      btn.setAttribute('aria-label', item.label)
      btn.dataset.part = item.id
      const image = el('i')
      draw(image, item.picture)
      btn.prepend(image)
      btn.append(el('small'))
      btn.title = item.desc
      this.options.append(btn)
    }
    this.slider.oninput = () => {
      const n = Number(this.slider.value)
      this.lengths[this.mode] = n
      this.output.textContent = lengthLabel(n)
    }
    const head = el('div', { className: 'pip-materials' }, el('b', {}, 'Parts'), this.usage)
    const specs = el('div', { className: 'pip-specs' }, this.load, this.hintFit)
    const body = el('section', { className: 'pip-stock' }, this.size, head, this.count, this.options, this.range)
    this.fresh.title = 'Start a new body with just the Heart. Undo brings the old one back.'
    const foot = el('div', { className: 'pip-confirm' }, this.fresh, this.keep, this.done)
    tray.append(top, body, moreBelow(body), specs, foot)
    this.root.append(stage, tray, this.shade)
    panel.show('editing', this.root, this.close)
    document.body.classList.add('pip-building')
    this.stand = new YardJack(panel.g.stage, this.frame, panel.book, b)
    this.select('brick')
    this.refresh()
    gestures(this)
  }
  draw() {
    this.picture.draw(this.panel.g.stage, this.stand, this.panel.g.clock)
    const name = this.stand.bearing
    if (this.heading.textContent !== name) this.heading.textContent = name
  }
  private select(id: string) {
    const item = supply.find(part => part.id === id)
    this.mode = id
    this.stand.clear()
    for (const b of this.root.querySelectorAll<HTMLButtonElement>('[data-part]'))
      b.setAttribute('aria-pressed', String(id === b.dataset.part))
    this.range.hidden = !item?.n
    if (item?.n) {
      this.slider.min = String(item.min)
      this.slider.max = String(item.max)
      this.slider.value = String(this.lengths[id] ?? item.n)
      this.output.textContent = lengthLabel(Number(this.slider.value))
      // On shorter screens this can otherwise stay hidden below the parts.
      this.range.scrollIntoView({ block: 'nearest' })
    }
    this.message = item?.desc ?? (id === 'rotate' ? 'Tap a piece to turn it 90°.' : 'Tap the piece you want to remove.')
    this.notify('')
  }
  private notify(note: string) {
    clearTimeout(this.timer)
    this.hintBox.classList.toggle('warn', !!note)
    this.hint.textContent = note || this.message
    if (note) this.timer = window.setTimeout(() => this.notify(''), 2650)
  }
  private change(action: 'undo' | 'clear' | number) {
    if (this.undo.disabled && action === 'undo') return
    if (action === this.stand.info.scale) return
    const why = this.stand.change(action)
    if (!why && action === 'clear') this.select('brick')
    this.notify(why)
    this.refresh()
  }
  private refresh() {
    const v = this.stand.info
    this.title.textContent = this.stand.original ? 'Rebuild ' + this.panel.book.who.name : 'New body'
    this.fresh.disabled = v.total === 1
    this.undo.disabled = !v.undo
    this.usage.textContent = v.total + ' / ' + v.budget + ' pieces'
    this.count.max = v.budget
    this.count.value = v.total
    this.count.ariaLabel = this.usage.textContent
    this.hintFit.textContent = v.note
    this.hintFit.classList.toggle('warn', !!v.trouble)
    this.load.textContent = v.stats
    this.done.disabled = !!v.trouble
    this.done.title = v.trouble || 'Fit this body and return to Green Isle'
    this.keep.disabled = v.total === 1
    for (const b of this.size.querySelectorAll('button'))
      b.setAttribute('aria-pressed', String(Number(b.dataset.frame) === v.scale))
    for (const [i, b] of this.options.querySelectorAll('button').entries()) {
      const part = supply[i],
        left = part.stock - (v.picks[part.id] || 0)
      b.querySelector('small')!.textContent = String(left)
      b.classList.toggle('empty', !left)
    }
  }
  place(x: number, y: number, apply = false, tool = this.mode, reverse = false) {
    this.hover = [x, y]
    const n = this.lengths[tool] ?? supply.find(s => s.id === tool)?.n ?? 0
    const why = this.stand.place(x, y, tool, n, apply, reverse)
    if (!apply) return
    this.notify(why)
    if (!why) {
      if (tool === 'erase') sound.pull()
      else sound.snap(1)
      this.refresh()
    }
  }
  unhover() {
    this.hover = undefined
    this.stand.clear()
  }
  key(e: KeyboardEvent) {
    if (!this.shade.hidden || (e.target instanceof HTMLInputElement && e.target.type !== 'range')) return
    const code = e.code
    if (e.altKey || e.ctrlKey || e.metaKey || e.repeat) return
    if (code === 'KeyR') {
      if (this.hover) this.place(...this.hover, true, 'rotate', e.shiftKey)
      else this.select('rotate')
    } else if (code === 'KeyZ') this.change('undo')
    else if (code === 'KeyX' || code === 'Delete' || code === 'Backspace') {
      if (this.hover) this.place(...this.hover, true, 'erase')
      else if (code !== 'KeyX') this.select('erase')
    } else if (/^Digit[0-9]$/.test(code)) this.select(supply[(+code[5] + 9) % 10].id)
    else return
    e.preventDefault()
  }
  private dismiss = () => {
    this.shade.hidden = true
    this.shade.replaceChildren()
    this.root.querySelectorAll('section,.pip-tray').forEach(e => e.removeAttribute('inert'))
    this.panel.sheet.querySelector('h2')?.focus({ preventScroll: true })
  }
  private confirm(title: string, ...kids: HTMLElement[]) {
    this.root.querySelectorAll('section,.pip-tray').forEach(e => e.setAttribute('inert', ''))
    this.warning.textContent = ''
    this.shade.hidden = false
    this.shade.replaceChildren(
      el(
        'section',
        { className: 'pip-ask', role: 'dialog', ariaLabel: title },
        el('h2', {}, title),
        ...kids,
        this.warning,
      ),
    )
    this.shade.querySelector('button')?.focus({ preventScroll: true })
  }
  private chooseName(wake: boolean) {
    const book = this.panel.book,
      d = this.stand.design,
      id = signature(d)
    const exists = book.shelf.find(r => r.id === id)
    if (wake && exists) {
      this.panel.wear(id, this.hint, true)
      return
    }
    const base = this.stand.original?.name.slice(0, 19) || 'Body'
    let next = base
    for (let i = 2; book.shelf.some(r => r.name.toLowerCase() === next.toLowerCase()); i++) next = base + ' ' + i
    const name = el('input', {
      maxLength: 24,
      value: exists?.name || next,
      ariaLabel: 'Body name',
      autocomplete: 'off',
    })
    const save = () => {
      const error = book.store(d, name.value)
      if (error) {
        this.warning.textContent = error
        return
      }
      if (wake) this.panel.wear(id, this.warning, true)
      else {
        this.panel.dispose()
        shelf(this.panel)
      }
    }
    name.onkeydown = e => {
      if (e.key === 'Enter' && !e.isComposing) {
        e.preventDefault()
        save()
      }
    }
    const desc = exists
      ? 'This body is already saved. You can change its name.'
      : this.stand.info.trouble
        ? 'You can finish this body later in My creatures.'
        : 'Your other bodies and lessons will stay with the Heart.'
    this.confirm(
      exists ? 'Saved body' : 'Name this body',
      name,
      el('p', {}, desc),
      el(
        'div',
        { className: 'pip-actions' },
        button('Cancel', this.dismiss),
        button(wake ? 'Save & wake' : exists ? 'Save name' : 'Save body', save, 'done', 'pip-call'),
      ),
    )
    name.focus({ preventScroll: true })
    name.select()
  }
  close = () => {
    if (!this.shade.hidden) {
      this.dismiss()
      return
    }
    if (!this.stand.dirty) {
      this.back()
      return
    }
    this.confirm(
      'Leave the workbench?',
      el('p', {}, 'Your edits haven’t been saved.'),
      el(
        'div',
        { className: 'pip-actions' },
        button('Keep building', this.dismiss),
        button('Discard edits', this.back, undefined, 'pip-danger'),
      ),
    )
  }
  dispose() {
    document.body.classList.remove('pip-building')
    clearTimeout(this.timer)
    this.picture.dispose()
    this.stand.dispose()
  }
}
