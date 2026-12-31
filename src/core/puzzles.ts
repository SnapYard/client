/**
 * Puzzles on the walls of a destination. Each is described in the destination's file. A wall of studs faces the room, and
 * it is solved when every stud that was left bare holds a piece of the color it needs, whatever the shape of the piece.
 * There are three kinds of wall: a picture with gaps (`puzzles/mosaic.ts`), stones to join in pairs (`puzzles/pairs.ts`), and
 * crucibles that each pour a mold (`puzzles/molds.ts`), which may also lie on the floor. A fourth kind is no wall: a
 * hoist (`puzzles/hoist.ts`) is a rail to hang lifting pieces on, and only its lever solves it.
 */
import { Vector3 } from 'three'
import type { BuildWorld, Part } from './build.ts'
import { thing } from './check.ts'
import { checkHoist, hoistPieces, proveHoist, type HoistSpec } from './puzzles/hoist.ts'
import { checkMosaic, mosaicCells, mosaicPieces, type MosaicSpec } from './puzzles/mosaic.ts'
import { checkMolds, moldsCells, moldsPieces, proveMolds, type MoldsSpec } from './puzzles/molds.ts'
import { checkPairs, pairsCells, pairsPieces, provePairs, type PairsSpec } from './puzzles/pairs.ts'
import type { Cell, Laid } from './puzzles/wall.ts'
import { PLATE, STUD } from './units.ts'

export type { HoistSpec } from './puzzles/hoist.ts'
export type { MosaicSpec } from './puzzles/mosaic.ts'
export type { MoldsSpec } from './puzzles/molds.ts'
export type { PairsSpec } from './puzzles/pairs.ts'
export { wallOf } from './puzzles/wall.ts'

/** A puzzle on a wall or a floor of studs to cover. */
export type WallSpec = MosaicSpec | PairsSpec | MoldsSpec
export type PuzzleSpec = WallSpec | HoistSpec
/** Studs across and up that it takes: of a hoist, its rail. */
export const sizeOf = (p: PuzzleSpec): [number, number] => (p.kind === 'hoist' ? [p.rail, 1] : p.size)
/** Puzzles that stood where this one stands, by their ids. A world that had solved one of them has this one solved. */
export const formerly = (p: PuzzleSpec) => (p.kind === 'hoist' ? (p.was ?? []) : [])
/** The kinds there are. A file that names none means the first. */
export const KINDS = ['mosaic', 'pairs', 'molds', 'hoist'] as const
/** What a world, and a door, knows a puzzle by. */
export const puzzleKey = (place: { id: string }, puzzle: string) => `${place.id}/${puzzle}`

/** The most pieces one puzzle may put up. */
const MOST = 400

/** The bare studs: the middle of the top of each, and the color it needs. */
export function cellsOf(p: PuzzleSpec, x = 0, z = 0): Cell[] {
  switch (p.kind) {
    case 'pairs':
      return pairsCells(p, x, z)
    case 'molds':
      return moldsCells(p, x, z)
    case 'hoist':
      // Nothing to cover: its lever decides.
      return []
    case 'mosaic':
    case undefined:
      return mosaicCells(p, x, z)
    default:
      return p satisfies never
  }
}
/** The pieces of a sound puzzle: those that stand on the wall itself, then those that are laid over them. */
export function piecesOf(p: PuzzleSpec, x = 0, z = 0): { back: Laid[]; picture: Laid[] } {
  switch (p.kind) {
    case 'pairs':
      return pairsPieces(p, x, z)
    case 'molds':
      return moldsPieces(p, x, z)
    case 'hoist':
      return hoistPieces(p, x, z)
    case 'mosaic':
    case undefined:
      return mosaicPieces(p, x, z)
    default:
      return p satisfies never
  }
}

/**
 * The piece, if any, that something set down there stands on: one whose top it lies on with any part of itself, which is what
 * the check of a puzzle asks for too. A piece below that is turned a quarter has its sides the other way around.
 */
