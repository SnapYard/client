import { map, settings, ui } from '../page.ts'
import type { Game } from '../game.ts'
import { learn } from '../store.ts'

/** What this needs of the game. */
export type Needs = Readonly<
  Pick<
    Game,
    | 'above'
    | 'builder'
    | 'clock'
    | 'dressing'
    | 'placing'
    | 'playing'
    | 'showMap'
    | 'stadium'
    | 'toolbox'
    | 'touch'
    | 'view'
  >
> &
  Pick<Game, 'pitch' | 'yaw' | 'zoom'>

/** Pixels from the middle of the stick to its edge. */
const REACH = 52
/** A finger that moves less than this, for less than this many milliseconds, was a tap. */
const STILL = 12
export const QUICK = 320
const PACE = { slow: 0.6, normal: 1, fast: 1.6 }

interface Finger {
  does: 'walk' | 'look'
  x: number
  y: number
  x0: number
  y0: number
  at: number
}

/** The thumbs on the open screen: which one pushes the stick, and which one looks around, points and taps. */
export class Fingers {
  readonly game: Needs
  /** How far the stick is pushed, each from -1 to 1. */
  readonly stick = { x: 0, z: 0 }
  /** What a thumb on the open screen does: a stick at the left, one wherever it comes down, or nothing but looking. */
  steering: 'left' | 'anywhere' | 'none' = 'left'
  private readonly down = new Map<number, Finger>()
  constructor(game: Needs) {
    this.game = game
  }
  look(dx: number, dy: number) {
    if (this.game.above.on) return
    const g = this.game,
      s = (g.toolbox.held && g.builder.snap ? 0.0042 : 0.0056) * PACE[settings.look ?? 'normal']
    g.yaw -= dx * s
    g.pitch = Math.max(-1.45, Math.min(1.35, g.pitch - dy * s))
    g.view.looked = g.clock
  }
  press(e: PointerEvent, view: HTMLElement) {
    const g = this.game
    if (!g.dressing.mirror) {
      if (!g.playing || g.stadium) return
      if (ui.panelOpen) {
        g.toolbox.togglePanel(false)
        return
      }
      if (map.isOpen) {
        g.showMap(false)
        return
      }
    }
    try {
      view.setPointerCapture(e.pointerId)
    } catch {
      // the finger has already gone
    }
    const { steering } = this,
      walks =
        !g.dressing.mirror &&
        steering !== 'none' &&
        (steering === 'anywhere' ||
          (e.clientX < innerWidth * (g.above.on ? 0.55 : 0.42) && e.clientY > innerHeight * 0.3)) &&
        ![...this.down.values()].some(f => f.does === 'walk')
    if (!walks && g.above.on) g.above.point(e.clientX, e.clientY)
    this.down.set(e.pointerId, {
      does: walks ? 'walk' : 'look',
      x: e.clientX,
      y: e.clientY,
      x0: e.clientX,
      y0: e.clientY,
      at: performance.now(),
    })
  }
  move(e: PointerEvent) {
    const f = this.down.get(e.pointerId),
      g = this.game
    if (!f) return
    const dx = e.clientX - f.x,
      dy = e.clientY - f.y
    if (f.does === 'walk') {
      const reach = REACH * this.game.touch.pads.scale
      let x = e.clientX - f.x0,
        y = e.clientY - f.y0
      const l = Math.hypot(x, y)
      // The stick comes along if the thumb wanders off it.
      if (l > reach * 1.6) {
        f.x0 += (x / l) * (l - reach * 1.6)
        f.y0 += (y / l) * (l - reach * 1.6)
      }
      const k = Math.min(1, reach / Math.max(1, l))
      x *= k
      y *= k
      // Nearly straight is straight, or no car would ever hold its line.
      const part = (v: number, other: number) => (Math.abs(v) < Math.max(0.16, Math.abs(other) * 0.24) ? 0 : v)
      this.stick.x = part(x / reach, y / reach)
      this.stick.z = part(y / reach, x / reach)
      this.game.touch.pads.stick({ x: f.x0, y: f.y0, dx: x, dy: y })
      if (this.stick.x || this.stick.z) learn(this.steering === 'anywhere' ? 'ride' : 'move')
    } else {
      if (g.above.on) g.above.point(e.clientX, e.clientY)
      const other = [...this.down.entries()].find(([id, o]) => id !== e.pointerId && o.does === 'look')?.[1]
      const m = g.dressing.mirror
      if (other) {
        const was = Math.hypot(f.x - other.x, f.y - other.y),
          is = Math.hypot(e.clientX - other.x, e.clientY - other.y),
          k = was / Math.max(20, is)
        if (m) m.zoom = Math.max(0.25, Math.min(1.5, m.zoom * k))
        else g.zoom = Math.max(0.35, Math.min(2.4, g.zoom * k))
      } else if (m) m.spin = m.turn -= dx * 0.011
      else if (g.playing && !this.tapped(e, f)) {
        this.look(dx, dy)
        if (Math.hypot(e.clientX - f.x0, e.clientY - f.y0) > 60) learn('look')
      }
    }
    f.x = e.clientX
    f.y = e.clientY
  }
  private tapped(e: PointerEvent, f: { x0: number; y0: number; at: number }) {
    return Math.hypot(e.clientX - f.x0, e.clientY - f.y0) < STILL && performance.now() - f.at < QUICK
  }
  lift(e: PointerEvent) {
    const f = this.down.get(e.pointerId)
    if (!f) return
    this.down.delete(e.pointerId)
    if (
      e.type === 'pointerup' &&
      this.game.above.on &&
      (this.tapped(e, f) || (f.does === 'look' && this.game.placing.slot !== null))
    )
      this.game.above.tap(e.clientX, e.clientY)
    if (f.does === 'walk') {
      this.stick.x = this.stick.z = 0
      this.game.touch.pads.stick(null)
    }
  }
  /** No finger is down, whatever was. */
  forget() {
    this.down.clear()
    this.stick.x = this.stick.z = 0
  }
  get stickHeld() {
    return [...this.down.values()].some(f => f.does === 'walk')
  }
}
