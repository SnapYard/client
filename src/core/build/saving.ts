import { Quaternion, Vector3 } from 'three'
import type { BuildWorld } from '../build.ts'
import { isColor, PART_BY_ID } from '../catalog.ts'
import { Index } from './grid.ts'
import { newGroup, dropGroup, assign, reindex, mechanism, recompute, mount, isIdentity } from './groups.ts'
import { make, connect, disconnect, destroy } from './parts.ts'
import { copyKeys, recordOf, partState } from './records.ts'
import type { Part, Edge, Group, Blueprint, PartState, Patch, SaveData } from './types.ts'

/** An intact link can still identify its vehicle after a crash takes the seat or a wheel. */
function repairLists(build: BuildWorld) {
  const checked = new Set<Blueprint>(),
    repairs: NonNullable<SaveData['repairs']> = []
  for (const p of build.parts.values()) {
    const bp = p.blueprint
    if (!bp || checked.has(bp) || p.loose !== undefined || p.links[0].group.fixed) continue
    checked.add(bp)
    const lost = []
    for (const r of bp.parts.values()) {
      const live = build.parts.get(r.id)
      if (!live || live.loose !== undefined) lost.push({ ...r, pos: r.pos.toArray(), quat: r.quat.toArray() })
    }
    if (lost.length) repairs.push({ anchor: p.id, lost })
  }
  return repairs
}

export function save(build: BuildWorld): SaveData {
  const groups = [...build.groups],
    index = new Map(groups.map((g, i) => [g, i]))
  const edges = new Set<Edge>(),
    repairs = repairLists(build)
  for (const p of build.parts.values()) for (const e of p.edges) edges.add(e)
  return {
    version: 1,
    marked: 2,
    ...(repairs.length ? { repairs } : {}),
    ...(build.terrain?.opened.size ? { opened: [...build.terrain.opened] } : {}),
    ...(build.terrain?.solved.size ? { solved: [...build.terrain.solved] } : {}),
    ...(build.terrain?.ajar.length ? { ajar: build.terrain.ajar } : {}),
    groups: groups.map(g => {
      const t = g.body.translation(),
        r = g.body.rotation()
      return { t: [t.x, t.y, t.z], r: [r.x, r.y, r.z, r.w], fixed: g.fixed }
    }),
    parts: [...build.parts.values()].map(p => partState(p, g => index.get(g)!)),
    edges: [...edges].map(e => [e.a.part.id, e.a.index, e.b.part.id, e.b.index, e.studs, e.kind]),
  }
}

const words = (text: string): ReadonlySet<string> => new Set(text.split(' '))
const finite = (a: unknown, n: number) => Array.isArray(a) && a.length === n && a.every(Number.isFinite)
/** Whether a saved piece can be made. One that cannot is left out, rather than lose the whole island. */
const usable = (s: Pick<PartState, 'id' | 'def' | 'color' | 'pos' | 'quat'>) =>
  !!s &&
  Number.isSafeInteger(s.id) &&
  PART_BY_ID.has(s.def) &&
  isColor(s.color) &&
  finite(s.pos, 3) &&
  finite(s.quat, 4)

const KNOWN = {
    save: words('version marked repairs opened solved ajar groups parts edges'),
    group: words('t r fixed'),
    part: words('id def color ground pos quat groups up channel keys of loose kept by'),
    join: words('stud clip pin'),
  },
  only = (o: object | null, known: ReadonlySet<string>) => Object.keys(o ?? {}).every(k => known.has(k))
/**
 * Whether this version understands all of a save that it has just loaded: one of a newer version may say more, and what we do
 * not know is not in the next save. Pieces that were left out are for the caller to count.
 */
export function understood(build: BuildWorld, data: SaveData) {
  const { terrain } = build
  return (
    (data.version ?? 1) <= 1 &&
    Number(data.marked ?? 0) <= 2 &&
    only(data, KNOWN.save) &&
    data.groups.every(g => only(g, KNOWN.group)) &&
    data.parts.every(p => only(p, KNOWN.part)) &&
    data.edges.every(e => KNOWN.join.has(e[5])) &&
    (data.repairs ?? []).every(r => r.lost?.every(p => usable(p) && only(p, KNOWN.part))) &&
    (!terrain ||
      (terrain.solved.size >= (data.solved ?? []).length && terrain.opened.size >= (data.opened ?? []).length))
  )
}

