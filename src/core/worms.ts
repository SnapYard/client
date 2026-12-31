import type RAPIER_NS from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import type { Character, MoveInput } from './character.ts'
import { CALL, Lookout, type Call } from './lookout.ts'
import { alight, carry, NEAR, type Perch } from './rider.ts'
import type { Terrain } from './terrain.ts'
import { lieUp, type Berth } from './worm-berth.ts'
import { CRUISE, GIRTH, girthAt, PITCH, RIDE, SEGMENTS } from './worm-body.ts'

export { RIDE } from './worm-body.ts'

export const WORMS = 3
/** How fast it gathers speed, in meters a second each second. */
const GAIN = 4,
  DEPTH = GIRTH + 2.6
/** Worms turn back this far from the middle of the map. */
const EDGE = 225
const TRAIL = 1024,
  GAP = 0.4

export interface Lure {
  x: number
  z: number
  /** Worth coming up for: something passing overhead. */ up?: boolean
}
/** Slower than this, in meters a second, it is lying still, and is only in the way. */
const STILL = 0.5
export type WormEvent = 'breach' | 'dive'

/** One worm: the head finds its way and every other segment follows where the head has been. */
export class Worm {
  readonly head = new Vector3()
  /** Meters traveled, and the same one step ago. */
  s = 0
  s0 = 0
  yaw: number
  /** Meters traveled since it came up, or -1 while underground. */
  out = -1
  private climb = 0
  /** Which way it is turning to miss hard ground. */
  private dodge = 0
  /** Which way a rider is hauling, -1 left to 1 right, or null with nobody on its back. It stays up while someone is. */
  rider: number | null = null
  /** How hard each rope is really being pulled. */
  pull = 0
  speed = CRUISE
  /** Answering a lookout drum. */
  call: Call = CALL.free
  /** Whether somebody on its back holds the ropes, and whether any player is near. */
  roped = false
  watched = false
  /** Seconds since any player was near. */
  alone = 0
  /** The landing it is making for or lying at, with nobody to steer it out in the open sand. */
  berth: Berth | null = null
  /** On its way back to the island. */
  homing = false
  /** Seconds until it comes up, or goes back under. */
  wait: number
  private readonly goal = new Vector3()
  private readonly trail = new Float32Array(TRAIL * 3)
  private count = 0
  private readonly terrain: Terrain
  private readonly random: () => number

