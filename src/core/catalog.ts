/** Every piece there is. Each kind has a file in catalog/: add a piece to the one it belongs in. */
import type { Quaternion } from 'three'
import { Vector3 } from 'three'
import { AIRCRAFT } from './catalog/aircraft.ts'
import { BARQUE } from './catalog/barque.ts'
import { BARQUE_DRESS } from './catalog/barque-dress.ts'
import { BRICKS } from './catalog/bricks.ts'
import { CASTING } from './catalog/casting.ts'
import { IRONCLAD } from './catalog/ironclad.ts'
import { IRONCLAD_DRESS } from './catalog/ironclad-dress.ts'
import { LANDMARKS } from './catalog/landmarks.ts'
import { BOATS } from './catalog/marine.ts'
import { MACHINES } from './catalog/machines.ts'
import { FOR_MATCHES } from './catalog/match.ts'
import { PANELS } from './catalog/panels.ts'
import { PIT } from './catalog/pit.ts'
import { RACING } from './catalog/racing.ts'
import { ROUND } from './catalog/round.ts'
import { SLOPES } from './catalog/slopes.ts'
import { SPECIAL } from './catalog/special.ts'
import { STAIRS } from './catalog/stairs.ts'
import { SUNWALL } from './catalog/sunwall.ts'
import type { Category, PartDef, Shape } from './catalog/types.ts'
import { WHEELS } from './catalog/wheels.ts'
import { WINDHOVER } from './catalog/windhover.ts'
import { WINDHOVER_WORKS } from './catalog/windhover-works.ts'

export type * from './catalog/types.ts'
export { COLORS, colorIndex, isColor, type Color } from './catalog/colors.ts'
export { extras, PROP, STEERING, STEERING_RATIO } from './catalog/machines.ts'

/** In the order the pieces window shows them, but for those of `SETS`, which it keeps for the end of each shelf. */
export const PARTS: PartDef[] = [
  ...BRICKS,
  ...SLOPES,
  ...STAIRS,
  ...ROUND,
  ...AIRCRAFT,
  ...SPECIAL,
  ...PANELS,
  ...LANDMARKS,
  ...WHEELS,
  ...RACING,
  ...PIT,
  ...BOATS,
  ...BARQUE,
  ...BARQUE_DRESS,
  ...SUNWALL,
  ...CASTING,
  ...IRONCLAD,
  ...IRONCLAD_DRESS,
  ...WINDHOVER,
  ...WINDHOVER_WORKS,
  ...MACHINES,
  ...FOR_MATCHES,
]
/** Made for one ship, aircraft or puzzle. Everything else is for building anything, and a shelf or a search shows it first. */
export const SETS: PartDef[][] = [
  BARQUE,
  BARQUE_DRESS,
  SUNWALL,
  CASTING,
  IRONCLAD,
  IRONCLAD_DRESS,
  WINDHOVER,
  WINDHOVER_WORKS,
]
export const PART_BY_ID = new Map(PARTS.map(p => [p.id, p]))
export function def(id: string): PartDef {
  const found = PART_BY_ID.get(id)
  if (!found) throw new Error(`Unknown part: ${id}`)
  return found
}
export const CATEGORIES: Category[] = [
  'Bricks',
  'Plates',
  'Tiles',
  'Slopes',
  'Stairs',
  'Round',
  'Special',
  'Panels',
  'Wheels',
  'Racing',
  'Flying',
  'Boats',
  'Machines',
]

/** Corners of a shape in part space; enough for bounds. */
export function shapePoints(s: Shape): Vector3[] {
  if (s.kind === 'hull')
    return Array.from({ length: s.points.length / 3 }, (_, i) => new Vector3().fromArray(s.points, i * 3))
  const half =
    s.kind === 'box' ? s.half : s.axis === 'y' ? [s.radius, s.halfHeight, s.radius] : [s.halfHeight, s.radius, s.radius]
  const out: Vector3[] = []
  for (const x of [-1, 1])
    for (const y of [-1, 1])
      for (const z of [-1, 1])
        out.push(new Vector3(s.pos[0] + x * half[0], s.pos[1] + y * half[1], s.pos[2] + z * half[2]))
  return out
}
const pointCache = new Map<string, Vector3[]>()
export function boundsOf(d: PartDef, q: Quaternion) {
  let points = pointCache.get(d.id)
  if (!points) pointCache.set(d.id, (points = d.shapes.flatMap(shapePoints)))
  const min = new Vector3(Infinity, Infinity, Infinity)
  const max = new Vector3(-Infinity, -Infinity, -Infinity)
  const v = new Vector3()
  for (const p of points) {
    v.copy(p).applyQuaternion(q)
    min.min(v)
    max.max(v)
  }
  return { min, max }
}

/** Working pieces hold by their studs alone. Bricks and bodywork may also be glued on where no studs meet. */
export const needsStuds = (d: PartDef) =>
  !!(d.seat || d.engine || d.thrust || d.lift || d.hover || d.axle || d.wheel || d.joint)
/** Whether one piece can be glued to another. Nothing sticks to what spins or folds away. */
export const glues = (d: PartDef, on: PartDef) => !needsStuds(d) && !on.wheel && !on.prop && !(on.lift && !on.gravity)
