import { controls } from '../core/engineering/freight.ts'
import { Vector3, type PerspectiveCamera } from 'three'
import type { Engineering } from '../core/engineering.ts'
import { Jig } from '../core/engineering/jig.ts'
import { cost, needed } from '../core/engineering/contracts.ts'
import { station } from '../core/engineering/layout.ts'
import { benches, sites, point, type Job } from '../core/engineering/sites.ts'
import { Workbench, type Screen, type Near } from '../ui/engineering.ts'
import type { Images } from '../ui/engineering/labels.ts'
import { sound, ui, wardrobe } from './page.ts'
import type { Game } from './game.ts'
import { WorksShot, type Needs as WorksShotNeeds } from './works-shot.ts'
import { Asking, workshop } from './workshop/asking.ts'
import { press } from './workshop/keys.ts'
import { prompt } from './workshop/near.ts'
import { Prizes } from './workshop/prizes.ts'
import { RunSounds } from './workshop/run-sounds.ts'

/** What this needs of the game. */
type Needs = Readonly<
  Pick<
    Game,
    | 'board'
    | 'builder'
    | 'clock'
    | 'dressing'
    | 'emotes'
    | 'input'
    | 'lock'
    | 'playing'
    | 'setBuilding'
    | 'sim'
    | 'stage'
    | 'together'
    | 'toolbox'
    | 'touch'
    | 'works'
  >
> &
  Pick<Game, 'fly' | 'pitch' | 'yaw'>
/** And what its parts need, which it only hands on. */
type Whole = Needs & WorksShotNeeds

