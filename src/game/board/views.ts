import type { PerspectiveCamera, Vector3 } from 'three'
import type { BoardHud, Side } from '../../ui/board.ts'
import { frame, pose, take, type Needs as FramingNeeds } from '../framing.ts'
import type { Game } from '../game.ts'
import type { Site } from './site.ts'

/** What this needs of the game. */
export type Needs = Readonly<Pick<Game, 'stage' | 'workshop'>> & Pick<Game, 'pitch' | 'yaw'> & FramingNeeds

/** How far the camera is from the middle of the plot, in meters. How wide it looks is what makes the plot fit. */
const AWAY = 26
/** Where pointing starts, that far from the middle: past the catapult and the trees, but above the tallest fort. */
const START = 11
/** How far down the front and back views look. Level, they would show no studs to build on. */
const DOWN = -0.72
/** The sides of a car are lower, or its axles would be out of sight. */
const LOW = -0.42
/** How far around from the front each view is. */
const TURNS: Record<Side, number> = { top: 0, back: 0, front: Math.PI, left: -Math.PI / 2, right: Math.PI / 2 }

/** The set sides that a board is seen from, and the camera at the chosen one. */
export class Views {
  private readonly game: Needs
  private readonly site: Site
  private readonly hud: BoardHud
  side: Side = 'top'
  private readonly pose = pose()

  constructor(game: Needs, site: Site, hud: BoardHud) {
    this.game = game
    this.site = site
    this.hud = hud
  }
  private get away() {
    const b = this.site.bench
    return b?.reach ? Math.max(AWAY, b.high * 1.6 + b.half * 2.2) : AWAY
  }
  /** The ray that a finger points along starts close to the plot, so that nothing in between is in the way. */
  from(eye: Vector3, dir: Vector3) {
    const start = this.site.bench ? this.away - this.cut() : START
    return { from: eye.addScaledVector(dir, this.away - start), reach: start + 14 }
  }
  /** Puts the camera where the chosen view is, with all of the plot and the fort in the free part of the screen. */
  shot(c: PerspectiveCamera) {
    const { game: g } = this,
      { at, half, facing } = this.site.place
    const jig = g.workshop?.jig
    const sideways = jig && this.side === 'top' && this.hud.area.width > this.hud.area.height * 1.1
    g.yaw = facing + TURNS[this.side] + (sideways ? Math.PI / 2 : 0)
    g.pitch = this.side === 'top' ? (jig ? -1.318 : -Math.PI / 2) : this.site.bench ? LOW : DOWN
    frame(
      this.pose,
      {
        at,
        half: jig ? half * 0.61 : half,
        deep: half,
        high: this.site.bench ? this.site.bench.high : this.site.height(this.side === 'top'),
      },
      { yaw: g.yaw, pitch: g.pitch, away: this.away },
      this.hud.area,
    )
    if (this.site.bench) g.stage.cut(Math.max(0.08, this.cut()))
    take(g, c, this.pose)
  }
  /** How far from the camera the bench begins. A roof or a tree on this side of it is left out. */
  private cut() {
    const { half, high } = this.site.bench!
    if (this.side === 'top') return this.away - high - 1
    return this.away - half * Math.cos(LOW) - high * 0.58 * Math.sin(-LOW) - 0.5
  }
}
