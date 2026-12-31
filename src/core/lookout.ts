import type RAPIER_NS from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import type { Character, MoveInput } from './character.ts'
import type { Glider } from './glider.ts'
import type { Terrain } from './terrain.ts'
import { HALF } from './terrain/grid.ts'
import { CRUISE, GIRTH, RIDE } from './worm-body.ts'
import type { Worm, WormEvent } from './worms.ts'

/** The stages of one call, sent with the worm so a late arrival sees the same takeoff signal. */
export const CALL = { free: 0, coming: 1, rising: 2, ready: 3 } as const
export type Call = (typeof CALL)[keyof typeof CALL]

/** Dimensions from blender/lookout.py. The worm approaches across the runway, from right to left as seen from the deck. */
const RISE = 20.16,
  RUN = 116,
  CLEAR = 45

/** The hoist at the foot of the runway. Both computers know the time on the island.
 * It rests a little longer at the top so a passenger has time to step off. */
function height(time: number) {
  const t = time % 14
  const u = Math.min(1, Math.max(0, Math.min(t - 3, 14 - t) / 3.5))
  return 0.105 + (RISE - 0.105) * u * u * (3 - 2 * u)
}

/** A drum above a wide strip of deep sand, with a hoist for anyone who misses. */
export class Lookout {
  readonly base: Vector3
  readonly drum: Vector3
  readonly line: Vector3
  readonly lift: Vector3
  readonly lane: number
  readonly worms: readonly Worm[]
  private readonly floor: RAPIER_NS.RigidBody
  private readonly kind: typeof RAPIER_NS.RigidBodyType
  private dive = 0
  private launched = false
  private inFlight = false
  get trimming() {
    return this.launched
  }
  private readonly back = new Vector3()
  private readonly sand: Terrain

  constructor(
    rapier: typeof RAPIER_NS,
    physics: RAPIER_NS.World,
    t: Terrain,
    worms: readonly Worm[],
    site: { x: number; y: number; z: number },
  ) {
    const { x, y, z } = site
    this.sand = t
    this.base = new Vector3(x, y, z)
    this.line = new Vector3(x, y + RISE, z + 13.632)
    this.drum = new Vector3(x - 3.75, y + RISE, z + 1.283)
    this.lane = z + 46
    this.worms = worms
    this.lift = new Vector3(x - 5, y + height(0), z + 8.84)
    this.kind = rapier.RigidBodyType
    this.floor = physics.createRigidBody(
      rapier.RigidBodyDesc.kinematicPositionBased().setTranslation(this.lift.x, this.lift.y, this.lift.z),
    )
    // The traveling lattice fills the shaft beneath the pallet, all the way into its pit.
    const deck = physics.createCollider(
      rapier.ColliderDesc.cuboid(1.63, 0.135, 1.33).setTranslation(0, -0.135, 0),
      this.floor,
    )
    const frame = physics.createCollider(
      rapier.ColliderDesc.cuboid(1.51, 10.15, 1.18).setTranslation(0, -10.42, 0),
      this.floor,
    )
    t.solid.add(deck.handle)
    t.solid.add(frame.handle)
    for (const side of [-1, 1]) {
      const rail = physics.createCollider(
        rapier.ColliderDesc.cuboid(0.07, 0.47, 1.22).setTranslation(1.565 * side, 0.47, 0),
        this.floor,
      )
      t.solid.add(rail.handle)
    }
  }

  /** The controller has already walked on the old floor. Carry the feet through just the floor's own movement. */
  hoist(c: Character, time: number) {
    const p = c.pos,
      l = this.lift,
      y = this.base.y + height(time)
    if (
      !c.seat &&
      !c.perch &&
      !c.flying &&
      !c.gliding &&
      c.vel.y <= 0 &&
      Math.abs(p.x - l.x) < 1.63 &&
      Math.abs(p.z - l.z) < 1.33 &&
      Math.abs(c.prev.y - l.y - 0.02) < 0.04 &&
      Math.abs(p.y - l.y) < 0.18 &&
      Math.abs(y - l.y) < 0.35
    ) {
      // Rapier already includes some of the previous upward velocity in the step.
      p.y = y + 0.02
      c.grounded = true
      c.vel.y = -1.5
      c.place()
    }
    l.y = y
    // Lock at the landings. A stationary kinematic floor and a fixed sill otherwise
    // compete for the same foot contact in Rapier and can trap a walker at the joint.
    const park = Math.abs(y - this.line.y) < 1e-5 || Math.abs(y - this.base.y - 0.105) < 1e-5
    if (park !== this.floor.isFixed()) {
      this.floor.setBodyType(park ? this.kind.Fixed : this.kind.KinematicPositionBased, true)
      if (park) this.floor.setTranslation(l, true)
    }
    if (!park) this.floor.setNextKinematicTranslation(l)
  }

