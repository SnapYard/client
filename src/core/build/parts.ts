import type { BuildWorld } from '../build.ts'
import { def } from '../catalog.ts'
import { indexLink, unindexLink } from './grid.ts'
import { newGroup, dropGroup } from './groups.ts'
import { copyKeys } from './records.ts'
import { addColliders, dropColliders } from './shapes.ts'
import type { Link, Part, Edge, Group, PartRecord, Connection } from './types.ts'

export function make(build: BuildWorld, record: PartRecord, group: Group | null): Part {
  const d = def(record.def)
  const g = group ?? newGroup(build, null, true)
  const part: Part = {
    id: record.id,
    def: d,
    color: record.color,
    links: [],
    edges: [],
    ground: 0,
    joint: null,
    mounted: false,
    blueprint: null,
    channel: record.channel,
    keys: copyKeys(record.keys),
    up: record.up,
    by: build.actor,
    of: record.of,
    kept: record.kept,
  }
  for (let i = 0; i < d.links; i++) {
    const link: Link = {
      part,
      index: i,
      group: g,
      pos: record.pos.clone(),
      quat: record.quat.clone(),
      colliders: [],
      refs: [],
    }
    part.links.push(link)
    g.links.add(link)
    addColliders(build, link)
    indexLink(link)
  }
  build.parts.set(part.id, part)
  build.nextId = Math.max(build.nextId, part.id + 1)
  return part
}

export function connect(part: Part, list: Connection[]) {
  for (const c of list)
    if (c.link && c.link.part !== part) {
      const e: Edge = { a: part.links[c.own], b: c.link, studs: c.studs, kind: c.kind }
      part.edges.push(e)
      c.link.part.edges.push(e)
    }
}

export function disconnect(part: Part) {
  const touched = new Set<Link>()
  for (const e of part.edges) {
    const other = e.a.part === part ? e.b : e.a
    other.part.edges.splice(other.part.edges.indexOf(e), 1)
    touched.add(other)
  }
  part.edges.length = 0
  return touched
}

export function destroy(build: BuildWorld, part: Part) {
  const touched = disconnect(part)
  if (part.joint?.isValid()) build.physics.removeImpulseJoint(part.joint, true)
  const groups = new Set(part.links.map(l => l.group))
  for (const l of part.links) {
    dropColliders(build, l)
    unindexLink(l)
    l.group.links.delete(l)
  }
  build.parts.delete(part.id)
  for (const g of groups) if (!g.links.size) dropGroup(build, g)
  return touched
}

export function neighbors(p: Part) {
  return p.edges.map(e => {
    const own = e.a.part === p,
      { pos, quat } = own ? e.b : e.a
    return {
      own: own ? e.a.index : e.b.index,
      id: own ? e.b.part.id : e.a.part.id,
      link: own ? e.b.index : e.a.index,
      studs: e.studs,
      kind: e.kind,
      at: { pos: pos.clone(), quat: quat.clone() },
    }
  })
}
