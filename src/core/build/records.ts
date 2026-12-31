import { Quaternion, Vector3 } from 'three'
import type { Part, FlyKeys, Group, PartRecord, PartState } from './types.ts'

export const v3 = (v: { x: number; y: number; z: number }) => new Vector3(v.x, v.y, v.z)
export const q4 = (q: { x: number; y: number; z: number; w: number }) => new Quaternion(q.x, q.y, q.z, q.w)

/** A copy that shares nothing. A key saved before it could have several channels is a bare number. */
export const copyKeys = (k?: FlyKeys) =>
  k &&
  (Object.fromEntries(
    Object.entries(k)
      .filter(([, v]) => v)
      .map(([key, v]) => [key, [v].flat()]),
  ) as FlyKeys)
export const recordOf = (p: Part): PartRecord => ({
  id: p.id,
  def: p.def.id,
  color: p.color,
  pos: p.links[0].pos.clone(),
  quat: p.links[0].quat.clone(),
  channel: p.channel,
  keys: copyKeys(p.keys),
  up: p.up,
  of: p.of,
  kept: p.kept,
})
/** Everything that has to be kept or sent to make a part again. */
export const partState = (p: Part, number: (g: Group) => number): PartState => ({
  id: p.id,
  def: p.def.id,
  color: p.color,
  ground: p.ground,
  pos: p.links[0].pos.toArray(),
  quat: p.links[0].quat.toArray(),
  groups: p.links.map(l => number(l.group)),
  ...(p.up === undefined ? {} : { up: p.up }),
  ...(p.channel ? { channel: p.channel } : {}),
  ...(p.keys ? { keys: p.keys } : {}),
  ...(p.of === undefined ? {} : { of: p.of }),
  ...(p.loose === undefined ? {} : { loose: true }),
  ...(p.kept ? { kept: true } : {}),
})