  constructor(terrain: Terrain, x: number, z: number, yaw: number, wait: number, random: () => number) {
    this.terrain = terrain
    this.yaw = yaw
    this.wait = wait
    this.random = random
    this.head.set(x, terrain.heightAt(x, z) - DEPTH, z)
    this.goal.copy(this.head)
    // Start with a body already laid out behind.
    const back = PITCH * SEGMENTS + 8
    for (let d = back; d > 0; d -= GAP) this.push(x + Math.sin(yaw) * d, this.head.y - 4, z + Math.cos(yaw) * d)
    this.s = this.s0 = this.count * GAP
  }
  private push(x: number, y: number, z: number) {
    const k = (this.count++ % TRAIL) * 3
    this.trail[k] = x
    this.trail[k + 1] = y
    this.trail[k + 2] = z
  }
  /** Where the body was after this many meters. */
  at(s: number, out: Vector3) {
    const f = Math.min(s / GAP, this.count - 1),
      i = Math.max(Math.floor(f), this.count - TRAIL, 0),
      a = (i % TRAIL) * 3,
      t = f - i,
      v = this.trail
    if (i >= this.count - 1) {
      const last = (this.count - 1) * GAP,
        k = Math.min(1, Math.max(0, (s - last) / Math.max(0.001, this.s - last)))
      return out.set(v[a], v[a + 1], v[a + 2]).lerp(this.head, k)
    }
    const b = ((i + 1) % TRAIL) * 3
    return out.set(v[a] + (v[b] - v[a]) * t, v[a + 1] + (v[b + 1] - v[a + 1]) * t, v[a + 2] + (v[b + 2] - v[a + 2]) * t)
  }
  /** Goes where a worm in somebody else's world has gone. */
  follow(x: number, y: number, z: number, yaw: number, s: number, out: number, pull: number): WormEvent | null {
    const was = this.out,
      h = this.head
    if (Math.abs(s - this.s) > 40)
      this.lay([s, x, y, z]) // far off: start again from here
    // News from a moment ago, by more than its rounding: it waits where it is until the news has caught up.
    else if (s < this.s - 0.01) {
      this.s0 = this.s
      this.pull = pull
      return null
    }
    this.s0 = this.s
    this.s = Math.max(this.s, s)
    this.yaw = yaw
    this.out = out
    this.pull = pull
    h.set(x, y, z)
    this.leave()
    return was < 0 && out >= 0 ? 'breach' : was >= 0 && out < 0 ? 'dive' : null
  }
  /** Where the whole body lies, from the tail: how far it has come, then points. */
  get lie() {
    const out = [this.s]
    for (let i = PITCH * SEGMENTS + 8; i >= 0; i -= 1.2) {
      this.at(this.s - i, _p)
      out.push(_p.x, _p.y, _p.z)
    }
    return out.map(v => Math.round(v * 1000) / 1000)
  }
  lay([s, ...points]: number[]) {
    // The trail counts from the tail; `s` stays in step with it.
    const n = points.length / 3,
      a = new Vector3(),
      b = new Vector3(),
      back = Math.min(TRAIL - 2, Math.ceil((PITCH * SEGMENTS + 8) / GAP)),
      first = Math.max(0, Math.floor(s / GAP) - back)
    this.count = first
    for (let i = 0; i <= back; i++) {
      const f = (i / back) * (n - 1),
        k = Math.min(n - 1, Math.floor(f)),
        m = Math.min(n - 1, k + 1)
      a.fromArray(points, k * 3).lerp(b.fromArray(points, m * 3), f - k)
      this.push(a.x, a.y, a.z)
    }
    this.head.fromArray(points, (n - 1) * 3)
    this.s = this.s0 = s
  }
  private leave() {
    const h = this.head
    for (let last = (this.count - 1) * GAP; this.s - last >= GAP; last += GAP) {
      const k = GAP / (this.s - last),
        a = ((this.count - 1) % TRAIL) * 3,
        v = this.trail
      this.push(v[a] + (h.x - v[a]) * k, v[a + 1] + (h.y - v[a + 1]) * k, v[a + 2] + (h.z - v[a + 2]) * k)
    }
  }
  /** Where it can go now: out into the open sand only while somebody is on its back. */
  private loose(x: number, z: number) {
    return this.terrain.isSoft(x, z, this.rider !== null)
  }
  private clear(yaw: number, far: number, step = 7) {
    const dx = -Math.sin(yaw),
      dz = -Math.cos(yaw)
    for (let d = 0; d <= far; d += step)
      for (const o of [-GIRTH, GIRTH])
        if (!this.loose(this.head.x + dx * d - dz * o, this.head.z + dz * d + dx * o)) return false
    return true
  }
  /** Whether another worm lies on the sand just ahead. Once both are up, the later one gives way. */
  private crowded(others: readonly Worm[], ahead: number) {
    const x = this.head.x - Math.sin(this.yaw) * ahead,
      z = this.head.z - Math.cos(this.yaw) * ahead
    for (const o of others)
      if (o !== this && (this.out < 0 || o.out > this.out))
        for (let i = 0; i < SEGMENTS; i += 2) {
          o.at(o.s - i * PITCH, _p)
          if (Math.hypot(_p.x - x, _p.z - z) < ahead + GIRTH * 2 && _p.y + GIRTH > this.terrain.heightAt(_p.x, _p.z))
            return true
        }
    return false
  }
  /** Keeps out of the way of a worm that is being ridden. */
  shy(others: readonly Worm[], room = 120) {
    for (const o of others)
      if (o !== this && (o.rider !== null || o.call >= CALL.rising))
        for (let i = 0; i < SEGMENTS; i += 4) {
          this.at(this.s - i * PITCH, _p)
          if (Math.hypot(_p.x - o.head.x, _p.z - o.head.z) < room) return true
        }
    return false
  }
  step(dt: number, lure: Lure | null, others: readonly Worm[] = []): WormEvent | null {
    const h = this.head,
      t = this.terrain
    let event: WormEvent | null = null
    this.s0 = this.s
    const ridden = this.rider !== null
    if (!ridden) this.wait -= dt
    this.pull += ((this.rider ?? 0) - this.pull) * Math.min(1, dt * 4.5)
    if (t.landings.length) {
      const did = lieUp(this, t, dt, others)
      if (did !== undefined) return did
    }
    this.hurry(dt, CRUISE)
    const fx = -Math.sin(this.yaw),
      fz = -Math.cos(this.yaw)
    // Aim past the lure rather than at it.
    // With open sand past the edge, nothing draws it further that way.
    const strayed = t.sand && Math.max(Math.abs(h.x), Math.abs(h.z)) > EDGE,
      near = lure && !strayed && Math.hypot(lure.x - h.x, lure.z - h.z) < 190
    if (near && lure.up) this.wait = Math.min(this.wait, this.out < 0 ? 0.5 : Math.max(this.wait, 6))
    if (near) this.goal.set(lure.x + fz * 24, 0, lure.z - fx * 24)
    else if (Math.hypot(this.goal.x - h.x, this.goal.z - h.z) < 30)
      for (let i = 0; i < 30; i++) {
        const x = (this.random() - 0.5) * 480,
          z = (this.random() - 0.5) * 480
        if (t.isSoft(x, z)) {
          this.goal.set(x, 0, z)
          break
        }
      }
    let want = Math.atan2(h.x - this.goal.x, h.z - this.goal.z) + Math.sin(this.s * 0.05) * 0.45
    // It goes where it is hauled, but turns away from hard ground by itself.
    const hauled = this.yaw - this.pull * 0.5,
      free = ridden && this.clear(hauled, 22)
    if (ridden) want = free ? hauled : this.yaw
    if (!free && !this.clear(want, ridden ? 34 : this.out < 0 ? 42 : 63)) {
      // The most open way, sticking with the side it has started to turn to.
      let best = -1,
        side = 0
      for (let i = 0; i < 16; i++) {
        const way = i % 2 ? 1 : -1,
          a = this.yaw + way * Math.ceil(i / 2) * 0.39
        const sx = Math.sin(a),
          sz = Math.cos(a),
          ok = (d: number, o: number) => this.loose(h.x - sx * d + sz * o, h.z - sz * d - sx * o)
        let d = 0
        // Its whole width has to fit, and a little over.
        while (d < 84 && ok(d + 7, 0) && ok(d + 7, GIRTH * 1.3) && ok(d + 7, -GIRTH * 1.3)) d += 7
        const score = d + (i && way === this.dodge ? 22 : 0)
        if (score > best) {
          best = score
          want = a
          side = i ? way : 0
        }
      }
      this.dodge = side
    } else this.dodge = 0
    // Off the map or under hard ground every way ahead looks blocked, so make straight for the nearest known sand.
    if (!ridden && this.out < 0 && (Math.abs(h.x) > EDGE || Math.abs(h.z) > EDGE || !t.isSoft(h.x, h.z))) {
      if (Math.abs(this.goal.x) > EDGE - 30 || Math.abs(this.goal.z) > EDGE - 30 || !t.isSoft(this.goal.x, this.goal.z))
        for (let i = 0; i < 30; i++) {
          const x = (this.random() - 0.5) * 400,
            z = (this.random() - 0.5) * 400
          if (t.isSoft(x, z)) {
            this.goal.set(x, 0, z)
            break
          }
        }
      want = Math.atan2(h.x - this.goal.x, h.z - this.goal.z)
    }
    // Ready to come up: line up with the nearest open sand.
    else if (this.out < 0 && this.wait < 0)
      for (let i = 0; i < 17; i++) {
        const a = this.yaw + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 0.3
        if (this.clear(a, 98, 12)) {
          want = a
          break
        }
      }
    const turn = Math.atan2(Math.sin(want - this.yaw), Math.cos(want - this.yaw)),
      most =
        (!ridden
          ? this.out < 0 || this.clear(this.yaw, 56)
            ? 0.5
            : 0.95
          : this.loose(h.x + fx * 17, h.z + fz * 17)
            ? 1.15
            : 2.2) *
        dt *
        (this.speed / CRUISE)
    this.yaw += free ? -this.pull * 0.65 * dt * (this.speed / CRUISE) : Math.max(-most, Math.min(most, turn))
    const dx = -Math.sin(this.yaw),
      dz = -Math.cos(this.yaw)

    if (this.out < 0) {
      if (this.wait <= 0 && this.clear(this.yaw, 84) && !this.crowded(others, 45) && !this.shy(others)) {
        this.out = 0
        this.wait = 32 + this.random() * 20
        event = 'breach'
      }
    } else if (
      ridden
        ? !this.loose(h.x + dx * 7, h.z + dz * 7)
        : this.wait <= 0 || !this.clear(this.yaw, 35) || this.crowded(others, 18) || this.shy(others)
    ) {
      this.out = -1
      this.wait = 4 + this.random() * 6
      event = 'dive'
    }

    this.travel(dt)
    return event
  }
  /** Gathers or loses speed. */
  hurry(dt: number, to: number) {
    this.speed += Math.max(-GAIN * dt, Math.min(GAIN * dt, to - this.speed))
  }
  /** Goes on the way it is facing, up on the sand or deep under it. */
  travel(dt: number) {
    const h = this.head,
      t = this.terrain,
      dx = -Math.sin(this.yaw),
      dz = -Math.cos(this.yaw)
    let to: number
    if (this.out >= 0) to = (t.heightAt(h.x, h.z) + t.heightAt(h.x + dx * 6, h.z + dz * 6)) / 2 + RIDE
    else {
      // Stay under the lowest sand around, so nothing shows in the dips between dunes.
      to = t.heightAt(h.x, h.z)
      for (let i = 0; i < 6; i++) {
        const a = this.yaw + i * 1.047
        to = Math.min(to, t.heightAt(h.x - Math.sin(a) * 14, h.z - Math.cos(a) * 14))
      }
      for (let d = 22; d <= 46; d += 8)
        for (const o of [-8, 0, 8]) to = Math.min(to, t.heightAt(h.x + dx * d - dz * o, h.z + dz * d + dx * o))
      to -= DEPTH
    }
    // Comes up and goes down at a shallow angle: it never leaves the sand.
    this.climb +=
      (Math.max(this.out < 0 ? -1 : -0.8, Math.min(0.5, (to - h.y) * (this.out < 0 ? 0.14 : 0.2))) - this.climb) *
      Math.min(1, dt * 3)
    const go = (this.speed * dt) / Math.sqrt(1 + this.climb * this.climb)
    h.x += dx * go
    h.y += this.climb * go
    h.z += dz * go
    this.s += this.speed * dt
    if (this.out >= 0) this.out += go
    this.leave()
  }
}

