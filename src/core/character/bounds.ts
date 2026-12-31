import type { Vector3 } from 'three'
import { SHORE } from '../edge.ts'
import type { Yard } from '../terrain.ts'
import { RADIUS } from './shape.ts'

/** How high above the platform you can fly. */
const CEILING = 45

/** Where people can go at all, for `keepNear`. */
export const WORLD = { x: 0, z: 0, r: SHORE }
/** Shortens a step so that it ends no more than `r` meters from the place where a match, or the world itself, keeps us. */
export function keepNear(pos: Vector3, move: Vector3, { x, z, r }: { x: number; z: number; r: number }) {
  const dx = pos.x + move.x - x,
    dz = pos.z + move.z - z,
    far = Math.hypot(dx, dz)
  if (far > r) {
    move.x = x + (dx / far) * r - pos.x
    move.z = z + (dz / far) * r - pos.z
  }
}
/** Flying stops at the edge of the platform rather than dropping you off it. */
export function keepOver(pos: Vector3, move: Vector3, { x, z, half }: Yard) {
  const edge = half - RADIUS,
    clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v))
  move.x = clamp(pos.x + move.x, x - edge, x + edge) - pos.x
  move.z = clamp(pos.z + move.z, z - edge, z + edge) - pos.z
  move.y = Math.min(move.y, CEILING - pos.y)
}
