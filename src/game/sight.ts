import { Box3, type Object3D } from 'three'
import { boxOf, Cover } from '../render/cover.ts'
import { Veil } from '../render/veil.ts'
import type { Game } from './game.ts'

/** What this needs of the game. */
type Needs = Readonly<
  Pick<
    Game,
    | 'board'
    | 'builder'
    | 'clock'
    | 'dressing'
    | 'driver'
    | 'figure'
    | 'fly'
    | 'kits'
    | 'playing'
    | 'sim'
    | 'stage'
    | 'toolbox'
  >
>

/** How near our figure comes to the ghost before it thins out, and how far off it has to be to come back, in shares of half the screen's height. */
const NEAR = 0.03,
  AWAY = 0.09
/** Meters around the spot under the crosshair that are kept clear as well. */
const SPOT = 0.3
/** Seconds it takes to thin out and to come back, and how long the way has to be clear before it does. */
const OUT = 0.22,
  BACK = 0.45,
  WAIT = 0.5

/** Keeps the work in sight: with a piece in hand, our own figure is seen through while it stands in front of the ghost or of the crosshair. Only we see it so. */
export class Sight {
  private readonly game: Needs
  private readonly veil: Veil
  private readonly cover = new Cover()
  /** The box around the ghost, and what the ghost was made of when it was measured. */
  private readonly box = new Box3()
  private measured: Object3D | undefined
  /** From 0, solid, to 1. */
  private thin = 0
  /** Until when it stays thin, by the game's clock. */
  private until = 0

  /** Before the stage adopts the figure's materials. */
  constructor(game: Needs) {
    this.game = game
    this.veil = new Veil(game.figure, game.stage.scene)
  }
  /** The share of our figure that is drawn. */
  get share() {
    return this.veil.share
  }
  /** After the crosshair has found its place. */
  update(dt: number) {
    const { clock } = this.game
    if (!this.building) this.until = 0
    else if (this.covered(this.thin ? AWAY : NEAR)) this.until = clock + WAIT
    const goal = clock < this.until ? 1 : 0,
      step = dt / (goal ? OUT : BACK)
    this.thin = goal ? Math.min(1, this.thin + step) : Math.max(0, this.thin - step)
    this.veil.set(this.thin * this.thin * (3 - 2 * this.thin))
  }
  /** After our figure has been posed. */
  draw() {
    this.veil.pose()
  }
  /** On foot with something in hand to build with. Where fingers build, our figure is not drawn at all. */
  private get building() {
    const { sim, playing, fly, toolbox, driver, dressing, board } = this.game,
      c = sim.character
    return (
      playing &&
      !fly &&
      !driver.machine &&
      !dressing.mirror &&
      !c.flying &&
      !c.gliding &&
      !sim.battle &&
      !sim.engineering &&
      !board.on &&
      !!(toolbox.held || toolbox.kit)
    )
  }
  private covered(slack: number) {
    const { figure, builder, kits, stage, toolbox } = this.game
    if (!figure.root.visible) return false
    const { cover } = this
    cover.from(stage.camera)
    cover.middle(SPOT, builder.aim ? builder.aim.point.distanceTo(stage.camera.position) : Infinity)
    if (this.stands(slack)) return true
    const ghost = (toolbox.kit ? kits.whole : builder.ghost).group,
      [first] = ghost.children
    if (!ghost.visible || !first) return false
    if (first !== this.measured) {
      this.measured = first
      boxOf(ghost, this.box)
    }
    ghost.updateWorldMatrix(false, false)
    cover.box(this.box, ghost.matrixWorld)
    return this.stands(slack)
  }
  /** Whether any of our figure is in front of what the cover was last told of. */
  private stands(slack: number) {
    const { figure } = this.game,
      { cover } = this
    return (
      figure.some((g, world) => cover.shape(g, world, slack)) || figure.cape.some(at => cover.ball(at, 0.06, slack))
    )
  }
}
