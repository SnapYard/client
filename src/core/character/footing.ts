import type RAPIER_NS from '@dimforge/rapier3d-compat'
import type { Vector3 } from 'three'
import type { BuildWorld, Group } from '../build.ts'
import { GRAVITY } from '../units.ts'
import { SLIDES } from './body.ts'

/** Ground no steeper than this holds us. The same as the angle that we slide down from. */
const GENTLE = Math.cos(SLIDES)
/** How a person weighs on what they stand on. */
const _fObj = { x: 0, y: -75 * GRAVITY, z: 0 }

/** What is under somebody's feet, and carries them along. */
export class Footing {
  private readonly build: BuildWorld
  private readonly collider: RAPIER_NS.Collider
  private readonly downRay: RAPIER_NS.Ray
  carrier: RAPIER_NS.RigidBody | null = null
  /** Whether what was under our feet last was level enough to stand on. */
  gentle = false
  /** Steps for which what we stand on still counts as underfoot. */
  private riding = 0

  constructor(build: BuildWorld, collider: RAPIER_NS.Collider) {
    this.build = build
    this.collider = collider
    this.downRay = new build.rapier.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 })
  }
  /** Whether nothing is below this place for so many meters. */
  clear({ x, y, z }: Vector3, room: number) {
    this.downRay.origin.x = x
    this.downRay.origin.y = y + 0.3
    this.downRay.origin.z = z
    return !this.build.physics.castRay(this.downRay, room + 0.3, true, undefined, undefined, this.collider)
  }
  /**
   * Standing on something that carries us, the push that keeps our feet down must not become a way along it. The physics lets
   * all of it slide down any tilt as soon as we mean to go downhill at all, and what carries us always moves a hair: on a
   * deck that leaned a little and never came to rest, somebody standing still slid slowly off it.
   */
  hold(done: { x: number; z: number }, move: Vector3) {
    const meant = Math.hypot(move.x, move.z),
      went = Math.hypot(done.x, done.z)
    if (went <= meant) return
    done.x *= meant / went
    done.z *= meant / went
  }
  /** In the air for now. */
  leave() {
    this.carrier = null
    this.riding--
  }
  /** Looks for what these feet stand on, and weighs on it. Gives the loose build that it is, if it is one. */
  find(feet: Vector3): Group | null {
    let on: Group | null = null
    this.downRay.origin.x = feet.x
    this.downRay.origin.y = feet.y + 0.3
    this.downRay.origin.z = feet.z
    const hit = this.build.physics.castRayAndGetNormal(this.downRay, 0.8, true, undefined, undefined, this.collider)
    this.gentle = !!hit && hit.normal.y > GENTLE
    const body = hit?.collider.parent()
    const group = hit && this.build.byCollider.get(hit.collider.handle)?.group
    if (group && !group.fixed) on = group
    if (body?.isKinematic() && on) this.carrier = body
    if (body?.isDynamic()) {
      this.carrier = body
      body.addForceAtPoint(_fObj, feet, this.riding < 0)
      this.riding = 24
    }
    return on
  }
}
