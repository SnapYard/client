import { Euler, Quaternion, Vector3 } from 'three'
import type { Character, MoveInput } from './character.ts'
import { carried } from './person.ts'
import type { Terrain } from './terrain.ts'

/** Height of its back above its middle, and where you sit. They must match blender/eagle.py. */
const BACK = 1.6
const SADDLE = { x: 0, z: -1.7 }
/** How far you can walk: to each side, forward and back. */
const EDGE = 1.55,
  FRONT = -2.3,
  REAR = 3.5
/** How far out along a wing, and back along the tail, you can land and still scramble in. */
const WING = 6.5,
  TAIL = 8
/** Meters a second: wandering, waiting for somebody to land, and carrying a rider. Waiting, it all but hovers, so that the slowest glider can catch it. */
const WANDER = 10,
  WAIT = 2.8,
  CRUISE = 17
const CEILING = 135,
  LIMIT = 250

/** Standing on an eagle's back, or riding it. */
export interface Roost {
  eagle: Eagle
  /** Meters right of and behind its middle. */
  x: number
  z: number
  riding: boolean
  /** Seconds since taking the reins. */
  since: number
  /** What the rider asks for: right, down, and faster. */
  steer: number
  dive: number
  hurry: boolean
  /** Landed on a wing or the tail, and climbing in. */
  scramble: boolean
  heading: number
}
/** Position, heading, lean, dive, speed and how hard it is flapping: all that others need to draw it. */
export type EagleState = [
  x: number,
  y: number,
  z: number,
  yaw: number,
  bank: number,
  nose: number,
  speed: number,
  beat: number,
]

const _e = new Euler(),
  _d = new Vector3(),
  _w = new Vector3(),
  _q = new Quaternion()
const near = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a))
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))

/** One giant eagle. It wanders around its path until somebody takes the reins. */
export class Eagle {
  readonly pos = new Vector3()
  readonly quat = new Quaternion()
  /** The same one step ago, for smooth drawing. */
  readonly pos0 = new Vector3()
  readonly quat0 = new Quaternion()
  readonly vel = new Vector3()
  yaw = 0
  /** Leaning into a turn, 1 fully right; and nosing down, -1 climbing to 1 diving. */
  bank = 0
  nose = 0
  speed = WANDER
  /** How hard it flaps, 0 gliding to 1, and where the wings are in the beat. */
  beat = 0.4
  phase = 0
  rider: Pick<Roost, 'steer' | 'dive' | 'hurry'> | null = null
  private next = 1
  private rest = 3
  private readonly path: readonly (readonly [number, number, number])[]
  private readonly terrain: Terrain

