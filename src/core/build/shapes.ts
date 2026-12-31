import type RAPIER_NS from '@dimforge/rapier3d-compat'
import { Quaternion, Vector3 } from 'three'
import type { BuildWorld } from '../build.ts'
import { shapePoints, type PartDef, type Shape } from '../catalog.ts'
import { STEP } from '../units.ts'
import type { Collider, Link, Pose, QueryShape } from './types.ts'

export const SIDEWAYS = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), -Math.PI / 2)
const IDENTITY = new Quaternion()
const ORIGIN = new Vector3()
const _ovP = new Vector3(),
  _ovQ = new Quaternion()

function shapeVolume(s: Shape) {
  if (s.kind === 'box') return 8 * s.half[0] * s.half[1] * s.half[2]
  if (s.kind === 'cylinder') return 2 * s.halfHeight * Math.PI * s.radius ** 2
  const lo = [Infinity, Infinity, Infinity],
    hi = [-Infinity, -Infinity, -Infinity]
  s.points.forEach((v, i) => {
    lo[i % 3] = Math.min(lo[i % 3], v)
    hi[i % 3] = Math.max(hi[i % 3], v)
  })
  return (hi[0] - lo[0]) * (hi[1] - lo[1]) * (hi[2] - lo[2]) * 0.6
}

/** Slightly undersized shapes, so parts may touch without counting as overlapping. */
export function queryShapes(build: BuildWorld, d: PartDef) {
  let list = build.shapes.get(d.id)
  if (!list) build.shapes.set(d.id, (list = d.shapes.map(s => rapierShape(build, s, 0.014))))
  return list
}

export function rapierShape(build: BuildWorld, s: Shape, shrink: number): QueryShape {
  const { Cuboid, Cylinder, ConvexPolyhedron } = build.rapier
  if (s.kind === 'box')
    return {
      shape: new Cuboid(s.half[0] - shrink, s.half[1] - shrink, s.half[2] - shrink),
      pos: new Vector3(...s.pos),
      quat: IDENTITY,
      link: s.link,
    }
  if (s.kind === 'cylinder')
    return {
      shape: new Cylinder(s.halfHeight - shrink, s.radius - shrink),
      pos: new Vector3(...s.pos),
      quat: s.axis === 'x' ? SIDEWAYS : IDENTITY,
      link: s.link,
    }
  const c = new Vector3(),
    n = s.points.length / 3
  for (let i = 0; i < n; i++) c.add(new Vector3().fromArray(s.points, i * 3))
  c.divideScalar(n)
  const points = new Float32Array(s.points.length)
  for (let i = 0; i < points.length; i++) {
    const o = c.getComponent(i % 3),
      d = s.points[i] - o
    points[i] = o + Math.sign(d) * Math.max(0, Math.abs(d) - shrink)
  }
  return { shape: new ConvexPolyhedron(points, null), pos: ORIGIN, quat: IDENTITY, link: s.link }
}

export function overlaps(build: BuildWorld, d: PartDef, world: Pose, ignore?: (c: Collider) => boolean) {
  for (const s of queryShapes(build, d)) {
    _ovP.copy(s.pos).applyQuaternion(world.quat).add(world.pos)
    _ovQ.copy(world.quat).multiply(s.quat)
    if (
      build.physics.intersectionWithShape(
        _ovP,
        _ovQ,
        s.shape,
        undefined,
        undefined,
        undefined,
        undefined,
        c => !c.isSensor() && !ignore?.(c),
      )
    )
      return true
  }
  return false
}

const _u = new Vector3(),
  _c = new Vector3()
/** The room a part takes up once turned. Unlike `boundsOf` it goes by the round of a cylinder, not by the corners of its box. */
export function tightBounds(d: PartDef, q: Quaternion) {
  const min = new Vector3(Infinity, Infinity, Infinity),
    max = new Vector3(-Infinity, -Infinity, -Infinity)
  for (const s of d.shapes) {
    if (s.kind !== 'cylinder') {
      for (const p of shapePoints(s)) {
        min.min(p.applyQuaternion(q))
        max.max(p)
      }
      continue
    }
    _u.set(+(s.axis === 'x'), +(s.axis === 'y'), 0).applyQuaternion(q)
    _c.set(...s.pos).applyQuaternion(q)
    for (const a of ['x', 'y', 'z'] as const) {
      const far = s.halfHeight * Math.abs(_u[a]) + s.radius * Math.sqrt(Math.max(0, 1 - _u[a] * _u[a]))
      min[a] = Math.min(min[a], _c[a] - far)
      max[a] = Math.max(max[a], _c[a] + far)
    }
  }
  return { min, max }
}

