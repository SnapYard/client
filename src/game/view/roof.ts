import * as THREE from 'three'
import type { Game } from '../game.ts'
import type { Clearance } from './clearance.ts'

/** What this needs of the game. */
export type Needs = Readonly<Pick<Game, 'figure'>>

const _head = new THREE.Vector3(),
  UP = new THREE.Vector3(0, 1, 0)
/** How high over a seated figure's root its head is, in meters. */
const HEAD = 0.8

/** The view of a machine indoors, when it is pressed up against the roof. */
export class Roof {
  private readonly game: Needs
  private readonly room: Clearance
  /** How far the place that a machine is seen over has come down under a roof, in meters, and how much of its way up the eye is kept from: see `pressed`. */
  private dip = 0
  private held = 0
  constructor(game: Needs, room: Clearance) {
    this.game = game
    this.room = room
  }
  /** Nothing presses: the next roof starts from there. */
  rest() {
    this.dip = this.held = 0
  }
  /**
   * Under a roof that a machine is pressed up against the eye would stop in its cockpit: it starts from a place over the pilot, which
   * is then in the roof, and goes up and back from there. So a ball goes straight up from the pilot's head first, as high as the eye
   * wants to be. The place stays under whatever stops the ball, and the eye goes no higher than the ball did. Gives that height.
   * Like the eye itself, both give way at once and come back slowly.
   */
  pressed(focus: THREE.Vector3, rise: number, dt: number) {
    const root = this.game.figure.root.position,
      head = _head.set(root.x, root.y + HEAD, root.z),
      up = focus.y - head.y,
      reach = up + Math.max(0, rise),
      over = (this.room.clear(head, UP, reach, 0.1) ?? reach) - up,
      back = 1 - Math.exp(-6 * dt),
      dip = Math.max(0, -over),
      held = rise > 0 ? 1 - THREE.MathUtils.clamp(over / rise, 0, 1) : 0
    this.dip = dip > this.dip ? dip : this.dip + (dip - this.dip) * back
    this.held = held > this.held ? held : this.held + (held - this.held) * back
    focus.y -= this.dip
    return focus.y + Math.max(0, rise) * (1 - this.held)
  }
}
