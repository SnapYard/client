import type RAPIER_NS from '@dimforge/rapier3d-compat'
import { Quaternion, Vector3 } from 'three'
import type { BuildWorld, FlyKey, Group, Part } from './build.ts'
import { boundsOf } from './catalog.ts'
import { swell } from './vehicle/balloons.ts'
import { press, reverse, shared, balance, effect, flyKeys, keyWith, firing, extras, whirl } from './vehicle/channels.ts'
import { sail } from './vehicle/marine.ts'
import { charge, measure } from './vehicle/hover.ts'
import { refresh } from './vehicle/machines.ts'
import { lower, roofed } from './vehicle/roof.ts'
import { IDLE, type WheelState, type BalloonState, type Machine, type PadState } from './vehicle/types.ts'
import { steer, drive, powertrain, resist } from './vehicle/wheels.ts'

export {
  IDLE,
  type BalloonState,
  type Controls,
  type Machine,
  type PadState,
  type WheelState,
} from './vehicle/types.ts'
export { BURST, landingCores } from './vehicle/balloons.ts'
export { ROOFED } from './vehicle/roof.ts'
export { channelOf, pushOf } from './vehicle/channels.ts'

/**
 * Everything that drives, flies or turns. Finding machines, wheels, balloons and channels each have a file in `vehicle/`.
 * `all`, `revision`, `casts`, `activeMachine`, `wheelFilter`, `padFilter` and `reversed` are for those files alone.
 */
export class Vehicles {
  all: Machine[] = []
  /** Every machine on the island. Always current, even before the first physics step or while paused. */
  get machines(): readonly Machine[] {
    refresh(this)
    return this.all
  }
  readonly wheels = new Map<number, WheelState>()
  readonly balloons = new Map<number, BalloonState>()
  readonly pads = new Map<number, PadState>()
  /** Propellers: how far around, in radians, and how fast. */
  readonly props = new Map<number, { angle: number; speed: number }>()
  revision = -1
  readonly build: BuildWorld
  casts = new Map<string, RAPIER_NS.Shape>()
  activeMachine: Machine | null = null
  readonly wheelFilter = (o: RAPIER_NS.Collider) =>
    !o.isSensor() &&
    !this.activeMachine!.groups.has(this.build.byCollider.get(o.handle)?.group as Group) &&
    !o.parent()?.isKinematic()

  padFilter?: (o: RAPIER_NS.Collider) => boolean

  constructor(build: BuildWorld) {
    this.build = build
  }

  machineOf(part: Part) {
    refresh(this)
    return this.all.find(m => m.parts.has(part)) ?? null
  }
  readonly reversed = new Set<number>()

  /** Sets a build the right way up where it is. */
  flip(m: Machine) {
    if (!m.seat) return false
    const g = m.seat.links[0].group
    // One that is held to the ground anywhere stays where it is.
    if ([...m.groups].some(o => o.fixed) || (m.groups.size > 1 && Math.abs(m.speed) > 3)) return false
    const b = g.body,
      r = b.rotation(),
      f = new Vector3(0, 0, -1).applyQuaternion(new Quaternion(r.x, r.y, r.z, r.w)),
      q = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), Math.atan2(-f.x, -f.z))
    const com = b.worldCom(),
      local = new Vector3().copy(b.localCom() as Vector3).applyQuaternion(q),
      floor = (x: number, z: number) => Math.max(this.build.terrain?.heightAt(x, z) ?? 0, 0)
    let drop = Math.max(com.y + 0.6, floor(com.x, com.z) + 1.8)
    // High enough for whatever reaches furthest down, over the ground that will be below it.
    for (const p of m.parts) {
      const l = p.links[0],
        at = l.pos.clone().applyQuaternion(q).sub(local)
      drop = Math.max(drop, floor(com.x + at.x, com.z + at.z) + 0.1 - at.y - boundsOf(p.def, l.quat).min.y)
    }
    const still = { x: 0, y: 0, z: 0 }
    for (const o of m.groups) {
      o.body.setTranslation({ x: com.x - local.x, y: drop - local.y, z: com.z - local.z }, true)
      o.body.setRotation(q, true)
      o.body.setLinvel(still, true)
      o.body.setAngvel(still, true)
    }
    return true
  }
  /** Someone gets out: it stops being driven, and settles. */
  vacate(m: Machine) {
    if (m.balloons.length || m.pads.length) for (const g of m.groups) if (!g.fixed && g.body.isValid()) g.body.wakeUp()
    m.occupied = false
    m.controls = { ...IDLE }
  }

  /** In a copy of somebody else's world: turns the wheels, fills the balloons and lights the hover pads of builds that they move. */
  follow(dt: number, time = this.build.time) {
    refresh(this)
    for (const m of this.all) {
      for (const w of m.wheels) w.angle += w.omega * dt
      swell(this, m)
      charge(this, m)
      measure(this, m, time)
      whirl(this, m, m.occupied ? m.controls : IDLE)
    }
  }

  update(dt: number, time = this.build.time) {
    refresh(this)
    for (let i = 0; i < this.all.length; i++) {
      const m = this.all[i]
      let moving = false
      for (const g of m.groups)
        if (!g.fixed && !g.body.isSleeping()) {
          moving = true
          break
        }
      m.moving = moving
      const c = m.occupied ? m.controls : IDLE
      const body = steer(m, c, dt)
      const awake =
        moving ||
        m.hovering ||
        (m.occupied && !!(c.throttle || c.boost || c.on || c.turn || c.steer || (c.brake && m.balloons.length)))
      if (awake) {
        drive(this, m, c, dt)
        resist(m, body)
      } else
        for (let j = 0; j < m.wheels.length; j++) {
          const w = m.wheels[j]
          w.angle += w.omega * dt
          w.omega *= 0.995
          w.slip = 0
          if (w.part.links[0].group.fixed) {
            w.contact = false
            w.lift += (-(w.axle.part.def.axle?.sag ?? 0) - w.lift) * 0.05
          }
        }
      if (awake && m.marine.length) sail(this, m, c, time)
      extras(this, m, c, awake, time)
      powertrain(m, c, dt)
    }
  }

  // ---------------------------------------------------------------- channels (vehicle/channels.ts)
  /** Lift is not switched on under a roof: then nothing has moved, and `why` says so. */
  press(m: Machine, channel?: number): (NonNullable<ReturnType<typeof press>> & { why?: string }) | null {
    const why = roofed(this, m, channel)
    return why ? { ...balance(m), up: false, pads: false, why } : press(m, channel)
  }
  lower(m: Machine, channel?: number) {
    lower(m, channel)
  }
  reverse(m: Machine, channel: number) {
    return reverse(this, m, channel)
  }
  shared(m: Machine, channel: number) {
    return shared(m, channel)
  }
  balance(m: Machine) {
    return balance(m)
  }
  effect(m: Machine, ...channels: number[]) {
    return effect(m, ...channels)
  }
  flyKeys(m: Machine): Record<FlyKey, number[]> {
    return flyKeys(m)
  }
  keyWith(m: Machine, key: FlyKey, n: number) {
    return keyWith(m, key, n)
  }
  firing(m: Machine, p: Part) {
    return firing(m, p)
  }
}
