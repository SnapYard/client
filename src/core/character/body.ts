import type RAPIER_NS from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import type { BuildWorld } from '../build.ts'
import { BRICK, PLATE, STEP } from '../units.ts'
import { HALF_BODY, LEDGE, RADIUS, REACH } from './shape.ts'

/** We slide down ground that is steeper than this, in radians. */
export const SLIDES = 1.0
/** Step heights in meters. Rapier handles two plates, fixed builds allow a brick, and tiles and low mounds allow LEDGE. */
const RISE = PLATE * 2 + 0.03,
  TALL = BRICK + 0.03,
  DEPTH = 0.12,
  /** How far to either side of the contact the front of a boot reaches. */
  SIDE = 0.14,
  /** The gap Rapier leaves between the body and a surface. */
  SKIN = 0.02
/** How far down to ground that we are kept on, in meters. */
const SNAP = 0.24
const _tObj = { x: 0, y: 0, z: 0 },
  _sObj = { x: 0, y: 0, z: 0 }
const _up = new Vector3(),
  _level = { x: 0, y: 0, z: 0, w: 1 },
  UP = { x: 0, y: 1, z: 0 }

/** Rapier's flag for leaving sensors out. */
const NO_SENSORS = 8

type Firm = (c: RAPIER_NS.Collider) => boolean

/** The figure as the physics has it: a solid shape that goes only where it is told, but for what stands in its way. */
export class Body {
  readonly collider: RAPIER_NS.Collider
  private readonly solid: RAPIER_NS.RigidBody
  private readonly controller: RAPIER_NS.KinematicCharacterController
  private readonly build: BuildWorld
  private readonly down: RAPIER_NS.Ray
  /** On its way up a step. */
  private climbs = false
  /** A point on the tread being climbed, to finish it on release and stay grounded across its lip. */
  private readonly support = new Vector3(0, -Infinity, 0)
  /** The pieces of worms: nobody leans on them. One that moves throws you, and one that lies still stops you like a rock. */
  readonly passes = new Set<number>()
  /** Which groups of colliders stop it, when not all do. */
  private stops: number | undefined

