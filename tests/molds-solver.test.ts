// The casting floor: that its crucibles allow one way only, and that a floor with more than one is refused.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { checkDestination } from '../src/core/destination.ts'
import { checkPuzzle, type MoldsSpec, provePuzzle } from '../src/core/puzzles.ts'
import { moldsOf, proveMolds } from '../src/core/puzzles/molds.ts'
import { type Pot, rectsOf, split } from '../src/core/puzzles/rects.ts'
import { cut, letters, path, spec, volcano } from './molds.ts'

/** Every way to cut a small grid, found by trying every rectangle of every pot in turn. */
function byHand(w: number, h: number, pots: readonly Pot[]) {
  const grid = Array<number>(w * h).fill(-1),
    whose = new Map(pots.map((p, k) => [p.cell, k])),
    found = new Set<string>()
  const go = (k: number) => {
    if (k === pots.length) {
      if (!grid.includes(-1)) found.add(grid.join())
      return
    }
    const { cell, cells } = pots[k],
      [x, y] = [cell % w, Math.floor(cell / w)]
    for (let wide = 1; wide <= w; wide++)
      for (let tall = 1; tall <= h; tall++)
        for (let x0 = 0; x0 + wide <= w; x0++)
          for (let y0 = 0; y0 + tall <= h; y0++) {
            if (wide * tall !== cells || x < x0 || x >= x0 + wide || y < y0 || y >= y0 + tall) continue
            const mine: number[] = []
            for (let j = y0; j < y0 + tall; j++) for (let i = x0; i < x0 + wide; i++) mine.push(j * w + i)
            if (mine.some(c => grid[c] >= 0 || (whose.get(c) ?? k) !== k)) continue
            for (const c of mine) grid[c] = k
            go(k + 1)
            for (const c of mine) grid[c] = -1
          }
  }
  go(0)
  return found
}

test('the solver finds what trying everything finds', () => {
  let seed = 11
  const any = (n: number) => (seed = (seed * 48271) % 2147483647) % n,
    seen = [0, 0, 0]
  for (let i = 0; i < 400; i++) {
    const [w, h] = [3 + any(3), 3 + any(2)],
      pots = cut(w, h, any)
    // Now and then a number is wrong, and nothing fits.
    if (!any(4)) pots[any(pots.length)].cells++
    const { found, sure } = split(w, h, pots),
      all = byHand(w, h, pots)
    assert.ok(sure)
    assert.equal(found.length, Math.min(2, all.size), JSON.stringify([w, h, pots]))
    for (const f of found) assert.ok(all.has(f.join()))
    seen[found.length]++
  }
  assert.ok(Math.min(...seen) > 5, `none, one and more: ${seen}`)
  // A pot is in every rectangle that is listed for it, and no other pot is.
  const pots = moldsOf(spec).map(({ cell, cells }) => ({ cell, cells }))
  pots.forEach((p, k) => {
    const mine = rectsOf(7, 7, pots, k)
    assert.ok(mine.length && mine.every(r => r.length === p.cells && r.includes(p.cell)))
    assert.ok(mine.every(r => pots.every(q => q === p || !r.includes(q.cell))))
  })
})

test('the forge’s floor can be poured in one way only, and it is the one in the file', () => {
  assert.deepEqual(checkDestination(volcano), [])
  const molds = moldsOf(spec)
  assert.deepEqual(
    molds.map(m => [m.letter, m.color, m.cells]),
    [
      ['a', 'Orange', 9],
      ['b', 'Yellow', 4],
      ['c', 'Orange', 6],
      ['d', 'Yellow', 6],
      ['e', 'Yellow', 4],
      ['f', 'White', 8],
      ['g', 'White', 6],
      ['h', 'Orange', 2],
      ['i', 'Teal', 4],
    ],
  )
  const { found, sure, steps } = split(
    7,
    7,
    molds.map(({ cell, cells }) => ({ cell, cells })),
  )
  // It always goes on from the cell with the fewest ways, so it tries little more than it places.
  assert.ok(steps <= 2 * molds.length, `${steps} tries for ${molds.length} molds`)
  assert.ok(sure && found.length === 1)
  assert.deepEqual(
    found[0].map(k => letters[k]),
    [...path],
  )
  assert.deepEqual(provePuzzle(spec), [])
  // With no patience at all it says so, and never passes.
  assert.match(proveMolds(spec, 'puzzle', 3).join(), /takes too long to prove/)
  // Any board of seven by seven is settled in as few.
  let seed = 5
  const any = (n: number) => (seed = (seed * 48271) % 2147483647) % n,
    tries = Array.from({ length: 40 }, () => {
      const { sure, steps } = split(7, 7, cut(7, 7, any))
      return sure ? steps : Infinity
    })
  // The hardest of these takes 27. Going on from just any bare cell takes 49 and more.
  assert.ok(Math.max(...tries) <= 40, `tries for each of forty: ${tries}`)
})

/** A little one, two studs to a cell, from its lines. */
const small = (solution: string[], marks: string[], faces = 'up') =>
  ({
    id: 'small',
    kind: 'molds',
    at: [0, 0],
    plates: 10,
    faces,
    size: [solution[0].length * 2, solution.length * 2],
    field: { at: [0, 0], cells: [solution[0].length, solution.length], cell: 2 },
    key: Object.fromEntries(
      Object.entries({ a: 'Red', b: 'Blue', c: 'Teal' }).filter(([k]) => solution.join('').includes(k)),
    ),
    solution,
    stones: marks,
    board: [['plate-2x2', 'Black', 0, 0, 0, 0, solution[0].length, solution.length]],
    frame: [],
    stone: [['tile-2x2', 'pair', 0, 0, 1]],
  }) as unknown as MoldsSpec

test('a floor with more than one answer is refused, and so is a mold that no crucible pours', () => {
  // Two crucibles in the top row: neither mold can be that row, so each is a square.
  assert.deepEqual(provePuzzle(small(['aabb', 'aabb'], ['a..b', '....'])), [])
  // In opposite corners, each could as well be a row.
  const two = small(['aabb', 'aabb'], ['a...', '...b'])
  assert.deepEqual(checkPuzzle(two), [], 'each mold is a mold')
  assert.match(provePuzzle(two).join(), /puzzle can be poured in more than one way/)
  assert.deepEqual(provePuzzle(small(['aab', 'aab', 'ccb'], ['a..', '..b', 'c..'])), [], 'three molds, one answer')
  // One cell is no mold, and ten are more than anybody counts at a glance.
  assert.match(
    checkPuzzle(small(['aab', 'aac'], ['a.b', '..c'])).join('\n'),
    /the Blue mold b has 1 cell, and a crucible pours 2 to 9\n.*the Teal mold c has 1 cell/,
  )
  assert.match(
    checkPuzzle(small(['aaaaab', 'aaaaab'], ['a....b', '......'])).join(),
    /the Red mold a has 10 cells, and a crucible pours 2 to 9/,
  )
  // It may stand on a wall too, but only a floor may be deeper than a wall is high.
  assert.deepEqual(provePuzzle(small(['aabb', 'aabb'], ['a..b', '....'], 'south')), [])
  const deep = Array.from({ length: 14 }, (_, n) => (n % 2 ? 'aabb' : 'ccbb')),
    tall = (faces: string) => checkPuzzle(small(deep, deep, faces)).join('\n')
  assert.match(tall('east'), /size\[1\] should be a whole number from 4 to 24: only a floor may be deeper/)
  assert.doesNotMatch(tall('up'), /size/)
})
