/**
 * A board of cells on a wall or a floor, with stones standing on some of them, and what its pieces are. What the cells
 * are for is another file's business: stones to join in pairs (`pairs.ts`), or crucibles that each pour a mold (`molds.ts`).
 */
import { Vector3 } from 'three'
import { colorIndex, PART_BY_ID } from '../catalog.ts'
import { said, type Check } from '../check.ts'
import { PLATE } from '../units.ts'
import { called, color, HIGH, LETTER, quarters, wallOf, whole, type Cell, type Laid, type Wall } from './wall.ts'

/** What a stone's file calls the color of the pair or the mold it belongs to. */
const OWN = 'pair'
/**
 * Pieces of one kind, side by side: its id, its color, studs across and up to the lower left corner of the first, and
 * plates out from the back of the wall. Then, if need be, quarter turns against the clock as seen from the room, and how
 * many there are in a row and how many rows.
 */
export type Course = [
  id: string,
  color: string,
  across: number,
  up: number,
  out: number,
  turn?: number,
  row?: number,
  rows?: number,
]
/** What the file of every such puzzle says. */
export interface BoardSpec extends Wall {
  /** The cells: studs across and up to the lower left corner of the first, how many there are each way, and studs along the side of each. */
  field: { at: [number, number]; cells: [number, number]; cell: number }
  /** The color that each letter stands for. Their order is the order they are counted in. */
  key: Record<string, string>
  /** A line for each row of cells, the top one first, with the letter that each cell belongs to. */
  solution: string[]
  /** The same, with a letter only where a stone is, and a dot everywhere else. */
  stones: string[]
  /** What the cells are made of: a stud on every one of theirs. */
  board: Course[]
  /** What stands around them. */
  frame: Course[]
  /** One stone, measured from the lower left corner of its cell, and out from the back of the wall. The color `pair` is its own. */
  stone: Course[]
  /** The size of what the game sets on each stone, in meters: the radius of a jewel on a stone of a pair, or the side of the number on a crucible. */
  heart?: number
  /** The piece that a builder who points at a stone and copies it gets, in the stone's own color. A plain 2×2 tile if none is named. */
  tile?: string
  /** The piece that copying the stone again gives: `tile` with a bend, for where a path turns. Once more gives `tile` again. */
  corner?: string
}
/** What a stone gives when no piece is named for it. */
export const TILE = 'tile-2x2'
/** The pieces that a stone gives, in the order that copying it again goes through them: its tile, then the one with a bend on a wall that has one. */
export const tilesOf = (spec: Pick<BoardSpec, 'tile' | 'corner'>): string[] => [
  spec.tile ?? TILE,
  ...(spec.corner ? [spec.corner] : []),
]
/**
 * The piece that copying a stone puts in hand, in the stone's color. Again on a stone of the color in hand it is the
 * next of the wall's own pieces: straight, then with a bend, then straight. Another flat piece in hand is kept, as it
 * is turned, and only takes the color: unless the wall joins its stones by a groove, and the piece has none.
 */
export function givenBy(
  spec: Pick<BoardSpec, 'tile' | 'corner'>,
  color: number,
  held: { id: string; color: number } | null,
) {
  const tiles = tilesOf(spec),
    again = held?.color === color ? tiles.indexOf(held.id) : -1
  if (again >= 0) return tiles[(again + 1) % tiles.length]
  const mine = held ? PART_BY_ID.get(held.id) : undefined
  return mine?.h === 1 && (mine.channel || !PART_BY_ID.get(tiles[0])?.channel) ? mine.id : tiles[0]
}
/** One stone: the cell it stands on, counted along the rows from the top left, and its color. */
export type Standing = { cell: number; color: string }

/** Studs across and up to the middle of a cell. */
export function middleOf({ field: { at, cells, cell } }: Pick<BoardSpec, 'field'>, n: number): [number, number] {
  const [w, h] = cells
  return [at[0] + ((n % w) + 0.5) * cell, at[1] + (h - 1 - Math.floor(n / w) + 0.5) * cell]
}

