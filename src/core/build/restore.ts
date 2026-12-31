import type { Quaternion, Vector3 } from 'three'
import type { BuildWorld } from '../build.ts'
import { def } from '../catalog.ts'
import { connections, indexLink, unindexLink } from './grid.ts'
import { dropGroup, mechanism, recompute } from './groups.ts'
import { connect, disconnect, make, neighbors } from './parts.ts'
import { recordOf } from './records.ts'
import { addColliders, dropColliders, overlaps } from './shapes.ts'
import type { Collider, Connection, Edge, Group, Held, Link, Op, Part, PartRecord, Pose } from './types.ts'

/** How a part is held, to put it back the same way. */
export const heldBy = (p: Part): Held => ({ record: recordOf(p), neighbors: neighbors(p), ground: p.ground })

/** What came down with a part that was taken out, given what it had touched. Call it before any of that has moved. */
export function fallen(touched: Iterable<Link>, wasFixed: boolean): Held[] {
  const seen = new Set<Link>(),
    pieces: Set<Part>[] = []
  for (const l of touched)
    if (!seen.has(l)) {
      const links = mechanism(l)
      for (const x of links) seen.add(x)
      if (!wasFixed || !l.group.fixed) pieces.push(new Set([...links].map(x => x.part)))
    }
  // Of a car that is standing free, the biggest piece is still the car.
  if (!wasFixed) pieces.sort((a, b) => b.size - a.size).shift()
  return pieces.flatMap(p => [...p].map(heldBy))
}

/** How a part can hold on to a neighbor again: as before if that is where it was, or else by what still meets. */
function hold({ record }: Held, n: Held['neighbors'][number], link: Link): Connection[] {
  const { pos, quat } = n.at
  if (link.pos.distanceTo(pos) < 0.01 && link.quat.angleTo(quat) < 0.01)
    return [{ own: n.own, link, studs: n.studs, kind: n.kind }]
  return connections(def(record.def), record, link.group.index, l => l === link).filter(c => c.own === n.own)
}

/** Joins a part to all that held it and is still there, in the same frame. `done` are parts that have been joined already. */
export function rejoin(build: BuildWorld, p: Part, h: Held, done?: ReadonlySet<number>) {
  for (const n of h.neighbors) {
    const link = build.parts.get(n.id)?.links[n.link]
    if (link && !done?.has(n.id) && link.group.index === p.links[0].group.index) connect(p, hold(h, n, link))
  }
  p.ground = build.onGrid(p.links[0].group) ? h.ground : 0
}

