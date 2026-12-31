import type { Quaternion } from 'three'
import type { BuildWorld } from '../build.ts'
import type { PartDef } from '../catalog.ts'
import type { Snap } from '../snap.ts'

/**
 * How the studs lie that a piece placed so holds on to: the turn, in the frame of its build, of the upright piece that holds
 * most of it. Null where it holds on to none, as on the ground, whose studs lie square to the build.
 */
export function lie(build: BuildWorld, d: PartDef, at: Pick<Snap, 'pose' | 'group' | 'clip'>): Quaternion | null {
  const held = build
    .connections(d, at.pose, at.group ? at.group.index : build.worldIndex)
    .filter(c => c.kind === 'stud')
    .sort((a, c) => c.studs - a.studs)
  const on = held[0]?.link ?? (at.clip && at.clip !== 'ground' ? at.clip : null)
  return on && Math.abs(on.quat.x) + Math.abs(on.quat.z) < 1e-3 ? on.quat : null
}
