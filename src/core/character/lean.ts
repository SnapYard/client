import type { Vector3 } from 'three'
import { v3, type BuildWorld, type Group } from '../build.ts'
import { pushOn, type MoveInput } from '../person.ts'
import type { Body } from './body.ts'
import { REACH } from './shape.ts'

const _still = { x: 0, y: 0, z: 0, w: 1 }

/** A loose build that somebody leans on, where, and which way. */
export interface Push {
  group: Group
  at: Vector3
  dx: number
  dz: number
}
/** Finds the loose build that stops somebody, a hand's breadth ahead, and pushes it. */
export function lean(
  build: BuildWorld,
  { collider, blocks }: Body,
  pos: Vector3,
  vel: Vector3,
  input: MoveInput,
): Push | null {
  const l = Math.hypot(input.x, input.z),
    { byCollider, physics } = build
  if (!l) return null
  const dx = input.x / l,
    dz = input.z / l
  const hit = physics.castShape(
    { x: pos.x, y: pos.y + REACH + 0.06, z: pos.z },
    _still,
    { x: dx, y: 0, z: dz },
    collider.shape,
    0,
    0.12,
    true,
    undefined,
    undefined,
    collider,
    undefined,
    blocks,
  )
  const group = hit && byCollider.get(hit.collider.handle)?.group
  if (!hit || !group || group.fixed) return null
  // In a copy of a world, its owner's computer does the pushing.
  if (!build.copied) pushOn(group, hit.witness1, dx, dz, Math.hypot(vel.x, vel.z))
  return { group, at: v3(hit.witness1), dx, dz }
}