  constructor(build: BuildWorld, at: Vector3) {
    const { rapier, physics } = build
    this.build = build
    this.down = new rapier.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: -1, z: 0 })
    this.solid = physics.createRigidBody(
      rapier.RigidBodyDesc.kinematicPositionBased().setTranslation(at.x, at.y + REACH, at.z),
    )
    this.collider = physics.createCollider(rapier.ColliderDesc.capsule(HALF_BODY, RADIUS).setFriction(0.3), this.solid)
    build.figures.add(this.collider.handle)
    this.controller = physics.createCharacterController(SKIN)
    this.controller.enableAutostep(RISE, DEPTH, true)
    this.controller.enableSnapToGround(SNAP)
    this.controller.setMaxSlopeClimbAngle(0.95)
    this.controller.setMinSlopeSlideAngle(SLIDES)
  }
  /** Makes this one of a party who walk through each other. */
  joins() {
    this.collider.setCollisionGroups(0x0002ffff)
    this.stops = 0xfffffffd | 0
  }
  /** Whether it can lean on something. */
  readonly blocks = (c: RAPIER_NS.Collider) => !c.isSensor() && !this.passes.has(c.handle)
  /** Whether it is kept on ground that falls away under it. */
  snap(on: boolean) {
    if (on) this.controller.enableSnapToGround(SNAP)
    else this.controller.disableSnapToGround()
  }
  /**
   * How far it gets when it means to go this far, and then whether it is `grounded`. `tall` says which surfaces are firm enough to climb.
   * Never give the controller a filter that asks a collider anything: Rapier has them all in hand meanwhile, so each question
   * throws, unseen, and the world can't be freed again.
   */
  walk(move: Vector3, tall: Firm | null = null, walking = true) {
    const { controller } = this,
      l = Math.hypot(move.x, move.z)
    let step = this.go(move)
    // A downward sweep can miss the exact point where the vertical face meets the rounded end of the
    // capsule. Check straight ahead before walking through the lip of a step we were already climbing.
    const retry = this.climbs && tall && l > 1e-6 && step.y < 0 && !controller.numComputedCollisions()
    if (retry) this.go(_up.set(move.x, 0, move.z))
    const blocked = step.x * move.x + step.z * move.z < l * l * 0.75
    this.climbs = !!tall && l > 1e-6 && (this.climbs || blocked || step.y > 0.002) && this.edge(tall, move, l, walking)
    if (this.climbs) {
      // Stay on the curve of the capsule over the lip. Otherwise autostep can finish the whole rise in one tick.
      controller.disableAutostep()
      step = this.go(_up)
      controller.enableAutostep(RISE, DEPTH, true)
    } else if (retry) step = this.go(move)
    if (!this.climbs && Number.isFinite(this.support.y) && tall && this.supported(tall)) {
      // The rounded end crossing the lip can miss the ground for a tick. Only the tread just reached can still carry us.
      if (!controller.computedGrounded() && Math.abs(step.y) < 0.003) this.climbs = true
      if (!walking && this.grounded && step.y < -0.003) step.y = 0
    } else if (!this.climbs) this.support.y = -Infinity
    return step
  }
  /** On a one-stud stair the next face can leave the capsule just shy of the crest. Don't snap down
   * the round corner on release, but do fall if the piece underneath has gone. */
  private supported(tall: Firm) {
    const at = this.solid.translation(),
      p = this.support
    if (Math.abs(at.y - REACH - p.y - SKIN) >= SKIN / 2 || Math.hypot(p.x - at.x, p.z - at.z) > RADIUS + DEPTH)
      return false
    const o = this.down.origin
    o.x = p.x
    o.y = p.y + SKIN
    o.z = p.z
    const top = this.build.physics.castRay(this.down, 2 * SKIN, true, NO_SENSORS, this.stops, this.collider)
    return top && Math.abs(top.timeOfImpact - SKIN) < 0.002 && tall(top.collider)
  }
  private go(move: Vector3) {
    this.controller.computeColliderMovement(this.collider, move, NO_SENSORS, this.stops)
    return this.controller.computedMovement()
  }
  /** Finds a firm tread at the contact point and turns the intended motion up around it. */
  private edge(tall: Firm, move: Vector3, l: number, walking: boolean) {
    const { physics } = this.build,
      at = this.solid.translation(),
      from = (up: number) => ({ x: at.x, y: at.y + up, z: at.z })
    for (let i = 0; i < this.controller.numComputedCollisions(); i++) {
      const hit = this.controller.computedCollision(i),
        n = hit?.normal1
      if (!hit?.collider || !n || n.y < -0.05 || n.y > (walking ? 0.995 : 0.9995)) continue
      // Straight at it, and not only along it.
      const flat = Math.hypot(n.x, n.z),
        dir = { x: -n.x / flat, y: 0, z: -n.z / flat }
      const into = dir.x * move.x + dir.z * move.z
      if (into < l * 0.5) continue
      const free = (up: number, way: { x: number; y: number; z: number }, far: number) =>
        !physics.castShape(
          from(up),
          _level,
          way,
          this.collider.shape,
          0,
          far,
          true,
          NO_SENSORS,
          this.stops,
          this.collider,
        )
      const { terrain } = this.build,
        land = terrain?.tiles.has(hit.collider.handle) ? terrain : null,
        mound = terrain?.mounds.has(hit.collider.handle),
        reach = land || mound ? LEDGE + 0.03 : TALL,
        o = this.down.origin
      o.x = hit.witness1.x + dir.x * 0.06
      o.y = at.y - REACH + reach + SKIN
      o.z = hit.witness1.z + dir.z * 0.06
      if (land) {
        // A riser can straddle two tiles. Probe the higher of the two under the toe, before a ray could miss it entirely.
        const floor = land.heightAt(o.x, o.z)
        for (const span of [SIDE, -SIDE]) {
          const x = o.x + dir.z * span,
            z = o.z - dir.x * span,
            y = land.heightAt(x, z)
          if (y > floor && y < o.y - SKIN) {
            o.x = x
            o.z = z
            break
          }
        }
      }
      const top = physics.castRayAndGetNormal(this.down, reach + 2 * SKIN, true, NO_SENSORS, this.stops, this.collider)
      if (!top || top.timeOfImpact < SKIN || top.normal.y < 0.98) continue
      const height = o.y - top.timeOfImpact,
        rise = height - (at.y - REACH) + SKIN,
        same = Math.abs(height - this.support.y) < 0.025,
        // A fast step over a plate can start in Rapier. On release, finish it if the body is already on its way over the lip.
        rounded = !walking && rise < PLATE - 0.006 && n.y > 0.6
      if (rise <= 0) continue
      if (!same && !rounded && rise < RISE + SKIN) {
        // At speed Rapier already takes a single plate and the low undulations of loose sand in stride.
        if (rise < 0.09) continue
        const fast = l >= 2 * STEP
        if (land) {
          if (fast && land.isSoft(at.x, at.z)) continue
        } else if (!mound && (!this.build.byCollider.has(hit.collider.handle) || (fast && rise < 1.4 * PLATE))) continue
      }
      // A wall or brick sitting on a mound must not inherit the reach of the ground below.
      if (rise > TALL) {
        const samePile = mound && hit.collider.handle === top.collider.handle
        if (!samePile && !land?.tiles.has(top.collider.handle)) continue
      }
      if (!tall(hit.collider) || !tall(top.collider)) continue
      if (!same && (!free(SKIN, UP, rise) || !free(rise + SKIN, dir, DEPTH))) continue
      if (walking || same || rounded) this.support.set(o.x, height, o.z)
      // Redirect the remaining stride along the tangent to the rounded foot of the capsule.
      // On release, finish a rise already begun. Coasting must not start the next one.
      const speed = Math.min(1, 0.34 + (0.63 * STEP) / l),
        gap = (hit.witness1.x - at.x) * dir.x + (hit.witness1.z - at.z) * dir.z - (RADIUS + SKIN) * flat,
        approach = Math.min(into, Math.max(0, gap)),
        stride = (into - approach) * speed
      let travel = stride
      if (!walking) {
        // Ease off as the contact normal turns upright at the crest.
        const finish = Math.min(STEP * 1.45, (RADIUS + SKIN) * flat * 0.35)
        travel = same || rounded ? Math.max(finish, stride) : 0
      }
      // Keep the heading on a diagonal. A small inward pressure keeps the body in contact.
      const forward = approach + travel * Math.max(0, n.y),
        side = Math.min(1, forward / into),
        press = forward - into * side + travel * 0.09
      _up.set(
        move.x * side + press * dir.x,
        travel > 0 ? Math.min(rise, travel * flat) : move.y,
        move.z * side + press * dir.z,
      )
      return true
    }
    return false
  }
  get grounded() {
    return this.climbs || this.controller.computedGrounded()
  }
  /** Its feet go here in the next step. */
  next(feet: Vector3) {
    _tObj.x = feet.x
    _tObj.y = feet.y + REACH
    _tObj.z = feet.z
    this.solid.setNextKinematicTranslation(_tObj)
  }
  /** It is up or down from where it was by so much, without having moved there. */
  lift(by: number) {
    const t = this.solid.translation()
    _sObj.x = t.x
    _sObj.y = t.y + by
    _sObj.z = t.z
    this.solid.setTranslation(_sObj, false)
  }
  /** Its feet are here, now. */
  put(feet: Vector3) {
    this.support.y = -Infinity
    this.climbs = false
    const t = { x: feet.x, y: feet.y + REACH, z: feet.z }
    this.solid.setTranslation(t, true)
    this.solid.setNextKinematicTranslation(t)
  }
}
