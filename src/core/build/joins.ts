import type { BuildWorld } from '../build.ts'
import { glues } from '../catalog.ts'
import type { KitBuild } from '../kit.ts'
import { connections, groundStuds, Index, support } from './grid.ts'
import { clash, touching, type Spot } from './shapes.ts'
import type { Collider, Link, Part } from './types.ts'

// What holds a build together that somebody wants to put up whole, worked out before any of it is there.

/** What the pieces would hold on to, and how many studs of the ground each has. */
export interface Joined {
  edges: KitBuild['edges']
  ground: number[]
}

/** Whether any two of the pieces would be in the same place. */
export const tangled = (build: BuildWorld, spots: Spot[]) =>
  spots.some((a, i) => spots.some((b, j) => j > i && clash(build, a, b)))

/**
 * Joins pieces on the ground's own grid wherever their studs meet, as if each had been placed by hand. Of what was written down
 * with them only the glue is asked for, and it counts only between pieces that can be glued and touch. `glued` says which joins
 * that is, and `rests` which pieces lay flush on the ground. `skip` are colliders that are no support.
 */
export function joined(
  build: BuildWorld,
  spots: Spot[],
  glued: KitBuild['edges'],
  rests: (n: number) => boolean,
  skip: (c: Collider) => boolean,
): Joined {
  const index = new Index(),
    edges: KitBuild['edges'] = []
  spots.forEach((s, id) => {
    for (const c of connections(s.d, s, index)) edges.push([id, c.own, c.link!.part.id, c.link!.index, c.studs, c.kind])
    // The pieces are not made yet, so in this index their places in the list stand for them.
    const links = Array.from({ length: s.d.links }, (_, n) => ({ part: { id } as Part, index: n }) as Link)
    for (const c of s.d.connectors)
      index.add({
        link: links[c.link],
        type: c.type,
        pos: c.pos.clone().applyQuaternion(s.quat).add(s.pos),
        dir: c.dir.clone().applyQuaternion(s.quat),
      })
  })
  for (const [a, i, b, j, , kind] of glued)
    if (kind === 'clip' && a !== b && glues(spots[a].d, spots[b].d) && touching(build, spots[a], spots[b]))
      edges.push([a, i, b, j, 1, kind])
  const ground = spots.map(
    (s, n) => groundStuds(build, s.d, s, 'preview') || +(rests(n) && support(build, s.d, s, null, skip) === 'ground'),
  )
  return { edges, ground }
}

/** Whether every piece is held up by the ground, straight or by way of others. */
export function stands({ edges, ground }: Joined) {
  const beside = ground.map((): number[] => []),
    held = new Set<number>()
  for (const [a, , b] of edges) {
    beside[a].push(b)
    beside[b].push(a)
  }
  const next = ground.flatMap((studs, n) => (studs ? [n] : []))
  for (let n = next.pop(); n !== undefined; n = next.pop())
    if (!held.has(n)) {
      held.add(n)
      next.push(...beside[n])
    }
  return held.size === ground.length
}
