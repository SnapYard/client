/**
 * Pairs: a board of cells with two stones of each color on it. Each two are joined by a path of flat pieces in their
 * own color, one cell wide, and it is solved when every stud of the board has the color that the only solution needs.
 * Where the wall's tile has a groove, the groove of each path has to run from stone to stone as well: see `groove.ts`.
 */
import { each, list, num, one, row, shape, text } from '../check.ts'
import { PART_BY_ID } from '../catalog.ts'
import {
  badLines,
  badPieces,
  boardCells,
  boardPieces,
  course,
  letter,
  piece,
  TILE,
  tilesOf,
  type BoardSpec,
} from './board.ts'
import { fitFor, grooved, waysThrough } from './groove.ts'
import { beside, PATIENCE, solve, wayBetween, type Ends } from './paths.ts'
import { color, WALL, wallOf, whole } from './wall.ts'

export { boardTop, givenBy, middleOf, TILE, tilesOf, type Course } from './board.ts'

/** Seconds after such a wall is solved that its light bursts out over it. Its door waits for that. */
export const BURST = 3.3

/**
 * The signs in the hearts of the stones, for those who cannot tell some of the colors apart. The first pair has the
 * first of them, and so on, unless the file says otherwise.
 */
export const SIGNS = [
  'disc',
  'ring',
  'crescent',
  'star-4',
  'star-6',
  'star-8',
  'lozenge',
  'triangle',
  'square',
  'cross',
  'bars',
  'dots',
] as const
export interface PairsSpec extends BoardSpec {
  kind: 'pairs'
  /** The sign of a pair, by its letter, for those that should not have the usual one. */
  signs?: Record<string, string>
}
/** One pair of a sound puzzle. */
export interface PairSpec {
  letter: string
  color: string
  /** Its stones, as cells counted along the rows from the top left. */
  ends: Ends
}

export function pairsOf(p: PairsSpec): PairSpec[] {
  const stones = p.stones.join('')
  return Object.entries(p.key).map(([letter, color]) => ({
    letter,
    color,
    ends: [stones.indexOf(letter), stones.lastIndexOf(letter)],
  }))
}
/** The place in `SIGNS` of the sign of each pair. */
export const signsOf = (p: PairsSpec) =>
  Object.keys(p.key).map((letter, n) => {
    const own = p.signs && Object.hasOwn(p.signs, letter) ? p.signs[letter] : SIGNS[n]
    return (SIGNS as readonly string[]).indexOf(own)
  })
/** Both stones of every pair. */
const standing = (p: PairsSpec) => pairsOf(p).flatMap(({ color, ends }) => ends.map(cell => ({ cell, color })))
/** The pieces of a sound puzzle: what stands on the wall itself, then the rest. */
export const pairsPieces = (p: PairsSpec, x = 0, z = 0) => boardPieces(p, standing(p), x, z)
/** Every stud that a player has to cover, a cell at a time. Under a stone there is none. */
export const pairsCells = boardCells
/** A piece on a cell of the finished wall: how many quarters it is turned on the wall, and the ways its path goes through, across and up. */
export interface Fitted {
  id: string
  turn: number
  ways: number[]
}
/**
 * The piece on each bare cell of the finished wall, for whoever lays the whole of it. Where the wall joins its stones
 * by a groove it is the wall's tile, straight or with a bend, turned so that the groove follows the path.
 */
export function fittedOf(p: PairsSpec): Map<number, Fitted> {
  const [w, h] = p.field.cells,
    next = beside(w, h),
    path = p.solution.join(''),
    wall = wallOf(p),
    tiles = tilesOf(p),
    out = new Map<number, Fitted>()
  for (const { letter, ends } of pairsOf(p)) {
    const way = wayBetween(next, ...ends, n => path[n] === letter) ?? [],
      through = waysThrough(way, w)
    way.slice(1, -1).forEach((n, i) => {
      const ways = through[i + 1],
        fit = grooved(p) ? fitFor(tiles, wall.quat, wall, ways) : null
      out.set(n, { id: fit?.id ?? tiles[0], turn: fit?.turn ?? 0, ways })
    })
  }
  return out
}

