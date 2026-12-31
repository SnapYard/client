// When two stones of the wall are linked, when the whole wall is solved, and which tile a stone gives.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { colorIndex } from '../src/core/catalog.ts'
import { stock } from '../src/core/pit.ts'
import { waysThrough } from '../src/core/puzzles/groove.ts'
import { givenBy, middleOf, tilesOf } from '../src/core/puzzles/pairs.ts'
import { beside, wayBetween } from '../src/core/puzzles/paths.ts'
import { quarters } from '../src/core/puzzles/wall.ts'
import { cellsOf, fit, fresh, letters, linked, path, put, spec, stones, wall, wayOf } from './pairs.ts'

test('two stones are linked by an unbroken groove of their color, and whoever listens hears of it once', () => {
  const { sim, told, wall: w } = fresh(),
    mine = cellsOf('t'),
    [first, ...rest] = mine
  for (const n of rest) put(sim, n, 'Teal')
  assert.deepEqual([linked(sim), told], ['', []])
  // Part of a cell of a color does not make it one.
  const [i, j] = middleOf(spec, first),
    half = sim.build.place(
      'tile-1x1',
      colorIndex('Teal'),
      { pos: wall.spot(i - 0.5, j - 0.5, 0.14), quat: wall.quat.clone() },
      null,
    )!
  sim.step()
  assert.ok(half)
  assert.equal(linked(sim), '')
  sim.build.remove(half)
  const other = put(sim, first, 'Blue')
  assert.equal(linked(sim), '')
  sim.build.remove(other)
  // Nor does its own color on a piece with no groove. The wall knows where the groove breaks off.
  const pair = w.pairs[4],
    plate = put(sim, first, 'Teal', 'plate-2x2')
  assert.deepEqual([linked(sim), told, pair.snag], ['', [], first])
  assert.ok(w.proud[first] > w.proud[rest[0]], 'a plate with studs stands further out than a tile')
  sim.build.remove(plate)
  // Nor a groove that is turned across the path, nor one of the wrong shape.
  const across = put(sim, first, 'Teal', undefined, undefined, 1)
  assert.deepEqual([linked(sim), told, pair.snag], ['', [], first])
  sim.build.remove(across)
  const other2 = put(
    sim,
    first,
    'Teal',
    tilesOf(spec).find(id => id !== fit(first).id),
  )
  assert.deepEqual([linked(sim), told, pair.snag], ['', [], first])
  sim.build.remove(other2)
  const before = sim.time,
    last = put(sim, first, 'Teal')
  assert.deepEqual([linked(sim), told, pair.snag], ['t', ['linked t'], undefined])
  assert.ok(Math.abs(pair.since - before) < 0.02)
  assert.deepEqual([pair.way![0], pair.way!.at(-1), pair.way!.length], [...pair.ends, mine.length + 2])
  for (let i = 1; i < pair.way!.length; i++) assert.ok(beside(10, 7)[pair.way![i]].includes(pair.way![i - 1]))
  // Something else built somewhere changes nothing.
  const { way } = pair
  put(sim, cellsOf('b')[0], 'Blue')
  assert.ok(pair.way === way && told.length === 1)
  sim.build.remove(last)
  sim.step()
  assert.deepEqual([linked(sim), told], ['', ['linked t', 'unlinked t']])
})

test('every pair linked is not enough: only the whole wall, right on every stud, opens the door', () => {
  const { sim, told, wall: w } = fresh()
  for (const c of letters) for (const n of cellsOf(c)) if (n !== 1) put(sim, n, spec.key[c])
  // A stray tile of another color, where one of the blue path belongs.
  const stray = put(sim, 1, 'Pink')
  assert.equal(linked(sim), 'owsytr')
  sim.build.remove(stray)
  assert.equal(w.solved, false)
  put(sim, 1, 'Blue')
  assert.ok(w.solved && linked(sim) === 'owsytrb')
  assert.deepEqual(told.slice(-2), ['linked b', 'solved'])
  assert.ok(Math.abs(w.solvedAt - sim.time) < 0.02)
  assert.equal(told.filter(t => t === 'solved').length, 1)

  // Taken apart afterwards it stays solved, and says that the pair is broken.
  sim.build.remove([...sim.build.parts.values()].at(-1)!)
  sim.step()
  assert.ok(w.solved && told.at(-1) === 'unlinked b')
  // Put up afresh, it can be solved again.
  sim.build.clear()
  stock(sim)
  sim.step()
  assert.deepEqual([w.solved, linked(sim), w.dark], [false, '', 224])
})

test('seven linked pairs with a path that is too wide are not a solution', () => {
  // Orange can cut a corner, and then there are cells that nobody needs.
  const next = beside(10, 7),
    { sim, wall: w } = fresh(),
    short = wayBetween(next, ...w.pairs[4].ends, n => stones[n] === '.' || path[n] === 't')!
  for (const n of short.slice(1, -1)) put(sim, n, 'Teal', undefined, short)
  assert.equal(linked(sim), 't')
  for (const n of cellsOf('t')) if (!short.includes(n)) put(sim, n, 'Teal')
  assert.ok(linked(sim) === 't' && !w.solved && w.right < w.all)
  assert.deepEqual(w.pairs[4].way, short, 'the light goes where the groove does')
})

