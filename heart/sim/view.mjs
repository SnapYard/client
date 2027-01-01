import { axle, spin } from './pier.mjs'
import { xyz, mix, clamp, wrap, twist } from './parts.mjs'
import { spring, dir, angMix, mixQuat, mixVec } from './math.mjs'
import { gearYaw, gears, gear, surfaces } from './course.mjs'
import { socket } from './creature.mjs'

function unitCycle(a, b, t) {
  return (a + (b - a < -0.5 ? b - a + 1 : b - a) * t) % 1
}
function pairs(before, after, t, walking = false) {
  // A guest can miss the short interval with both feet down. Blend the
  // landing first, then the toe-off. The swing arc is quadratic near
  // contact, so its square root estimates the share of time on each side.
  let contact
  if (walking && before.length === 2 && after.length === 2) {
    const i = before[0]?.lift ? 0 : 1,
      j = 1 - i
    if (before[j]?.lift === 0 && after[i]?.lift === 0 && before[i]?.lift > 0 && after[j]?.lift > 0) {
      const incoming = Math.sqrt(before[i].lift)
      contact = incoming / (incoming + Math.sqrt(after[j].lift))
    }
  }
  return after.map((v, i) => {
    const u = before[i]
    if (!u || !v) return v
    const phase =
      contact === undefined ? t : u.lift ? Math.min(1, t / contact) : Math.max(0, (t - contact) / (1 - contact))
    return {
      ...mixVec(u, v, phase),
      yaw: angMix(u.yaw, v.yaw, phase),
      pitch: mix(u.pitch, v.pitch, phase),
      lift: mix(u.lift, v.lift, phase),
    }
  })
}
function paired(a, b, t) {
  const p = a.pet,
    q = b.pet
  if (q.sleep !== p.sleep || Math.hypot(p.p.x - q.p.x, p.p.z - q.p.z, p.p.y - q.p.y) > 2) return b
  const pet = {
    ...q,
    p: mixVec(p.p, q.p, t),
    q: mixQuat(p.q, q.q, t),
    feet: pairs(p.feet, q.feet, t),
    turn: mix(p.turn, q.turn, t),
    lean: mix(p.lean, q.lean, t),
    air: mix(p.air, q.air, t),
    speed: mix(p.speed, q.speed, t),
    effort: mix(p.effort, q.effort, t),
    gait: unitCycle(p.gait, q.gait, t),
    flap: unitCycle(p.flap, q.flap, t),
    fold: mix(p.fold, q.fold, t),
    flare: mix(p.flare ?? 0, q.flare ?? 0, t),
    wingPower: mix(p.wingPower, q.wingPower, t),
    look: mix(p.look, q.look, t),
    jaw: mix(p.jaw, q.jaw, t),
    alert: mix(p.alert ?? 0, q.alert ?? 0, t),
  }
  if (b.echo) return { ...b, pet }
  const walker = walkBetween(a.walker, b.walker, t)
  if (a.mind && b.mind && a.mind.mode === b.mind.mode) {
    return { ...b, pet, walker, mind: { ...b.mind, age: mix(a.mind.age, b.mind.age, t) } }
  }
  return { ...b, pet, walker }
}
function walkBetween(w, v, t) {
  if (!w || Math.hypot(v.p.x - w.p.x, v.p.y - w.p.y, v.p.z - w.p.z) > 2) return v
  const walker = {
    ...v,
    p: mixVec(w.p, v.p, t),
    yaw: angMix(w.yaw, v.yaw, t),
    travel: mix(w.travel, v.travel, t),
    gait: unitCycle(w.gait, v.gait, t),
    feet: pairs(
      w.feet,
      v.feet,
      t,
      !w.jump && !v.jump && (Math.max(w.speed, v.speed) < 2.55 || w.staircase || v.staircase),
    ),
  }
  for (const field of ['run', 'effort', 'speed', 'lean', 'turn', 'jump', 'impact'])
    walker[field] = mix(w[field], v[field], t)
  for (const field of ['focus', 'bank', 'absorb', 'balanceX', 'balanceZ', 'ascent'])
    walker[field] = mix(w[field] ?? 0, v[field] ?? 0, t)
  if (v.signal != null) walker.signal = mix(w.signal ?? 0, v.signal, t)
  return walker
}
// Deck, gears, contacts, walkers and pets share one presentation timestamp.
export function blend(a, b, t) {
  if (!a || t >= 1 || b.revision !== a.revision || b.epoch !== a.epoch) return b
  if (t <= 0) return a
  const players = b.players.map(m =>
    paired(
      a.players.find(v => v.id === m.id),
      m,
      t,
    ),
  )
  if (b.echoWalk)
    for (const m of players) {
      const before = a.players.find(v => v.id === m.id)?.lane
      const now = m.lane
      if (before && now && before.lit === now.lit)
        m.lane = {
          ...now,
          open: now.open.map((x, i) => mix(before.open[i], x, t)),
          charge: mix(before.charge, now.charge, t),
          age: mix(before.age, now.age, t),
        }
    }
  const key = b.key && a.key && b.key.holder === a.key.holder ? { ...b.key, p: mixVec(a.key.p, b.key.p, t) } : b.key
  const out = { ...b, t: mix(a.t, b.t, t), age: mix(a.age, b.age, t), players, key }
  if (b.visitors?.length)
    out.visitors = b.visitors.map(v => ({
      ...v,
      walker: walkBetween(a.visitors?.find(o => o.id === v.id)?.walker, v.walker, t),
    }))
  if (b.ball && a.ball && b.ball.holder === a.ball.holder) out.ball = { ...b.ball, p: mixVec(a.ball.p, b.ball.p, t) }
  if (b.opened && a.opened) out.opened = b.opened.map((v, i) => mix(a.opened[i], v, t))
  return out
}
export class Playback {
  frames = []
  cursor = 0
  gap = 0
  jitter = 0
  last = 0
  held = 0
  calls = 0
  add(packet, now) {
    const head = this.frames.at(-1)
    if (head && head.revision !== packet.revision) this.frames = []
    if (!this.frames.length) {
      this.cursor = packet.t - 0.066
      this.last = now
    } else {
      const dt = now - this.last
      this.jitter = mix(this.jitter, Math.abs(dt - (packet.t - head.t)), 0.12)
    }
    this.frames.push(packet)
    this.last = now
    if (this.frames.length > 24) this.frames.shift()
  }
  sample(delta) {
    const a = this.frames,
      last = a.at(-1)
    if (!last) return null
    const delay = clamp(0.064 + this.jitter * 1.6, 0.064, 0.145)
    const err = last.t - this.cursor - delay
    if (Math.abs(err) > 0.25) this.cursor = last.t - delay
    this.cursor = Math.min(last.t, this.cursor + Math.min(delta, 0.09) * clamp(1 + err * 4, 0.89, 1.11))
    this.gap = last.t - this.cursor
    this.calls++
    if (this.gap < 0.0001) this.held++
    while (a.length > 1 && a[1].t < this.cursor) a.shift()
    if (a.length < 2) return a[0]
    return blend(a[0], a[1], clamp((this.cursor - a[0].t) / Math.max(0.000001, a[1].t - a[0].t), 0, 1))
  }
}