// ---------------------------------------------------------------- checking
const lines = list(text(16), 2, 12)
const PAIRS = shape({
  ...WALL,
  kind: one(['pairs']),
  field: shape({
    at: row(whole(0, 47), whole(0, 23)),
    cells: row(whole(2, 16), whole(2, 12)),
    cell: whole(1, 4),
  }),
  key: each(letter, color, 2, 12),
  'signs?': each(letter, one(SIGNS), 1, 12),
  solution: lines,
  stones: lines,
  board: list(course(false), 1, 100),
  frame: list(course(false), 0, 200),
  stone: list(course(true), 1, 8),
  'heart?': num(0.05, 1),
  'tile?': piece,
  'corner?': piece,
})

/** What is wrong with its signs and its colors: no two pairs may have the same. */
function badSigns(p: PairsSpec, at: string, out: string[]) {
  for (const l of Object.keys(p.signs ?? {})) if (!Object.hasOwn(p.key, l)) out.push(`${at}.signs: ${l} is not in key`)
  const signs = signsOf(p)
  for (const n of new Set(signs))
    if (signs.indexOf(n) !== signs.lastIndexOf(n)) out.push(`${at}.signs: two pairs have the ${SIGNS[n]}`)
  const dyes = Object.values(p.key)
  for (const c of new Set(dyes)) if (dyes.indexOf(c) !== dyes.lastIndexOf(c)) out.push(`${at}.key: two pairs are ${c}`)
}
/** A tile with a groove joins the stones by it, so the wall needs the piece that takes the groove around a bend. */
function badGroove(p: PairsSpec, at: string, out: string[]) {
  const channel = (id: string) => PART_BY_ID.get(id)?.channel,
    tile = p.tile ?? TILE,
    bends = channel(p.corner ?? '')?.every(([x, z], n, all) => n === 0 || x * all[0][0] + z * all[0][1] === 0)
  if (channel(tile) && !p.corner)
    out.push(`${at}.corner: ${tile} has a groove, so name its piece with a bend as corner`)
  else if (p.corner && !channel(tile)) out.push(`${at}.corner is for a tile with a groove, and ${tile} has none`)
  else if (p.corner && !bends) out.push(`${at}.corner: the groove of ${p.corner} should turn a corner`)
}
/** Whether each path runs from stone to stone, one cell wide and unbroken. */
function badPaths(p: PairsSpec, at: string, out: string[]) {
  const [w, h] = p.field.cells,
    next = beside(w, h),
    path = p.solution.join(''),
    stones = p.stones.join('')
  for (const [letter, name] of Object.entries(p.key)) {
    const mine = [...path].flatMap((c, n) => (c === letter ? [n] : [])),
      ends = [...stones].flatMap((c, n) => (c === letter ? [n] : [])),
      say = (what: string) => out.push(`${at}: the ${name} path ${what}`)
    if (ends.length !== 2) {
      out.push(`${at}.stones has ${ends.length} of ${letter}, and a pair is two`)
      continue
    }
    if (ends.some(n => path[n] !== letter)) {
      say('does not run through both of its stones')
      continue
    }
    if (next[ends[0]].includes(ends[1])) {
      say('has its stones side by side, so there is nothing to join')
      continue
    }
    // A path one cell wide has one cell beside each end and two beside every other. A ring apart from it has two as well, so walk it.
    const near = (n: number) => next[n].filter(m => path[m] === letter)
    if (mine.some(n => near(n).length !== (ends.includes(n) ? 1 : 2))) {
      say('is not one unbroken line, one cell wide, from stone to stone')
      continue
    }
    const seen = new Set([ends[0]])
    for (const n of seen) for (const m of near(n)) seen.add(m)
    if (seen.size !== mine.length) say('is in more than one part')
  }
}
/** Everything wrong with a puzzle of pairs but one thing, in plain words: whether there is another way to solve it, which takes longer to find out. */
export function checkPairs(v: unknown, at: string): string[] {
  const out: string[] = []
  PAIRS(v, at, p => out.push(p))
  if (out.length) return out
  const p = v as PairsSpec
  badLines(p, at, out)
  badSigns(p, at, out)
  if (out.length) return out
  badPaths(p, at, out)
  if (!out.length) badPieces(p, standing(p), at, out)
  if (!out.length) badGroove(p, at, out)
  return out
}
/** Whether a puzzle that is sound otherwise can be solved in one way only. */
export function provePairs(p: PairsSpec, at: string, patience = PATIENCE): string[] {
  const { found, sure } = solve(
    ...p.field.cells,
    pairsOf(p).map(q => q.ends),
    patience,
  )
  if (found.length > 1)
    return [`${at} can be solved in more than one way: move a stone, or make a new one with npm run pairs`]
  if (!sure) return [`${at} takes too long to prove: it needs fewer cells, or more pairs`]
  return []
}
