import { Quaternion, Vector3 } from 'three'
import type { Group } from './build.ts'
import { BREATH, calmAt, type Roof } from './calm.ts'
import { GRAVITY, PLATE, STUD, WATER_DENSITY } from './units.ts'

export const WATER_LEVEL = 0.06
/** How much of the weight of the water a piece pushes aside holds it up. */
export const BUOYANCY = 0.8
/** Shared with the water shader, so floating things sit on the waves you see. */
export const WAVES = [
  [0.055, 0.31, 0.17, 0.9],
  [0.035, -0.22, 0.41, 1.25],
  [0.02, 0.63, -0.52, 1.9],
] as const
export const SWELL = [
  [0.17, 0.16, 0.084, 1.28],
  [0.087, 0.09, -0.23, 1.51],
  [0.058, -0.27, 0.19, 1.81],
] as const
/** The height of the sea at a place and a time. `roofs` are the terrain's: under them it lies nearly still. */
export function waterHeight(x: number, z: number, t: number, roofs: readonly Roof[]) {
  const calm = roofs.length ? calmAt(roofs, x, z) : 0,
    open = 1 - calm
  const distance = Math.min(1, Math.max(0, (x * x + z * z - 30000) / 35000))
  const fetch = distance * distance * (3 - 2 * distance)
  let y = WATER_LEVEL
  if (calm > 0) for (const w of BREATH) y += calm * w[0] * Math.sin(w[1] * x + w[2] * z + w[3] * t)
  if (open <= 0) return y
  for (const w of WAVES) y += open * w[0] * Math.sin(w[1] * x + w[2] * z + w[3] * t)
  if (fetch > 0) for (const w of SWELL) y += open * fetch * w[0] * Math.sin(w[1] * x + w[2] * z + w[3] * t)
  return y
}

const _rot = new Quaternion()
const _com = new Vector3(),
  _force = new Vector3(),
  _torque = new Vector3(),
  _p = new Vector3(),
  _f = new Vector3(),
  _w = new Vector3(),
  _sample = new Vector3(),
  _line = new Vector3(),
  _beam = new Vector3()
/** Where a section of a ship feels the water: at five places along it, in the middle and toward each side. */
const ALONG = 5,
  ABEAM = 3

/** Archimedes per part, summed into one force and torque. Returns the submerged share of the group. */
export function float(g: Group, time: number, dt: number, roofs: readonly Roof[]) {
  const body = g.body,
    t = body.translation()
  // A build released far from the origin still rotates about its own center of mass.
  // Its grid origin can swing hundreds of meters above a perfectly level sea.
  const center = body.worldCom()
  if (center.y > 60) return 0
  _com.set(center.x, center.y, center.z)
  const r = body.rotation()
  _rot.set(r.x, r.y, r.z, r.w)
  _force.set(0, 0, 0)
  _torque.set(0, 0, 0)
  let wet = 0,
    total = 0,
    ship = false
  for (const l of g.links) {
    const d = l.part.def,
      half = d.h * PLATE * 0.5,
      volume = d.volume / d.links
    total += volume
    _p.set(0, d.wheel ? 0 : half, 0)
      .applyQuaternion(l.quat)
      .add(l.pos)
      .applyQuaternion(_rot)
    _p.x += t.x
    _p.y += t.y
    _p.z += t.z
    const reach = half > 0.1 ? half : 0.1
    const hull = d.marine === 'hull',
      pontoon = hull || d.marine === 'float'
    ship ||= hull
    if (!pontoon && _p.y - reach > WATER_LEVEL + 0.44) continue
    const n = hull ? ALONG * ABEAM : pontoon ? 7 : 1
    if (pontoon)
      _line
        .set(0, 0, (d.d * STUD) / (hull ? ALONG : n))
        .applyQuaternion(l.quat)
        .applyQuaternion(_rot)
    if (hull)
      _beam
        .set(d.w * STUD * 0.3, 0, 0)
        .applyQuaternion(l.quat)
        .applyQuaternion(_rot)
    for (let i = 0; i < n; i++) {
      _sample.copy(_p)
      if (hull) _sample.addScaledVector(_line, (i % ALONG) - 2).addScaledVector(_beam, Math.floor(i / ALONG) - 1)
      else if (pontoon) _sample.addScaledVector(_line, i - 3)
      const under = Math.min(
        1,
        Math.max(0, (waterHeight(_sample.x, _sample.z, time, roofs) - _sample.y + reach) / (2 * reach)),
      )
      if (!under) continue
      const liters = (volume * under * WATER_DENSITY) / n
      wet += liters / WATER_DENSITY
      // The ends of a pitching hull enter the water at different speeds.
      const pressure = pontoon ? Math.max(0.08, Math.min(2.3, 1 - body.velocityAtPoint(_sample).y * 0.47)) : 1
      _f.set(0, liters * GRAVITY * BUOYANCY * pressure, 0)
      _force.add(_f)
      _torque.add(_sample.sub(_com).cross(_f))
    }
  }
  if (!wet) return 0
  const share = wet / total,
    v = body.linvel(),
    ang = body.angvel()
  // Water resists heave much more than it resists a hull sliding along.
  const mass = body.mass() * share
  // A ship is long and fine for its weight, and carries its way.
  const hDrag = (0.35 + 0.1 * Math.sqrt(v.x * v.x + v.z * v.z)) * (ship ? 0.42 : 1)
  _force.x -= mass * v.x * hDrag
  _force.z -= mass * v.z * hDrag
  _force.y -= mass * v.y * (5 + 2 * Math.abs(v.y))
  body.addForce(_force, true)
  body.addTorque(_torque, true)
  const damp = Math.exp(-3 * share * dt)
  _w.set(ang.x * damp, ang.y * damp, ang.z * damp)
  body.setAngvel(_w, true)
  return share
}