test('the right color on every stud is not enough: each groove has to run from stone to stone', () => {
  // The whole wall in tiles that lie as they come, none of them turned and none with a bend.
  const {
    sim,
    told,
    wall: w,
  } = fresh(s => {
    for (const c of letters) for (const n of cellsOf(c)) put(s, n, spec.key[c], tilesOf(spec)[0])
  })
  assert.deepEqual([w.right, w.solved], [w.all, false])
  // Only a path that happens to run straight up the wall is joined so.
  const straight = letters.filter(c => wayOf(c).every((n, i, way) => !i || Math.abs(n - way[i - 1]) === 10)).join('')
  assert.equal(linked(sim), straight)
  for (const p of w.pairs) assert.equal(p.snag === undefined, !!p.way)
  // Each tile taken off and laid again as its path needs it: the pairs light up one by one, and then the wall is solved.
  const laid = (n: number) => {
    const [i, j] = middleOf(spec, n)
    return [...sim.build.parts.values()].find(p => !p.kept && p.links[0].pos.distanceTo(wall.spot(i, j, 0.14)) < 0.05)!
  }
  for (const c of letters)
    for (const n of cellsOf(c)) {
      assert.equal(w.solved, false)
      sim.build.remove(laid(n))
      put(sim, n, spec.key[c])
    }
  assert.ok(w.solved && linked(sim) === letters.join(''))
  assert.equal(told.at(-1), 'solved')
  assert.ok(w.pairs.every(p => p.snag === undefined))
})

test('a longer tile carries the groove over every cell it covers', () => {
  // Two cells of one path, side by side, that the path runs straight through.
  const through = (n: number) => {
      const way = wayOf(path[n]),
        [ax, , bx] = waysThrough(way, 10)[way.indexOf(n)]
      return stones[n] === '.' && ax !== 0 && bx !== 0
    },
    n = [...path].findIndex((c, k) => k % 10 < 9 && path[k + 1] === c && through(k) && through(k + 1)),
    letter = path[n],
    { sim } = fresh(),
    [i, j] = middleOf(spec, n),
    [i2] = middleOf(spec, n + 1)
  assert.ok(n >= 0)
  for (const m of cellsOf(letter)) if (m !== n && m !== n + 1) put(sim, m, spec.key[letter])
  assert.equal(linked(sim), '')
  const long = sim.build.place(
    'sun-tile-2x4',
    colorIndex(spec.key[letter]),
    { pos: wall.spot((i + i2) / 2, j, 0.14), quat: wall.quat.clone().multiply(quarters(fit(n).turn)) },
    null,
  )
  sim.step()
  assert.ok(long)
  assert.equal(linked(sim), letter)
})

test('copying a stone gives its tile, again the one with a bend, and then the tile once more', () => {
  const [teal, blue] = [colorIndex('Teal'), colorIndex('Blue')],
    given = (color: number, id?: string, of = teal, to: Parameters<typeof givenBy>[0] = spec) =>
      givenBy(to, color, id ? { id, color: of } : null)
  assert.deepEqual(tilesOf(spec), ['sun-tile-2x2', 'sun-tile-corner'])
  assert.equal(given(teal), 'sun-tile-2x2')
  assert.equal(given(teal, 'brick-2x4'), 'sun-tile-2x2')
  assert.equal(given(teal, 'sun-tile-2x2'), 'sun-tile-corner')
  assert.equal(given(teal, 'sun-tile-corner'), 'sun-tile-2x2')
  // At a stone of another color the shape in hand stays, and takes that color.
  assert.equal(given(blue, 'sun-tile-corner'), 'sun-tile-corner')
  assert.equal(given(blue, 'sun-tile-2x6'), 'sun-tile-2x6')
  // A flat piece with no groove would join nothing here.
  assert.equal(given(blue, 'tile-2x2'), 'sun-tile-2x2')
  assert.equal(given(teal, 'plate-2x2'), 'sun-tile-2x2')
  // A wall of plain tiles has one piece to give, and keeps any flat piece that is in hand.
  assert.equal(given(teal, undefined, teal, {}), 'tile-2x2')
  assert.equal(given(teal, 'tile-2x2', teal, {}), 'tile-2x2')
  assert.equal(given(blue, 'plate-2x2', teal, {}), 'plate-2x2')
  assert.equal(given(blue, 'brick-2x4', teal, { tile: 'cast-plate-4x4' }), 'cast-plate-4x4')
})

test('the stones of a wall know which pair they are, and nothing else is one', () => {
  const { sim } = fresh(),
    mine = [...sim.build.parts.values()].flatMap(p => {
      const s = sim.puzzles.stoneOf(p)
      return s ? [`${letters[s.pair.n]}${s.end}`] : []
    })
  assert.deepEqual(mine.sort(), letters.flatMap(c => [`${c}0`, `${c}1`]).sort())
  assert.equal(sim.puzzles.stoneOf(put(sim, 1, 'Blue')), undefined)
})
