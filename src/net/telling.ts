import type { Vector3 } from 'three'
import type { Told } from '../core/build.ts'
import { isColor, PART_BY_ID } from '../core/catalog.ts'
import { OUTCOMES, type Outcome } from '../core/puzzles/hoist.ts'
import type { Machine } from '../core/vehicle.ts'
import type { Worm } from '../core/worms.ts'
import { round, type Happening } from './messages.ts'

/** Compact fixed-point machine report: 8 header ints + 5 ints per wheel. */
export function report(m: Machine) {
  const c = m.controls,
    r = Math.round
  const flags = +m.occupied | (+m.aloft << 1) | (+c.boost << 2) | ((m.gear & 7) << 3) | (((c.on | m.auto) & 1023) << 6)
  let contacts = 0
  for (let i = 0; i < m.wheels.length; i++) if (m.wheels[i].contact) contacts |= 1 << i
  const out = [
    m.frameLink.part.id,
    flags,
    r(m.steer * 100),
    r(m.speed * 100),
    r(m.rpm),
    r(m.load * 100),
    r(c.throttle * 100),
    contacts,
  ]
  for (let i = 0; i < m.wheels.length; i++) {
    const w = m.wheels[i]
    out.push(w.part.id, r(w.omega * 10), r(w.lift * 1000), r(w.steer * 100), r(w.slip * 100))
  }
  return out
}
/** The same for a worm: where its head is, which way it faces, how far along its way it is, how far out, and how hard it is held. */
export function wormReport(o: Worm) {
  const r = (n: number) => Math.round(n * 100)
  const row = [r(o.head.x), r(o.head.y), r(o.head.z), r(o.yaw), r(o.s), o.out < 0 ? -1 : r(o.out), r(o.pull)]
  if (o.call) row.push(o.call)
  return row
}
const at = (v: Vector3) => v.toArray().map(n => round(n))
/** What guests are told of something that has happened, or null if it is not worth telling. */
export function happening(e: Told): Happening | null {
  const by = e.by ?? 0,
    type = e.type
  if (e.type === 'stamp') return { type, by, ids: e.parts.map(p => p.id) }
  if (e.type === 'release')
    return {
      type,
      by,
      free: e.free,
      jacks: e.jacks.map(j => ({ pos: at(j.pos), quat: j.quat.toArray(), color: j.color })),
    }
  if (e.type === 'lift' || e.type === 'move')
    return {
      type,
      by,
      from: [...e.from].map(([id, p]) => [id, ...p.pos.toArray(), ...p.quat.toArray()].map(n => round(n, 1e4))),
    }
  if (e.type === 'impact') return e.impulse > 300 ? { type, by, pos: at(e.pos), force: Math.round(e.impulse) } : null
  if (e.type === 'raze' || e.type === 'home') return { type, by, pos: at(e.pos) }
  if (e.type === 'pull') return { type, by, rig: e.rig, outcome: e.outcome, on: e.on }
  return 'part' in e ? { type, by, id: e.part.id, pos: at(e.pos) } : null
}

/** The pull of a lever that a happening stands for, or null if it makes no sense. Safe to give anything. */
export function pullTold(h: Happening): Told | null {
  if (typeof h.rig !== 'string' || !OUTCOMES.includes(h.outcome as Outcome)) return null
  const on = (Array.isArray(h.on) ? h.on : [])
    .slice(0, 32)
    .filter(o => Array.isArray(o) && PART_BY_ID.has(o[0]) && isColor(o[1]) && Number.isFinite(o[2]) && o[2] > 0)
    .map((o): [string, number, number] => [o[0], o[1], o[2]])
  return { type: 'pull', by: h.by, rig: h.rig, outcome: h.outcome as Outcome, on }
}