/** A piece lying on the wall: the studs it covers and the plates it takes up. */
interface Lying {
  id: string
  color: string
  turn: number
  across: number
  up: number
  out: number
  w: number
  h: number
  deep: number
}
const lying = (courses: Course[], own = OWN, dx = 0, dy = 0): Lying[] =>
  courses.flatMap(([id, color, across, up, out, turn = 0, row = 1, rows = 1]) => {
    const d = PART_BY_ID.get(id)!,
      [w, h] = turn % 2 ? [d.d, d.w] : [d.w, d.d]
    return Array.from({ length: row * rows }, (_, n) => ({
      id,
      color: color === OWN ? own : color,
      turn,
      across: dx + across + (n % row) * w,
      up: dy + up + Math.floor(n / row) * h,
      out,
      w,
      h,
      deep: d.h,
    }))
  })
/** Everything the wall is made of, the lowest first, so that each finds what it stands on. */
function allOf(p: BoardSpec, standing: readonly Standing[]) {
  const { cell } = p.field,
    stones = standing.flatMap(({ cell: n, color }) => {
      const [x, y] = middleOf(p, n)
      return lying(p.stone, color, x - cell / 2, y - cell / 2)
    })
  return { board: lying(p.board), frame: lying(p.frame), stones }
}
/** The pieces of a sound puzzle: what stands on the wall itself, then the rest. */
export function boardPieces(
  p: BoardSpec,
  standing: readonly Standing[],
  x = 0,
  z = 0,
): { back: Laid[]; picture: Laid[] } {
  const wall = wallOf(p, x, z),
    { board, frame, stones } = allOf(p, standing),
    all = [...board, ...frame, ...stones].sort((a, b) => a.out - b.out),
    lay = (l: Lying): Laid => ({
      def: PART_BY_ID.get(l.id)!,
      color: colorIndex(l.color),
      pose: {
        pos: wall.spot(l.across + l.w / 2, l.up + l.h / 2, l.out * PLATE),
        quat: wall.quat.clone().multiply(quarters(l.turn)),
      },
    })
  return { back: all.filter(l => !l.out).map(lay), picture: all.filter(l => l.out).map(lay) }
}

/** Plates from the back of the wall to the studs of its cells. */
export const boardTop = (p: Pick<BoardSpec, 'board'>) => p.board[0][4] + PART_BY_ID.get(p.board[0][0])!.h
/** Every stud that a player has to cover, a cell at a time. Under a stone there is none. */
export function boardCells(p: BoardSpec, x = 0, z = 0) {
  const wall = wallOf(p, x, z),
    { cell } = p.field,
    top = boardTop(p) * PLATE,
    stones = p.stones.join('')
  return [...p.solution.join('')].flatMap((letter, n) => {
    if (stones[n] !== '.') return []
    const [i, j] = middleOf(p, n)
    return Array.from({ length: cell * cell }, (_, s): Cell & { cell: number } => ({
      cell: n,
      color: colorIndex(p.key[letter]),
      pos: wall.spot(i - cell / 2 + (s % cell) + 0.5, j - cell / 2 + Math.floor(s / cell) + 0.5, top),
    }))
  })
}

// ---------------------------------------------------------------- checking
/** Pieces in a file. `high` is how many studs up the board may be. */
export const course =
  (own: boolean, high = HIGH): Check =>
  (v, at, say) => {
    if (!Array.isArray(v) || v.length < 5 || v.length > 8) {
      say(
        `${at} should be pieces: an id, a color, studs across, studs up, plates out, quarter turns, how many in a row, and rows`,
      )
      return
    }
    const [id, dye, across, up, out, turn = 0, many = 1, rows = 1] = v as unknown[]
    if (typeof id !== 'string' || !PART_BY_ID.has(id)) say(`${at}: there is no piece called ${said(id)}`)
    if (!own || dye !== OWN) color(dye, at, say)
    whole(0, 47)(across, `${at}: studs across`, say)
    whole(0, high - 1)(up, `${at}: studs up`, say)
    whole(0, 12)(out, `${at}: plates out`, say)
    whole(0, 3)(turn, `${at}: quarter turns`, say)
    whole(1, 48)(many, `${at}: how many in a row`, say)
    whole(1, high)(rows, `${at}: how many rows`, say)
  }