export function load(build: BuildWorld, data: SaveData) {
  clear(build)
  build.loads++
  build.terrain?.open(data.opened ?? [])
  build.terrain?.solve(data.solved ?? [], true, data.ajar)
  const groups = data.groups.map(s => {
    if (!s || !finite(s.t, 3) || !finite(s.r, 4)) return null
    const g = newGroup(build, null, s.fixed)
    g.body.setTranslation({ x: s.t[0], y: s.t[1], z: s.t[2] }, true)
    g.body.setRotation({ x: s.r[0], y: s.r[1], z: s.r[2], w: s.r[3] }, true)
    if (!s.fixed || !isIdentity(g.body)) g.index = new Index()
    return g
  })
  for (const s of data.parts) {
    if (!usable(s) || build.parts.has(s.id) || !Array.isArray(s.groups)) continue
    const own = s.groups.map(n => groups[n])
    if (own.length !== PART_BY_ID.get(s.def)!.links || own.some(g => !g)) continue
    const part = make(
      build,
      { id: s.id, def: s.def, color: s.color, pos: new Vector3(...s.pos), quat: new Quaternion(...s.quat), of: s.of },
      own[0]!,
    )
    part.ground = s.ground
    part.up = s.up
    part.channel = s.channel
    part.keys = copyKeys(s.keys)
    if (s.kept) part.kept = true
    if (s.loose) part.loose = build.time
    own.forEach((g, i) => assign(build, part.links[i], g!))
  }
  for (const [a, ai, b, bi, studs, kind] of data.edges) {
    const pa = build.parts.get(a),
      pb = build.parts.get(b)
    if (pa?.links[ai] && pb?.links[bi] && Number.isFinite(studs))
      connect(pa, [{ own: ai, link: pb.links[bi], studs, kind }])
  }
  for (const g of groups) if (g && !g.links.size) dropGroup(build, g)
  recompute(
    build,
    [...build.parts.values()].flatMap(p => p.links),
  )
  const done = new Set<Part>()
  for (const p of build.parts.values())
    if (!done.has(p)) {
      const mech = new Set([...mechanism(p.links[0])].map(l => l.part))
      mech.forEach(m => done.add(m))
      if ([...mech].some(m => m.links.some(l => l.group.fixed))) continue
      if (data.marked !== 2) {
        const at = build.worldPose(p.links[0]).pos
        if (
          mech.size <= 3 ||
          (!data.marked && ![...mech].some(m => m.def.seat) && at.y - (build.terrain?.heightAt(at.x, at.z) ?? 0) > 20)
        )
          mech.forEach(m => {
            m.loose ??= build.time
          })
      }
      const bp: Blueprint = { parts: new Map([...mech].map(m => [m.id, recordOf(m)])) }
      mech.forEach(m => {
        m.blueprint = bp
      })
    }
  for (const { anchor, lost } of data.repairs ?? []) {
    const bp = build.parts.get(anchor)?.blueprint
    if (!bp) continue
    for (const r of lost) {
      if (!usable(r)) continue
      const p = build.parts.get(r.id)
      if (p && p.loose === undefined) continue
      if (p) p.blueprint = bp
      bp.parts.set(r.id, { ...r, pos: new Vector3(...r.pos), quat: new Quaternion(...r.quat), keys: copyKeys(r.keys) })
      build.nextId = Math.max(build.nextId, r.id + 1)
    }
  }
}

export function clear(build: BuildWorld) {
  for (const p of [...build.parts.values()]) destroy(build, p)
  build.histories.clear()
  build.terrain?.open([])
  build.terrain?.solve([])
  build.revision++
}

