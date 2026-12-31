import type { Vector3 } from 'three'
import type { BuildWorld } from '../build.ts'
import { def } from '../catalog.ts'
import type { KitBuild, Plan } from '../kit.ts'
import { STUD } from '../units.ts'
import { groundStuds, overSand } from './grid.ts'
import { mechanism, recompute } from './groups.ts'
import { make, connect } from './parts.ts'
import { copyKeys } from './records.ts'
import { overlaps } from './shapes.ts'
import type { Collider, Link, Part } from './types.ts'

/** Takes down everything standing on a jack with this, so it can be put up again elsewhere. Null if it is not on one, or if a puzzle is part of it. */
export function pack(link: Link): KitBuild | null {
  // In the order they were put in, which they are given again: of two seats the first is the one that drives.
  const all = [...new Set([...mechanism(link)].map(l => l.part))].sort((a, b) => a.id - b.id),
    jack = all.find(p => p.def.jack)
  if (!jack || all.every(p => p.def.jack) || all.some(p => p.kept)) return null
  const foot = jack.links[0].pos
  // Whole studs, so it still meets the grid wherever it goes.
  return gathered(all, {
    x: Math.round(foot.x / STUD) * STUD,
    y: foot.y,
    z: Math.round(foot.z / STUD) * STUD,
  })
}
export const fine = (n: number) => Math.round(n * 1e6) / 1e6
/** These pieces and what joins them to each other, measured from `foot`. */
export function gathered(all: Part[], foot: { x: number; y: number; z: number }): KitBuild {
  const at = new Map(all.map((p, i) => [p, i])),
    edges = new Set(all.flatMap(p => p.edges))
  return {
    parts: all.map(p => {
      const { pos, quat } = p.links[0]
      return {
        def: p.def.id,
        color: p.color,
        pos: [fine(pos.x - foot.x), fine(pos.y - foot.y), fine(pos.z - foot.z)],
        quat: [fine(quat.x), fine(quat.y), fine(quat.z), fine(quat.w)],
        ...(p.ground ? { ground: p.ground } : {}),
        ...(p.up === undefined ? {} : { up: p.up }),
        ...(p.channel ? { channel: p.channel } : {}),
        ...(p.keys ? { keys: copyKeys(p.keys) } : {}),
      }
    }),
    edges: [...edges].flatMap(({ a, b, studs, kind }): KitBuild['edges'] => {
      const i = at.get(a.part),
        j = at.get(b.part)
      return i === undefined || j === undefined ? [] : [[i, a.index, j, b.index, studs, kind]]
    }),
  }
}

/** Whether a saved build would stand on open sand, where nothing may be built. */
export const wild = (build: BuildWorld, plan: Plan, at: Vector3) =>
  overSand(build, plan.min.clone().add(at), plan.max.clone().add(at))
/** Whether a saved build would run into anything here. */
export function blocked(build: BuildWorld, plan: Plan, at: Vector3, ignore?: (c: Collider) => boolean) {
  if (wild(build, plan, at)) return true
  return plan.parts.some(p => overlaps(build, def(p.def), { pos: p.pos.clone().add(at), quat: p.quat }, ignore))
}

/** Puts a saved build down on its jack, whose foot goes at `at`. It joins up with nothing already there. */
export function stamp(build: BuildWorld, plan: Plan, at: Vector3): Part[] {
  const parts = put(build, plan, at.clone())
  build.did({ kind: 'stamp', plan, at: at.clone(), ids: parts.map(p => p.id) })
  return parts
}

export function put(build: BuildWorld, plan: Plan, at: Vector3, ids?: number[]) {
  const made = plan.parts.map((r, i) => {
    const p = make(build, { ...r, id: ids?.[i] ?? build.nextId, pos: r.pos.clone().add(at) }, null)
    p.up = r.up
    p.ground = p.def.jack ? 1 : r.ground ? groundStuds(build, p.def, p.links[0]) : 0
    return p
  })
  for (const [a, ai, b, bi, studs, kind] of plan.kit.edges)
    connect(made[a], [{ own: ai, link: made[b].links[bi], studs, kind }])
  recompute(
    build,
    made.flatMap(p => p.links),
  )
  build.emit({ type: 'stamp', parts: made })
  return made
}