/** A piece and where it goes in a build, whether or not it stands there yet. */
export interface Spot extends Pose {
  d: PartDef
  min: Vector3
  max: Vector3
}
export function spotOf(d: PartDef, { pos, quat }: Pose): Spot {
  const { min, max } = tightBounds(d, quat)
  return { d, pos, quat, min: min.add(pos), max: max.add(pos) }
}
/** Both shapes are slightly undersized, so pieces side by side are this far apart. */
const FLUSH = 0.045
const world = (s: Spot, q: QueryShape) => ({
  pos: q.pos.clone().applyQuaternion(s.quat).add(s.pos),
  quat: s.quat.clone().multiply(q.quat),
})
function within(build: BuildWorld, a: Spot, b: Spot, gap: number) {
  for (const k of ['x', 'y', 'z'] as const) if (a.min[k] > b.max[k] + FLUSH || b.min[k] > a.max[k] + FLUSH) return false
  return queryShapes(build, a.d).some(s => {
    const at = world(a, s)
    return queryShapes(build, b.d).some(t => {
      const to = world(b, t)
      return gap
        ? !!s.shape.contactShape(at.pos, at.quat, t.shape, to.pos, to.quat, gap)
        : s.shape.intersectsShape(at.pos, at.quat, t.shape, to.pos, to.quat)
    })
  })
}
/** Whether two pieces would be in the same place. */
export const clash = (build: BuildWorld, a: Spot, b: Spot) => within(build, a, b, 0)
/** Whether two pieces would be side by side, near enough to glue. */
export const touching = (build: BuildWorld, a: Spot, b: Spot) => within(build, a, b, FLUSH)

export function addColliders(build: BuildWorld, link: Link) {
  const { ColliderDesc, ActiveEvents, CoefficientCombineRule } = build.rapier
  const d = link.part.def
  const own = d.shapes.filter(s => s.link === link.index)
  const volume = own.reduce((v, s) => v + shapeVolume(s), 0) || 1
  const mass = d.mass / d.links
  for (const s of own) {
    let desc: RAPIER_NS.ColliderDesc | null
    const pos = new Vector3(...(s.kind === 'hull' ? ([0, 0, 0] as const) : s.pos))
      .applyQuaternion(link.quat)
      .add(link.pos)
    const quat = link.quat.clone()
    if (s.kind === 'box') desc = ColliderDesc.cuboid(...s.half)
    else if (s.kind === 'hull') desc = ColliderDesc.convexHull(new Float32Array(s.points))
    else {
      // The spring and tread take vertical hits. Leave the full bump stroke plus
      // tire flex clear so the fixed hub can't catch the edge of a plate.
      const pin = link.part.mounted && link.part.edges.find(e => e.kind === 'pin')
      const axle = pin && (pin.a.part.def.axle ?? pin.b.part.def.axle)
      if (axle && axle.springs) {
        const edge = 0.03,
          bump = axle.travel - axle.sag,
          flex = Math.max(0.1 * s.radius, 0.4 * bump),
          radius = s.radius - bump - flex
        desc = ColliderDesc.roundCylinder(s.halfHeight * 0.92 - edge, radius - edge, edge)
      } else
        desc = ColliderDesc.cylinder(
          s.halfHeight * (link.part.mounted ? 0.92 : 1),
          s.radius * (link.part.mounted ? 0.74 : 1),
        )
      if (s.axis === 'x') quat.multiply(SIDEWAYS)
    }
    if (!desc) continue
    desc
      .setTranslation(pos.x, pos.y, pos.z)
      .setRotation(quat)
      .setMass((mass * shapeVolume(s)) / volume)
      .setFriction(link.part.mounted ? 0.15 : d.runner ? 0.32 : d.wheel ? 0.95 : 0.42)
      .setRestitution(d.wheel && !link.part.mounted ? 0.35 : 0.12)
      .setActiveEvents(ActiveEvents.CONTACT_FORCE_EVENTS)
      .setContactForceEventThreshold(60 / STEP)
    if (link.part.mounted || d.runner) desc.setFrictionCombineRule(CoefficientCombineRule.Min)
    const c = build.physics.createCollider(desc, link.group.body)
    link.colliders.push(c)
    build.byCollider.set(c.handle, link)
  }
}

export function dropColliders(build: BuildWorld, link: Link) {
  for (const c of link.colliders) {
    build.byCollider.delete(c.handle)
    build.physics.removeCollider(c, true)
  }
  link.colliders.length = 0
}