const _p = new Vector3(),
  IDLE: MoveInput = { x: 0, y: 0, z: 0, jump: false, run: false }
/** Whether a player is near enough for a worm to wait for them. */
const beside = (w: Worm, p: Vector3) => Math.hypot(p.x - w.head.x, p.z - w.head.z) < 250
/** All the worms, and the solid bodies that let them shove whatever is in the way. */
export class Worms {
  readonly list: Worm[] = []
  readonly lookout: Lookout | null
  readonly listeners: ((e: WormEvent, w: Worm) => void)[] = []
  private readonly bodies: { body: RAPIER_NS.RigidBody; collider: RAPIER_NS.Collider; on: boolean }[][] = []
  private readonly terrain: Terrain

  constructor(rapier: typeof RAPIER_NS, physics: RAPIER_NS.World, terrain: Terrain, who: Character, seed = 5) {
    this.terrain = terrain
    const site = terrain.island.landmarks?.find(s => s.kind === 'hoopLookout')
    this.lookout = site ? new Lookout(rapier, physics, terrain, this.list, site) : null
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647
    for (const [x, z, yaw, wait] of (terrain.island.worms ?? []).slice(0, WORMS)) {
      this.list.push(new Worm(terrain, x, z, yaw, wait, random))
      this.bodies.push(
        Array.from({ length: SEGMENTS }, (_, i) => {
          const body = physics.createRigidBody(rapier.RigidBodyDesc.kinematicPositionBased().setTranslation(0, -300, 0))
          const collider = physics.createCollider(
            rapier.ColliderDesc.ball(GIRTH * girthAt(i) * 0.94).setFriction(0.5),
            body,
          )
          collider.setEnabled(false)
          terrain.solid.add(collider.handle)
          who.passes.add(collider.handle)
          return { body, collider, on: false }
        }),
      )
    }
  }
  /** Lures are noisy things on the sand worth a look. A copy of somebody else's world has the worms follow theirs instead of finding their own way. */
  private down = false
  step(
    dt: number,
    lures: readonly Lure[],
    who: Character,
    input?: MoveInput,
    others: Iterable<{ perch: Perch | null; steer: number; pos: Vector3 }> = [],
    follow?: (w: Worm, n: number) => WormEvent | null,
  ) {
    const p = who.perch
    for (const w of this.list) {
      w.rider = p?.worm === w ? (p.riding ? (input?.steer ?? 0) : 0) : null
      w.roped = p?.worm === w && p.riding
      w.watched = beside(w, who.pos)
    }
    // Two riders on one worm pull together.
    for (const o of others) {
      for (const w of this.list) w.watched ||= beside(w, o.pos)
      if (o.perch) {
        const w = o.perch.worm
        w.roped ||= o.perch.riding
        w.rider = Math.max(-1, Math.min(1, (w.rider ?? 0) + (o.perch.riding ? o.steer : 0)))
      }
    }
    const closest = (w: Worm) =>
      lures.reduce<Lure | null>(
        (a, b) =>
          !a || Math.hypot(b.x - w.head.x, b.z - w.head.z) < Math.hypot(a.x - w.head.x, a.z - w.head.z) ? b : a,
        null,
      )
    for (const [n, w] of this.list.entries()) {
      const called = !follow && w.call ? this.lookout?.approach(w, dt) : undefined
      const e = follow ? follow(w, n) : called === undefined ? w.step(dt, closest(w), this.list) : called
      // A copy is only told where it is, so its speed is how far it has just come, less the jitter.
      if (follow) w.speed += (Math.max(0, Math.min(CRUISE, (w.s - w.s0) / dt)) - w.speed) * Math.min(1, dt * 6)
      if (e) for (const f of this.listeners) f(e, w)
      // Going under with someone aboard tosses them clear.
      if (e === 'dive' && who.perch?.worm === w) who.hop(-Math.sin(w.yaw) * 9, 13, -Math.cos(w.yaw) * 9)
      const still = w.speed < STILL
      for (const [i, b] of this.bodies[n].entries()) {
        const r = GIRTH * girthAt(i)
        w.at(w.s - i * PITCH, _p)
        const up = _p.y + r > this.terrain.heightAt(_p.x, _p.z) + 0.3
        if (up !== b.on) {
          b.on = up
          b.collider.setEnabled(up)
          b.body.setTranslation(_p, true)
        }
        if (!up) continue
        b.body.setNextKinematicTranslation(_p)
        // Too heavy to stand against: it throws you clear. Lying still it is only in the way, like a rock.
        const dx = who.pos.x - _p.x,
          dy = who.pos.y + 0.9 - _p.y,
          dz = who.pos.z - _p.z,
          reach = r + 0.7
        if (!who.seat && !who.flying && !who.perch && alight(w, i, who)) continue
        if (!still && !who.seat && !who.flying && !who.perch && dx * dx + dy * dy + dz * dz < reach * reach) {
          // Sideways, out of its path, to whichever side you are on.
          if (who.vel.y > 1.5 && dy > r * 0.6) continue // on the way up off its back
          const ax = Math.cos(w.yaw),
            az = -Math.sin(w.yaw),
            side = dx * ax + dz * az < 0 ? -1 : 1
          who.fling(ax * side + (dx / reach) * 0.2, az * side + (dz / reach) * 0.2)
        }
      }
    }
    const tapped = !!input?.jump && !this.down
    this.down = !!input?.jump
    if (who.perch) carry(who, input ?? IDLE, dt, tapped, (x, z) => this.terrain.heightAt(x, z))
  }
  /** Fires the harpoons, if near enough to the front of a worm that is up. */
  mount(who: Character) {
    const p = who.perch
    if (!p || p.riding || p.back > NEAR || p.worm.out < 0) return false
    p.riding = true
    p.since = 0
    return true
  }
  /** Lets go of the ropes and stays standing. */
  release(who: Character) {
    const p = who.perch
    if (!p?.riding) return
    p.riding = false
    p.worm.wait = 9
  }
  /** Distance from a point to the nearest part of any worm, and whether that worm is out of the sand. */
  nearest(p: Vector3) {
    let away = Infinity,
      up = false
    for (const w of this.list)
      for (let i = 0; i < SEGMENTS; i += 3) {
        const d = w.at(w.s - i * PITCH, _p).distanceTo(p)
        if (d < away) {
          away = d
          up = w.out >= 0
        }
      }
    return { away, up }
  }
}
