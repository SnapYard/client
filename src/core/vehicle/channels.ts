import type RAPIER_NS from '@dimforge/rapier3d-compat'
import { Quaternion, Vector3 } from 'three'
import { PROP, type PartDef } from '../catalog.ts'
import type { FlyKey, Part } from '../build.ts'
import { GRAVITY, STEP } from '../units.ts'
import type { Vehicles } from '../vehicle.ts'
import { harborTurn } from './marine.ts'
import { float } from './balloons.ts'
import { hover } from './hover.ts'
import type { Controls, Machine } from './types.ts'

/** Boosters, balloons, hover pads and motors answer to a channel. Undefined for everything else. */
export function channelOf(p: Part) {
  const d = p.def
  return d.thrust
    ? (p.channel ?? 1)
    : d.lift
      ? (p.channel ?? (d.lift < 5000 ? 4 : 2))
      : d.hover
        ? (p.channel ?? 7)
        : d.joint?.motor
          ? (p.channel ?? 3)
          : undefined
}

/** Height of the propeller hub or rocket mount above the foot, in meters. */
const thrustHeight = (p: Part) => (p.def.prop ? PROP.y : 0.3 * (p.def.p?.scale ?? 1))

/** What a thruster pushes with, in its own frame. */
export function pushOf(d: PartDef, out: Vector3) {
  const a = ((d.raise ?? 0) * Math.PI) / 180
  return out.set(0, Math.sin(a) * d.thrust!, -Math.cos(a) * d.thrust!)
}

/** How fast a motor turns what stands on it, in radians a second. */
export const TURN = 1.1
/** In reverse, thrusters give this share of their push, up to this many meters a second. */
const REVERSE = 0.18,
  BACKWARDS = 3

// Scratch objects for zero-allocation 120 Hz physics stepping.
const _force = new Vector3(),
  _at = new Vector3()
const _poseTmp = { pos: new Vector3(), quat: new Quaternion() }

/** What a channel switches on and off: balloons, antigravity cores and hover pads. */
const switches = (m: Machine, channel: number) => [...m.balloons, ...m.pads].filter(p => channelOf(p) === channel)
const isOn = (p: Part) => p.up ?? !!p.def.hover

/** What a channel's key would switch, and whether on. Without a channel it is every balloon at once, or on a build with none, every pad. */
export function switching(m: Machine, channel?: number) {
  const lifts = channel !== undefined ? switches(m, channel) : m.balloons.length ? m.balloons : m.pads
  return { lifts, up: !lifts.some(isOn) }
}

/**
 * A channel key goes down. Balloons go up or fold away, and hover pads switch on or off. Without a channel it is
 * every balloon at once, or on a build with none, every pad.
 * Returns what the balloons now lift against the weight, in newtons, if anything moved.
 */
export function press(m: Machine, channel?: number) {
  const { lifts, up } = switching(m, channel)
  if (!lifts.length) return null
  for (const p of lifts) p.up = up
  let mass = 0
  for (const g of m.groups) {
    if (!g.fixed) g.body.wakeUp()
    mass += g.body.mass()
  }
  return {
    up,
    pads: lifts.every(p => p.def.hover),
    lift: m.balloons.reduce((s, p) => s + (p.up ? p.def.lift! : 0), 0),
    weight: mass * GRAVITY,
  }
}

/** Motors on a channel change direction each time its key goes down. */
export function reverse(vehicles: Vehicles, m: Machine, channel: number) {
  for (const p of m.motors) if (channelOf(p) === channel && !vehicles.reversed.delete(p.id)) vehicles.reversed.add(p.id)
}

/** Whether a channel has both something to switch and something that works while held. Then a tap is for the first and a hold for the rest. */
export function shared(m: Machine, channel: number) {
  const on = (p: Part) => channelOf(p) === channel
  return switches(m, channel).length > 0 && (m.thrusters.some(on) || m.motors.some(on))
}

/** What the build weighs, and what its raised balloons lift, in newtons. */
export function balance(m: Machine) {
  let mass = 0
  for (const g of m.groups) mass += g.body.mass()
  return { weight: mass * GRAVITY, lift: m.balloons.reduce((s, p) => s + (p.up ? p.def.lift! : 0), 0) }
}

/** What the thrusters on some channels do to the build together: how hard they push it ahead and up, and 1 if they turn it left, -1 right. */
export function effect(m: Machine, ...channels: number[]) {
  const com = m.frameLink.group.body.localCom()
  let ahead = 0,
    up = 0,
    turn = 0,
    all = 0
  for (const p of m.thrusters)
    if (channels.includes(channelOf(p)!)) {
      const l = p.links[0]
      pushOf(p.def, _force).applyQuaternion(l.quat)
      _at.set(0, thrustHeight(p), 0).applyQuaternion(l.quat).add(l.pos).sub(com)
      const f = _force.dot(m.localForward)
      ahead += f
      up += _force.y
      all += p.def.thrust!
      turn += _at.dot(m.localRight) * f - _at.dot(m.localForward) * _force.dot(m.localRight)
    }
  return {
    ahead,
    up,
    /* it turns if it pushes more than a hand's width or two off center */ turn:
      Math.abs(turn) > all * 0.25 ? Math.sign(turn) : 0,
  }
}

/**
 * The channels each driving key works in the air: the driver's choice, or the first that turns or pushes that way.
 * With no channel that goes straight ahead, W takes the left and right ones together if that does.
 * Without `chosen` it is what each key works when it is left automatic.
 */
