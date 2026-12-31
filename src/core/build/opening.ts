import { Quaternion, Vector3 } from 'three'
import type { BuildWorld } from '../build.ts'
import { def } from '../catalog.ts'
import { PLATE, STUD } from '../units.ts'
import { strew } from './breaking.ts'
import { connections, groundStuds, Index } from './grid.ts'
import { isIdentity, newGroup, recompute } from './groups.ts'
import { connect, destroy, make } from './parts.ts'
import { describe } from './saving.ts'
import { overlaps } from './shapes.ts'
import type { Collider, Group, Link, Part, Raze } from './types.ts'

const whole = (v: number, unit: number) => Math.abs(v / unit - Math.round(v / unit)) < 0.01

/** Puts real pieces where one of the island's buildings stood whole. Returns them in the order of its blueprint, or null if that cannot be done. */
export function open(build: BuildWorld, n: number): Part[] | null {
  const { terrain } = build,
    plan = terrain?.plan(n)
  if (!terrain || !plan || terrain.opened.has(n)) return null
  terrain.open([...terrain.opened, n])
  const { pos, quat, pieces: list } = plan,
    group = newGroup(build, null, true)
  // One that stands off the studs, like a gate over a road, has a grid of its own.
  if (!whole(pos.x, STUD) || !whole(pos.y, PLATE) || !whole(pos.z, STUD)) {
    group.body.setTranslation(pos, true)
    group.index = new Index()
    pos.set(0, 0, 0)
  }
  const was = build.actor
  build.actor = 0 // it belongs to nobody
  const parts = list.map(p => {
    const d = def(p.def),
      pose = { pos: p.pos.clone().applyQuaternion(quat).add(pos), quat: quat.clone().multiply(p.quat) },
      held = connections(d, pose, group.index),
      part = make(build, { id: build.nextId, def: p.def, color: p.color, ...pose, of: n }, group)
    connect(part, held)
    if (terrain.bushes.has(n)) part.ground = groundStuds(build, d, pose)
    else if (p.on === undefined && p.pos.y < 0.01) part.ground = Math.max(1, groundStuds(build, d, pose))
    return part
  })
  list.forEach((p, i) => {
    if (p.on !== undefined) connect(parts[i], [{ own: 0, link: parts[p.on].links[0], studs: 2, kind: 'clip' }])
  })
  build.actor = was
  recompute(
    build,
    parts.flatMap(p => p.links),
  )
  return parts
}

/** Takes away one of the island's buildings: all of it, or whatever is left of it. Returns how to undo that, or null if there is nothing to take. */
export function raze(build: BuildWorld, n: number): Raze | null {
  const { terrain } = build,
    plan = terrain?.plan(n)
  if (!terrain || !plan) return null
  const whole = !terrain.opened.has(n),
    parts = whole ? [] : [...build.parts.values()].filter(p => p.of === n)
  if (!whole && !parts.length) return null
  const step: Raze = { kind: 'raze', building: n, was: whole ? null : describe(parts) }
  if (whole) terrain.open([...terrain.opened, n])
  const touched = new Set<Link>()
  for (const p of parts) for (const l of destroy(build, p)) touched.add(l)
  const left = [...touched].filter(l => build.parts.has(l.part.id))
  recompute(build, left)
  strew(build, left, 0, true)
  build.emit({ type: 'raze', pos: plan.pos })
  return step
}

/** The island itself was there before; only builds, players and things that move can be in the way of a building. */
const scenery = (c: Collider) => !c.parent()

/** Puts back what `raze` took. Returns false, and changes nothing, if something is in the way. */
export function raise(build: BuildWorld, { building, was }: Raze) {
  const terrain = build.terrain!
  if (!was) {
    const plan = terrain.plan(building)
    if (!plan) return false
    const { pos, quat, pieces } = plan
    if (
      pieces.some(p =>
        overlaps(
          build,
          def(p.def),
          {
            pos: p.pos.clone().applyQuaternion(quat).add(pos),
            quat: quat.clone().multiply(p.quat),
          },
          scenery,
        ),
      )
    )
      return false
    terrain.open([...terrain.opened].filter(n => n !== building))
    build.revision++
    return true
  }
  const frames = new Map(
      was.groups.map(g => [g.id, { ...g, pos: new Vector3(...g.t), quat: new Quaternion().fromArray(g.r) }]),
    ),
    list = was.parts.map(state => {
      const frame = frames.get(state.groups[0])!,
        pos = new Vector3(...state.pos),
        quat = new Quaternion(...state.quat)
      return {
        state,
        frame,
        pos,
        quat,
        world: { pos: pos.clone().applyQuaternion(frame.quat).add(frame.pos), quat: frame.quat.clone().multiply(quat) },
      }
    })
  if (list.some(p => overlaps(build, def(p.state.def), p.world, scenery))) return false
  const groups = new Map<number, Group>()
  for (const g of build.groups) if (g.fixed && frames.get(g.id)?.fixed) groups.set(g.id, g)
  for (const [id, f] of frames)
    if (!groups.has(id)) {
      const g = newGroup(build, null, f.fixed)
      g.body.setTranslation(f.pos, true)
      g.body.setRotation(f.quat, true)
      if (!f.fixed || !isIdentity(g.body)) g.index = new Index()
      groups.set(id, g)
    }
  const parts = list.map(({ state: s, pos, quat }) => {
    const p = make(build, { id: s.id, def: s.def, color: s.color, pos, quat, of: s.of }, groups.get(s.groups[0])!)
    p.ground = s.ground
    p.by = s.by ?? 0
    if (s.loose) p.loose = build.time
    return p
  })
  for (const [a, ai, z, zi, studs, kind] of was.edges) {
    const from = build.parts.get(a)?.links[ai],
      link = build.parts.get(z)?.links[zi]
    // What stood on it may have fallen since.
    if (from && link && from.group.index === link.group.index) connect(from.part, [{ own: ai, link, studs, kind }])
  }
  recompute(
    build,
    parts.flatMap(p => p.links),
  )
  build.emit({ type: 'stamp', parts })
  return true
}
