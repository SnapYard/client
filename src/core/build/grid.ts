import { Quaternion, Vector3 } from 'three'
import type { BuildWorld } from '../build.ts'
import { boundsOf, glues, type ConnectorType, type PartDef } from '../catalog.ts'
import { bushStud } from '../terrain/bushes.ts'
import { STUD } from '../units.ts'
import { queryShapes } from './shapes.ts'
import type { Collider, Link, Group, Ref, Pose, Connection } from './types.ts'

const MATE: Record<ConnectorType, ConnectorType> = { stud: 'tube', tube: 'stud', pin: 'hub', hub: 'pin' }
const cell = (v: number) => Math.round(v / STUD) + 4096
const key = (x: number, y: number, z: number) => (x * 8192 + y) * 8192 + z

/** Finds connectors by position inside one frame of reference. */
export class Index {
  private cells = new Map<number, Ref[]>()
  add(r: Ref) {
    const k = key(cell(r.pos.x), cell(r.pos.y), cell(r.pos.z)),
      list = this.cells.get(k)
    if (list) list.push(r)
    else this.cells.set(k, [r])
  }
  remove(r: Ref) {
    const k = key(cell(r.pos.x), cell(r.pos.y), cell(r.pos.z)),
      list = this.cells.get(k)
    if (!list) return
    list.splice(list.indexOf(r), 1)
    if (!list.length) this.cells.delete(k)
  }
  near(p: Vector3, radius: number, visit: (r: Ref) => void) {
    const n = Math.ceil(radius / STUD),
      x = cell(p.x),
      y = cell(p.y),
      z = cell(p.z),
      r2 = radius * radius
    for (let i = -n; i <= n; i++)
      for (let j = -n; j <= n; j++)
        for (let k = -n; k <= n; k++) {
          const list = this.cells.get(key(x + i, y + j, z + k))
          if (list) for (const r of list) if (r.pos.distanceToSquared(p) <= r2) visit(r)
        }
  }
}

const SIDES = [
  [0, -1, 0],
  [0, 1, 0],
  [1, 0, 0],
  [-1, 0, 0],
  [0, 0, 1],
  [0, 0, -1],
] as const
const _ovP = new Vector3(),
  _ovQ = new Quaternion(),
  _cPos = new Vector3(),
  _cDir = new Vector3()

export function indexLink(link: Link) {
  for (const c of link.part.def.connectors)
    if (c.link === link.index) {
      const r: Ref = {
        link,
        type: c.type,
        pos: c.pos.clone().applyQuaternion(link.quat).add(link.pos),
        dir: c.dir.clone().applyQuaternion(link.quat),
      }
      link.refs.push(r)
      link.group.index.add(r)
    }
}

export function unindexLink(link: Link) {
  for (const r of link.refs) link.group.index.remove(r)
  link.refs.length = 0
}

/** What would this part hold on to if it were placed here? */
export function connections(d: PartDef, pose: Pose, index: Index, only?: (l: Link) => boolean): Connection[] {
  const found = new Map<string, Connection>()
  for (const c of d.connectors) {
    _cPos.copy(c.pos).applyQuaternion(pose.quat).add(pose.pos)
    _cDir.copy(c.dir).applyQuaternion(pose.quat)
    index.near(_cPos, 0.03, r => {
      if (r.type !== MATE[c.type] || r.dir.dot(_cDir) > -0.99 || (only && !only(r.link))) return
      const k = `${c.link}:${r.link.part.id}:${r.link.index}`,
        e = found.get(k)
      if (e) e.studs++
      else
        found.set(k, {
          own: c.link,
          link: r.link,
          studs: 1,
          kind: c.type === 'pin' || c.type === 'hub' ? 'pin' : 'stud',
        })
    })
  }
  return [...found.values()]
}

/** Studs on an unedited bush can hold a preview. On placement turn them into
 * real connectors, so that taking away the support drops what was built on it. */
export function groundStuds(build: BuildWorld, d: PartDef, pose: Pose, bushes?: 'preview' | 'open') {
  if (!build.terrain) return 0
  let n = 0
  for (const c of d.connectors)
    if (c.type === 'tube' && c.link === 0) {
      _cDir.copy(c.dir).applyQuaternion(pose.quat)
      if (_cDir.y > -0.99) continue
      _cPos.copy(c.pos).applyQuaternion(pose.quat).add(pose.pos)
      if (build.terrain.hasStud(_cPos.x, _cPos.y, _cPos.z)) n++
      else if (bushes) {
        const id = bushStud(build.terrain, _cPos.x, _cPos.y, _cPos.z)
        if (id !== undefined) {
          if (bushes === 'preview') n++
          else build.open(id)
        }
      }
    }
  return n
}

export const NO_BUILDING = 'You can’t build on the open sand'
export const KEPT = 'That belongs to the puzzle'
/** Whether a part of a build that stands on the world's grid would be over open sand, where nothing may be built. A
 * machine that is loose there can still be worked on. */
export function barred(build: BuildWorld, d: PartDef, pose: Pose, group: Group | null) {
  if (!build.terrain?.sand || (group && !build.onGrid(group))) return false
  const { min, max } = boundsOf(d, pose.quat)
  return overSand(build, min.add(pose.pos), max.add(pose.pos))
}
/** Whether any corner of a footprint is over open sand, or past the wall around it. */
export function overSand(build: BuildWorld, min: Vector3, max: Vector3) {
  const t = build.terrain
  // Something flush with the border is still inside it.
  const inside = 0.01
  return (
    !!t?.sand &&
    [min.x + inside, max.x - inside].some(x =>
      [min.z + inside, max.z - inside].some(z => Math.max(Math.abs(x), Math.abs(z)) >= t.far || t.isWild(x, z)),
    )
  )
}

/** What a part resting here would touch, for parts held by clips rather than studs. */
export function support(
  build: BuildWorld,
  d: PartDef,
  world: Pose,
  group: Group | null,
  skip?: (c: Collider) => boolean,
): Link | 'ground' | null {
  const index = group ? group.index : build.worldIndex
  for (const s of queryShapes(build, d))
    for (const [x, y, z] of SIDES) {
      _ovP.copy(s.pos).applyQuaternion(world.quat).add(world.pos)
      _ovP.x += x * 0.03
      _ovP.y += y * 0.03
      _ovP.z += z * 0.03
      _ovQ.copy(world.quat).multiply(s.quat)
      const hit = build.physics.intersectionWithShape(
        _ovP,
        _ovQ,
        s.shape,
        undefined,
        undefined,
        undefined,
        undefined,
        c => {
          if (c.isSensor() || skip?.(c) || build.terrain?.sealed.has(c.handle)) return false
          const l = build.byCollider.get(c.handle)
          return l ? l.group.index === index && glues(d, l.part.def) : y < 0 && index === build.worldIndex
        },
      )
      if (hit) return build.byCollider.get(hit.handle) ?? 'ground'
    }
  return null
}