// Segment vs an expanded convex box. Pushing all faces out by the camera
// sphere is conservative at corners, which protects the near-plane corners.
function entry(ax, ay, az, bx, by, bz, hx, hy, hz) {
  let lo = 0,
    hi = 1
  for (let i = 0; i < 3; i++) {
    const a = i === 0 ? ax : i === 1 ? ay : az,
      b = i === 0 ? bx : i === 1 ? by : bz,
      h = i === 0 ? hx : i === 1 ? hy : hz
    const d = b - a
    if (Math.abs(d) < 1e-9) {
      if (Math.abs(a) > h) return 1
    } else {
      const u = (-h - a) / d,
        v = (h - a) / d
      lo = Math.max(lo, Math.min(u, v))
      hi = Math.min(hi, Math.max(u, v))
      if (lo > hi) return 1
    }
  }
  return lo
}
const pierWheels = [0, 1, 2, 3].map(axle)
export function cameraLimit(room, boxes, start, target, t, r = 0.032) {
  const a = start,
    b = target
  let k = 1
  for (const box of boxes) {
    const { x, y, z, w, h, d } = box
    k = Math.min(k, entry(a.x - x, a.y - y, a.z - z, b.x - x, b.y - y, b.z - z, w * 0.5 + r, h * 0.5 + r, d * 0.5 + r))
  }
  if (room === 'tunnel' || room === 'complex' || room === 'pier') {
    const centerY = room === 'complex' ? (boxes.axisHeight ?? 0.45) : 0.45
    const wheels = room === 'pier' ? pierWheels : gears
    const yaw = room === 'pier' ? spin : gearYaw
    for (let j = 0; j < wheels.length; j++) {
      const g = wheels[j]
      if (Math.min(a.z, b.z) > g.z + 1.2 || Math.max(a.z, b.z) < g.z - 1.2) continue
      const ax = a.x - g.x,
        az = a.z - g.z,
        bx = b.x - g.x,
        bz = b.z - g.z
      // Convex polygon enclosing the true hub, followed by all oriented teeth.
      const dx = bx - ax,
        dz = bz - az,
        L = dx * dx + dz * dz,
        C = ax * ax + az * az - (gear.r + r) ** 2,
        B = ax * dx + az * dz
      const disc = B * B - C * L
      if (disc >= 0 && L > 1e-8 && B < 0) {
        const s = Math.max(0, (-B - Math.sqrt(disc)) / L),
          y = mix(a.y, b.y, s)
        if (y >= centerY - gear.h / 2 - r && y <= centerY + gear.h / 2 + r) k = Math.min(k, s)
      }
      for (let i = 0; i < gear.n; i++) {
        const angle = -yaw(j, t) - (i * 2 * Math.PI) / gear.n
        const p = dir(ax, az, angle),
          q = dir(bx, bz, angle)
        k = Math.min(
          k,
          entry(
            p.x,
            a.y - centerY,
            p.z - gear.arm,
            q.x,
            b.y - centerY,
            q.z - gear.arm,
            gear.width / 2 + r,
            gear.h / 2 + r,
            gear.tooth / 2 + r,
          ),
        )
      }
    }
  }
  return { p: k < 1 ? mixVec(start, target, Math.max(0, k - 0.006)) : target, k }
}
const axis = x => ({ x, v: 0 })
export class Eye {
  constructor(room) {
    this.room = room
    this.boxes = surfaces(room)
    this.ready = false
  }
  sample(pet, a, heading, tilt, t, delta, r = 0.031) {
    const { p, q } = pet
    const eye = socket(p, q, a, false)
    if (!eye) return null
    heading += twist(a.eye)
    // Filter in the horizon frame, not the rolling head frame. Heading responds
    // right away to the hand while vertical bob travels through a soft spring.
    const idealY = p.y + a.eye.y * a.u
    const y = mix(idealY, eye.y, 0.12)
    if (!this.ready || Math.abs(this.y.x - y) > 0.85) {
      this.y = axis(y)
      this.yaw = axis(heading)
      this.pitch = axis(tilt)
      this.ready = true
    }
    const d = clamp(delta, 0.00001, 0.085)
    const yaw = spring(this.yaw, this.yaw.x + wrap(heading - this.yaw.x), 49, d)
    const pitch = spring(this.pitch, clamp(tilt, -1.12, 1.37), 38, d)
    const target = xyz(eye.x, spring(this.y, y, 13, d), eye.z)
    const hit = cameraLimit(this.room, this.boxes, p, target, t, r)
    return { p: hit.p, pitch, yaw, roll: 0, limit: hit.k, raw: eye }
  }
}
