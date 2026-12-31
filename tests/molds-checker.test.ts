// What the file of a casting floor may say.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { surveyDestination } from '../src/core/destination-land.ts'
import { checkDestination, type Destination, DESTINATIONS } from '../src/core/destination.ts'
import { checkPuzzle, type PairsSpec } from '../src/core/puzzles.ts'
import { spec, volcano } from './molds.ts'

test('the checker says what is wrong with a board of molds', () => {
  // oxlint-disable-next-line typescript/no-explicit-any -- this breaks a puzzle in ways its type forbids
  type Break = (p: any) => void
  const says = (f: Break, what: RegExp) => {
    const d = structuredClone(volcano)
    f(d.puzzles!.find(p => p.id === 'casting-floor'))
    assert.match(checkDestination(d as Destination).join('\n'), what)
  }
  says(p => (p.kind = 'maze'), /./)
  says(p => (p.faces = 'down'), /faces should be one of: north, south, east, west, up/)
  says(p => (p.key.a = 'Mud'), /key\.a: there is no color called Mud/)
  says(p => p.solution.pop(), /solution has 6 rows, and field says 7/)
  says(p => (p.stones[1] = '...'), /stones\[1\] is 3 letters long, and field says 7/)
  says(p => (p.solution[0] = 'qaabccd'), /solution\[0\]: q is not in key/)
  // A mold is one filled rectangle with its own crucible in it, and one only.
  says(p => (p.solution[0] = 'aaaaccd'), /the Orange mold a is not one filled rectangle/)
  says(p => (p.solution[6] = 'effiiig'), /the White mold g is not one filled rectangle/)
  says(p => (p.stones[0] = 'a......'), /stones has 2 of a, and a mold has one crucible/)
  says(p => (p.stones[1] = '.......'), /stones has 0 of b, and a mold has one crucible/)
  says(p => (p.stones[1] = 'b......'), /the Yellow mold b does not have its crucible in it/)
  says(p => (p.solution[5] = 'efffggd'), /the Orange mold h has 1 cell, and a crucible pours 2 to 9/)
  // Two of one color that touch would run into one.
  says(
    p => (p.key.b = 'Orange'),
    /the molds a and b are both Orange and touch along a side: give one another color\n.*the molds b and c are both Orange/,
  )
  says(p => (p.key.i = 'White'), /the molds f and i are both White and touch/)
  says(p => (p.board = [['mould-bed-4x4', 'Dark Gray', 1, 1, 0, 0, 6, 7]]), /112 studs are missing from the board/)
  says(p => p.frame.push(['tile-1x1', 'Red', 6, 6, 1]), /the frame reaches over the field/)
  says(p => (p.stone = [['tile-2x2', 'pair', 1, 1, 1]]), /stone should start 1 plates out and cover its whole cell/)
  says(p => (p.field.at = [9, 1]), /field goes past the edge of the floor/)
  says(p => (p.size = [30, 49]), /size\[1\] should be a whole number from 4 to 48/)
  says(p => (p.heart = 4), /heart should be a number from 0\.05 to 1/)
  says(p => (p.tile = 'cast-tyle'), /tile: there is no piece called cast-tyle/)
  for (const odd of [null, 3, [], { kind: 'molds' }, { ...spec, board: null }, { ...spec, key: { 1: 'Red' } }])
    assert.ok(checkPuzzle(odd).length)

  // A wall of pairs still stands on a wall, and nowhere else.
  const temple = DESTINATIONS.find(d => d.id === 'sunstone-temple')!.puzzles![0] as PairsSpec
  assert.deepEqual(checkPuzzle({ ...temple, faces: 'up' }), ['puzzle.faces should be one of: north, south, east, west'])

  // Where it lies: on ground of its own height, and neither in it nor over it.
  const lies = (plates: number) => {
    const d = structuredClone(volcano)
    d.puzzles!.find(p => p.id === 'casting-floor')!.plates = plates
    return surveyDestination(d).join('\n')
  }
  assert.equal(lies(9), '')
  assert.match(lies(8), /the puzzle casting-floor is partly in the ground/)
  assert.match(lies(11), /the puzzle casting-floor lies 0\.28 m above the ground\. Its plates should be 9/)
})
