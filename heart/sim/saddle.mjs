// Riding is opt-in. The real wing profile, seat clearance and passenger
// from Sky Canyon apply on the coast too.
import { at, angles, rotation, rotate } from './math.mjs'
import { xyz, clamp, wrap } from './parts.mjs'
import { chooseSeat, rider } from './fit.mjs'
import { balanceWings, passengerMass, wingProfile } from './trials.mjs'
import { gaitStep } from './creature.mjs'
import { gap, together } from './wayfinder.mjs'
import { dt } from './course.mjs'
import { support } from './support.mjs'

export function saddleFit(a, design) {
  const { index, issue } = chooseSeat(design, a.seats, [])
  if (issue) return { issue }
  const seat = a.seats[index],
    weights = [{ ...seat, y: seat.y + 0.5 + rider.height / a.u, mass: passengerMass }]
  if (support(a, weights).unstable) return { issue: 'Move the seat over the feet to steady the load.' }
  const trim = wingProfile(a, [seat])
  return { seat, flies: trim.lift >= 1.32, advice: trim.advice }
}
export class Saddle {
  constructor(h) {
    this.h = h
    this.active = false
    this.airborne = false
    this.landing = false
  }
  slot() {
    const { a, design } = this.h.self
    return saddleFit(a, design)
  }
  board(q) {
    const h = this.h,
      pet = h.self,
      { rb, a } = pet
    if (this.active) return ''
    if (h.stowed || !pet.onFloor || h.wet) return 'Wait until all paws are on dry ground.'
    if (h.life.fetch.active) return 'Call me back before climbing aboard.'
    const slot = this.slot()
    if (slot.issue) return slot.issue
    const { seat: s, flies } = slot
    const hip = xyz(s.x * a.u, (s.y + 0.5) * a.u + rider.height, s.z * a.u)
    const foot = at(rb.translation(), rb.rotation(), hip.x, hip.y, hip.z)
    const chest = { ...q, y: q.y + 0.91 }
    if (gap(foot, q) > 4.25 || Math.abs(chest.y - foot.y) > 2.45 || !h.life.clear(chest, foot))
      return 'Come closer to the saddle.'
    const shape = new h.r.Capsule(rider.half, rider.radius)
    if (
      h.world.intersectionWithShape(
        foot,
        rb.rotation(),
        shape,
        h.r.QueryFilterFlags.EXCLUDE_SENSORS,
        together,
        h.player,
        rb,
      )
    )
      return 'Move out from under the roof first.'
    this.mass = h.world.createCollider(
      h.r.ColliderDesc.capsule(rider.half, rider.radius)
        .setTranslation(hip.x, hip.y, hip.z)
        .setCollisionGroups(together)
        .setMass(passengerMass),
      rb,
    )
    this.active = true
    this.start = { ...q }
    this.seat = s
    this.flying = flies
    this.airborne = false
    this.landing = false
    this.time = 0
    this.sink = 0
    this.turn = pet.heading
    h.wait = false
    h.life.wake()
    h.life.react('excited')
    h.life.activity = 'ride'
    h.route.reset()
    balanceWings(pet, [s])
    return ''
  }
  riderPose() {
    const { rb, a } = this.h.self,
      s = this.seat
    if (!this.active) return null
    const q = rb.rotation(),
      v = angles(q)
    return {
      p: at(rb.translation(), q, s.x * a.u, (s.y + 0.5) * a.u - 0.265, s.z * a.u),
      up: rotate(q, xyz(0, 1, 0)),
      yaw: v.yaw,
      bank: v.roll,
      pitch: v.pitch,
      velocity: rb.linvel(),
    }
  }
  side() {
    const h = this.h,
      { rb, a } = h.self,
      p = rb.translation(),
      yaw = angles(rb.rotation()).yaw
    const shape = new h.r.Capsule(0.535, 0.357)
    for (const along of [0, -0.7, 0.7, -1.52])
      for (const sign of [1, -1]) {
        const lateral = sign * (a.width * 0.5 + (h.wings.length ? 1.5 : 0.85))
        const v = at(p, rotation(yaw), lateral, 0, along)
        v.y = h.floor(v, 0.62, a.stance + 1.83)
        if (v.y <= h.water || Math.abs(p.y - a.stance - v.y) > 0.76) continue
        const mid = xyz(v.x, v.y + 0.925, v.z)
        if (
          !h.life.clear(p, mid) ||
          h.world.intersectionWithShape(
            mid,
            rotation(),
            shape,
            h.r.QueryFilterFlags.EXCLUDE_SENSORS,
            undefined,
            h.player,
          )
        )
          continue
        v.y += 0.05
        return v
      }
    return null
  }
  leave(force = false) {
    const h = this.h
    if (!this.active) return {}
    if (!force && (!h.self.onFloor || this.airborne || h.wet)) {
      this.landing = true
      return { issue: 'Glide down over land, then hop off.' }
    }
    const dry = !this.airborne && !h.wet && h.self.onFloor
    const spot = dry ? this.side() : null
    if (!spot && !force) return { issue: 'No clear ground beside me. Move into the open.' }
    if (this.mass?.isValid()) {
      h.world.removeCollider(this.mass, true)
      // Rapier would otherwise defer the change to the next world step.
      h.self.rb.recomputeMassPropertiesFromColliders()
    }
    balanceWings(h.self)
    this.mass = this.seat = null
    this.active = this.landing = this.airborne = false
    h.life.activity = 'follow'
    h.life.react('affection')
    h.called = 1.72
    h.wet = 0
    h.fly = false
    h.pace = 0
    h.turn = 0
    h.intent = {}
    h.bearing = h.self.heading
    h.ticks = 0
    if (!spot) h.stow()
    return { at: spot || this.start }
  }
  drive(input) {
    const h = this.h,
      pet = h.self,
      { rb, a } = pet
    const { x = 0, z = 0, up = false, down = false } = input || {}
    const p = rb.translation()
    this.time += dt
    if (up) this.landing = false
    const goUp = up && this.flying && p.y < 78 && !down
    const descend = this.landing || down || p.y > 80
    const steer = Math.hypot(x, z) > 0.03
    if (steer) {
      const target = Math.atan2(-x, -z)
      this.turn = wrap(this.turn + clamp(wrap(target - this.turn), -3.6 * dt, 3.6 * dt))
    }
    const alignment = steer ? Math.cos(Math.atan2(-x, -z) - pet.heading) : 0
    const pace = steer ? clamp(Math.hypot(x, z), 0, 1) * clamp((alignment - 0.05) * 1.18, 0, 1) : 0
    const command = { x: 0, z: -pace, yaw: this.turn, up: goUp, down: descend || !this.flying, runway: true }
    if (p.y < h.water + 0.14 * a.u && !goUp) {
      h.wet += dt
      gaitStep(pet, { paddle: h.wet, surface: h.water, swim: command })
    } else {
      h.wet = 0
      gaitStep(pet, command)
    }
    h.foldWings(pet.fold)
    this.airborne = !pet.onFloor && pet.air > 0.084
    h.fly = this.airborne
    h.life.activity = this.airborne ? 'soar' : 'ride'
    if (p.y < h.water - 3 || Math.hypot(p.x, p.z) > (h.shore ?? 3900)) this.sink += dt
    else this.sink = 0
    const pose = this.riderPose()
    if (this.sink > 0.24) pose.rescue = true
    return pose
  }
}