/** Puts back a part that was taken out, and whatever fell when it went, just as it all was. */
export function revive(build: BuildWorld, op: Op): Part | null {
  const fell = op.fell ?? [],
    down = new Set(fell.map(h => h.record.id)),
    near = op.neighbors.flatMap(n => {
      const link = build.parts.get(n.id)?.links[n.link]
      return link && hold(op, n, link).length ? [link] : []
    }),
    stayed = near.filter(l => !down.has(l.part.id))
  // What was on a car has no place in the world without it.
  if (!near.length && (!op.grid || (!op.ground && !fell.length))) return null
  const best = stayed.sort((a, b) => b.group.links.size - a.group.links.size)[0] ?? (op.grid ? null : near[0]),
    host = best && !build.onGrid(best.group) ? best.group : null
  const shared = build.histories.size > 1
  if (shared && overlaps(build, def(op.record.def), build.inWorld(op.record, host), build.mine)) return null
  const part = make(build, op.record, host),
    { group } = part.links[0]
  const back: { p: Part; h: Held }[] = [],
    touched = new Set<Link>(part.links),
    from = new Map<number, Pose>()
  const own = (c: Collider) => {
    const l = build.byCollider.get(c.handle)
    return build.mine(c) || (!!l && down.has(l.part.id))
  }
  for (const h of fell) {
    const { id } = h.record,
      live = build.parts.get(id)
    // Somebody has used it for something else since, or built where it was.
    if (live?.edges.some(e => [e.a, e.b].some(l => l.part !== live && !down.has(l.part.id)))) continue
    if (shared && overlaps(build, def(h.record.def), build.inWorld(h.record, host), own)) continue
    if (live) {
      from.set(id, build.worldPose(live.links[0]))
      for (const l of disconnect(live)) touched.add(l)
      carry(build, live, h.record, group)
    }
    back.push({ p: live ?? make(build, h.record, group), h })
  }
  // Last, as it alone remembers how the others were joined to it.
  back.push({ p: part, h: op })
  const coming = new Set<number>()
  for (const b of back) coming.add(b.p.id)
  const done = new Set<number>()
  for (const { p, h } of back) {
    // Those that are coming back are joined once, by whichever of the two is later.
    rejoin(build, p, { ...h, neighbors: h.neighbors.filter(n => done.has(n.id) || !coming.has(n.id)) })
    done.add(p.id)
    for (const l of p.links) touched.add(l)
  }
  let bp: Part['blueprint'] = null
  outer: for (const { p } of back)
    for (const e of p.edges) {
      const hit = (e.a.part === p ? e.b : e.a).part.blueprint
      if (hit) {
        bp = hit
        break outer
      }
    }
  if (bp)
    for (const { p } of back) {
      p.blueprint = bp
      bp.parts.set(p.id, recordOf(p))
    }
  recompute(build, touched)
  if (from.size) build.emit({ type: 'move', from })
  build.emit({ type: 'place', part, pos: build.worldPose(part.links[0]).pos })
  return part
}

/** Pieces as they stand, with all that holds them: studs, clips, pins and glue. */
export interface Standing {
  parts: { record: PartRecord; ground: number }[]
  /** Which of the parts and of its links, twice, then the studs between them. */
  edges: [a: number, own: number, b: number, link: number, studs: number, kind: Edge['kind']][]
}
export function standing(parts: Part[]): Standing {
  const at = new Map(parts.map((p, i) => [p, i])),
    edges = new Set(parts.flatMap(p => p.edges))
  return {
    parts: parts.map(p => ({ record: recordOf(p), ground: p.ground })),
    edges: [...edges].flatMap(({ a, b, studs, kind }): Standing['edges'] => {
      const i = at.get(a.part),
        j = at.get(b.part)
      return i === undefined || j === undefined ? [] : [[i, a.index, j, b.index, studs, kind]]
    }),
  }
}
/** Puts such pieces up again on the ground's own grid, as whoever is acting. Nothing may be in the way. */
export function raise(build: BuildWorld, was: Standing): Part[] {
  const made = erect(build, was)
  for (const part of made) build.emit({ type: 'place', part, pos: build.worldPose(part.links[0]).pos })
  return made
}
/** The same without a word about it, for whoever tells of them all at once. */
export function erect(build: BuildWorld, was: Standing): Part[] {
  const made = was.parts.map(({ record, ground }) => {
    const p = make(build, { ...record, id: build.nextId }, null)
    p.ground = ground
    return p
  })
  for (const [a, own, b, link, studs, kind] of was.edges)
    connect(made[a], [{ own, link: made[b].links[link], studs, kind }])
  recompute(
    build,
    made.flatMap(p => p.links),
  )
  return made
}

/** Moves a part, joined to nothing, into another body. */
function carry(build: BuildWorld, p: Part, to: { pos: Vector3; quat: Quaternion }, group: Group) {
  if (p.joint?.isValid()) build.physics.removeImpulseJoint(p.joint, true)
  p.joint = null
  p.loose = undefined
  for (const l of p.links) {
    const old = l.group
    dropColliders(build, l)
    unindexLink(l)
    old.links.delete(l)
    if (!old.links.size && old !== group) dropGroup(build, old)
    l.group = group
    group.links.add(l)
    l.pos.copy(to.pos)
    l.quat.copy(to.quat)
    addColliders(build, l)
    indexLink(l)
  }
}