  constructor(terrain: Terrain, path: readonly (readonly [number, number, number])[]) {
    this.terrain = terrain
    this.path = path
    const [a, b] = path
    this.pos.set(...a)
    this.yaw = Math.atan2(a[0] - b[0], a[2] - b[2])
    this.turn()
    this.settle()
  }
  private turn() {
    this.quat.setFromEuler(_e.set(-this.nose * (this.nose > 0 ? 0.62 : 0.4), this.yaw, -this.bank * 0.64, 'YXZ'))
  }
  private settle() {
    this.pos0.copy(this.pos)
    this.quat0.copy(this.quat)
  }
  get state(): EagleState {
    const r = (v: number) => Math.round(v * 1000) / 1000
    return [
      r(this.pos.x),
      r(this.pos.y),
      r(this.pos.z),
      r(this.yaw),
      r(this.bank),
      r(this.nose),
      r(this.speed),
      r(this.beat),
    ]
  }
  /** Goes where the eagle in somebody else's world has gone. */
  follow(a: readonly number[], b: readonly number[], k: number, dt: number) {
    const mix = (i: number) => a[i] + (b[i] - a[i]) * k
    this.settle()
    this.pos.set(mix(0), mix(1), mix(2))
    this.yaw = a[3] + near(a[3], b[3]) * k
    this.bank = mix(4)
    this.nose = mix(5)
    this.speed = mix(6)
    this.beat = mix(7)
    this.turn()
    if (this.pos.distanceToSquared(this.pos0) > 25) this.settle()
    else this.vel.copy(this.pos).sub(this.pos0).divideScalar(dt)
    this.flap(dt)
  }
  private flap(dt: number) {
    this.phase = (this.phase + dt * (2.6 + this.beat * 3.4)) % (Math.PI * 2)
  }
  /** Lowest it may fly here: clear of the land and the sea, all across its wings. */
  private floor(x: number, z: number, room: number) {
    const rx = Math.cos(this.yaw) * 9,
      rz = -Math.sin(this.yaw) * 9,
      h = (a: number, b: number) => this.terrain.heightAt(a, b)
    return Math.max(0, h(x, z), h(x + rx, z + rz), h(x - rx, z - rz)) + room
  }
  /** `guest` is the height of somebody coming in to land on it: it slows down and eases down to just below them. `held` while somebody stands on it. */
  step(dt: number, guest: number | null = null, held = false) {
    this.settle()
    const { pos, rider } = this,
      ease = (k: number) => 1 - Math.exp(-k * dt)
    let steer: number,
      climb: number,
      go: number,
      room = 3.4,
      flap: number
    if (rider) {
      steer = rider.steer
      this.nose += (rider.dive - this.nose) * ease(2.4)
      // Diving gathers speed, and the speed carries you back up.
      const d = Math.max(0, this.nose),
        u = Math.max(0, -this.nose)
      go = CRUISE + d * 15 - u * 4 + (rider.hurry ? 8 : 0)
      climb = -d * this.speed * 0.72 + u * (5 + this.speed * 0.36)
      flap = rider.hurry ? 1 : 0.25 + u * 0.75 - d
      this.speed += (go - this.speed) * ease(go > this.speed ? 0.9 : 0.4)
    } else {
      let p = this.path[this.next]
      if (Math.hypot(p[0] - pos.x, p[2] - pos.z) < 16) {
        this.next = (this.next + 1) % this.path.length
        p = this.path[this.next]
      }
      const off = near(this.yaw, Math.atan2(pos.x - p[0], pos.z - p[2]))
      steer = clamp(-off * 1.3, -0.62, 0.62)
      room = 13
      climb = clamp((Math.max(p[1], this.floor(pos.x, pos.z, room)) - pos.y) * 0.25, -3.2, 4.5)
      go = WANDER
      if (guest !== null) {
        steer *= 0.2
        room = 7
        climb = clamp((guest - 6 - pos.y) * 0.8, -6, 0)
        go = WAIT
      } else if (held) steer *= 0.7
      this.nose += (clamp(-climb * 0.09, -0.4, 0.3) - this.nose) * ease(1.5)
      // A few beats, then a long glide.
      if ((this.rest -= dt) < -3) this.rest = 4 + (Math.abs(pos.x * 7.3) % 3)
      flap = guest !== null ? 0.75 : climb > 1 ? 0.8 : this.rest < 0 ? 0.6 : 0
      this.speed += (go - this.speed) * ease(0.9)
    }
    // It turns back at the edge of the world by itself.
    // Follow the line between land masses, preserving the home safety margin in open water.
    let x = pos.x,
      z = pos.z,
      limit = LIMIT,
      over = Math.hypot(x, z) - LIMIT
    for (const v of this.terrain.offshore) {
      const along = clamp((pos.x * v.x + pos.z * v.z) / (v.x * v.x + v.z * v.z), 0, 1),
        ax = pos.x - v.x * along,
        az = pos.z - v.z * along,
        most = LIMIT - 100 * along
      if (Math.hypot(ax, az) - most >= over) continue
      over = Math.hypot(ax, az) - most
      x = ax
      z = az
      limit = most
    }
    const far = Math.hypot(x, z)
    if (far > limit) {
      const home = near(this.yaw, Math.atan2(x, z)),
        k = Math.min(1, (far - limit) / 25)
      steer += (clamp(-home * 2, -1, 1) - steer) * k
    }
    this.bank += (steer - this.bank) * ease(rider ? 2.8 : 1.4)
    this.yaw -= this.bank * (rider ? 0.95 : 0.55) * dt
    const dx = -Math.sin(this.yaw),
      dz = -Math.cos(this.yaw)
    if (pos.y > CEILING - 12) climb = Math.min(climb, (CEILING - pos.y) * 0.5)
    // Looks ahead and rises in time, so nobody can fly it into a hill.
    for (const t of [0.25, 0.6, 1, 1.5, 2.1, 2.8]) {
      const l = this.speed * t,
        y = this.floor(pos.x + dx * l, pos.z + dz * l, room)
      climb = Math.max(climb, Math.min(24, (y - pos.y) / t))
    }
    if (climb > 6) flap = 1
    this.vel.y += (climb - this.vel.y) * ease(climb > this.vel.y ? 5 : 2.6)
    this.vel.x = dx * this.speed
    this.vel.z = dz * this.speed
    pos.addScaledVector(this.vel, dt)
    const least = Math.max(0, this.terrain.heightAt(pos.x, pos.z)) + 2.6
    if (pos.y < least) {
      pos.y = least
      this.vel.y = Math.max(0, this.vel.y)
    }
    this.beat += (clamp(flap, 0, 1) - this.beat) * ease(2.2)
    this.flap(dt)
    this.turn()
  }
}

