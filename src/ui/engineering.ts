import { DispatchDesk } from './engineering/dispatch.ts'
import type { Engineering, Project } from '../core/engineering.ts'
import { staff } from '../core/engineering/crew.ts'
import { loading } from './engineering/loading.ts'
import { Studs } from './engineering/studs.ts'
import { contracts } from '../core/engineering/contracts.ts'
import { jobs, type Job } from '../core/engineering/sites.ts'
import type { Run } from '../core/engineering/test-rig.ts'
import { el } from './dom.ts'
import { chart, briefing } from './engineering/chart.ts'
import { turning, edit } from './engineering/edit.ts'
import { div, click, icon, tool, text, type Images, type WorkshopUIEvents } from './engineering/labels.ts'
import { blueprint } from './engineering/plans.ts'
import { Viewer } from './engineering/replay.ts'
import { Gauges, result } from './engineering/telemetry.ts'

export type Screen = 'roam' | 'welcome' | 'chart' | 'brief' | 'edit' | 'run' | 'result' | 'review' | 'dispatch'
export type Near = Job | 'home' | 'table' | 'cranes' | null
export type Area = { x: number; y: number; w: number; h: number }

export class Workbench {
  private root = div('rw')
  private a: Images
  private on: WorkshopUIEvents
  cart?: ReturnType<typeof loading>
  viewer?: Viewer
  dispatch?: DispatchDesk
  private gauges?: Gauges
  private tip = div('rw-talk')
  private tally = text('')
  private area = div('rw-frame')
  readonly studs = new Studs()
  private orbit: HTMLDivElement
  readonly cancel: () => void
  private scene: Screen = 'roam'
  private last: Near = null
  private seen = -1
  private box: Area | null = null
  private pending = new ResizeObserver(() => {
    this.box = null
  })
  constructor(a: Images, on: WorkshopUIEvents) {
    this.a = a
    this.on = on
    const gestures = turning(on)
    this.orbit = gestures.pane
    this.cancel = gestures.cancel
    document.body.classList.add('rivet')
    document.getElementById('ui')!.append(this.root)
    this.pending.observe(this.root)
    this.pending.observe(this.area)
    this.pending.observe(this.orbit)
  }
  get framing() {
    if (this.box) return this.box
    const r = (this.scene === 'edit' ? this.orbit : this.area).getBoundingClientRect()
    return (this.box =
      r.width === 0 ? { x: 0, y: 0, w: innerWidth, h: innerHeight } : { x: r.left, y: r.top, w: r.width, h: r.height })
  }
  private close() {
    return tool('Explore island', 'close', this.on.explore)
  }
  draw(scene: Screen, state: Engineering, job: Job, index: number, canStop: boolean) {
    const { root, on, a } = this
    this.cancel()
    // The notes put everything under them out of reach, and these three outlast the screen that the notes lay on.
    this.orbit.inert = this.studs.root.inert = this.area.inert = false
    this.scene = scene
    this.box = null
    this.dispatch = undefined
    this.gauges = undefined
    this.cart = undefined
    this.viewer = undefined
    this.area.replaceChildren()
    root.dataset.screen = scene
    document.body.classList.toggle('working', scene !== 'roam')
    const delivery = job === 'delivery' && scene === 'edit'
    document.body.classList.toggle('loading-cart', delivery)
    root.replaceChildren()
    if (scene === 'roam') {
      this.last = null
      this.seen = -1
      this.tip.replaceChildren()
      root.append(click('rw-jobs', on.map, icon('map'), text('Jobs'), this.tally, el('kbd', {}, 'M')), this.tip)
      return
    }
    if (scene === 'dispatch') {
      this.dispatch = new DispatchDesk(on)
      this.dispatch.update(state.freight, index)
      root.append(this.area, this.dispatch.root, tool('Close crane controls', 'close', on.explore))
      return
    }
    if (scene === 'chart') {
      root.append(chart(state, a, on))
      return
    }
    const p = state.at(job)
    if (delivery) {
      this.cart = loading(p, on)
      root.append(this.cart.root)
      return
    }
    const tops = div('rw-nav', click('rw-jobs', on.map, icon('map', 20), text('All jobs')), this.close())
    if (scene === 'review' || scene === 'run') {
      const reset = tool('Reset camera (R)', 'reset', on.recenter)
      const bar = div(
        'rw-camera',
        reset,
        tool('Zoom in', 'plus', () => on.zoom(-0.15)),
        tool('Zoom out', 'less', () => on.zoom(0.15)),
      )
      this.orbit.replaceChildren(div('rw-turn-tip', icon('turn', 18), text('Drag to look around')), bar)
      root.append(this.orbit)
    }
    if (scene === 'review') {
      this.viewer = new Viewer(job, state.film(job), on.results)
      root.append(this.viewer.root)
      return
    }
    if (scene === 'run') {
      this.gauges = new Gauges(job, canStop, on)
      root.append(this.gauges.root, this.close())
      return
    }
    if (scene === 'edit') {
      this.orbit.replaceChildren(
        div('rw-spin', icon('turn', 20), text('Drag to turn')),
        div(
          'rw-magnify',
          tool('Zoom out', 'less', () => on.zoom(0.15)),
          tool('Zoom in', 'plus', () => on.zoom(-0.15)),
        ),
      )
      const dots = this.studs.start(job, p.design, index, on.select)
      root.append(dots, this.orbit, edit(a, job, p.design, index, on), tops)
    } else {
      const card =
        scene === 'result'
          ? result(a, job, p.run!, p.design, state.complete, on)
          : briefing(state, scene === 'welcome' ? null : job, a, on)
      if (scene === 'result' && state.film(job).ready)
        this.area.append(click('rw-jobs rw-watch', on.replay, icon('replay', 18), 'Slow replay'))
      root.append(this.area, card, scene === 'result' ? tops : this.close())
    }
  }
  primary() {
    this.root.querySelector<HTMLButtonElement>('.rw-primary')?.click()
  }
  notes(job: Job, p: Project) {
    this.root.append(blueprint(this.a, job, p, this.on.notes, this.on.recall))
    for (const el of this.root.children)
      if (el instanceof HTMLElement && !el.classList.contains('rw-fog')) el.inert = true
    this.root.querySelector<HTMLButtonElement>('.rw-plan .rw-primary')?.focus({ preventScroll: true })
  }
  live(j: Job, r: Run) {
    this.gauges?.update(j, r)
  }
  nearby(who: Near, state: Engineering) {
    if (state.completed !== this.seen) {
      this.seen = state.completed
      this.tally.textContent = state.completed + '/' + jobs.length
    }
    if (who === this.last) return
    this.last = who
    if (who === null) {
      this.tip.replaceChildren()
      return
    }
    if (who === 'cranes') {
      this.tip.replaceChildren(click('rw-invite', this.on.cranes, el('kbd', {}, 'E'), icon('crane', 20), 'Run cranes'))
      return
    }
    if (who === 'table') {
      this.tip.replaceChildren(click('rw-invite', this.on.map, el('kbd', {}, 'E'), icon('map', 19), 'See all jobs'))
      return
    }
    const name = who === 'home' ? 'Rivet' : staff[contracts[who].giver].short
    const button = click(
      'rw-invite',
      who === 'home' ? this.on.home : () => this.on.visit(who),
      el('kbd', {}, 'E'),
      icon('wrench', 19),
      'Talk to ' + name,
    )
    this.tip.replaceChildren(button)
  }
}
