import type RAPIER from '@dimforge/rapier3d-compat'
import { Quaternion, type Vector3 } from 'three'
import { hides } from '../../core/battle/space.ts'
import { headroom } from '../../core/terrain/rooms.ts'
import type { Game } from '../game.ts'

/** What this needs of the game. */
export type Needs = Readonly<Pick<Game, 'driver' | 'sanctuary' | 'sim'>>

const _idQ = new Quaternion()

/** What stops the eye on its way out from whoever it follows: anything solid, and the beams of a room. */
export class Clearance {
  private readonly game: Needs
  readonly camBall: RAPIER.Ball
  readonly camFilter = (o: RAPIER.Collider) =>
    !this.game.sanctuary?.traveler.owns(o) &&
    hides(this.game.sim.battle, o) &&
    (!this.game.driver.machine ||
      !this.game.driver.machine.groups.has(this.game.sim.build.byCollider.get(o.handle)?.group as never))

  constructor(game: Needs) {
    this.game = game
    this.camBall = new game.sim.build.rapier.Ball(0.16)
  }

  /** Behind a boat indoors the eye stays under the beams: as far back as ever, and lower. Turns `back` that way, and gives how far it is. */
  under(focus: Vector3, back: Vector3, want: number, roof = Infinity) {
    const eye = { x: focus.x + back.x * want, y: focus.y + back.y * want, z: focus.z + back.z * want },
      top = Math.max(focus.y, Math.min(roof, headroom(this.game.sim.terrain.rooms, focus, eye)))
    if (eye.y <= top) return want
    back.multiplyScalar(want).setY(top - focus.y)
    const far = back.length()
    back.divideScalar(far)
    return far
  }
  /** How far the eye gets from a place along a way before something solid stops it, or null if nothing does: `most` times the way at most. */
  clear(from: Vector3, way: Vector3, most: number, gap: number) {
    const { sim } = this.game,
      hit = sim.physics.castShape(
        from,
        _idQ,
        way,
        this.camBall,
        gap,
        most,
        true,
        undefined,
        undefined,
        sim.character.collider,
        undefined,
        this.camFilter,
      )
    return hit ? Math.max(0, hit.time_of_impact) : null
  }
}