/** Where somebody on an eagle is, and which way is up for them. */
export function roostAt(h: Roost, pos: Vector3, normal: Vector3) {
  pos
    .set(h.x, BACK - Math.max(0, Math.abs(h.x) - 1.3) * 0.12, h.z)
    .applyQuaternion(h.eagle.quat)
    .add(h.eagle.pos)
  normal.set(0, 1, 0).applyQuaternion(h.eagle.quat)
}

/** All the eagles. They have no solid bodies: you stand on one by coming down on its back. */
export class Eagles {
  readonly list: Eagle[]
  private down = false
  /** Seconds after leaving before it can catch us again, so that it does not scoop up whoever has just jumped. */
  private clear = 0
  constructor(terrain: Terrain) {
    this.list = (terrain.island.eagles ?? []).map(e => new Eagle(terrain, e.path))
  }

  step(
    dt: number,
    who: Character,
    input: MoveInput,
    others: Iterable<{ roost: Roost | null; pos: Vector3; gliding: boolean; grounded: boolean; seat: unknown }> = [],
    follow?: (e: Eagle, n: number) => void,
  ) {
    const all = [who, ...others]
    this.clear -= dt
    for (const [n, e] of this.list.entries()) {
      e.rider = all.find(o => o.roost?.eagle === e && o.roost.riding)?.roost ?? null
      if (follow) follow(e, n)
      else {
        // The nearest one coming its way, from above or, with a glider to hold them up, a little below.
        let guest: number | null = null,
          near = 60
        for (const o of all)
          if (
            !o.roost &&
            !o.grounded &&
            !o.seat &&
            o.pos.y > e.pos.y - (o.gliding ? 12 : 2) &&
            o.pos.y < e.pos.y + 45
          ) {
            const d = Math.hypot(o.pos.x - e.pos.x, o.pos.z - e.pos.z)
            if (d < near) {
              near = d
              guest = o.pos.y
            }
          }
        e.step(
          dt,
          guest,
          all.some(o => o.roost?.eagle === e),
        )
      }
      if (!carried(who) && !who.seat && !who.grounded && this.clear <= 0) this.alight(e, who)
    }
    const tapped = input.jump && !this.down
    this.down = input.jump
    if (who.roost) this.carry(who, input, dt, tapped)
  }
  /** Lands the figure if its feet have come down through the top of the back or a wing. */
  private alight(e: Eagle, who: Character) {
    if (who.vel.y - e.vel.y > 0.5) return
    const now = _d.copy(who.pos).sub(e.pos).applyQuaternion(_q.copy(e.quat).invert())
    if (Math.abs(now.x) > WING || now.z < FRONT - 1.2 || now.z > TAIL || now.y > BACK + 0.12 || now.y < BACK - 3) return
    const was = _w.copy(who.prev).sub(e.pos0).applyQuaternion(_q.copy(e.quat0).invert())
    if (was.y < BACK - 0.3) return
    who.drop()
    who.landed = Math.max(0.1, e.vel.y - who.vel.y)
    who.gliding = false
    who.vel.set(0, 0, 0)
    who.roost = {
      eagle: e,
      x: now.x,
      z: Math.max(FRONT, now.z),
      riding: false,
      since: 0,
      steer: 0,
      dive: 0,
      hurry: false,
      scramble: Math.abs(now.x) > EDGE - 0.15 || now.z > REAR,
      heading: e.yaw,
    }
  }
  /** Carries the figure along, walks it about, and lets it go. */
  private carry(who: Character, input: MoveInput, dt: number, tapped: boolean) {
    const h = who.roost!,
      e = h.eagle
    let vx = 0,
      vz = 0
    h.steer = h.riding ? (input.steer ?? 0) : 0
    h.dive = h.riding ? (input.pitch ?? 0) : 0
    h.hurry = h.riding && input.run
    if (h.riding) {
      h.since += dt
      const k = 1 - Math.exp(-9 * dt)
      h.x += (SADDLE.x - h.x) * k
      h.z += (SADDLE.z - h.z) * k
    } else {
      const speed = input.run ? 5 : 3,
        c = Math.cos(e.yaw),
        s = Math.sin(e.yaw)
      vx = input.x * speed
      vz = input.z * speed
      if (h.scramble) {
        vx = vz = 0
        h.z -= Math.min(6 * dt, Math.max(0, h.z - REAR + 0.3))
        if (Math.abs(h.x) > 1) h.x -= Math.sign(h.x) * 5 * dt
        h.scramble = Math.abs(h.x) > 1 || h.z > REAR
      } else {
        h.x += (vx * c - vz * s) * dt
        h.z = clamp(h.z + (vx * s + vz * c) * dt, FRONT, REAR)
      }
      if (input.x || input.z) who.yaw += near(who.yaw, Math.atan2(-input.x, -input.z)) * (1 - Math.exp(-13 * dt))
    }
    const turn = near(h.heading, e.yaw)
    h.heading = e.yaw
    who.turned += turn
    who.yaw = h.riding ? who.yaw + near(who.yaw, e.yaw) * Math.min(1, dt * 10) : who.yaw + turn
    roostAt(h, who.pos, who.normal)
    who.vel.set(vx, 0, vz)
    who.grounded = true
    who.swimming = false
    if (tapped) this.leave(who, 0, 7.5)
    else if (!h.riding && !h.scramble && Math.abs(h.x) > EDGE) this.leave(who, Math.sign(h.x) * 4, 1)
    who.place()
  }
  private leave(who: Character, aside: number, up: number) {
    const { vel, yaw } = who.roost!.eagle
    this.clear = 1.6
    who.hop(vel.x + Math.cos(yaw) * aside, Math.max(-6, vel.y) + up, vel.z - Math.sin(yaw) * aside)
  }
  /** Takes the reins, unless somebody else has them. */
  mount(who: Character) {
    const h = who.roost
    if (!h || h.riding || h.eagle.rider) return false
    h.riding = true
    h.since = 0
    h.scramble = false
    return true
  }
  /** Lets go of the reins and stands up. The eagle goes back to its own way. */
  release(who: Character) {
    if (who.roost) who.roost.riding = false
  }
  /** The nearest one, and how far away it is. */
  nearest(p: Vector3) {
    let away = Infinity,
      eagle: Eagle | null = null
    for (const e of this.list) {
      const d = e.pos.distanceTo(p)
      if (d < away) {
        away = d
        eagle = e
      }
    }
    return { away, eagle }
  }
}
