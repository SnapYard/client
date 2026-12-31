import { type PerspectiveCamera, Vector3 } from 'three'
import type { Plan } from '../core/kit.ts'
import type { Jig } from '../core/engineering/jig.ts'
import { def } from '../core/catalog.ts'
import { carried } from '../core/person.ts'
import { channelOf } from '../core/vehicle.ts'
import { BoardHud, type Side, type Touching } from '../ui/board.ts'
import { device } from '../ui/device.ts'
import { Site, type Needs as SiteNeeds } from './board/site.ts'
import { Touches, type Needs as TouchesNeeds } from './board/touches.ts'
import { Views, type Needs as ViewsNeeds } from './board/views.ts'
import type { Game } from './game.ts'
import { BROKEN, riddleAt, SWEEP, touchNext } from './howto.ts'
import { map, sound, ui } from './page.ts'
import { pours } from './pour.ts'
import { learn, learned } from './store.ts'

/** What this needs of the game. */
type Needs = Readonly<
  Pick<
    Game,
    | 'builder'
    | 'building'
    | 'dressing'
    | 'driver'
    | 'forts'
    | 'hints'
    | 'input'
    | 'kits'
    | 'matching'
    | 'playing'
    | 'rigging'
    | 'setBuilding'
    | 'showMap'
    | 'sim'
    | 'toolbox'
    | 'touch'
    | 'voyage'
    | 'workshop'
  >
> &
  Pick<Game, 'pitch' | 'yaw'>
/** And what its parts need, which it only hands on. */
type Whole = Needs & SiteNeeds & ViewsNeeds & TouchesNeeds

/** What a touch does that does not place a piece. */
const HINTS: Record<Touching, string> = {
  place: '',
  remove: 'Tap a piece to remove it',
  copy: 'Tap a piece to copy it',
  channel: 'Tap a rocket, balloon or motor to change its channel',
}

/** Building with fingers: the whole screen is your plot, or a workbench around your car, seen from a few set sides. Touch where a piece goes, slide it, and let go. */
export class Board {
  readonly game: Needs
  on = false
  private readonly hud: BoardHud
  private readonly site: Site
  private readonly views: Views
  private readonly touches: Touches
  /** What a touch does besides placing: take away, copy, or change a channel. */
  private mode: Touching = 'place'
  private slot = 0
  /** Which way we looked before the bench took over. */
  private readonly before = { yaw: 0, pitch: 0 }

  constructor(game: Whole) {
    this.game = game
    const key = (code: string) => {
      game.input.down(code)
      game.input.up(code)
    }
    this.hud = new BoardHud({
      side: s => this.look(s),
      turn: () => {
        // A quarter turn: what stands crooked on the grid makes no wall. A piece turns in eighths, a saved build in quarters.
        game.builder.turn(1)
        if (!game.toolbox.kit) game.builder.turn(1)
        this.touches.tried = true
        this.show()
      },
      stand: () => {
        game.builder.stand()
        this.touches.tried = true
        this.show()
      },
      mode: m => this.touching(m === this.mode ? 'place' : m),
      undo: () => key('KeyZ'),
      redo: () => key('KeyY'),
      clear: () => key('KeyU'),
      forts: () => game.forts.open(),
      ready: () => key('Enter'),
      done: () => {
        if (game.workshop?.jig) return game.workshop.testCart()
        // What was said here, such as to press Done, is over.
        ui.hush(true)
        game.setBuilding(false)
      },
      release: () => {
        const l = this.site.jack
        if (!l) return
        if (this.workingBoat()) {
          game.setBuilding(false)
          game.voyage.use('F')
          return
        }
        game.driver.down(l, { do: 'release', at: [l.part.id, l.index] }, () =>
          ui.toast('Off the jack. Press Done to drive it'),
        )
      },
      save: () => {
        const l = this.site.jack
        if (!l) return
        game.builder.aim = {
          point: this.site.bench!.at,
          normal: new Vector3(0, 1, 0),
          distance: 0,
          link: l,
          ground: false,
        }
        game.kits.pack()
      },
      down: e => this.touches.down(e),
      move: e => this.touches.move(e),
      up: (e, cut) => this.lift(e, cut),
    })
    this.site = new Site(game)
    this.views = new Views(game, this.site, this.hud)
    this.touches = new Touches(game, this.site, this.views, this.hud)
    this.hud.root.addEventListener('pointerleave', () => {
      this.touches.cursor = null
    })
    ui.add(this.hud.root)
  }

  /** The workbench, while there is one. */
  get bench() {
    return this.site.bench
  }
  private workingBoat() {
    const l = this.site.jack
    return !!l && l.group === this.game.voyage.berthed()?.seat?.links[0].group
  }

