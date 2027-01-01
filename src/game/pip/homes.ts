import type { Group } from 'three'
import { availableSpots, denPlan, siteIssue, siteOf, type Plot } from '../../core/dens.ts'
import { HOMES, ROWS, rowsFor, type Home } from '../../core/pip-homes.ts'
import { clearHome, homeModel, plotShot } from '../../render/den-preview.ts'
import { el } from '../../ui/dom.ts'
import { page } from '../page.ts'
import type { Panel } from './station.ts'
import { alertLine, button, header, sheetPage, sign, small } from './tools.ts'
import './homes.css'

const quarter = Math.PI / 2

/** The house picker is a preview. Only Build here puts the real bricks in the world. */
export class Homes {
  private readonly panel: Panel
  private readonly view = el('div', { className: 'pip-lot', ariaLabel: 'Drag to look around the house' })
  private readonly choices = el('div', { className: 'pip-plans' })
  private readonly issue = alertLine()
  private readonly label = el('strong', { ariaLive: 'polite' })
  private readonly prev = small('Previous spot', () => this.next(-1), 'back')
  private readonly nextButton = small('Next spot', () => this.next(1), 'forward')
  private readonly rotate = button('Rotate', () => this.turn(1), 'rotate')
  private readonly build = button('Build here', () => this.place(), 'build', 'pip-call pip-new')
  private readonly frame = el(
    'div',
    { className: 'pip-lot-controls' },
    this.prev,
    this.label,
    this.nextButton,
    this.rotate,
  )
  private style: Home = 'keep'
  /** How high the walls are for the body that Pip has now. */
  private readonly rows: number
  /** What is wrong with every one of these homes for that body. */
  private readonly small: string
  private plots: Plot[] = []
  private plot?: Plot
  private index = 0
  private model?: Group
  private yaw = 0
  private pitch = 0.4

  constructor(panel: Panel) {
    this.panel = panel
    const fits = rowsFor(panel.friend.room)
    this.rows = fits || ROWS.least
    this.small = fits ? '' : panel.book.who.name + ' needs a larger home.'
    for (const style of Object.keys(HOMES) as Home[]) {
      const kit = this.plan(style).kit
      const btn = button(HOMES[style], () => this.select(style))
      btn.dataset.style = style
      btn.ariaLabel = HOMES[style]
      const art = page.thumbs?.assembly(
        'pip-home-' + style + this.rows,
        (assets, paint) => homeModel(assets, paint, kit),
        [0.5, 0.39, 1],
      )
      if (art) btn.prepend(art)
      btn.append(el('small', {}, kit.parts.length + ' pieces'), sign('done'))
      this.choices.append(btn)
    }
    const card = sheetPage(
      header('Starter homes', this.back, panel.close),
      [
        this.choices,
        el('p', {}, 'Build a home for ' + panel.book.who.name + ' with real pieces. You can change any brick later.'),
        this.frame,
      ],
      [this.issue, this.build],
    )
    const hint = el('span', { className: 'pip-lot-hint' }, sign('flip'), 'Drag to look around')
    this.view.append(hint)
    this.orbit()
    panel.show('plots', el('div', { className: 'pip-housing' }, this.view, card), this.back)
    this.select('keep')
  }

  private plan(style: Home) {
    return denPlan(this.panel.g.sim, style, 0, this.rows)
  }

  private orbit() {
    const view = this.view
    let x = 0,
      y = 0
    view.oncontextmenu = e => e.preventDefault()
    view.onpointerdown = e => {
      if (!e.isPrimary) return
      view.setPointerCapture(e.pointerId)
      x = e.clientX
      y = e.clientY
    }
    view.onpointermove = e => {
      if (!view.hasPointerCapture(e.pointerId)) return
      this.yaw -= (e.clientX - x) * 0.01
      this.pitch = Math.min(1.26, Math.max(0.14, this.pitch + (e.clientY - y) * 0.009))
      x = e.clientX
      y = e.clientY
    }
  }