export const piece: Check = (v, at, say) => {
  if (typeof v !== 'string' || !PART_BY_ID.has(v)) say(`${at}: there is no piece called ${said(v)}`)
}
export const letter: Check = (v, at, say) => {
  if (typeof v !== 'string' || !LETTER.test(v) || /[\d.]/.test(v)) say(`${at} should be one plain letter`)
}

/** What is wrong with the lines of cells: their number, their length and their letters. */
export function badLines(p: BoardSpec, at: string, out: string[]) {
  const [w, h] = p.field.cells
  for (const name of ['solution', 'stones'] as const) {
    if (p[name].length !== h) out.push(`${at}.${name} has ${p[name].length} rows, and field says ${h}`)
    p[name].forEach((line, n) => {
      if (line.length !== w) out.push(`${at}.${name}[${n}] is ${line.length} letters long, and field says ${w}`)
      for (const c of new Set(line))
        if (!Object.hasOwn(p.key, c) && !(name === 'stones' && c === '.'))
          out.push(`${at}.${name}[${n}]: ${c} is not in key`)
    })
  }
}
/** Whether its pieces fit together: none in another's place or in the air, a stud everywhere on the board, and nothing on it but stones. */
export function badPieces(p: BoardSpec, standing: readonly Standing[], at: string, out: string[]) {
  const [w, h] = p.size,
    { at: from, cells, cell } = p.field,
    { board, frame, stones } = allOf(p, standing),
    full = new Set<string>(),
    on = called(p),
    say = (what: string) => out.push(`${at}: ${what}`)
  if (from[0] + cells[0] * cell > w || from[1] + cells[1] * cell > h) {
    say(`field goes past the edge of the ${on}`)
    return
  }
  const top = boardTop(p),
    inField = (i: number, j: number) =>
      i >= from[0] && j >= from[1] && i < from[0] + cells[0] * cell && j < from[1] + cells[1] * cell,
    studs = new Set<string>(),
    spots = (l: Lying) =>
      Array.from({ length: l.w * l.h }, (_, n) => [l.across + (n % l.w), l.up + Math.floor(n / l.w)] as const),
    all = [...board, ...frame, ...stones].sort((a, b) => a.out - b.out)
  for (const l of all) {
    if (l.across + l.w > w || l.up + l.h > h) say(`the ${l.id} at ${l.across}, ${l.up} goes past the edge of the ${on}`)
    let clash = false
    for (const [i, j] of spots(l))
      for (let k = l.out; k < l.out + l.deep; k++) {
        clash ||= full.has(`${i},${j},${k}`)
        full.add(`${i},${j},${k}`)
      }
    if (clash) say(`the ${l.id} at ${l.across}, ${l.up} is in the place of another piece`)
    if (l.out && !spots(l).some(([i, j]) => full.has(`${i},${j},${l.out - 1}`)))
      say(`the ${l.id} at ${l.across}, ${l.up} has nothing under it`)
    if (out.length > 20) return
  }
  // A stud of a piece in its own place, turned with it, on the wall.
  for (const l of board)
    for (const c of PART_BY_ID.get(l.id)!.connectors) {
      if (c.type !== 'stud' || c.dir.y < 0.9 || l.out + l.deep !== top) continue
      const v = new Vector3(c.pos.x, 0, c.pos.z).applyQuaternion(quarters(l.turn)).divideScalar(0.35)
      studs.add(`${Math.floor(l.across + l.w / 2 + v.x)},${Math.floor(l.up + l.h / 2 - v.z)}`)
    }
  let bare = 0
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) if (inField(i, j) && !studs.has(`${i},${j}`)) bare++
  if (bare)
    say(`${bare} studs are missing from the board: it should have one on every stud of the field, all at one height`)
  if (frame.some(l => spots(l).some(([i, j]) => inField(i, j)))) say('the frame reaches over the field')
  const under = new Set(stones.filter(l => l.out === top).flatMap(l => spots(l).map(s => s.join())))
  if (under.size < standing.length * cell * cell || stones.some(l => l.out < top))
    say(`stone should start ${top} plates out and cover its whole cell`)
  if (
    p.stone.some(([, , i, j]) => i >= cell || j >= cell) ||
    lying(p.stone).some(l => l.across + l.w > cell || l.up + l.h > cell)
  )
    say('stone reaches past its cell')
}
