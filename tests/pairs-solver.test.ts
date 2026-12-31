// The wall of pairs: that it has one solution only, and that a wall with more is refused.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { makePairs } from '../scripts/make-pairs.ts'
import { checkDestination } from '../src/core/destination.ts'
import { checkPuzzle, type PairsSpec, provePuzzle } from '../src/core/puzzles.ts'
import { pairsOf, provePairs } from '../src/core/puzzles/pairs.ts'
import { beside, type Ends, solve } from '../src/core/puzzles/paths.ts'
import { letters, path, spec, temple } from './pairs.ts'

/** Every way to color a small grid, found by trying every path of every pair. */
function byHand(w: number, h: number, ends: readonly Ends[]) {
  const next = beside(w, h),
    grid = Array<number>(w * h).fill(-1),
    found = new Set<string>()
  ends.forEach(([a, b], k) => (grid[a] = grid[b] = k))
  const go = (k: number, at: number) => {
    if (k === ends.length) {
      if (!grid.includes(-1)) found.add(grid.join())
      return
    }
    for (const n of next[at]) {
      if (n === ends[k][1]) go(k + 1, ends[k + 1]?.[0] ?? 0)
      else if (grid[n] < 0) {
        grid[n] = k
        go(k, n)
        grid[n] = -1
      }
    }
  }
  go(0, ends[0][0])
  return found
}

test('the solver finds what trying everything finds', () => {
  let seed = 7
  const any = (n: number) => (seed = (seed * 48271) % 2147483647) % n,
    seen = [0, 0, 0]
  for (let i = 0; i < 400; i++) {
    const [w, h] = [3 + any(2), 3 + any(2)],
      left = Array.from({ length: w * h }, (_, n) => n),
      take = () => left.splice(any(left.length), 1)[0],
      ends = Array.from({ length: 2 + any(2) }, () => [take(), take()] as const),
      { found, sure } = solve(w, h, ends),
      all = byHand(w, h, ends)
    assert.ok(sure)
    assert.equal(found.length, Math.min(2, all.size), JSON.stringify([w, h, ends]))
    for (const f of found) assert.ok(all.has(f.join()))
    seen[found.length]++
  }
  assert.ok(Math.min(...seen) > 5, `none, one and more: ${seen}`)
})

test('the temple’s wall can be solved in one way only, and it is the one in the file', () => {
  assert.deepEqual(checkDestination(temple), [])
  const { found, sure } = solve(
    10,
    7,
    pairsOf(spec).map(p => p.ends),
  )
  assert.ok(sure && found.length === 1)
  assert.deepEqual(
    found[0].map(k => letters[k]),
    [...path],
  )
  // With no patience at all it says so, and never passes.
  assert.match(provePairs(spec, 'puzzle', 50).join(), /takes too long to prove/)
})

/** A little one on a wall of 8 by 6, from its lines. */
const small = (solution: string[], marks: string[], key: Record<string, string> = { a: 'Red', b: 'Blue', c: 'Teal' }) =>
  ({
    id: 'small',
    kind: 'pairs',
    at: [0, 0],
    plates: 10,
    faces: 'south',
    size: [solution[0].length * 2, solution.length * 2],
    field: { at: [0, 0], cells: [solution[0].length, solution.length], cell: 2 },
    key: Object.fromEntries(Object.entries(key).filter(([k]) => solution.join('').includes(k))),
    solution,
    stones: marks,
    board: [['plate-2x2', 'Black', 0, 0, 0, 0, solution[0].length, solution.length]],
    frame: [],
    stone: [['tile-2x2', 'pair', 0, 0, 1]],
  }) as PairsSpec

test('a wall with more than one solution is refused, and so is one whose paths are not paths', () => {
  assert.deepEqual(provePuzzle(small(['cbaa', 'cbab', 'cbab', 'cbbb'], ['cb.a', '...b', '..a.', 'c...'])), [])
  const two = small(['baaa', 'bcca', 'bcaa', 'bccc'], ['ba..', '..c.', '..a.', 'b..c'])
  assert.deepEqual(checkPuzzle(two), [], 'each path is a path')
  assert.match(provePuzzle(two).join(), /more than one/)
  // A square of four cells of one color is not a path.
  assert.match(provePuzzle(small(['aab', 'aab', 'bbb'], ['a.b', '.a.', 'b..'])).join(), /one unbroken line/)
})

test('a script makes walls that pass', () => {
  for (const seed of [1, 2]) {
    const made = makePairs(6, 5, 4, seed)!
    assert.ok(made)
    const { solution, stones: marks } = made
    assert.deepEqual(provePuzzle(small(solution, marks, { a: 'Red', b: 'Blue', c: 'Teal', d: 'White' })), [])
  }
  assert.deepEqual(makePairs(6, 5, 4, 1), makePairs(6, 5, 4, 1), 'the same again from the same number')
})
