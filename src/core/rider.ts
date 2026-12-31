import { Vector3 } from 'three'
import type { Character, MoveInput } from './character.ts'
import { GIRTH, girthAt, PITCH, SEGMENTS } from './worm-body.ts'
import type { Worm } from './worms.ts'

/** Standing on a worm's back, or riding it. */
export interface Perch {
  worm: Worm
  /** Meters behind the middle of its head, and radians round from the top (+ is its right). */
  back: number
  angle: number
  riding: boolean
  /** Seconds since the harpoons were fired. */
  since: number
  heading: number
}
/** How near the front you must be to ride. */
export const NEAR = 24
/** Seconds in flight, then how much later the right winch fires than the left. */
export const FLIGHT = 0.32,
  STAGGER = 0.09
/** Where the harpoons go in: meters ahead of the rider's feet, and radians to either side. */
const AHEAD = 3.6,
  SPREAD = 0.3
const SLIP = 0.95
const _p = new Vector3(),
  _t = new Vector3(),
  _side = new Vector3(),
  _up = new Vector3(),
  _b = new Vector3(),
  _d = new Vector3()

/** The worm's middle, forward, right and up at a distance behind its head. */
function frame(w: Worm, back: number, s = w.s) {
  w.at(s - back + 2.4, _t)
  w.at(s - back - 2.4, _b)
  w.at(s - back, _p)
  _t.sub(_b)
  if (_t.lengthSq() < 0.01) _t.set(-Math.sin(w.yaw), 0, -Math.cos(w.yaw))
  _t.normalize()
  _side.set(-_t.z, 0, _t.x).normalize()
  _up.crossVectors(_side, _t)
}
const thick = (back: number) => GIRTH * girthAt(Math.max(0, Math.min(SEGMENTS - 1, Math.round(back / PITCH))))
/** Height of the hide, with a step up onto the studs. They must match blender/desert.py. */
function hide(back: number, angle: number) {
  const r = thick(back),
    i = Math.round(back / PITCH)
  if (i < 1 || i > SEGMENTS - 2) return r * 1.025
  const step = Math.PI / 7.2,
    a = angle - Math.max(-2, Math.min(2, Math.round(angle / step))) * step,
    d = Math.hypot(back - i * PITCH, a * r)
  return r * (1.025 + 0.065 * Math.max(0, Math.min(1, (1.35 - d) / 0.3)))
}

/** Where a rider's harpoon is stuck in the hide, on the left (-1) or right (1), once the worm has gone `s` meters. It stays put in the body. */
export function bite(h: Perch, side: number, s: number, out: Vector3) {
  const back = Math.max(-4.8, h.back - AHEAD),
    angle = h.angle + SPREAD * side
  frame(h.worm, back, s)
  return out
    .copy(_p)
    .addScaledVector(_up, Math.cos(angle) * hide(back, angle))
    .addScaledVector(_side, Math.sin(angle) * hide(back, angle))
}

/** Where someone on a worm is, and which way is up for them. */
export function perchAt(h: Perch, pos: Vector3, normal: Vector3) {
  frame(h.worm, h.back)
  normal.set(0, 0, 0).addScaledVector(_up, Math.cos(h.angle)).addScaledVector(_side, Math.sin(h.angle))
  pos.copy(_p).addScaledVector(normal, hide(h.back, h.angle))
}

/** Lands the figure on a worm if its feet have come down on the upper side of one. */
export function alight(w: Worm, i: number, who: Character) {
  if (who.vel.y > 1.5) return false
  frame(w, i * PITCH)
  _d.copy(who.pos).sub(_p)
  const along = _d.dot(_t)
  if (Math.abs(along) > PITCH / 2 + 0.1) return false
  const x = _d.dot(_side),
    y = _d.dot(_up),
    angle = Math.atan2(x, y),
    back = i * PITCH - along
  if (y < 0 || Math.abs(angle) > SLIP * 0.95 || Math.hypot(x, y) > hide(back, angle) + 0.08) return false
  who.landed = Math.max(0.1, -who.vel.y)
  who.gliding = false
  who.vel.set(0, 0, 0)
  // Which way it goes just there, as `carry` looks for it: from the middle of the segment the first step would turn them round.
  frame(w, back)
  who.perch = { worm: w, back, angle, riding: false, since: 0, heading: Math.atan2(-_t.x, -_t.z) }
  w.wait = Math.max(w.wait, 14)
  return true
}

/** Carries the figure along, walks it about, and lets it go. */
export function carry(
  who: Character,
  input: MoveInput,
  dt: number,
  tapped: boolean,
  ground: (x: number, z: number) => number,
) {
  const h = who.perch!,
    w = h.worm
  let vx = 0,
    vz = 0
  if (h.riding)
    h.since += dt // rides from right where it stood
  else {
    const speed = input.run ? 7.4 : 4.3
    frame(w, h.back)
    vx = input.x * speed
    vz = input.z * speed
    h.back = Math.max(-4.6, Math.min((SEGMENTS - 3) * PITCH, h.back - (vx * _t.x + vz * _t.z) * dt))
    h.angle += ((vx * _side.x + vz * _side.z) * dt) / GIRTH
    if (input.x || input.z) {
      const want = Math.atan2(-input.x, -input.z)
      who.yaw += Math.atan2(Math.sin(want - who.yaw), Math.cos(want - who.yaw)) * (1 - Math.exp(-13 * dt))
    }
  }
  frame(w, h.back)
  const heading = Math.atan2(-_t.x, -_t.z),
    turn = Math.atan2(Math.sin(heading - h.heading), Math.cos(heading - h.heading))
  h.heading = heading
  who.turned += turn
  who.yaw = h.riding
    ? who.yaw + Math.atan2(Math.sin(heading - who.yaw), Math.cos(heading - who.yaw)) * Math.min(1, dt * 10)
    : who.yaw + turn
  const r = hide(h.back, h.angle),
    c = Math.cos(h.angle),
    s = Math.sin(h.angle)
  who.normal.set(0, 0, 0).addScaledVector(_up, c).addScaledVector(_side, s)
  who.pos.copy(_p).addScaledVector(who.normal, r)
  who.vel.set(vx, 0, vz)
  who.grounded = true
  who.swimming = false
  if (tapped) {
    // A rider who is pushing to one side leaps that way, far enough to reach a landing beside the worm without running.
    // From the far side of its back it takes a longer and higher one, clear over the top.
    // The worm's own left and right count, as for hauling, wherever the camera looks.
    const steer = input.steer ?? 0,
      push = h.riding && Math.abs(steer) > 0.3 ? Math.sign(steer) : 0,
      far = Math.max(0, -Math.sign(push) * s),
      up = h.riding ? 12 + 3 * far : 7.5,
      leap = push * (12 + 10 * far)
    who.hop(_t.x * w.speed + vx + _side.x * leap, up, _t.z * w.speed + vz + _side.z * leap)
    if (push) who.bound = { x: _side.x * push, z: _side.z * push }
  } else if (Math.abs(h.angle) > SLIP) {
    const k = Math.sign(h.angle) * 9
    who.hop(_side.x * k + _t.x * 5, 3, _side.z * k + _t.z * 5)
  } else {
    const y = ground(who.pos.x, who.pos.z)
    if (who.pos.y < y + 0.1) {
      who.pos.y = y + 0.05
      who.hop(0, 0, 0)
    }
  }
  who.place()
}
