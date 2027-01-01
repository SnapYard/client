import type RAPIER_NS from '@dimforge/rapier3d-compat'
import { Quaternion, Vector3 } from 'three'
import { v3, type BuildWorld, type Group, type Part } from './build.ts'
import { aside } from './character/aside.ts'
import { Body } from './character/body.ts'
import { keepNear, keepOver, WORLD } from './character/bounds.ts'
import { Footing } from './character/footing.ts'
import { lean, type Push } from './character/lean.ts'
import { HALF_BODY, RADIUS } from './character/shape.ts'
import { surface, wade, waterAt } from './character/water.ts'
import type { Roost } from './eagle.ts'
import { ROOM, soar, type Glider } from './glider.ts'
import { carried, type Lead, type MoveInput } from './person.ts'
import type { Perch } from './rider.ts'
import type { Yard } from './terrain.ts'
import { GRAVITY } from './units.ts'

export type { Lead, MoveInput, Person } from './person.ts'

/** The figure's solid shape. */
export const TALL = { half: HALF_BODY, radius: RADIUS }
/** Less up or down than this in one step, in meters, is our feet settling and not our being put somewhere. Told to the physics
 * as a place every time, it kept whatever we stood on from ever coming to rest. */
const PLACED = 1e-3
const _move = new Vector3(),
  _poseTmp = { pos: new Vector3(), quat: new Quaternion() }

/** Walks, jumps, swims, rides on moving builds and pushes light ones. */
export class Character {
  readonly pos = new Vector3()
  readonly prev = new Vector3()
  readonly vel = new Vector3()
  yaw = 0
  grounded = false
  swimming = false
  /** Hovering over the starting platform to build. */
  flying = false
  /** Where a match keeps us: no more than `r` meters from here, on foot, swimming or in the air. */
  home: { x: number; z: number; r: number } | null = null
  /** A single owner's companion. The renderer uses the same astride pose as an eagle. */
  saddle?: { riding: true; bank: number; nose: number }
  seat: Part | null = null
  /** With a piece or a saved build in hand. */
  holding = false
  /** On a worm's back. */
  perch: Perch | null = null
  /** On an eagle's back. */
  roost: Roost | null = null
  /** Hanging from an open glider. */
  gliding = false
  glider: Glider | null = null
  /** How far the glider is leaning into a turn, and nosing down. */
  bank = 0
  nose = 0
  /** Radians that a glider, worm or eagle has turned us since the camera last looked. */
  turned = 0
  /** Which way is up from what we stand on. */
  readonly normal = new Vector3(0, 1, 0)
  /** In a battle: how fast we may go, none at all if 0, and which way to face whatever way we walk. */
  pace = 1
  face: number | null = null
  lead: Lead | null = null
  /** Set for one step when landing, for sound and animation. */
  landed = 0
  readonly collider: RAPIER_NS.Collider
  /** The pieces of worms, which nobody leans on. */
  readonly passes: Set<number>
  private readonly body: Body
  private readonly footing: Footing
  private readonly build: BuildWorld
  /** The loose build underfoot. */
  on: Group | null = null
  /** In a copy of somebody else's world, the loose build we are leaning on: only they can move it. */
  push: Push | null = null
  private coyote = 0
  private buffered = 0

  constructor(build: BuildWorld, at: Vector3) {
    this.build = build
    this.pos.copy(at)
    this.prev.copy(at)
    this.body = new Body(build, at)
    this.collider = this.body.collider
    this.passes = this.body.passes
    this.footing = new Footing(build, this.collider)
  }

  /** Where we may fly. */
  private yard: Yard = { x: 0, z: 0, half: 0 }
  /** Takes off, if standing or jumping on the starting platform. */
  takeOff() {
    const yard = this.build.terrain?.yardAt(this.pos.x, this.pos.z)
    if (this.seat || carried(this) || !yard) return false
    this.flying = true
    this.swimming = false
    this.yard = yard
    this.gliding = false
    this.grounded = false
    this.footing.carrier = null
    this.vel.y = Math.max(this.vel.y, 10)
    this.body.snap(false)
    return true
  }
  /** Stops flying and falls. */
  drop() {
    if (!this.flying) return
    this.flying = false
    this.coyote = this.buffered = 0
    this.vel.y = Math.min(0, this.vel.y)
    this.body.snap(true)
  }

