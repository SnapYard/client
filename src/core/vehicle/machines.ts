import { Quaternion, Vector3 } from 'three'
import type { Part } from '../build.ts'
import { boundsOf } from '../catalog.ts'
import type { Vehicles } from '../vehicle.ts'
import { bunch } from './balloons.ts'
import { IDLE, type WheelState, type Machine } from './types.ts'

export function refresh(vehicles: Vehicles) {
  if (vehicles.revision === vehicles.build.revision) return
  vehicles.revision = vehicles.build.revision
  const before = vehicles.all
  vehicles.all = []
  const seen = new Set<Part>()
  for (const part of vehicles.build.parts.values()) {
    const d = part.def
    if (seen.has(part) || !(d.wheel || d.marine || d.thrust || d.lift || d.hover || d.seat || d.joint?.motor)) continue
    const links = vehicles.build.mechanism(part.links[0]),
      parts = new Set([...links].map(l => l.part))
    parts.forEach(p => seen.add(p))
    const list = [...parts],
      // The one that was put in first comes first: after a build has been saved and loaded, the walk may start elsewhere.
      seats = list.filter(p => p.def.seat).sort((a, b) => a.id - b.id),
      drove = (s: Part, busy: boolean) => before.some(m => m.seat === s && (!busy || m.occupied)),
      // Of two seats the one that drove goes on driving. After a change the walk may come to them the other way around.
      seat = seats.find(s => drove(s, true)) ?? seats.find(s => drove(s, false)) ?? seats[0] ?? null
    const old = before.find(m => (m.seat ? m.seat === seat : [...m.parts].some(p => parts.has(p))))
    const frame = seat?.links[0].quat ?? new Quaternion()
    const right = new Vector3(1, 0, 0).applyQuaternion(frame),
      forward = new Vector3(0, 0, -1).applyQuaternion(frame),
      top = new Vector3(0, 1, 0).applyQuaternion(frame)
    const engines = list.filter(p => p.def.engine)
    const m: Machine = {
      groups: new Set([...links].map(l => l.group)),
      parts,
      wheels: [],
      drivenWheels: [],
      engines,
      marine: list.filter(p => p.def.marine),
      seat,
      frameLink: seat?.links[0] ?? list[0].links[0],
      localForward: forward,
      localRight: right,
      midRight: 0,
      allSteer: false,
      thrusters: list.filter(p => p.def.thrust),
      balloons: list.filter(p => p.def.lift),
      pads: list.filter(p => p.def.hover),
      motors: list.filter(p => p.def.joint?.motor),
      wheelbase: 1,
      track: 1,
      middle: 0,
      area: 1,
      aboveSeat: 0,
      behindSeat: 0,
      power: engines.reduce((s, p) => s + p.def.engine!.power, 0),
      torque: engines.reduce((s, p) => s + p.def.engine!.torque, 0),
      redline: engines[0]?.def.engine!.redline ?? 6000,
      controls: old?.controls ?? { ...IDLE },
      occupied: old?.occupied ?? false,
      steer: old?.steer ?? 0,
      speed: 0,
      rpm: old?.rpm ?? 900,
      gear: old?.gear ?? 0,
      load: 0,
      moving: false,
      aloft: old?.aloft ?? false,
      hovering: false,
      auto: 0,
      backs: false,
      spot: old?.spot ?? null,
    }
    for (const p of list)
      if (p.def.wheel && p.mounted) {
        const edge = p.edges.find(e => e.kind === 'pin')!,
          axle = edge.a.part === p ? edge.b : edge.a
        const link = p.links[0],
          axis = new Vector3(1, 0, 0).applyQuaternion(link.quat)
        const s: WheelState = vehicles.wheels.get(p.id) ?? {
          part: p,
          axle,
          omega: 0,
          angle: 0,
          steer: 0,
          lift: 0,
          stroke: 0,
          contact: false,
          point: new Vector3(),
          normal: new Vector3(0, 1, 0),
          slip: 0,
          load: 0,
          dx: 0,
          dy: 0,
          side: 1,
          driven: false,
          steered: false,
          center: new Vector3(),
          up: new Vector3(),
        }
        s.part = p
        s.axle = axle
        s.side = axis.dot(right) >= 0 ? 1 : -1
        s.steered = !!axle.part.def.axle?.steer
        s.center
          .copy(axis)
          .multiplyScalar(p.def.wheel.width / 2)
          .add(link.pos)
        s.up.set(0, 1, 0).applyQuaternion(axle.quat)
        if (s.up.dot(top) < -0.5) s.up.negate()
        vehicles.wheels.set(p.id, s)
        s.opposite = axle.part.def.axle?.bar ? m.wheels.find(w => w.axle === axle) : undefined
        m.wheels.push(s)
      }
    if (!m.seat && m.wheels.length) m.frameLink = m.wheels[0].part.links[0]
    // Rear-wheel drive when some axles steer, all-wheel drive otherwise.
    const fixed = m.wheels.some(w => !w.steered)
    const along = m.wheels.map(w => w.center.dot(forward)),
      across = m.wheels.map(w => w.center.dot(right))
    for (const w of m.wheels) {
      w.driven = !fixed || !w.steered
      if (w.driven) m.drivenWheels.push(w)
    }
    m.allSteer = m.wheels.length > 0 && !fixed
    m.midRight = m.wheels.length ? across.reduce((a, b) => a + b, 0) / m.wheels.length : 0
    // A wheel on its own steers as if another ran behind it.
    if (m.wheels.length === 1) m.middle = along[0] - m.wheelbase / 2
    if (m.wheels.length > 1) {
      m.wheelbase = Math.max(0.7, Math.max(...along) - Math.min(...along))
      m.track = Math.max(0.5, Math.max(...across) - Math.min(...across))
      const back = m.wheels.map((w, i) => (w.steered ? null : along[i])).filter(v => v !== null)
      m.middle = back.length
        ? back.reduce((a, b) => a + b, 0) / back.length
        : (Math.max(...along) + Math.min(...along)) / 2
    }
    size(m, right, top)
    bunch(vehicles, m)
    vehicles.all.push(m)
  }
  for (const id of [...vehicles.balloons.keys()]) if (!vehicles.build.parts.has(id)) vehicles.balloons.delete(id)
  for (const id of [...vehicles.pads.keys()]) if (!vehicles.build.parts.has(id)) vehicles.pads.delete(id)
  for (const id of [...vehicles.props.keys()]) if (!vehicles.build.parts.has(id)) vehicles.props.delete(id)
  for (const id of [...vehicles.wheels.keys()]) if (!vehicles.build.parts.get(id)?.mounted) vehicles.wheels.delete(id)
}

/** How far it reaches around its seat, and how much air it meets. */
function size(m: Machine, right: Vector3, top: Vector3) {
  const lo = new Vector3(1e9, 1e9, 1e9),
    hi = lo.clone().negate()
  for (const { def, links } of m.parts)
    if (!def.lift) {
      const b = boundsOf(def, links[0].quat)
      lo.min(b.min.add(links[0].pos))
      hi.max(b.max.add(links[0].pos))
    }
  // Nothing but lift: a core or a balloon that has come off.
  if (lo.x > hi.x) lo.copy(hi.setScalar(0))
  if (m.seat) {
    const at = m.seat.links[0].pos,
      back = m.localForward.clone().negate(),
      far = new Vector3(back.x > 0 ? hi.x : lo.x, back.y > 0 ? hi.y : lo.y, back.z > 0 ? hi.z : lo.z)
    m.aboveSeat = Math.max(0, hi.y - at.y)
    m.behindSeat = Math.max(0, far.sub(at).dot(back))
  }
  const across = hi.sub(lo)
  m.area = Math.max(0.2, Math.abs(across.dot(right)) * Math.abs(across.dot(top)) * 0.7)
}
