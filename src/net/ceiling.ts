import type { BuildWorld } from '../core/build.ts'
import { PART_BY_ID, PARTS } from '../core/catalog.ts'
import { PIECES } from './budget.ts'
import { WORLD } from './messages.ts'

/**
 * Solid shapes in a world. They are what a page has to make, and one piece has up to 26 of them where most have one or two: a world
 * of nothing but the dearest piece is let in up to the size that guests can build in, and the biggest of ordinary pieces has fewer.
 */
export const SHAPES = PIECES * Math.max(...PARTS.map(d => d.shapes.length))
/**
 * Joins to a piece, all in all: a lattice of the longest pieces, 16 studs each and every one across 16 others, has that many. Two
 * pieces with a hundred thousand joins between them would hold a page up for seconds each time they changed.
 */
export const JOINS = 16

/**
 * Builds in a change that hold no piece it tells of. A host has no reason to tell of any. A few do no harm, and twenty thousand took
 * a page twelve seconds to clear away.
 */
const EMPTY = 1000

/** Whether a world with this added is bigger than any island is. `build` is what stands already. Safe to give anything. */
export function tooBig(patch: unknown, build?: BuildWorld) {
  const { parts, edges, groups } = (patch ?? {}) as { parts?: unknown; edges?: unknown; groups?: unknown }
  if (!Array.isArray(parts) || !Array.isArray(edges)) return false
  if (parts.length > WORLD) return true
  const coming = new Set<unknown>(),
    held = new Set<unknown>()
  let shapes = 0,
    joins = edges.length * 2
  for (const p of parts as ({ id?: unknown; def?: string; groups?: unknown } | null)[]) {
    coming.add(p?.id)
    if (Array.isArray(p?.groups)) for (const g of p.groups) held.add(g)
    shapes += PART_BY_ID.get(p?.def ?? '')?.shapes.length ?? 0
  }
  if (Array.isArray(groups) && groups.length > held.size + EMPTY) return true
  let pieces = coming.size
  if (build)
    for (const p of build.parts.values()) {
      joins += p.edges.length
      if (coming.has(p.id)) continue
      pieces++
      shapes += p.def.shapes.length
    }
  return pieces > WORLD || shapes > SHAPES || joins > (pieces + 1) * JOINS * 2
}
