import { Vector3 } from 'three'
import type { Group } from './build.ts'
import { mechanism } from './build/groups.ts'
import { WATER_LEVEL } from './water.ts'

/**
 * Where the world ends for builds, in meters from the middle of the island. **Raise it if your island reaches further out**: a test
 * wants a kilometer between it and the furthest place on any island. All the rest follows from it, up to 8000, which is as far as
 * `AWAY` in `src/net/messages.ts` lets anybody be.
 */
export const EDGE = 3800
/** Where it ends for people: a little further out, so that a build does not leave its passengers behind. */
export const SHORE = EDGE + 100
/** How far the sea floor goes, each way from the middle. Whatever got past it would fall for ever. */
export const SEABED = EDGE + 200
/** How high a build can climb. Balloons and cores stop far below by themselves; thrusters do not. */
export const CEILING = 3000
/** Below this there is only what has got through the ground. The sea floor lies at -6.4. */
const UNDER = -30
/** Meters past an edge from which something is put back, and not only turned back. */
const PAST = 90
/** Meters a second for each meter too far, at which the edge sends things back. */
const PULL = 1

const _v = new Vector3()

/**
 * Holds a loose build in the world: `at` is the middle of its weight. Near the edge it loses only the speed that would take it further,
 * so that a plane slides along it and does not break. What is past it all the same, or under the ground, is put back, with all that
 * hangs on it. Cheap where nothing is wrong, which is nearly always.
 */
export function holdIn(g: Group, at: { x: number; y: number; z: number }, floor: (x: number, z: number) => number) {
  const far = Math.hypot(at.x, at.z)
  if (far < EDGE && at.y < CEILING && at.y > UNDER) return
  if (far > EDGE + PAST || at.y > CEILING + PAST || at.y < UNDER) {
    const k = Math.min(1, EDGE / (far || 1)),
      x = at.x * k,
      z = at.z * k,
      y = at.y < UNDER ? Math.max(floor(x, z), WATER_LEVEL) + 2 : Math.min(at.y, CEILING)
    return putBack(g, x - at.x, y - at.y, z - at.z)
  }
  const v = _v.copy(g.body.linvel() as Vector3)
  if (far > EDGE) {
    const x = at.x / far,
      z = at.z / far,
      more = v.x * x + v.z * z + (far - EDGE) * PULL
    if (more > 0) {
      v.x -= x * more
      v.z -= z * more
    }
  }
  if (at.y > CEILING) v.y = Math.min(v.y, (CEILING - at.y) * PULL)
  g.body.setLinvel(v, true)
}
/** The whole of it by the same way, or its joints would tear it back. */
function putBack(g: Group, x: number, y: number, z: number) {
  const [link] = g.links
  if (!link) return
  const still = { x: 0, y: 0, z: 0 }
  for (const { body, fixed } of new Set([...mechanism(link)].map(l => l.group))) {
    if (fixed) continue
    const t = body.translation()
    body.setTranslation({ x: t.x + x, y: t.y + y, z: t.z + z }, true)
    body.setLinvel(still, true)
    body.setAngvel(still, true)
  }
}
