import type RAPIER_NS from '@dimforge/rapier3d-compat'
import type { Sim } from './sim.ts'
import { Ground } from './terrain.ts'
import { STUD, STUD_HEIGHT } from './units.ts'

/**
 * How far studs stand up where something solid has been met at this point, looking down. They are only drawn: whoever walks here stands
 * between them. That does not show on a figure, and on a body no higher than three studs are wide it does.
 */
export function studsAt(
  { build, terrain }: Pick<Sim, 'build' | 'terrain'>,
  c: RAPIER_NS.Collider,
  x: number,
  y: number,
  z: number,
) {
  if (terrain.tiles.has(c.handle)) {
    const k = terrain.tileIndex(x, z),
      bare =
        k < 0
          ? terrain.rooms.some(r => Math.abs(x - r.x) < r.half[0] && Math.abs(z - r.z) < r.half[1])
          : terrain.ground[k] === Ground.Road
    return bare ? 0 : STUD_HEIGHT
  }
  const link = build.byCollider.get(c.handle)
  if (!link?.group.fixed) return 0
  const half = STUD / 2 + 0.01,
    under = link.refs.some(
      ({ type, pos, dir }) =>
        type === 'stud' &&
        dir.y > 0.99 &&
        Math.abs(pos.y - y) < 0.02 &&
        Math.abs(pos.x - x) < half &&
        Math.abs(pos.z - z) < half,
    )
  return under ? STUD_HEIGHT : 0
}
