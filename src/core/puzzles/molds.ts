/**
 * Molds: a board of cells with numbered crucibles on it. Each pours as many cells as its number, in its own color, as
 * one rectangle around itself. It is solved when the rectangles fill the board and none lies over another: every stud
 * then has the color that the only solution needs. Such a board may lie on the floor.
 */
import { each, list, num, one, row, shape, text } from '../check.ts'
import { badLines, badPieces, boardCells, boardPieces, course, letter, piece, type BoardSpec } from './board.ts'
import { beside, PATIENCE } from './paths.ts'
import { block, split } from './rects.ts'
import { color, HIGH, LYING, tooHigh, whole } from './wall.ts'

export interface MoldsSpec extends BoardSpec {
  kind: 'molds'
}
/** One mold of a sound puzzle. */
export interface MoldSpec {
  letter: string
  color: string
  /** Where its crucible stands, as a cell counted along the rows from the top left. */
  cell: number
  /** Its number: how many cells it pours. */
  cells: number
}
/** The fewest and the most cells that one crucible pours. One would be no mold, and more than nine cannot be told at a glance. */
export const LEAST = 2,
  MOST = 9

export function moldsOf(p: MoldsSpec): MoldSpec[] {
  const stones = p.stones.join(''),
    cells = p.solution.join('')
  return Object.entries(p.key).map(([letter, color]) => ({
    letter,
    color,
    cell: stones.indexOf(letter),
    cells: cells.split(letter).length - 1,
  }))
}
/** The crucible of every mold. */
const standing = (p: MoldsSpec) => moldsOf(p).map(({ cell, color }) => ({ cell, color }))
/** The pieces of a sound puzzle: what lies on the ground or the wall itself, then the rest. */
export const moldsPieces = (p: MoldsSpec, x = 0, z = 0) => boardPieces(p, standing(p), x, z)
/** Every stud that a player has to cover, a cell at a time. Under a crucible there is none. */
export const moldsCells = boardCells

// ---------------------------------------------------------------- checking
const lines = list(text(16), 2, 16),
  pieces = course(false, 48)
const MOLDS = shape({
  ...LYING,
  kind: one(['molds']),
  field: shape({
    at: row(whole(0, 47), whole(0, 47)),
    cells: row(whole(2, 16), whole(2, 16)),
    cell: whole(1, 4),
  }),
  key: each(letter, color, 2, 40),
  solution: lines,
  stones: lines,
  board: list(pieces, 1, 100),
  frame: list(pieces, 0, 200),
  stone: list(course(true, 48), 1, 8),
  'heart?': num(0.05, 1),
  'tile?': piece,
})

/** Whether each mold is one filled rectangle of a size that a crucible pours, with its own crucible in it. */
function badMolds(p: MoldsSpec, at: string, out: string[]) {
  const [w, h] = p.field.cells,
    cells = p.solution.join(''),
    stones = p.stones.join('')
  for (const [letter, name] of Object.entries(p.key)) {
    const mine = [...cells].flatMap((c, n) => (c === letter ? [n] : [])),
      pots = [...stones].flatMap((c, n) => (c === letter ? [n] : [])),
      box = mine.length ? block(w, mine[0], mine.at(-1)!) : [],
      say = (what: string) => out.push(`${at}: the ${name} mold ${letter} ${what}`)
    if (pots.length !== 1) out.push(`${at}.stones has ${pots.length} of ${letter}, and a mold has one crucible`)
    else if (box.length !== mine.length || !box.every(c => cells[c] === letter)) say('is not one filled rectangle')
    else if (cells[pots[0]] !== letter) say('does not have its crucible in it')
    else if (mine.length < LEAST || mine.length > MOST)
      say(`has ${mine.length} ${mine.length === 1 ? 'cell' : 'cells'}, and a crucible pours ${LEAST} to ${MOST}`)
  }
  if (out.length) return
  // Two of one color side by side would run into one, and nobody could see where the first ends.
  const next = beside(w, h),
    told = new Set<string>()
  for (let n = 0; n < cells.length; n++)
    for (const m of next[n]) {
      const [a, b] = [cells[n], cells[m]]
      if (m < n || a === b || p.key[a] !== p.key[b] || told.has(a + b)) continue
      told.add(a + b)
      out.push(`${at}: the molds ${a} and ${b} are both ${p.key[a]} and touch along a side: give one another color`)
    }
}
/** Everything wrong with a puzzle of molds but one thing, in plain words: whether there is another way to solve it. */
export function checkMolds(v: unknown, at: string): string[] {
  const out: string[] = []
  MOLDS(v, at, p => out.push(p))
  if (out.length) return out
  const p = v as MoldsSpec
  if (tooHigh(p)) out.push(`${at}.size[1] should be a whole number from 4 to ${HIGH}: only a floor may be deeper`)
  badLines(p, at, out)
  if (out.length) return out
  badMolds(p, at, out)
  if (!out.length) badPieces(p, standing(p), at, out)
  return out
}
/** Whether a puzzle that is sound otherwise can be solved in one way only: the crucibles and their numbers must settle every rectangle. */
export function proveMolds(p: MoldsSpec, at: string, patience = PATIENCE): string[] {
  const { found, sure } = split(
    ...p.field.cells,
    moldsOf(p).map(({ cell, cells }) => ({ cell, cells })),
    patience,
  )
  if (found.length > 1)
    return [`${at} can be poured in more than one way: move a crucible, or cut the molds another way`]
  if (!sure) return [`${at} takes too long to prove: it needs fewer cells, or larger molds`]
  return []
}