  get removing() {
    return this.mode === 'remove'
  }
  private touching(m: Touching) {
    const t = this.game.toolbox
    if (!this.touches.empty || (this.game.workshop?.jig && this.mode === 'place')) this.slot = t.slot
    this.mode = m
    t.slot = m === 'place' ? this.slot : -1
    t.showSlots()
    sound.tick()
    if (m !== 'place') this.touches.preview = false
    else this.show()
  }
  /** Focus the touch workbench on the exact ghost the garage chose. */
  previewBuild(plan: Plan, x: number, z: number) {
    if (!this.site.focus(plan, x, z)) return
    this.views.side = 'top'
    this.touches.preview = true
    this.touches.drop()
  }
  private look(s: Side) {
    this.views.side = s
    this.touches.finger = null
    this.touches.recentre()
    sound.tick()
    this.show()
  }
  /** Shows the held piece where the last one went. */
  show() {
    this.touches.show()
  }
  /** Keep a live drag over a friend's edit. Release solves against the new
   * studs. Never substitute the next part under a finger that lost its stock. */
  newCart(jig: Jig, first: boolean) {
    const bar = this.game.toolbox
    const remove = !first && this.removing && jig.hasParts
    const next = first ? jig.start() : jig.next(this.removing ? this.slot : bar.slot)
    if (first || remove || next !== bar.slot) {
      this.touches.finger = null
      if (first) this.touches.drop()
    }
    if (!this.touches.finger) this.touches.cursor = null
    this.slot = next
    this.mode = remove ? 'remove' : 'place'
    bar.slot = remove ? -1 : next
    this.show()
  }
  /** Works out whether the plot has the screen now. */
  update() {
    const { game: g } = this,
      m = g.sim.match,
      c = g.sim.character,
      own = !m && !g.sim.battle && g.building && !g.driver.machine && !carried(c) && !c.gliding,
      jig = g.workshop?.jig,
      on =
        g.playing && !g.dressing.mirror && (g.sim.engineering ? !!jig : device.touch && (m ? m.phase === 'build' : own))
    // Where the first piece would not fit, it waits for a finger to show it a place.
    if (this.on && !jig && !this.touches.tried && !g.toolbox.kit && g.builder.snap?.valid === false)
      this.touches.preview = false
    if (on !== this.on) {
      this.on = on
      this.touches.tried = false
      this.touches.cursor = null
      this.touches.drop()
      g.builder.release()
      this.mode = 'place'
      document.body.classList.toggle('boarding', on)
      document.body.classList.toggle('benching', on && !m)
      if (on) {
        this.hud.opened()
        g.touch.drop()
        g.setBuilding(true)
        this.site.look()
        this.views.side = 'top'
        if (m) this.site.bench = null
        else if (jig) this.site.fit(jig)
        else if (!this.bench) this.site.setUp()
        if (this.touches.empty && !jig) g.toolbox.slot = this.slot
        g.toolbox.showSlots()
        this.touches.recentre()
        this.show()
        if (map.isOpen) g.showMap(false)
      } else if (m?.phase === 'build') {
        g.yaw = g.matching.me.facing
        g.pitch = -0.15
      } else if (!m) {
        g.yaw = this.before.yaw
        g.pitch = this.before.pitch
        // An empty hand walks, and does not go on building.
        if (g.playing && g.building && device.touch) g.setBuilding(false)
        if (!g.building || g.sim.engineering) this.site.bench = null
      }
    }
    if (!on) {
      this.before.yaw = g.yaw
      this.before.pitch = g.pitch
      return
    }
    const busy = !!m && g.matching.me.ready
    // Picking a piece from the bar is wanting to place it.
    if (!this.touches.empty) this.mode = 'place'
    else if (this.mode === 'place' && !jig) this.mode = 'remove'
    if (busy) this.touches.preview = false
    const boat = this.workingBoat(),
      refused = jig || !(this.touches.tried || g.toolbox.kit) ? '' : g.hints.refusal()
    this.hud.update({
      side: this.views.side,
      mode: this.mode,
      bench: !m,
      canTest: jig?.ready,
      jacked: !jig && !!this.site.jack,
      boat,
      channels: this.site.channels,
      busy,
      refused,
      hint: jig
        ? this.touches.empty
          ? 'Select a fitted piece to remove it'
          : ''
        : busy
          ? ''
          : refused ||
            this.riddleHint() ||
            (this.touches.empty
              ? HINTS[this.mode]
              : g.kits.kitPin && g.toolbox.kit
                ? 'Tap to place, or drag to move it'
                : boat || learned.has('board')
                  ? ''
                  : 'Tap where it goes, or slide it and let go'),
    })
    if (pours(this.touches.finger, this.mode === 'place', g.builder)) learn('board')
    g.touch.point = this.touches.aim(this.mode)
  }
  /** At a puzzle that is not done, until a flat piece is in hand: where its pieces come from. */
  private riddleHint() {
    const g = this.game,
      held = g.toolbox.held
    if (this.mode === 'channel' || g.toolbox.kit) return ''
    const riddle = riddleAt(g.sim.puzzles.list, g.sim.character.pos)
    if (riddle?.broken) return BROKEN
    if (riddle && !(held && def(held.id).h === 1)) return touchNext(riddle, this.mode === 'copy')
    return riddle?.sweeps && this.mode === 'place' ? SWEEP : g.rigging.touchNext(this.mode === 'copy')
  }
  private lift(e: PointerEvent, cut: boolean) {
    const { game: g } = this
    if (!this.touches.gone(e)) return
    const at = cut || this.touches.finger?.pours ? null : this.touches.aim(this.mode)
    g.builder.release()
    if (at && this.on && !(g.sim.match && g.matching.me.ready)) {
      // The finger may have moved, or even come and gone, since the last frame.
      g.touch.point = at
      g.builder.target(0)
      if (this.mode === 'remove') g.builder.remove()
      else if (this.mode === 'copy') {
        g.toolbox.slot = this.slot
        g.builder.copy()
        this.show()
      } else if (this.mode === 'channel') {
        const p = g.builder.aim?.link?.part
        g.driver.assign((((p && channelOf(p)) ?? 0) % 9) + 1)
      } else {
        const s = g.builder.snap
        if (s && !s.valid) ui.toast(s.reason)
        else if (s) {
          learn('board')
          this.touches.went(at)
        }
        g.builder.place()
      }
    }
    this.touches.finger = null
    g.touch.point = null
  }

  /** The ray that a finger points along starts close to the plot, so that nothing in between is in the way. */
  from(eye: Vector3, dir: Vector3) {
    return this.views.from(eye, dir)
  }
  /** Puts the camera where the chosen view is, with all of the plot and the fort in the free part of the screen. */
  shot(c: PerspectiveCamera) {
    this.views.shot(c)
  }
}
