import type { BoardHud, Touching } from '../../ui/board.ts'
import { BENCH } from '../bench.ts'
import type { Game } from '../game.ts'
import { ui } from '../page.ts'
import type { Finger } from '../pour.ts'
import type { Site } from './site.ts'
import type { Views } from './views.ts'

/** What this needs of the game. */
export type Needs = Readonly<
  Pick<Game, 'builder' | 'kits' | 'matching' | 'sim' | 'stage' | 'toolbox' | 'workshop' | 'yaw'>
>

/** Pixels the held piece floats above a finger that slides, which would otherwise hide it. */
const LIFT = 58

/** Where the piece waits for the first touch: beside the frog, not on it. */
const FIRST = { x: 0, y: -0.5 }

/** The fingers on a board, or the mouse over it, and the point on the screen that they stand for. */
export class Touches {
  private readonly game: Needs
  private readonly site: Site
  private readonly views: Views
  private readonly hud: BoardHud
  /** Where the mouse is, from -1 to 1 each way across the screen. Only the workshop's bench has one. */
  cursor: { x: number; y: number } | null = null
  /** The one that places, and where every other is: two of them move the workbench and make it larger. */
  finger: Finger | null = null
  private readonly fingers = new Map<number, { x: number; y: number }>()
  /** Whether anything has been tried since the plot took the screen. Until then nothing has been refused. */
  tried = false
  /** Shows how the piece is turned, until the next touch. */
  preview = false
  /** Where a piece last went, on the screen. */
  private last = { ...FIRST }

  constructor(game: Needs, site: Site, views: Views, hud: BoardHud) {
    this.game = game
    this.site = site
    this.views = views
    this.hud = hud
  }
  /** With nothing in hand, a touch does something to the pieces already there. */
  get empty() {
    return this.game.toolbox.slot < 0
  }
  /** Shows the held piece where the last one went. */
  show() {
    this.preview = !this.empty
  }
  /** Lets go of everything, wherever the fingers are. */
  drop() {
    this.finger = null
    this.fingers.clear()
  }
  /** The next piece begins at the middle again. */
  recentre() {
    this.last = { ...FIRST }
  }
  /** Remembers where a piece went. */
  went(at: { x: number; y: number }) {
    const r = this.hud.area
    this.last = {
      x: ((((at.x + 1) / 2) * innerWidth - r.left) / r.width) * 2 - 1,
      y: 1 - ((((1 - at.y) / 2) * innerHeight - r.top) / r.height) * 2,
    }
  }
  /** Where we point, from -1 to 1 each way across the screen, or null. */
  aim(mode: Touching) {
    const f = this.finger,
      jig = this.game.workshop?.jig
    if (jig && this.empty && mode === 'place') return null
    if (!f && jig && !this.cursor && this.preview && this.views.side === 'top') {
      const point = jig.hint(this.game.toolbox.slot, this.game.builder.orientation.heading / 2)
      return point?.project(this.game.stage.camera) ?? null
    }
    if (!f) return this.cursor ?? (this.preview ? this.middle(this.last) : null)
    const slid = f.slid || performance.now() - f.at > 220
    // It rises from under the finger once it is clear that this is no tap.
    const rise = slid && !this.empty ? LIFT : 0,
      r = this.hud.area,
      x = f.x,
      y = f.y - (this.cursor ? 0 : rise)
    if (x < r.left || x > r.right || y < r.top || y > r.bottom) return null
    return { x: (x / innerWidth) * 2 - 1, y: 1 - (y / innerHeight) * 2 }
  }
  /** From the middle of the plot's part of the screen to all of it. */
  private middle(p: { x: number; y: number }) {
    const r = this.hud.area
    return {
      x: ((r.left + r.width * (0.5 + p.x / 2)) / innerWidth) * 2 - 1,
      y: 1 - ((r.top + r.height * (0.5 - p.y / 2)) / innerHeight) * 2,
    }
  }
  down(e: PointerEvent) {
    const { game: g } = this
    this.fingers.set(e.pointerId, { x: e.clientX, y: e.clientY })
    if (ui.panelOpen) {
      g.toolbox.togglePanel(false)
      return
    }
    if (this.site.bench && this.fingers.size > 1) {
      // A second finger: neither of them was placing anything.
      this.finger = null
      g.builder.release()
      return
    }
    if (this.finger || (g.sim.match && g.matching.me.ready)) return
    this.preview = false
    this.tried = true
    this.finger = {
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      x0: e.clientX,
      y0: e.clientY,
      at: performance.now(),
      slid: false,
    }
  }
  move(e: PointerEvent) {
    if (this.game.workshop?.jig && e.pointerType === 'mouse') {
      this.cursor = { x: (2 * e.clientX) / innerWidth - 1, y: 1 - (2 * e.clientY) / innerHeight }
    }
    const f = this.finger,
      p = this.fingers.get(e.pointerId)
    if (p && this.site.bench && this.fingers.size === 2) this.pinch(e, p)
    if (p) {
      p.x = e.clientX
      p.y = e.clientY
    }
    if (f?.id !== e.pointerId) return
    f.x = e.clientX
    f.y = e.clientY
    f.slid ||= Math.hypot(f.x - f.x0, f.y - f.y0) > 12
    if (f.slid) this.game.kits.kitPin = null
  }
  /** Whether this was the finger that places. */
  gone(e: PointerEvent) {
    this.fingers.delete(e.pointerId)
    return this.finger?.id === e.pointerId
  }
  /** Two fingers slide the bench along the ground, and spread to come closer. */
  private pinch(e: PointerEvent, was: { x: number; y: number }) {
    const other = [...this.fingers.entries()].find(([id]) => id !== e.pointerId)?.[1],
      b = this.site.bench!
    if (!other) return
    const before = Math.hypot(was.x - other.x, was.y - other.y),
      now = Math.hypot(e.clientX - other.x, e.clientY - other.y),
      r = this.hud.area,
      meter = Math.min(r.width, r.height) / 2 / b.half,
      dx = (e.clientX - was.x) / 2 / meter,
      dy = this.views.side === 'top' ? (e.clientY - was.y) / 2 / meter : 0,
      s = Math.sin(this.game.yaw),
      c = Math.cos(this.game.yaw)
    b.half = Math.max(
      BENCH.least * 0.6,
      Math.min(b.reach ?? BENCH.most, (b.half * Math.max(20, before)) / Math.max(20, now)),
    )
    b.at.x -= dx * c + dy * s
    b.at.z -= dy * c - dx * s
  }
}
