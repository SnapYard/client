// What the file of a wall of pairs may say: its signs, and the pieces that it is made of.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { def, PARTS } from '../src/core/catalog.ts'
import { checkDestination, type Destination } from '../src/core/destination.ts'
import { checkPuzzle, type PairsSpec, provePuzzle } from '../src/core/puzzles.ts'
import { pairsPieces, SIGNS, signsOf } from '../src/core/puzzles/pairs.ts'
import { spec, temple } from './pairs.ts'

test('the checker says what is wrong with a wall of pairs', () => {
  // oxlint-disable-next-line typescript/no-explicit-any -- this breaks a puzzle in ways its type forbids
  type Break = (p: any) => void
  const says = (f: Break, what: RegExp) => {
    const d = structuredClone(temple)
    f(d.puzzles![0])
    assert.match(checkDestination(d as Destination).join('\n'), what)
  }
  says(p => (p.kind = 'maze'), /./)
  says(p => (p.key.o = 'Mud'), /key\.o: there is no color called Mud/)
  says(p => (p.key.o = 'White'), /key: two pairs are White/)
  says(p => p.solution.pop(), /solution has 6 rows, and field says 7/)
  says(p => (p.stones[1] = '...'), /stones\[1\] is 3 letters long, and field says 10/)
  says(p => (p.solution[0] = 'qbbbbbbbby'), /solution\[0\]: q is not in key/)
  says(p => (p.stones[1] = '....b.....'), /stones has 3 of b, and a pair is two/)
  says(p => (p.stones[0] = '.b.......y'), /the Blue path is not one unbroken line, one cell wide/)
  says(p => (p.solution[1] = 'rrrrrrrbby'), /the (Pink|Blue) path is not one unbroken line/)
  says(p => (p.board = [['tile-2x2', 'Black', 4, 1, 0, 0, 10, 7]]), /280 studs are missing from the board/)
  says(p => (p.board = [['plate-2x2', 'Black', 4, 1, 0, 0, 9, 7]]), /28 studs are missing from the board/)
  says(p => (p.board[0][0] = 'plate-3x3'), /board\[0\]: there is no piece called plate-3x3/)
  says(p => p.frame.push(['tile-1x1', 'Red', 6, 6, 1]), /the frame reaches over the field/)
  says(p => p.frame.push(['tile-1x1', 'Red', 0, 0, 0]), /in the place of another piece/)
  says(p => p.frame.push(['tile-1x1', 'Red', 0, 0, 9]), /has nothing under it/)
  says(p => (p.stone = [['tile-1x1', 'pair', 0, 0, 1]]), /stone should start 1 plates out and cover its whole cell/)
  says(p => (p.stone = [['tile-2x4', 'pair', 0, 0, 1]]), /stone reaches past its cell/)
  says(p => (p.field.at = [9, 1]), /field goes past the edge of the wall/)
  says(p => (p.heart = 4), /heart should be a number from 0\.05 to 1/)
  says(p => (p.tile = 'sun-tyle'), /tile: there is no piece called sun-tyle/)
  says(p => (p.corner = 'sun-korner'), /corner: there is no piece called sun-korner/)
  says(p => delete p.corner, /corner: sun-tile-2x2 has a groove, so name its piece with a bend as corner/)
  says(p => (p.corner = 'sun-tile-2x4'), /corner: the groove of sun-tile-2x4 should turn a corner/)
  says(p => (p.tile = 'tile-2x2'), /corner is for a tile with a groove, and tile-2x2 has none/)
  for (const odd of [
    null,
    3,
    [],
    { kind: 'pairs' },
    { ...spec, board: null },
    { ...spec, key: { 1: 'Red', b: 'Blue' } },
  ])
    assert.ok(checkPuzzle(odd).length)
})

test('each pair has a sign of its own, for those who cannot tell its color', () => {
  const named = (signs?: Record<string, string>) => signsOf({ ...spec, signs }).map(n => SIGNS[n]),
    wrong = (signs: Record<string, string>) => checkPuzzle({ ...spec, signs }, 'p').join()
  assert.deepEqual(named(), SIGNS.slice(0, 7))
  assert.deepEqual(named({ w: 'cross' }), ['disc', 'cross', ...SIGNS.slice(2, 7)])
  assert.equal(wrong({ w: 'cross', o: 'ring' }), '')
  assert.match(wrong({ w: 'disc' }), /signs: two pairs have the disc/)
  assert.match(wrong({ q: 'cross' }), /signs: q is not in key/)
  assert.match(wrong({ w: 'smile' }), /signs/)
})

test('other pieces go into the wall by the file alone', () => {
  // Boards of several sizes, stones of two pieces, a frame that stands further out.
  const other: PairsSpec = {
    ...spec,
    board: [
      ['plate-8x8', 'Black', 4, 1, 0, 0, 2, 1],
      ['plate-6x8', 'Black', 4, 9, 0, 0, 2, 1],
      ['plate-4x8', 'Black', 20, 1, 0, 1],
      ['plate-4x6', 'Black', 20, 9, 0, 1],
    ],
    frame: [['brick-1x4', 'Yellow', 0, 0, 0, 0, 7]],
    stone: [
      ['plate-2x2', 'pair', 0, 0, 1],
      ['round-plate-2x2', 'Yellow', 0, 0, 2],
    ],
    heart: undefined,
  }
  delete other.heart
  assert.deepEqual(provePuzzle(other), [])
  assert.equal(pairsPieces(other).picture.length, 28)
  assert.ok(def('plate-8x8') && PARTS.length)
})