export function flyKeys(m: Machine, chosen = true): Record<FlyKey, number[]> {
  const out: Record<FlyKey, number[]> = { w: [], a: [], s: [], d: [] },
    sides: number[] = []
  for (let n = 9; n > 0; n--) {
    const e = effect(m, n)
    if (e.turn) {
      out[e.turn > 0 ? 'a' : 'd'] = [n]
      sides.unshift(n)
    } else if (e.ahead > 1) out.w = [n]
    else if (e.ahead < -1) out.s = [n]
  }
  for (const [k, way] of [
    ['w', 1],
    ['s', -1],
  ] as const)
    if (!out[k].length) {
      const pair = sides.filter(n => effect(m, n).ahead * way > 1),
        e = effect(m, ...pair)
      if (pair.length > 1 && !e.turn && e.ahead * way > 1) out[k] = pair
    }
  const mine = chosen ? m.seat?.keys : undefined
  if (mine) for (const k of ['w', 'a', 's', 'd'] as const) out[k] = mine[k] ?? out[k]
  return out
}

/**
 * The channels to give a flying key when a number is pressed for it: the number joins what the key works now, or comes off
 * it. A key that was automatic keeps its automatic channels beside the new one, or W would lose its engine to the first
 * number. Empty means automatic again: nothing is left, or only what the key would work anyway.
 */
export function keyWith(m: Machine, key: FlyKey, n: number): number[] {
  const auto = flyKeys(m, false)[key],
    now = m.seat?.keys?.[key] ?? auto,
    next = now.includes(n) ? now.filter(x => x !== n) : [...now, n].sort()
  return next.length === auto.length && next.every(x => auto.includes(x)) ? [] : next
}

/** In the air the driving keys only press channels. */
export function keys(m: Machine) {
  const c = m.controls
  m.auto = 0
  m.backs = false
  if (!m.aloft || !m.occupied || (!c.throttle && !c.steer)) return
  const k = flyKeys(m),
    press = (list: number[]) => {
      for (const n of list) m.auto |= 1 << n
    }
  if (c.throttle) press(c.throttle > 0 ? k.w : k.s)
  m.backs = c.throttle < 0 && !k.s.length && m.hovering
  if (c.steer) press(c.steer < 0 ? k.a : k.d)
}

export function firing(m: Machine, p: Part) {
  return m.occupied && (m.controls.boost || (((m.controls.on | m.auto) >> channelOf(p)!) & 1) === 1)
}

export function extras(vehicles: Vehicles, m: Machine, c: Controls, awake: boolean, time: number) {
  keys(m)
  if (c.boost || c.on || m.auto)
    for (let i = 0; i < m.thrusters.length; i++) {
      const p = m.thrusters[i],
        l = p.links[0]
      if (l.group.fixed || !firing(m, p)) continue
      const w = vehicles.build.worldPose(l, _poseTmp)
      pushOf(p.def, _force).applyQuaternion(w.quat)
      _at.set(0, thrustHeight(p), 0).applyQuaternion(w.quat).add(w.pos)
      l.group.body.addForceAtPoint(_force, _at, true)
    }
  if (m.backs) reverseThrust(vehicles, m)
  whirl(vehicles, m, c)
  if (m.balloons.length) float(vehicles, m, c, awake)
  else m.aloft = false
  if (m.pads.length) hover(vehicles, m, c, time)
  else m.hovering = false
  for (let i = 0; i < m.motors.length; i++) {
    const p = m.motors[i]
    if (p.joint)
      (p.joint as RAPIER_NS.RevoluteImpulseJoint).configureMotorVelocity(
        (c.turn || (((c.on | m.auto) >> channelOf(p)!) & 1 ? (vehicles.reversed.has(p.id) ? 1 : -1) : 0)) * TURN,
        9000,
      )
  }
}

/** A hovering build with nothing that pushes it backwards runs what W works in reverse, gently, once it has stopped. */
function reverseThrust(vehicles: Vehicles, m: Machine) {
  const ahead = flyKeys(m).w,
    k = REVERSE * Math.max(0, Math.min(1, BACKWARDS + m.speed, 1 - m.speed))
  if (!k) return
  for (const p of m.thrusters) {
    const l = p.links[0]
    if (l.group.fixed || !ahead.includes(channelOf(p)!)) continue
    const w = vehicles.build.worldPose(l, _poseTmp)
    pushOf(p.def, _force).multiplyScalar(-k).applyQuaternion(w.quat)
    _at.set(0, thrustHeight(p), 0).applyQuaternion(w.quat).add(w.pos)
    l.group.body.addForceAtPoint(_force, _at, true)
  }
}

/** Propellers. */
export function whirl(vehicles: Vehicles, m: Machine, c: Controls) {
  for (const p of m.marine)
    if (p.def.marine === 'motor') {
      let prop = vehicles.props.get(p.id)
      if (!prop) vehicles.props.set(p.id, (prop = { angle: 0, speed: 0 }))
      const rate = !m.occupied ? 0 : c.brake && m.speed > 1 ? -19 : c.throttle * 36 || harborTurn(m, c) * 18
      prop.speed += (rate - prop.speed) * STEP * (p.def.p?.spool ?? 9)
      if (Math.abs(prop.speed) < 0.05) prop.speed = 0
      prop.angle = (prop.angle + prop.speed * STEP) % (2 * Math.PI)
    }
  for (const p of m.thrusters)
    if (p.def.prop) {
      let s = vehicles.props.get(p.id)
      if (!s) vehicles.props.set(p.id, (s = { angle: 0, speed: 0 }))
      const want = !m.occupied ? 0 : firing(m, p) ? 30 : 5 + Math.abs(c.throttle) * 13
      s.speed += (want - s.speed) * STEP * 2
      if (s.speed < 0.05) s.speed = 0
      s.angle = (s.angle + s.speed * STEP) % (Math.PI * 2)
    }
}