  /** Trim the first glide to the moving back. A pilot still has to leave the deck,
   * open the glider and steer. Banking away or folding the wing ends the assist. */
  launch(c: Character, wish: MoveInput): MoveInput {
    const { x, y, z } = c.pos,
      line = this.line,
      d = this.lane - z
    if (c.grounded) {
      this.inFlight = false
      this.launched = Math.abs(y - line.y) < 0.78 && Math.abs(x - line.x) < 2.7 && z > line.z - 4 && z < line.z + 1.3
    }
    if (!this.launched) return wish
    const w = this.called
    if (
      !w ||
      w.call !== CALL.ready ||
      c.seat ||
      c.perch ||
      (this.inFlight && !c.gliding) ||
      z < line.z - 4 ||
      d < 0.8 ||
      Math.abs(x - line.x) > 8 ||
      y < line.y - 7 ||
      (c.gliding && (c.vel.z < -0.1 || Math.abs(c.bank) > 0.45 || (wish.pitch ?? 0) < -0.35))
    ) {
      this.launched = false
      return wish
    }
    const g = c.glider
    if (!c.gliding || !g) return wish
    this.inFlight = true
    // Account for momentum while the wing opens. Match the angle of descent to this glider's lift.
    // Ahead of the snout the trail doesn't exist yet. Aim for the height of the sand at the crossing.
    const top = w.head.x < x ? this.sand.heightAt(x, this.lane) + RIDE : w.at(w.s - (w.head.x - x), this.back).y
    const target = top + GIRTH - 0.07
    const drop = y - target + c.vel.y * 0.18
    const ratio = Math.max(0, (drop * g.speed) / (Math.max(1, d - 0.21 * c.vel.z) * g.sink))
    const pitch = Math.max(0, Math.min(1, (ratio - 1) / (2.6 - 0.6 * Math.min(ratio, 2.25))))
    return { ...wish, pitch }
  }

  atDrum(p: Vector3) {
    return Math.abs(p.y - this.drum.y) < 1.22 && p.distanceToSquared(this.drum) < 3.85 ** 2
  }

  get called() {
    return this.worms.find(w => w.call !== CALL.free)
  }

  /** Green a flight time before the front of the worm reaches the crossing. This cue is personal.
   * Allow for the jump and the wing opening, then about 20 meters at level speed for a 32 m descending glide. */
  signal(wing: Glider) {
    const w = this.called
    if (!w || w.call !== CALL.ready) return 'wait'
    const flight = 0.8 + 19.6 / wing.speed
    const back = w.head.x - this.line.x + CRUISE * flight
    return back < 4 ? 'wait' : back <= 23 ? 'go' : 'past'
  }

  /** Choose a free local worm. A passenger without the ropes still has first claim on it.
   * A worm waiting at a distant landing might be someone's only way home. */
  beat() {
    if (this.called) return 'A hoopworm has already answered'
    let near: Worm | undefined,
      best = Infinity
    for (const w of this.worms) {
      if (w.rider !== null || w.roped || w.berth || w.homing || Math.max(Math.abs(w.head.x), Math.abs(w.head.z)) > HALF)
        continue
      const cost = Math.hypot(w.head.x - this.line.x + RUN, w.head.z - this.lane) + (w.out < 0 ? 0 : 48)
      if (cost < best) {
        best = cost
        near = w
      }
    }
    if (!near) return 'All the hoopworms are busy. Try again soon.'
    near.call = CALL.coming
    this.dive = near.out < 0 ? 0 : 36
    return ''
  }

  /** Host only. Keep the real trail, body and breach. As soon as the ropes bite, normal steering takes over. */
  approach(w: Worm, dt: number): WormEvent | null | undefined {
    if (!w.call) return
    if (
      w.roped ||
      (w.rider !== null && w.call === CALL.coming) ||
      (w.call === CALL.ready && w.head.x >= this.line.x + CLEAR)
    ) {
      w.call = CALL.free
      w.wait = 14
      return
    }
    w.s0 = w.s
    let event: WormEvent | null = null
    const h = w.head,
      x = this.line.x
    if (w.call === CALL.coming) {
      if (w.out >= 0) {
        w.out = -1
        event = 'dive'
      }
      // Keep the old heading while any of the head is visible. Travel faster only in deep sand.
      if (this.dive > 0) {
        w.hurry(dt, CRUISE + 5)
        this.dive -= w.speed * dt
        w.travel(dt)
        return event
      }
      const dx = x - RUN - h.x,
        dz = this.lane - h.z,
        dist = Math.hypot(dx, dz)
      if (dist > 0.48) {
        w.yaw = Math.atan2(-dx, -dz)
        w.speed = Math.min(44, w.speed + 25 * dt, Math.sqrt(CRUISE ** 2 + 60 * dist))
        w.travel(dt)
        return null
      }
      w.call = CALL.rising
      w.out = 0
      event = 'breach'
    }
    // A single, full-speed pass. The lights are timed to the worm, never the other way around.
    if (h.x >= x - 65) w.call = CALL.ready
    w.yaw = Math.atan2(-16, h.z - this.lane)
    w.speed = CRUISE
    w.travel(dt)
    return event
  }
}

/** The full width of an emerging worm must be in loose sand. */
export function clearRun(t: Terrain, { x, z }: { x: number; z: number }) {
  for (let a = -RUN; a <= CLEAR + 8; a += 2)
    for (const side of [-GIRTH, 0, GIRTH]) if (!t.isSoft(x + a, z + 46 + side)) return false
  return true
}
