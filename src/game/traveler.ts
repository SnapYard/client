import { Vector3 } from 'three'
import { openHere, outOfDate } from './store.ts'
import { exists, playYard } from './realm.ts'
import { spareWheel, sit, dismount, reinsHint } from './companion.ts'
import { words } from '../ui/device.ts'
import { onMainland } from '../core/dens.ts'
import { studsAt } from '../core/underfoot.ts'
import { legible } from '../core/thought-range.ts'
import { ahead } from '../render/ahead.ts'
import { Listener } from '../render/shallows.ts'
import type { Sanctuary } from '../core/sanctuary.ts'
import { Reunion, Watching, finishes, returning, call, chirp, type Passport } from '../../heart/facade.mjs'
import { SHORE } from '../core/edge.ts'
import { BEAT } from '../core/emotes.ts'
import { WATER_LEVEL } from '../core/water.ts'
import './traveler.css'
import { knowsHeart } from './heart-news.ts'
import { Panel, type Needs as PanelNeeds } from './pip/station.ts'
import { ruby } from './pip/tools.ts'
import { el } from '../ui/dom.ts'
import type { Game } from './game.ts'
import { map, ui, sound } from './page.ts'

/** What this needs of the game. */
export type Needs = Readonly<
  Pick<
    Game,
    | 'building'
    | 'choosing'
    | 'dressing'
    | 'figure'
    | 'fly'
    | 'input'
    | 'lock'
    | 'people'
    | 'pitch'
    | 'playing'
    | 'save'
    | 'setBuilding'
    | 'showroom'
    | 'sim'
    | 'stage'
    | 'together'
    | 'toolbox'
    | 'touch'
    | 'view'
    | 'yard'
    | 'yaw'
  >
> &
  PanelNeeds