  private select(style: Home) {
    const { g } = this.panel,
      s = g.sim
    const previous = this.plot
    this.style = style
    if (this.model) clearHome(this.model)
    this.model = homeModel(g.parts.assets, g.parts.materials, this.plan(style).kit)
    g.stage.scene.add(this.model)
    for (const button of this.choices.querySelectorAll('button'))
      button.setAttribute('aria-pressed', String(style === button.dataset.style))
    this.plots = availableSpots(s, style, s.character.pos, g.yaw, this.rows)
    if (previous && !siteIssue(s, style, previous, this.rows)) {
      this.plots = this.plots.filter(p => Math.hypot(p.x - previous.x, p.z - previous.z) >= 8)
      this.plots.unshift(previous)
      this.index = 0
      this.plot = previous
      this.refresh()
    } else {
      this.index = 0
      this.next(0)
    }
  }

  private next(step: number) {
    const n = this.plots.length
    this.index = n ? (this.index + step + n) % n : 0
    this.plot = this.plots[this.index]
    if (this.plot) {
      this.yaw = this.plot.turns * quarter + 0.43
      this.pitch = 0.4
    }
    this.refresh()
  }

  private turn(dir: number) {
    if (!this.plot) return
    this.plot = { ...this.plot, turns: (this.plot.turns + dir) & 3 }
    this.refresh()
  }

  private refresh() {
    const p = this.plot,
      n = this.plots.length,
      s = this.panel.g.sim
    this.label.textContent = n ? 'Spot ' + (this.index + 1) + ' of ' + n : 'No open spots'
    this.prev.disabled = this.nextButton.disabled = n < 2
    this.rotate.disabled = !p
    this.issue.textContent = this.small
      ? this.small
      : p
        ? siteIssue(s, this.style, p, this.rows)
        : 'Walk to a clear, flat patch of land and open Starter homes again.'
    this.build.disabled = !!this.issue.textContent
    this.view.classList.toggle('empty', !p)
    if (!this.model) return
    this.model.visible = !!p
    if (!p) this.panel.g.stage.camera.clearViewOffset()
    if (p) {
      this.model.position.copy(siteOf(s, p))
      this.model.rotation.y = p.turns * quarter
    }
  }

  private place() {
    const { g, commands, book, close } = this.panel,
      p = this.plot,
      style = this.style
    if (!p || this.build.disabled) return
    this.build.disabled = true
    g.together.do(
      { do: 'den', style, rows: this.rows, ...p },
      why => {
        if (why) {
          this.select(style)
          this.issue.textContent = why
          return
        }
        commands.placed(siteOf(g.sim, p), HOMES[style])
        close()
        if (!book.log.away) commands.watch(20)
      },
      () => true,
    )
  }

  camera() {
    const { g } = this.panel
    if (!this.model?.visible) return false
    const rect = this.view.getBoundingClientRect()
    if (!rect.width || !rect.height) return false
    const { min, max } = this.plan(this.style)
    plotShot(
      g.stage.camera,
      rect,
      this.model.position,
      this.yaw,
      this.pitch,
      Math.hypot(max.x - min.x, max.z - min.z),
      max.y,
    )
    g.eye.copy(g.stage.camera.position)
    g.figure.root.visible = false
    return true
  }

  key(e: KeyboardEvent) {
    if (e.metaKey || e.ctrlKey || e.altKey) return
    if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') this.next(e.code === 'ArrowLeft' ? -1 : 1)
    else if (e.code === 'KeyR') this.turn(e.shiftKey ? -1 : 1)
    else return
    e.preventDefault()
  }

  private back = () => {
    this.panel.dispose()
    this.panel.home()
  }

  dispose() {
    if (this.model) clearHome(this.model)
    this.model = undefined
    this.panel.g.stage.camera.clearViewOffset()
  }
}