  /** Whether we are falling with room below to open a glider. */
  get canGlide() {
    const { x, y, z } = this.pos
    if (
      this.home ||
      this.gliding ||
      this.flying ||
      this.seat ||
      carried(this) ||
      this.swimming ||
      this.grounded ||
      this.vel.y > 8
    )
      return false
    return y - (this.build.terrain?.heightAt(x, z) ?? 0) > ROOM && this.footing.clear(this.pos, ROOM)
  }
  /** Opens a glider in mid-air. */
  glide(g: Glider) {
    if (!this.canGlide) return false
    this.glider = g
    this.gliding = true
    this.bank = this.nose = 0
    this.buffered = 0
    this.thrown = 0
    const v = Math.hypot(this.vel.x, this.vel.z)
    if (v > 2) this.yaw = Math.atan2(-this.vel.x, -this.vel.z)
    return true
  }
  /** Leaves a worm's or eagle's back at this speed. */
  hop(x: number, y: number, z: number) {
    this.perch = this.roost = this.bound = null
    this.normal.set(0, 1, 0)
    this.vel.set(x, y, z)
    this.grounded = false
    this.coyote = this.buffered = 0
    this.thrown = y > 0 ? 0.4 : 0
  }
  /** Only firm ground and fixed builds get high steps. Doors, landmarks, puzzle pieces and jacks do not. */
  private readonly firm = (c: RAPIER_NS.Collider) => {
    const { byCollider, terrain } = this.build,
      l = byCollider.get(c.handle)
    if (l) return l.group.fixed && !l.part.kept && !this.build.jacksOf(l).length
    if (terrain?.tiles.has(c.handle) || terrain?.mounds.has(c.handle)) return true
    return (c.parent()?.isFixed() ?? true) && !terrain?.solid.has(c.handle) && !terrain?.landAt(this.pos.x, this.pos.z)
  }
  /** Moves the solid body to where something else has carried us. */
  place() {
    this.body.next(this.pos)
  }

  /** Thrown up and away by something much bigger. */
  fling(dx: number, dz: number) {
    this.bound = null
    const l = Math.hypot(dx, dz) || 1
    this.gliding = false
    this.vel.set((dx / l) * 21, 12, (dz / l) * 21)
    this.grounded = false
    this.coyote = this.buffered = 0
    this.thrown = 0.5
  }
  /** Sent off at this speed, not to be steered for so many seconds. */
  launch(x: number, y: number, z: number, secs: number) {
    if (this.lead) return // it has already jumped where it is played
    this.bound = null
    this.gliding = false
    this.vel.set(x, y || this.vel.y, z)
    if (y > 0.5) {
      this.grounded = false
      this.coyote = 0
    }
    this.thrown = secs
  }
  /** Knocked by somebody else. */
  shove(x: number, y: number, z: number, secs: number) {
    if (this.lead) this.lead.shove(x, y, z, secs)
    else this.launch(x, y, z, secs)
  }
  private thrown = 0
  /** The way it has leapt, which it keeps to until it lands, whatever is pressed. */
  bound: { x: number; z: number } | null = null
  /** Makes this one of a party who walk through each other. */
  joins() {
    this.body.joins()
  }
  teleport(p: Vector3) {
    this.drop()
    this.swimming = this.gliding = false
    this.perch = this.roost = this.bound = null
    this.normal.set(0, 1, 0)
    this.pos.copy(p)
    this.prev.copy(p)
    this.vel.set(0, 0, 0)
    this.footing.carrier = null
    this.body.put(this.pos)
    this.lead?.moved(this)
  }
  /**
   * Goes where this step took us, and tells the physics. `own` is how far up or down of it was our own speed. The rest was a
   * step up, the drop off an edge, or the ground found under our feet: nothing moves a person, so whatever they touch takes
   * their speed whole, and being set down a hand's breadth lower in one step would count as falling at sixteen meters a
   * second. That threw a plane off its wheels when somebody ran along its wing. That part is no speed: we are put there.
   */
  private go(done: { x: number; y: number; z: number }, own: number) {
    const placed = done.y - own
    this.pos.x += done.x
    this.pos.y += done.y
    this.pos.z += done.z
    if (this.pos.y < -20) this.teleport(new Vector3(0, 4, 6))
    else if (Math.abs(placed) > PLACED) this.body.lift(placed)
    this.body.next(this.pos)
  }

  sit(part: Part) {
    this.drop()
    this.swimming = this.gliding = false
    this.perch = this.roost = this.bound = null
    this.normal.set(0, 1, 0)
    this.seat = part
    this.collider.setEnabled(false)
    this.vel.set(0, 0, 0)
  }
  stand(clearance = 1.7) {
    const seat = this.seat
    if (!seat) return
    // A seat may say how far aside there is room, as on a narrow bridge.
    clearance = seat.def.p?.clear ?? clearance
    this.seat = null
    this.collider.setEnabled(true)
    // Another player may have taken the seat away from under us.
    const there = this.build.parts.get(seat.id) === seat,
      w = there ? this.build.worldPose(seat.links[0]) : { pos: this.pos.clone(), quat: new Quaternion() },
      side = aside(this.build, w, clearance, this.collider)
    this.pos.copy(side)
    this.prev.copy(side)
    if (there) this.vel.copy(v3(seat.links[0].group.body.linvel())).multiplyScalar(0.6)
    else this.vel.set(0, 0, 0)
    this.body.put(this.pos)
  }

