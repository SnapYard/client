/** Whether the pieces that a destination's file lists hold together, worked out from the list alone, with no land and no physics. */
import { Quaternion, Vector3 } from 'three'
import { connections, Index, indexLink } from './build/grid.ts'
import type { Link, Part } from './build/types.ts'
import { def } from './catalog.ts'
import type { PieceSpec } from './destination-file.ts'
import { PLATE, STUD } from './units.ts'

const UP = new Vector3(0, 1, 0)
/** Whether a piece laid on the ground has a tube that comes down on one of its studs. A jack needs none. */
function lands([id, , x, , z]: PieceSpec, quat: Quaternion) {
  const onStud = (v: number) => Math.abs(v - 0.5 - Math.round(v - 0.5)) < 0.06
  return def(id).connectors.some(c => {
    if (c.type !== 'tube' || c.link || c.dir.clone().applyQuaternion(quat).y > -0.99) return false
    const at = c.pos.clone().applyQuaternion(quat)
    return Math.abs(at.y) < 0.02 && onStud(at.x / STUD + x) && onStud(at.z / STUD + z)
  })
}
/** Half a stud east, south, and both. */
const HALVES = [
  [0.5, 0],
  [0, 0.5],
  [0.5, 0.5],
]
/**
 * What is wrong with such a list, in plain words. Each piece goes where the list says, one after another, and needs a
 * stud of the ground or of a piece before it. In a build `onJack`, which somebody takes away, all has to hang together with its jack.
 */
export function checkPieces(pieces: readonly PieceSpec[], called: string, onJack: boolean): string[] {
  const out: string[] = [],
    index = new Index(),
    /** Which lot each piece belongs to, by its place in the list. */
    lot: number[] = []
  pieces.forEach((piece, n) => {
    const [id, , x, y, z, turn = 0] = piece,
      d = def(id),
      pose = {
        pos: new Vector3(x * STUD, y * PLATE, z * STUD),
        quat: new Quaternion().setFromAxisAngle(UP, (turn * Math.PI) / 4),
      },
      on = connections(d, pose, index).map(c => lot[c.link!.part.id])
    if (!on.length && !d.jack && !(y === 0 && lands(piece, pose.quat))) {
      // A piece an odd number of studs wide that was put on a whole number, or the other way around, lies between the studs.
      const half = HALVES.map(([i, j]) => [x + i, z + j]).find(
        ([i, j]) => y === 0 && lands([id, '', i, y, j], pose.quat),
      )
      out.push(
        `${called}: the ${id} at ${x}, ${y}, ${z} has no stud to hold on to within this build. It needs one of the ground, or of a piece that is listed before it${half ? `. These are of its middle: at ${half[0]}, ${y}, ${half[1]} it has one` : ''}`,
      )
    }
    lot.push(n)
    for (let i = 0; i < n; i++) if (on.includes(lot[i])) lot[i] = n
    const part = { id: n, def: d } as Part
    for (let i = 0; i < d.links; i++)
      indexLink({ part, index: i, group: { index }, refs: [], ...pose } as unknown as Link)
  })
  if (out.length || !onJack) return out
  const jack = pieces.findIndex(([id]) => def(id).jack),
    apart = pieces.findIndex((_, n) => lot[n] !== lot[jack])
  if (apart >= 0) {
    const [id, , x, y, z] = pieces[apart]
    out.push(`${called}: the ${id} at ${x}, ${y}, ${z} is not joined to what stands on the jack`)
  } else if (pieces.every(([id]) => def(id).jack)) out.push(`${called} needs something on its jack`)
  return out
}
