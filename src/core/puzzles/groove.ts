/**
 * The grooves of a wall of pairs. Where the tile that a wall gives has a groove along its top, two stones are joined
 * only when the groove runs from one to the other without a break: straight where the path is straight, and with a
 * bend where it turns. The light of the pair then runs in it.
 */
import type { Quaternion } from 'three'
import { Vector3 } from 'three'
import { PART_BY_ID } from '../catalog.ts'
import type { PartDef } from '../catalog/types.ts'
import { TILE, type BoardSpec } from './board.ts'
import { quarters } from './wall.ts'

/** A piece as it is turned in the world. */
export interface Turned {
  def: PartDef
  quat: Quaternion
}
/** The wall's own ways across and up, in the world. */
export interface Frame {
  right: Vector3
  up: Vector3
}
const way = new Vector3(),
  SIDE = [-1, 0, 1, 0, 0, -1, 0, 1] as const

/** Whether two stones of this wall are joined by a groove, and not by color alone. */
export const grooved = (spec: Pick<BoardSpec, 'tile'>) => !!PART_BY_ID.get(spec.tile ?? TILE)?.channel

/** The ways that the groove of a piece is open to, across and up the wall. None for a piece with no groove, or one that is not square to the wall. */
export function openTo({ def, quat }: Turned, { right, up }: Frame): [number, number][] {
  const out: [number, number][] = []
  for (const [x, z] of def.channel ?? []) {
    way.set(x, 0, z).applyQuaternion(quat)
    const across = Math.round(way.dot(right)),
      rise = Math.round(way.dot(up))
    if (
      Math.abs(across) + Math.abs(rise) === 1 &&
      Math.abs(way.dot(right) - across) + Math.abs(way.dot(up) - rise) < 0.1
    )
      out.push([across, rise])
  }
  return out
}
/** The cell that lies one step from another, across and up. Rows are counted from the top. Off the edge, there is none. */
const stepFrom = (
  next: readonly number[][],
  columns: number,
  cell: number,
  [across, rise]: readonly [number, number],
) => {
  const to = cell + across - rise * columns
  return next[cell].includes(to) ? to : -1
}

/**
 * The ways a path leaves each of its cells: to the one before and to the one after, as [across, up, across, up].
 * Nowhere, past an end.
 */
export function waysThrough(cells: readonly number[], columns: number): number[][] {
  const toward = (a: number, b: number | undefined) => {
    if (b === undefined) return [0, 0]
    const k = b === a - 1 ? 0 : b === a + 1 ? 2 : b === a + columns ? 4 : 6
    return [SIDE[k], SIDE[k + 1]]
  }
  return cells.map((n, i) => [...toward(n, cells[i - 1]), ...toward(n, cells[i + 1])])
}
/** Whether the groove of a piece is open both of the ways that a path goes through its cell. */
export function runsThrough(piece: Turned, frame: Frame, ways: readonly number[]) {
  const open = openTo(piece, frame)
  return [0, 2].every(k => open.some(o => o[0] === ways[k] && o[1] === ways[k + 1]))
}

/**
 * Follows the groove from one stone toward the other. `way` is the cells it leads through, both stones included,
 * when it gets there. When it does not, `snag` is the cell to blame, where it got furthest: the tile that does not
 * take the groove up, or else the last tile, which leads it off to where there is none.
 */
export function grooveWay(
  next: readonly number[][],
  columns: number,
  [from, to]: readonly [number, number],
  frame: Frame,
  on: (cell: number) => Turned | undefined,
): { way: number[] | null; snag: number } {
  let snag = -1,
    far = 0
  for (const first of next[from]) {
    const way = [from]
    let at = first
    for (;;) {
      if (at === to) return { way: [...way, to], snag: -1 }
      const piece = at < 0 || way.includes(at) ? undefined : on(at),
        came = way.at(-1)!,
        ends = piece ? openTo(piece, frame).map(o => stepFrom(next, columns, at, o)) : []
      if (ends.length !== 2 || !ends.includes(came)) {
        const blame = piece ? at : way.length > 1 ? came : -1
        if (blame >= 0 && way.length > far) {
          far = way.length
          snag = blame
        }
        break
      }
      way.push(at)
      at = ends[0] === came ? ends[1] : ends[0]
    }
  }
  return { way: null, snag }
}

/** The piece of a wall, and how many quarters it is turned on it, whose groove runs through a cell both ways. For whoever lays a path that is known. */
export function fitFor(tiles: readonly string[], lies: Quaternion, frame: Frame, ways: readonly number[]) {
  for (const id of tiles) {
    const def = PART_BY_ID.get(id)
    if (def)
      for (let turn = 0; turn < 4; turn++)
        if (runsThrough({ def, quat: lies.clone().multiply(quarters(turn)) }, frame, ways)) return { id, turn }
  }
  return null
}