/** Only the owner simulates the companion. Visitors see a moving drawing. */
export class Traveler {
  private g: Needs
  private unwatch?: () => void
  private friend?: Reunion
  private book?: Passport
  private button = el('button', { hidden: true, className: 'pip-home' }, ruby(), el('span'), el('kbd', {}, 'I'))
  private panel?: Panel
  private arrival?: { at: Vector3; step: number; title: string }
  private tool = el(
    'button',
    { type: 'button', className: 'pip-brick', title: 'Heart Brick · Rebuild your companion', ariaLabel: 'Heart Brick' },
    ruby(),
    el('span', {}, 'Heart Brick'),
  )
  private sheet = el('dialog', { className: 'pip-sheet' })
  private playing = false
  private guest = false
  private watching?: Watching
  private readonly banner = el('div', { className: 'pip-banner', hidden: true, role: 'status' })
  private readonly thought = el('div', { className: 'pip-thought', hidden: true })
  private readonly at = new Vector3()
  private lastVisit = 0
  private previous = ''
  private lastNote = ''
  private next = 0
  private peek = false
  private peekingTill = 0
  private visits: { id: number; x: number; y: number; z: number }[] = []
  private chirp = (seed: number, mass: number, kind: string) =>
    sound.callCompanion((ctx, out) => chirp(ctx, out, seed, mass, ctx.currentTime + 0.012, kind, 0.63))
  private listener: Listener
  /** What Pip is drawn with, for the game to take in with all the rest: the haze has to be known by then. */
  readonly materials = finishes
  constructor(g: Needs, site: Sanctuary) {
    this.g = g
    this.listener = new Listener(g.stage.scene, site)
    this.button.onclick = () => this.menu()
    this.tool.onclick = () => {
      if (!this.book || !this.friend || this.friend.riding || this.guest || !g.playing) return
      ui.closePanel()
      this.menu(true)
    }
    this.sheet.addEventListener('keydown', e => {
      if (!this.open) return
      e.stopPropagation()
      const text = e.target instanceof HTMLInputElement && e.target.type === 'text'
      if (e.code === 'Escape' || (e.code === 'KeyI' && !text)) {
        e.preventDefault()
        if (!e.repeat) this.panel?.escape()
      } else if (this.panel?.homes) this.panel.homes.key(e)
      else this.panel?.bench?.key(e)
    })
    this.sheet.oncancel = e => {
      e.preventDefault()
      this.panel?.escape()
    }
    this.sheet.onclose = () => {
      if (this.sheet.open) return
      this.panel?.dispose()
      this.panel = undefined
      this.sheet.replaceChildren()
      if (g.playing && !g.choosing) g.lock()
    }
    this.sheet.onclick = e => {
      if (e.target === this.sheet) this.panel?.escape()
    }
    document.body.append(this.button, this.sheet, this.banner, this.thought)
    window.addEventListener('pagehide', () => this.book?.log.visit())
  }
  owns(c: Parameters<Reunion['owns']>[0]) {
    return this.friend?.owns(c)
  }
  get open() {
    return this.sheet.open
  }
  /** The name of a companion that is home and whose Heart opens at a press now, or nothing. */
  get home() {
    return this.button.hidden || this.open || this.friend?.riding ? undefined : this.book?.who.name
  }
  /** Whether the adventure is behind this player. A visitor's own is not known here. */
  get finished() {
    return !!this.book
  }
  safePlace() {
    const start = this.friend?.riding && this.friend.home
    return start ? [start.x, start.y, start.z] : undefined
  }
  depart() {
    const sim = this.g.sim
    this.panel?.dispose()
    this.panel = undefined
    this.arrival = undefined
    this.tool.remove()
    this.unwatch?.()
    this.unwatch = undefined
    if (this.friend?.riding) dismount(this.g, this.friend, true)
    this.friend?.dispose()
    this.book?.log.visit()
    this.watching?.dispose()
    this.watching = undefined
    this.g.figure.gesture = undefined
    const visitorView = this.g.people.figure(0)
    if (visitorView) visitorView.gesture = undefined
    sim.companion = undefined
    sim.companionPose = undefined
    const host = sim.others.get(0)
    if (host) host.saddle = undefined
    this.g.view.pet.rest()
    this.book = this.friend = undefined
    this.button.hidden = this.thought.hidden = this.banner.hidden = true
    this.playing = this.peek = false
    this.peekingTill = 0
    if (this.open) this.sheet.close()
  }
  begin() {
    const g = this.g
    this.depart()
    this.playing = true
    this.guest = !!g.together.guest
    if (this.guest) {
      this.watching = new Watching(g.stage.scene, this.chirp)
      return
    }
    let storage
    try {
      storage = localStorage
    } catch {
      /* A preview can run without storage. */
    }
    const realm = openHere()
    const book = returning(storage, playYard, realm, () => exists(realm) && !outOfDate(g.sim.terrain.island.id))
    if (!book) return
    this.book = book
    ui.heartTool(this.tool)
    this.lastVisit = g.sim.time
    const name = book.who.name
    this.button.querySelector('span')!.textContent = name
    this.sheet.ariaLabel = name + ' · Companion'
    this.button.ariaLabel = 'Companion · ' + name
    const build = g.sim.build,
      events = build.listeners
    const onBuild: (typeof events)[number] = e => {
      if (e.type !== 'place' || e.part.kept || e.part.of != null || (e.by && e.by !== g.together.myId)) return
      const part = e.part
      if (part.links[0]?.group.fixed)
        this.friend?.noticeBlock(e.pos, () => build.parts.get(part.id) === part && part.links[0].group.fixed)
    }
    events.push(onBuild)
    this.unwatch = () => {
      const i = events.indexOf(onBuild)
      if (i >= 0) events.splice(i, 1)
    }
    this.create(book)
  }
  private traveling() {
    const { character: c, courses } = this.g.sim
    return !!(c.seat || c.roost?.riding || c.perch?.riding || courses.run || c.gliding || c.flying)
  }
  // Test current controls, independent of the last frame's HUD and whether
  // a body has found enough floor space. I also works mid-summon.
  private available() {
    const g = this.g
    return (
      g.playing &&
      (!g.choosing || this.open) &&
      !map.isOpen &&
      !ui.panelOpen &&
      !g.fly &&
      !g.dressing.mirror &&
      !g.showroom.active &&
      (this.open || this.friend?.riding || !this.traveling())
    )
  }
  private create(book: Passport) {
    const g = this.g,
      sim = g.sim,
      c = sim.character
    this.friend?.dispose()
    const friend = (this.friend = new Reunion(
      {
        r: sim.build.rapier,
        physics: sim.physics,
        water: WATER_LEVEL,
        shore: SHORE,
        collider: c.collider,
        figures: sim.build.figures,
        scene: g.stage.scene,
        chirp: this.chirp,
        studs: (c, x, y, z) => studsAt(sim, c, x, y, z),
        mainland: at => onMainland(sim, at),
        shelterPart: col => {
          const part = sim.build.byCollider.get(col.handle)?.part
          return !!part && part.of == null && !part.kept
        },
      },
      book,
      book.pick,
    ))
    c.joins()
    this.peek = false
    this.peekingTill = 0
    this.previous = ''
    this.next = 0
    this.lastNote = this.banner.textContent = this.thought.textContent = ''
    sim.companionPose = all => friend.post(all)
    sim.companion = () => {
      if (sim.steps % 12 === 0) {
        friend.watch(sim.emotes.playing.get(0), sim.time, BEAT, g.building)
        this.visits = []
        for (const [id, v] of sim.others) {
          if (v.seat || v.swimming || v.flying) continue
          this.visits.push({ id, x: v.pos.x, y: v.pos.y, z: v.pos.z })
        }
      }
      const input = sim.input
      const at = friend.step(
        c.pos,
        c.yaw,
        Math.hypot(c.vel.x, c.vel.z) > 0.42,
        !!this.panel?.bench || this.traveling(),
        this.visits,
        friend.riding
          ? {
              x: input.x,
              z: input.z,
              up: input.jump,
              down: g.input.keys.has('ShiftLeft') || g.input.keys.has('ShiftRight'),
            }
          : undefined,
      )
      if (at?.rescue) {
        dismount(g, friend, true)
        this.note('Back on land together.')
      } else if (at) sit(g, at)
    }
  }
  show() {
    const g = this.g,
      sim = g.sim,
      cam = g.stage.camera
    if (g.playing && (!this.playing || this.guest !== !!g.together.guest)) this.begin()
    const f = this.friend,
      book = this.book,
      guest = g.together.guest
    if (g.playing && this.listener.sync(sim, !!book && !g.together.shared, () => g.yard.clearShallows()) && book && f)
      sound.callCompanion((ctx, out) => call(ctx, out, book.who.seed, f.mass, ctx.currentTime + 0.063, true, 0.39))
    if (this.watching && guest) {
      const host = sim.others.get(0)
      const aboard = this.watching.paint(
        sim.time,
        sim.character.pos,
        cam.position,
        guest.moving.portrait,
        guest.moving.companion.at(sim.time),
      )
      const figure = g.people.figure(0)
      if (figure) figure.gesture = this.watching.reach
      if (host) host.saddle = aboard ? { riding: true, bank: 0, nose: 0 } : undefined
    }
    if (!book || !f) return
    // Wait for Rapier to include the kit in its scene queries. Pip still
    // has to fit, find an entrance and walk inside under its own power.
    if (this.arrival && sim.steps >= this.arrival.step) {
      const { at, title } = this.arrival
      this.arrival = undefined
      const why = f.moveIn(at)
      this.note(title + (why ? ' is built. ' + why : ' is now home to ' + book.who.name + '.'))
      g.save()
    }
    if (sim.time - this.lastVisit >= 48) {
      this.lastVisit = sim.time
      book.log.visit()
    }
    this.button.hidden = !this.available()
    this.tool.hidden = f.riding
    this.button.classList.toggle('pip-away', book.log.away)
    if (g.playing) f.paint(sim.time, sim.character.pos, cam.position, g.view.pet.on)
    g.figure.gesture = f.reach
    if (this.button.hidden || f.stowed || this.open) {
      this.banner.hidden = this.thought.hidden = true
      this.next = 0
      return
    }
    this.notice(f, book)
  }
  private notice(f: Reunion, book: Passport) {
    const g = this.g,
      now = g.sim.time
    if (now >= this.next) {
      this.next = now + 0.12
      const s = f.status
      if (this.previous !== s.activity) {
        if ((s.activity === 'asleep' || s.activity === 'delivered' || s.message) && now < this.peekingTill)
          this.peekingTill = now + 2.55
        if (s.activity === 'reunion' && !g.building && !g.sim.input.x && !g.sim.input.z) this.peekingTill = now + 5.68
        this.previous = s.activity
      }
      const note = f.riding
        ? reinsHint(s)
        : s.message
          ? (s.message.startsWith(book.who.name) ? '' : book.who.name + '  ·  ') + s.message
          : this.peek
            ? words(
                'Watching ' + book.who.name + '   ·   Walk to return',
                'Watching ' + book.who.name + '   ·   Move to return',
              )
            : ''
      if (note !== this.lastNote) {
        this.lastNote = note
        this.banner.textContent = note
      }
      const thoughts: Record<string, string> = {
        roam: 'Let’s explore!',
        peek: 'Oh, hi…',
        look: 'Hmm…',
        inspect: 'You made this?',
        investigate: 'What’s that?',
        dance: '♫',
        stay: 'Staying here',
        bed: 'Going home',
        asleep: 'Z z z',
        delivered: 'Again?',
        fetch: 'I see it!',
        return: 'Got it!',
        hide: 'Who’s there?',
        reunion: 'I missed you!',
        greet: 'Hello!',
        cuddle: '♥',
      }
      const say = s.message
        ? ''
        : s.yielding
          ? 'After you!'
          : s.route === 'searching'
            ? 'Hmm…'
            : s.route === 'detour'
              ? 'This way!'
              : s.mood === 'confused'
                ? '?'
                : thoughts[s.activity] || ''
      if (say !== this.thought.textContent) this.thought.textContent = say
    }
    this.banner.hidden = !this.lastNote
    const thought = this.thought,
      p = this.at.copy(f.position),
      plain = legible(p.distanceTo(g.stage.camera.position))
    p.y += f.height + 0.38
    p.project(g.stage.camera)
    thought.hidden = !plain || !thought.textContent || !ahead(p) || Math.abs(p.x) > 0.86 || Math.abs(p.y) > 0.8
    thought.style.opacity = String(plain)
    if (!thought.hidden)
      thought.style.transform =
        'translate(' +
        Math.round((p.x + 1) * innerWidth * 0.5) +
        'px,' +
        Math.round((1 - p.y) * innerHeight * 0.5) +
        'px) translate(-50%,-100%)'
  }
  get sidebar() {
    if (
      !this.open ||
      this.panel?.bench ||
      this.friend?.riding ||
      this.friend?.stowed ||
      this.g.building ||
      innerWidth < 950
    )
      return 0
    return 1 - this.sheet.getBoundingClientRect().left / innerWidth
  }
  get focus() {
    const f = this.friend,
      g = this.g
    if (!f || f.stowed || f.riding || g.building || this.button.hidden) return
    if (g.sim.input.x || g.sim.input.z) {
      this.peek = false
      this.peekingTill = 0
    }
    return this.peek || (this.open && !this.panel?.bench && innerWidth >= 950) || g.sim.time < this.peekingTill
      ? {
          p: f.position,
          scale: f.height,
          extent: f.extent,
          wheel: f.target,
          returning: this.previous === 'return',
          sleeping: this.previous === 'asleep',
          cuddle: this.previous === 'cuddle' || this.previous === 'reunion',
          door: f.door,
          home: this.previous === 'asleep' || this.previous === 'bed',
        }
      : undefined
  }
  /** Whether the view is on the companion, which it never is while we build, walk or ride. */
  get watched() {
    return !!this.focus
  }
  private note(why: string) {
    if (why) ui.toast(why, 4)
  }
  toss(spare = false) {
    const f = this.friend,
      g = this.g
    if (!f || f.riding || (f.stowed && !f.settled) || !g.playing || map.isOpen || ui.panelOpen || g.fly) return
    const loose = spare ? spareWheel(g) : undefined
    if (spare && !loose) return this.note('Place a loose wheel within 13 m of you.')
    const why = f.throw(g.sim.character.pos, g.yaw, g.pitch, loose)
    this.note(why)
    if (!why) {
      if (g.building) g.setBuilding(false)
      this.peekingTill = g.sim.time + 24
    }
  }
  get airworthy() {
    return this.friend?.flies
  }
  controls(code: string) {
    const f = this.friend
    if (!f?.riding) return false
    if (code === 'KeyF') {
      dismount(this.g, f)
      return true
    }
    return !['KeyI', 'KeyM', 'Escape'].includes(code)
  }
  homeCamera() {
    return this.open && !!this.panel?.homes?.camera()
  }
  drawBench() {
    if (!this.panel?.bench || !this.open) return false
    this.panel.bench.draw()
    return true
  }
  menu(fromPieces = false) {
    const { g, friend, book } = this
    if (!friend || !book || this.guest || (!fromPieces && !this.available()) || this.open) return
    knowsHeart()
    g.input.releasePointer()
    g.input.keys.clear()
    g.input.buttons.fill(false)
    g.touch.drop()
    const panel = (this.panel = new Panel(g, book, friend, this.sheet, {
      watching: this.peek || this.peekingTill > g.sim.time,
      watch: seconds => {
        if (g.building) g.setBuilding(false)
        if (seconds) {
          if (!this.peek) this.peekingTill = g.sim.time + seconds
        } else {
          this.peek = true
          this.peekingTill = 0
        }
      },
      back: () => {
        this.peek = false
        this.peekingTill = 0
      },
      toss: spare => this.toss(spare),
      create: b => this.create(b),
      placed: (at, title) => {
        this.arrival = { at, title, step: g.sim.steps + 2 }
      },
      note: why => this.note(why),
    }))
    if (fromPieces)
      panel.rebuild(book.forms[book.pick], () => {
        panel.close()
        g.toolbox.togglePanel(true)
      })
    else panel.home()
  }
}