  update(input: MoveInput, dt: number, time: number) {
    this.prev.copy(this.pos)
    this.landed = 0
    this.push = null
    if (this.lead) {
      this.lead.step(this, dt)
      this.place()
      return
    }
    if (this.seat) {
      const now = this.build.parts.get(this.seat.id)
      if (now) this.seat = now
      else this.stand()
    } // a jack remakes the parts it lifts
    if (this.seat || carried(this)) this.on = null
    if (this.seat) {
      const w = this.build.worldPose(this.seat.links[0], _poseTmp)
      this.pos.copy(w.pos)
      return
    }
    if (carried(this)) return // the worm or eagle moves us
    const level = waterAt(this.build, this.pos.x, this.pos.z, time),
      depth = level - this.pos.y
    // Enter at the waist, walk again in the shallows. A passing crest mustn't
    // alternate between walking and swimming every other frame.
    this.swimming = !this.flying && depth > (this.swimming ? 0.5 : 0.72)
    if (this.swimming) this.gliding = false
    if (this.grounded || this.gliding || this.swimming) this.bound = null
    const wish = this.bound ?? input
    const fast = input.run || (this.swimming && input.jump)
    const speed =
      (this.flying ? (fast ? 12 : 5.5) : this.swimming ? (fast ? 4.75 : 3.35) : fast ? 7.4 : 4.3) * this.pace
    const accel = this.flying
      ? input.x || input.y || input.z
        ? 7
        : 16 // stop crisply, so you stay where you let go
      : this.grounded
        ? 14
        : this.swimming
          ? 6.5
          : 4.5
    const f = 1 - Math.exp(-accel * dt)
    this.thrown -= dt
    if (this.gliding) soar(this, input, dt)
    else if (this.thrown <= 0) this.vel.x += (wish.x * speed - this.vel.x) * f
    if (!this.gliding && this.thrown <= 0) this.vel.z += (wish.z * speed - this.vel.z) * f
    if (!this.gliding && this.pace && (wish.x || wish.z || this.face !== null)) {
      const want = this.face ?? Math.atan2(-wish.x, -wish.z)
      this.yaw += Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw)) * (1 - Math.exp(-13 * dt))
    }
    this.coyote = this.grounded ? 0.1 : this.coyote - dt
    this.buffered = input.jump && this.pace ? 0.12 : this.buffered - dt
    if (this.flying) {
      this.vel.y += (input.y * speed - this.vel.y) * f
    } else if (this.gliding) {
      /* soar() has set it */
    } else if (this.swimming) {
      if (surface(this, this.build, level, depth, dt, time, input.jump)) this.buffered = this.coyote = 0
    } else {
      this.vel.y -= GRAVITY * (this.vel.y > 0 ? 1.7 : 2.2) * dt
      if (this.buffered > 0 && this.coyote > 0) {
        this.vel.y = 7
        this.coyote = this.buffered = 0
        this.grounded = false
      }
    }
    if (this.thrown <= 0) wade(this, this.build, input, depth)
    this.vel.y = Math.max(-45, this.vel.y)

    _move.copy(this.vel).multiplyScalar(dt)
    let sinks = 0
    const rides = !!this.footing.carrier?.isValid() && this.grounded
    if (rides) {
      // Ride along with whatever we stand on.
      const v = this.footing.carrier!.velocityAtPoint(this.pos)
      _move.x += v.x * dt
      _move.z += v.z * dt
      _move.y += sinks = Math.min(0, v.y) * dt
      const spin = this.footing.carrier!.angvel().y * dt
      this.yaw += spin
    }
    keepNear(this.pos, _move, this.home ?? WORLD)
    if (this.flying) keepOver(this.pos, _move, this.yard)
    const done = this.body.walk(_move, this.grounded && this.vel.y <= 0 ? this.firm : null, !!(wish.x || wish.z)),
      was = this.grounded
    this.grounded = !this.flying && this.body.grounded && this.vel.y <= 0.01
    if (this.grounded) {
      this.gliding = false
      if (!was) this.landed = -this.vel.y
      this.vel.y = Math.max(this.vel.y, -1.5)
    } else if (this.vel.y > 0 && done.y < _move.y * 0.3) this.vel.y = 0
    if (rides && this.footing.gentle) this.footing.hold(done, _move)
    // On the ground none of the way up or down is our own speed, but for sinking with what carries us.
    this.go(done, this.grounded ? sinks : Math.max(Math.min(0, _move.y), Math.min(Math.max(0, _move.y), done.y)))
    this.on = null
    this.footing.leave()
    if (this.grounded) {
      this.push = lean(this.build, this.body, this.pos, this.vel, input)
      this.on = this.footing.find(this.pos)
    }
  }
}