/** A bench belongs to a place, never to a player. Only this camera and the choice of tray are private. */
export class Workshop {
  readonly game: Needs
  readonly state: Engineering
  readonly desk: Workbench
  readonly shot: WorksShot
  readonly asking = new Asking(this)
  private readonly prizes: Prizes
  private readonly sounds = new RunSounds()
  scene: Screen = 'roam'
  job: Job = 'jump'
  near: Near = null
  joined: Job | null = null
  index = 0
  private seen = -1
  private book = ''
  private begun = false
  private marker = -1
  private completedAt = 0
  tips = false
  private fromBench = false
  jig?: Jig
  get version() {
    return this.seen
  }
  private layOut() {
    const g = this.game
    const hand = this.job === 'delivery' && this.scene === 'edit'
    const first = !this.jig
    if (hand !== !!this.jig) g.stage.workLight(hand)
    this.jig?.dispose()
    this.jig = undefined
    if (!hand) {
      if (!first) {
        g.toolbox.slot = -1
        g.builder.straighten()
        g.setBuilding(false)
      }
      return
    }
    const p = this.project
    this.jig = new Jig(g.sim.build.rapier, p.design, g.together.myId)
    if (first) {
      g.builder.straighten()
      this.shot.release()
      g.setBuilding(true)
    }
    g.board.newCart(this.jig, first)
    g.toolbox.showSlots()
    if (!first) sound.tides?.workshop.effect('fit', 0.57)
  }
  testCart() {
    if (this.jig) this.asking.change('test')
  }
  constructor(game: Whole, a: Images) {
    this.game = game
    this.state = game.sim.engineering!
    this.prizes = new Prizes(this.state)
    this.desk = new Workbench(a, {
      cranes: () => this.cranes(),
      tower: i => this.tower(i),
      route: b => this.route(b),
      replay: () => {
        if (this.project.run?.done && this.state.film(this.job).ready) this.enter('review')
      },
      results: () => this.back(),
      rewards: () => this.rewards(),
      notes: () => {
        sound.tick()
        this.tips = !this.tips
        this.redraw()
      },
      first: () => this.next(),
      map: () => this.map(),
      home: () => this.welcome(),
      visit: j => this.visit(j),
      explore: () => this.explore(),
      build: () => this.build(),
      test: () => this.asking.change('test'),
      abort: () => this.asking.change('abort'),
      undo: () => this.asking.change('undo'),
      clear: () => this.asking.change('clear'),
      recall: () => {
        this.tips = false
        this.asking.change('recall')
        this.redraw()
      },
      select: n => {
        sound.tick()
        this.index = n
        this.redraw()
      },
      preview: n => this.preview(n),
      fit: n => this.asking.fit(n),
      orbit: (x, y) => this.shot.orbit(x, y, this.scene !== 'edit'),
      zoom: v => this.shot.zoom(v, this.scene !== 'edit'),
      recenter: () => this.shot.follow(),
      next: () => this.next(),
      again: () => this.build(),
    })
    this.shot = new WorksShot(game, this.desk)
  }
  get open() {
    return this.scene !== 'roam'
  }
  get hearing() {
    if (this.scene === 'dispatch') {
      const index = this.index
      return { job: this.job, run: null, sail: false, crane: { index, phase: this.state.freight.arms[index].phase } }
    }
    if (this.scene !== 'run' && this.scene !== 'edit' && this.scene !== 'brief') return
    return {
      job: this.job,
      sail: this.job === 'egg' && !!this.project.design[4],
      run: this.scene === 'run' ? this.state.shown(this.job) : null,
    }
  }
  get project() {
    return this.state.at(this.job)
  }
  start() {
    if (this.begun) return
    this.begun = true
    if (benches.some(j => this.state.at(j).stars || cost(j, this.state.at(j).design))) this.map()
    else this.welcome()
  }
  arrive() {
    this.prizes.arrive()
  }
  private rewards() {
    this.enter('roam')
    this.shot.release()
    wardrobe.showOutfits()
    this.game.dressing.dress(true)
  }
  redraw() {
    const { job, index, scene, game, project: p } = this
    game.works!.preview = null
    this.seen = p.version
    game.works!.focus = ['roam', 'chart', 'welcome', 'dispatch'].includes(scene) ? null : job
    game.works!.parked = scene !== 'run' && scene !== 'result' && scene !== 'review'
    this.layOut()
    this.desk.draw(scene, this.state, job, index, !game.together.myId || game.together.myId === p.driver)
    this.desk.cart?.choose(game.toolbox.slot, game.board.removing)
    game.works!.review = this.desk.viewer?.step(game.clock) ?? null
    if (scene === 'edit' && this.tips) this.desk.notes(job, p)
  }
  private enter(which: Screen) {
    const g = this.game
    if (this.joined && (['welcome', 'roam', 'chart', 'dispatch'].includes(which) || this.joined !== this.job)) {
      g.together.do(workshop('leave', this.joined))
      this.joined = null
    }
    if (this.scene === 'brief') sound.tides?.hush()
    this.tips = false
    this.shot.follow()
    this.scene = which
    g.fly = null
    g.touch.drop()
    g.input.keys.clear()
    g.input.buttons.fill(false)
    g.emotes.stop()
    if (this.open) {
      ui.wheel.close()
      g.input.releasePointer()
    }
    this.redraw()
  }
  cranes() {
    if (!this.state.freight.available) return
    this.fromBench = this.scene === 'brief'
    if (this.fromBench) {
      const pos = point(sites.lift, controls.x, 0, controls.z)
      this.travel(
        point({ ...pos, yaw: controls.yaw }, this.game.together.myId % 2 ? 0.821 : -0.821, 0.38, 2.95),
        controls.yaw,
      )
    }
    this.job = 'lift'
    this.index = 0
    sound.tick()
    this.enter('dispatch')
  }
  tower(i: number) {
    if (i === this.index) return
    sound.tick()
    this.index = i
    this.desk.dispatch?.update(this.state.freight, i)
  }
  route(bay: number) {
    const freight = this.state.freight,
      arm = freight.arms[this.index]
    if (this.scene !== 'dispatch' || arm.pickup === bay) return
    this.game.together.do({ do: 'dispatch', crane: this.index, bay, stop: arm.stop, version: arm.version }, why => {
      if (!why && !sound.tides?.workshop.effect('socket', 0.38)) sound.tick()
    })
  }
  explore() {
    if (this.scene === 'dispatch' && this.fromBench) {
      this.visit('lift')
      return
    }
    this.enter('roam')
    this.game.lock()
  }
  map() {
    sound.tick()
    this.enter('chart')
  }
  private travel(v: { x: number; y: number; z: number }, yaw: number) {
    const g = this.game,
      c = g.sim.character
    c.teleport(new Vector3().copy(v))
    c.yaw = g.yaw = yaw
    g.pitch = -0.19
  }
  welcome() {
    this.travel({ x: [0, -1.65, 1.65, 2.9][this.game.together.myId % 4], y: 3.01, z: 6.81 }, 0)
    this.enter('welcome')
  }
  private next() {
    const next = this.state.next
    if (next) this.visit(next)
    else this.welcome()
  }
  visit(job: Job) {
    const place = station(job)
    this.job = job
    const offset = this.game.together.myId % 4
    this.travel(point(place, [1.37, -1.37, 2.36, -2.36][offset], 0.4, 5.28), place.yaw)
    this.shot.reset(job)
    this.index = 0
    this.asking.selectAfter = -1
    sound.tick()
    this.enter('brief')
    if (job === 'rescue') sound.tides?.say('captain-finn', 'done')
    this.game.together.do(workshop('join', job))
    this.joined = job
    if (this.project.run?.done === false) this.watch()
  }
  private build() {
    sound.tick()
    const next = needed(this.job, this.project.design)
    this.index = next < 0 ? this.index : next
    this.enter('edit')
  }
  preview(n: number) {
    const w = this.game.works!
    if (!n || this.asking.stepping || this.scene !== 'edit' || this.tips || this.project.version !== this.seen) {
      w.preview = null
      return
    }
    const d = this.project.design.slice()
    d[this.index] = n
    w.preview = d
  }
  back() {
    if (!this.open) return false
    if (this.tips) {
      this.tips = false
      this.redraw()
      return true
    }
    if (this.scene === 'review') {
      this.enter(this.project.run?.done ? 'result' : 'edit')
      return true
    }
    if (this.scene === 'run' || this.scene === 'welcome' || this.scene === 'chart' || this.scene === 'dispatch')
      this.explore()
    else this.map()
    return true
  }
  key(code: string) {
    return press(this, code)
  }
  camera(c: PerspectiveCamera, dt: number) {
    if (this.jig) return false
    return this.shot.camera(c, dt, this.scene, this.job, this.index)
  }
  pause() {
    this.desk.cancel()
    this.shot.release()
  }
  private watch() {
    this.marker = -1
    this.completedAt = 0
    this.sounds.begin()
    this.enter('run')
  }
  private track() {
    const r = this.state.shown(this.job)
    if (!r) {
      this.build()
      return
    }
    if (!r.done && this.completedAt) this.watch()
    this.desk.live(this.job, r)
    this.sounds.follow(this.job, r)
    if (!r.done) return
    if (!this.completedAt) {
      this.completedAt = this.game.clock
      this.sounds.end(this.job, r)
    }
    if (this.game.clock - this.completedAt > 0.72) this.enter('result')
  }
  update() {
    this.prizes.honor()
    if (!this.game.playing) return
    const { scene, state, project: p } = this
    if (scene === 'roam') {
      this.near = this.game.fly ? null : prompt(this.game.sim.character.pos, state.freight.available)
      this.desk.nearby(this.near, state)
      return
    }
    if (scene === 'dispatch') {
      this.desk.dispatch?.update(state.freight, this.index)
      return
    }
    if (scene === 'chart' || scene === 'welcome') {
      if (this.marker === state.revision) return
      this.marker = state.revision
      const book = benches.map(j => state.at(j).version).join()
      if (this.book !== book) {
        this.book = book
        this.redraw()
      }
      return
    }
    if (scene === 'run') {
      this.track()
      return
    }
    if (p.run?.done === false) {
      this.watch()
      return
    }
    if (scene === 'review') {
      if (!p.run?.done || this.seen !== p.version || !state.film(this.job).ready)
        this.enter(p.run?.done ? 'result' : 'edit')
      else this.game.works!.review = this.desk.viewer!.step(this.game.clock)
      return
    }
    if (this.seen === p.version) {
      this.desk.cart?.choose(this.game.toolbox.slot, this.game.board.removing)
      return
    }
    if (scene === 'result' && !p.run) {
      this.build()
      return
    }
    if (this.asking.selectAfter === this.seen) {
      const next = needed(this.job, p.design)
      if (next >= 0) this.index = next
      else if (this.job === 'lift' && this.index < 3)
        this.index = p.design.slice(0, 4).indexOf(0) < 0 ? this.index : p.design.slice(0, 4).indexOf(0)
    }
    this.asking.selectAfter = -1
    this.redraw()
  }
}