/** All there is to know about some parts, for a copy of this world to follow. */
export function describe(parts: Iterable<Part>): Patch {
  const groups = new Set<Group>(),
    edges = new Set<Edge>(),
    out: PartState[] = [],
    tidy = (n: number) => Math.round(n * 1e5) / 1e5
  for (const p of parts) {
    for (const l of p.links) groups.add(l.group)
    for (const e of p.edges) edges.add(e)
    const s = partState(p, g => g.id)
    s.pos = s.pos.map(tidy) as typeof s.pos
    s.quat = s.quat.map(tidy) as typeof s.quat
    if (p.by) s.by = p.by
    out.push(s)
  }
  return {
    gone: [],
    parts: out,
    edges: [...edges].map(e => [e.a.part.id, e.a.index, e.b.part.id, e.b.index, e.studs, e.kind]),
    groups: [...groups].map(g => {
      const t = g.body.translation(),
        r = g.body.rotation()
      return { id: g.id, t: [t.x, t.y, t.z], r: [r.x, r.y, r.z, r.w], fixed: g.fixed }
    }),
  }
}

/** Makes this world, which only copies another, match it again. Loose builds do not move by themselves here: whoever copies them moves them. */
export function patch(build: BuildWorld, d: Patch) {
  const { terrain } = build,
    opened = d.opened ?? [],
    first = !build.copied
  build.copied = true
  if (terrain && (opened.length !== terrain.opened.size || opened.some(n => !terrain.opened.has(n))))
    terrain.open(opened)
  // A door that was open before we came does not open again for us.
  terrain?.solve(d.solved ?? [], first, d.ajar)
  if (terrain) terrain.berthed = new Set(d.berthed ?? [])
  const { RigidBodyType } = build.rapier,
    groups = new Map<number, Group>(),
    parts: Part[] = [],
    near = (a: Vector3 | Quaternion, b: number[]) => a.toArray().every((v, i) => Math.abs(v - b[i]) < 1e-4)
  for (const id of d.gone) {
    const p = build.parts.get(id)
    if (p) destroy(build, p)
  }
  for (const s of d.parts) {
    const p = build.parts.get(s.id)
    if (
      p &&
      (p.def.id !== s.def || p.color !== s.color || !near(p.links[0].pos, s.pos) || !near(p.links[0].quat, s.quat))
    )
      destroy(build, p)
  }
  for (const g of build.groups) groups.set(g.id, g)
  for (const s of d.groups) {
    let g = groups.get(s.id)
    const fresh = !g
    if (!g) {
      g = newGroup(build, null, s.fixed)
      g.id = s.id
      groups.set(s.id, g)
    }
    if (fresh || g.fixed !== s.fixed) {
      g.fixed = s.fixed
      g.body.setBodyType(s.fixed ? RigidBodyType.Fixed : RigidBodyType.KinematicPositionBased, true)
      const t = { x: s.t[0], y: s.t[1], z: s.t[2] },
        r = { x: s.r[0], y: s.r[1], z: s.r[2], w: s.r[3] }
      g.body.setTranslation(t, true)
      g.body.setRotation(r, true)
      reindex(g, s.fixed && isIdentity(g.body) ? build.worldIndex : new Index())
    }
  }
  for (const s of d.parts) {
    const own = s.groups.map(id => groups.get(id)),
      root = own[0]
    if (!root || own.some(g => !g)) continue
    const p =
      build.parts.get(s.id) ??
      make(
        build,
        {
          id: s.id,
          def: s.def,
          color: s.color,
          pos: new Vector3(...s.pos),
          quat: new Quaternion(...s.quat),
          of: s.of,
        },
        root,
      )
    p.links.forEach((l, i) => assign(build, l, own[i] ?? root))
    p.ground = s.ground
    p.up = s.up
    p.kept = s.kept
    p.by = s.by ?? 0
    p.channel = s.channel
    p.keys = copyKeys(s.keys)
    p.loose = s.loose ? (p.loose ?? build.time) : undefined
    disconnect(p)
    parts.push(p)
  }
  for (const [a, ai, b, bi, studs, kind] of d.edges) {
    const link = build.parts.get(b)?.links[bi],
      p = build.parts.get(a)
    if (p?.links[ai] && link) connect(p, [{ own: ai, link, studs, kind }])
  }
  for (const p of parts) mount(build, p)
  const told = new Set(d.groups.map(s => s.id))
  for (const g of [...build.groups])
    if (!g.links.size) dropGroup(build, g)
    else if (!g.fixed && told.has(g.id)) g.body.recomputeMassPropertiesFromColliders()
  build.revision++
}
