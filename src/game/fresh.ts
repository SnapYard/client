import type { SaveData } from '../core/build.ts'
import { understood } from '../core/build/saving.ts'
import { PART_BY_ID } from '../core/catalog.ts'
import { ISLANDS } from '../core/island.ts'
import { buildPit, stock } from '../core/pit.ts'
import { risen } from '../core/sanctuary.ts'
import { Sim } from '../core/sim.ts'
import { CAR_SPOT, FLYER_SPOT, placer, startersOf } from '../core/starter.ts'
import { Terrain } from '../core/terrain.ts'
import type { Place } from './store.ts'

/** Puts up what stands on an island before anybody has built there. Says which destinations have their pieces. */
export function furnish(sim: Sim) {
  const kit = startersOf(sim.terrain.island)
  kit.car(sim, ...CAR_SPOT)
  kit.flyer(sim, ...FLYER_SPOT)
  buildPit(sim)
  const stocked = risen(sim, stock(sim)),
    put = placer(sim, -9.8, -7)
  for (const x of [0, 4]) {
    put('ramp-6x4', 'Yellow', x, 0, 6, 4)
    put('brick-4x4', 'Black', x, 0, 1)
    put('ramp-6x4', 'Yellow', x, 3, 1, 4)
  }
  return stocked
}

const isJack = (id: string) => !!PART_BY_ID.get(id)?.jack
/**
 * What somebody would have to change to have built something: the pieces and how they hold together. A jack goes away by itself when what is
 * on it is let go, so jacks do not count, nor where a vehicle has been left, nor whether a balloon is out.
 */
function made({ parts, edges }: SaveData) {
  const jacks = new Set(parts.filter(p => isJack(p.def)).map(p => p.id))
  return {
    parts: new Map(
      parts
        .filter(p => !jacks.has(p.id))
        .map(p => [p.id, JSON.stringify([p.def, p.color, p.channel ?? 0, p.keys ?? null])]),
    ),
    joins: new Set(
      edges
        .filter(([a, , b]) => !jacks.has(a) && !jacks.has(b))
        .map(([a, ai, b, bi]) => (a < b ? [a, ai, b, bi] : [b, bi, a, ai]).join()),
    ),
  }
}
/** Where the pieces are that do not move by themselves. */
const still = ({ parts, groups }: SaveData) =>
  new Map(parts.filter(p => p.groups.every(g => groups[g].fixed)).map(p => [p.id, p.pos]))
const alike = (a: Map<unknown, unknown>, b: Map<unknown, unknown>) =>
  a.size === b.size && [...a].every(([k, v]) => b.get(k) === v)

/** What is saved of an island, as far as this version knows. */
const KNOWN: Record<keyof Place, true> = {
  engineering: true,
  stocked: true,
  outpost: true,
  build: true,
  at: true,
  yaw: true,
  seat: true,
  stamp: true,
}
/** Whether an island is saved just as the game gave it: nothing placed, removed, joined, painted, solved, opened or designed there. */
function asGiven(id: string, place: Place, rapier: ConstructorParameters<typeof Sim>[0]) {
  const island = ISLANDS.find(i => i.id === id),
    { build, engineering } = place
  if (!island || build?.solved?.length || build?.opened?.length || build?.repairs?.length) return false
  if (!Object.keys(place).every(k => k in KNOWN)) return false
  const sim = new Sim(rapier, new Terrain(island))
  try {
    if (sim.engineering) return !build && JSON.stringify(engineering) === JSON.stringify(sim.engineering.book())
    // A newer version may have saved something here that we cannot see.
    if (!build || !understood(sim.build, build)) return false
    furnish(sim)
    const given = sim.build.save(),
      [a, b] = [made(build), made(given)],
      at = still(given)
    return (
      alike(a.parts, b.parts) &&
      a.joins.size === b.joins.size &&
      [...a.joins].every(j => b.joins.has(j)) &&
      [...still(build)].every(([p, pos]) => at.get(p)?.every((v, i) => Math.abs(v - pos[i]) < 0.01) ?? true)
    )
  } finally {
    sim.physics.free()
  }
}
/** Whether nobody has built anything on any of these islands. Where that cannot be told, somebody has. */
export function untouched(places: Record<string, Place>, rapier: ConstructorParameters<typeof Sim>[0]) {
  try {
    return Object.entries(places).every(([id, place]) => asGiven(id, place, rapier))
  } catch {
    return false
  }
}
