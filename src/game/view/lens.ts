import type { PerspectiveCamera } from 'three'
import type { Game } from '../game.ts'

/** What this needs of the game. */
export type Needs = Readonly<Pick<Game, 'stage'>>

/** How wide the camera sees. The shadows are laid out for a width of their own, which has to follow it. */
export class Lens {
  private readonly game: Needs
  private csmFov = 58
  constructor(game: Needs) {
    this.game = game
  }
  /** This wide at once, unless it is within `near` of that already. */
  set(c: PerspectiveCamera, fov: number, near: number) {
    if (Math.abs(c.fov - fov) <= near) return
    c.fov = fov
    c.updateProjectionMatrix()
    this.csmFov = fov
    this.game.stage.csm.updateFrustums()
  }
  /** A little nearer to this wide in every frame. */
  ease(c: PerspectiveCamera, fov: number, dt: number) {
    if (Math.abs(c.fov - fov) > 0.05) {
      c.fov += (fov - c.fov) * (1 - Math.exp(-5 * dt))
      c.updateProjectionMatrix()
      if (Math.abs(c.fov - this.csmFov) > 0.5) {
        this.csmFov = c.fov
        this.game.stage.csm.updateFrustums()
      }
    }
  }
}
