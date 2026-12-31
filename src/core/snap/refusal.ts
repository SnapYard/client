import { Vector3, type Quaternion } from 'three'
import type { BuildWorld } from '../build.ts'
import { tightBounds } from '../build/shapes.ts'
import type { PartDef } from '../catalog.ts'
import { nearestAxis } from '../orientation.ts'
import type { Snap } from '../snap.ts'
import { PLATE, STUD } from '../units.ts'
import { WATER_LEVEL } from '../water.ts'

/** A place on something that nothing can be built on. */
export interface Barren {
  point: Vector3
  normal: Vector3
}

/** Where a line of sight meets the sea, when that is within reach and the bottom is not. */
export function afloat(build: BuildWorld, origin: Vector3, dir: Vector3, reach: number): Barren | null {
  const t = build.terrain,
    far = (WATER_LEVEL - origin.y) / dir.y
  if (!t || t.dry || origin.y < WATER_LEVEL || !(far > 0 && far <= reach)) return null
  const point = origin.clone().addScaledVector(dir, far)
  return t.heightAt(point.x, point.z) < WATER_LEVEL ? { point, normal: new Vector3(0, 1, 0) } : null
}

/**
 * A piece shown where it cannot go, to say why: against what was pointed at, on the world's grid. The arrows do not move it
 * from there. `why` is what is true of the place; a wheel and a jack have reasons of their own.
 */
export function refusal(d: PartDef, quat: Quaternion, at: Barren | null, why: string): Snap | null {
  if (!at) return null
  const flat = nearestAxis(at.normal),
    { min, max } = tightBounds(d, quat),
    pos = new Vector3()
  for (const a of ['x', 'y', 'z'] as const) {
    const grid = a === 'y' ? PLATE : STUD
    if (Math.abs(flat[a]) > 0.5) pos[a] = at.point[a] - (flat[a] > 0 ? min[a] : max[a])
    else pos[a] = Math.round((at.point[a] - (max[a] - min[a]) / 2) / grid) * grid - min[a]
  }
  const reason = d.wheel ? 'Wheels go on an axle' : d.jack ? 'A jack stands on the ground' : why
  const world = { pos: pos.clone(), quat: quat.clone() }
  return { pose: { pos, quat }, world, group: null, clip: null, valid: false, reason, studs: 0, action: 'none' }
}