function under(made: readonly Part[], { def, pose: { pos, quat } }: Laid) {
  const back = quat.clone().invert(),
    reach = (below: number, above: number) => ((Math.abs(below) + above) / 2) * STUD - 0.01
  return (
    made.find(({ def: on, links: [link] }) => {
      const { x, y, z } = pos.clone().sub(link.pos).applyQuaternion(back),
        sides = new Vector3(on.w, 0, on.d).applyQuaternion(back.clone().multiply(link.quat))
      return (
        Math.abs(y - on.h * PLATE) < 0.01 && Math.abs(x) < reach(sides.x, def.w) && Math.abs(z) < reach(sides.z, def.d)
      )
    })?.links[0] ?? null
  )
}
/** Whether a puzzle is up there already: the first piece of its wall is where that goes. Nothing stops one piece from being set inside another. */
export function standing(build: BuildWorld, p: PuzzleSpec, x: number, z: number) {
  if (checkPuzzle(p).length) return false
  const [first] = piecesOf(p, x, z).back
  return (
    !!first &&
    [...build.parts.values()].some(
      part => part.def === first.def && part.links[0].pos.distanceToSquared(first.pose.pos) < 1e-4,
    )
  )
}
/** Puts a puzzle up, unsolved. Whether it could: one with anything wrong is left out whole, and never throws. */
export function putUp(build: BuildWorld, p: PuzzleSpec, x: number, z: number) {
  if (checkPuzzle(p).length) return false
  const { back, picture } = piecesOf(p, x, z),
    made: Part[] = []
  for (const [laid, clip] of [
    [back, 'ground'],
    [picture, null],
  ] as const)
    for (const { def, color, pose } of laid) {
      const part =
        build.place(def.id, color, pose, null, clip, false) ??
        // A smooth plate has no studs to hold what stands on it, so that is glued.
        build.place(def.id, color, pose, null, under(made, { def, color, pose }), false)
      if (!part) {
        build.sweep(made)
        return false
      }
      made.push(part)
    }
  for (const part of made) part.kept = true
  return true
}

/** Everything wrong with a puzzle, in plain words. Safe to give anything, from anyone. Quick enough for putting one up. */
export function checkPuzzle(v: unknown, at = 'puzzle'): string[] {
  const kind = thing(v) ? v.kind : undefined,
    check =
      kind === 'pairs'
        ? checkPairs
        : kind === 'molds'
          ? checkMolds
          : kind === 'hoist'
            ? checkHoist
            : kind === undefined || kind === 'mosaic'
              ? checkMosaic
              : null
  // A kind that nobody knows is no mosaic.
  if (!check) return [`${at}.kind should be one of: ${KINDS.join(', ')}`]
  let out: string[]
  try {
    out = check(v, at)
  } catch {
    // The name of a piece that is no text, but something that cannot even be put into a sentence.
    out = [`${at}: something in it is not of the right kind. The name of a piece is text, like brick-2x4`]
  }
  if (out.length) return out
  const { back, picture } = piecesOf(v as PuzzleSpec),
    n = back.length + picture.length
  if (n > MOST)
    out.push(
      `${at} takes ${n} pieces, and ${MOST} is the most: make the areas of one color larger, or the wall smaller`,
    )
  return out
}
/**
 * The same, and for pairs and molds whether there is only one way to solve it, and for a hoist whether its own tray can
 * raise it. For whoever makes one: it can take a second.
 */
export function provePuzzle(v: unknown, at = 'puzzle'): string[] {
  const out = checkPuzzle(v, at),
    p = v as PuzzleSpec
  if (out.length) return out
  switch (p.kind) {
    case 'pairs':
      return provePairs(p, at)
    case 'molds':
      return proveMolds(p, at)
    case 'hoist':
      return proveHoist(p, at)
    default:
      return out
  }
}
