import * as THREE from 'three'
import { roomAt } from '../../core/terrain/rooms.ts'
import type { Game } from '../game.ts'
import type { Clearance } from './clearance.ts'

/** What this needs of the game. */
export type Needs = Readonly<Pick<Game, 'sim' | 'toolbox'>>

const _right = new THREE.Vector3(),
  _from = new THREE.Vector3(),
  _way = new THREE.Vector3()

/** Meters that the view is out over the shoulder, and that it stays off a wall beside it indoors. */
const SHOULDER = 0.55,
  CLEAR = 1.45,
  WIDE = SHOULDER + CLEAR

/** How far the view of somebody on foot is out over a shoulder, and over which one. */
export class Shoulder {
  private readonly game: Needs
  private readonly room: Clearance
  /** How far the view is out over the shoulder, from 0 to 1. */
  private shoulder = 1
  /** To which side of us, and how far, it is out there: see `leeway`. */
  private lean = 1
  constructor(game: Needs, room: Clearance) {
    this.game = game
    this.room = room
  }
  /** Out over the shoulder, but only as far as there is room: a wall beside you would otherwise have the view start inside it. Turns `side` into how far that is. */
  over(focus: THREE.Vector3, back: THREE.Vector3, side: THREE.Vector3, waterline: number, dt: number) {
    const { sim } = this.game,
      over = side.multiplyScalar(sim.battle || this.game.toolbox.held ? 0.8 : SHOULDER * (1 - waterline))
    if (sim.battle) over.y += 0.55
    else over.multiplyScalar(this.leeway(focus, back, dt))
    const room = this.room.clear(focus, over, 1, 0.02) ?? 1
    this.shoulder = room < this.shoulder ? room : this.shoulder + (room - this.shoulder) * (1 - Math.exp(-6 * dt))
    return over.multiplyScalar(this.shoulder)
  }
  /**
   * How much of the way out over the shoulder there is room for in a room, and on which side: from 1, over the right shoulder, to
   * -1, over the left. A wall that the view runs along would fill half of it, so the eye moves off it, down the middle of a passage.
   */
  private leeway(focus: THREE.Vector3, back: THREE.Vector3, dt: number) {
    const { sim } = this.game
    let want = 1
    if (roomAt(sim.terrain.rooms, sim.character.pos)) {
      const right = _right.set(back.z, 0, -back.x).normalize(),
        // Meters from the middle of the view to a wall on that side, wherever along the view it is nearest.
        gap = (side: number) => {
          let least = WIDE
          for (const far of [0, 1.2, 2.4, 3.6]) {
            _from.copy(focus).addScaledVector(back, far)
            _way.copy(right).multiplyScalar(side)
            const hit = sim.physics.castRay(
              new sim.build.rapier.Ray(_from, _way),
              WIDE,
              true,
              undefined,
              undefined,
              sim.character.collider,
              undefined,
              this.room.camFilter,
            )
            if (hit) least = Math.min(least, hit.timeOfImpact)
          }
          return least
        },
        room = (side: number) => THREE.MathUtils.clamp((gap(side) - CLEAR) / SHOULDER, -1, 1)
      want = room(1)
      if (want < 0) want = Math.max(want, -Math.max(0, room(-1)))
    }
    this.lean += (want - this.lean) * (1 - Math.exp(-6 * dt))
    return this.lean
  }
}
