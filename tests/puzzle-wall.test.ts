// The pieces of the temple’s wall: how they are put up, that nobody can take them, and what holds on to them.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { act } from '../src/core/act.ts'
import { colorIndex, COLORS } from '../src/core/catalog.ts'
import { cellsOf, checkPuzzle, piecesOf, putUp } from '../src/core/puzzles.ts'
import { middleOf } from '../src/core/puzzles/pairs.ts'
import { click, copy, fresh, KEPT, KEY, PIECES, spec, STUDS, visitor, wall, X, Z } from './sun-wall.ts'

test('a piece holds on to a stud that faces sideways, and is counted there', () => {
  const sim = fresh(false),
    { build } = sim,
    plate = build.place(
      'plate-4x4',
      colorIndex('Tan'),
      { pos: wall.spot(12, 8), quat: wall.quat.clone() },
      null,
      'ground',
    )!
  assert.ok(plate)
  sim.step()
  for (const [id, studs] of [
    ['tile-2x2', 4],
    ['plate-2x4', 8],
    ['brick-1x1', 1],
  ] as const) {
    const done = act(sim, visitor, click(sim, id, 'Teal', 12.1, 8.1))
    assert.equal(done.why, '')
    const [part] = done.parts!
    assert.deepEqual(
      part.edges.map(e => [e.kind, e.studs, e.a.part === part ? e.b.part : e.a.part]),
      [['stud', studs, plate]],
    )
    assert.ok(part.links[0].group.fixed && build.onGrid(part.links[0].group))
    let seen = 0
    for (let i = 10; i < 14; i++)
      for (let j = 6; j < 10; j++)
        build.worldIndex.near(wall.spot(i + 0.5, j + 0.5, 0.14), 0.03, r => {
          if (r.type === 'tube' && r.link.part === part) seen++
        })
    assert.equal(seen, studs)
    assert.equal(act(sim, visitor, { do: 'remove', id: part.id }).why, '')
    sim.step()
  }
})

test('the temple’s wall is stocked with its board, its frame and its stones, and only the cells between are bare', () => {
  const sim = fresh(),
    parts = [...sim.build.parts.values()],
    { back, picture } = piecesOf(spec, X, Z)
  assert.equal(parts.length, back.length + picture.length)
  assert.equal(parts.length, PIECES)
  assert.ok(parts.every(p => p.kept && p.links[0].group.fixed))
  assert.equal(cellsOf(spec).length, STUDS)
  const stones = spec.stones.join('')
  for (let n = 0; n < 70; n++) {
    const [i, j] = middleOf(spec, n)
    for (const [a, b] of [
      [-0.5, -0.5],
      [0.5, -0.5],
      [-0.5, 0.5],
      [0.5, 0.5],
    ]) {
      const over: string[] = []
      let studs = 0
      sim.build.worldIndex.near(wall.spot(i + a, j + b, 0.14), 0.03, r => {
        if (r.type === 'tube') over.push(COLORS[r.link.part.color].name)
        else studs++
      })
      assert.deepEqual([over, studs], [stones[n] === '.' ? [] : [spec.key[stones[n]]], 1], `cell ${n}`)
    }
  }
  const [p] = sim.puzzles.list
  assert.deepEqual([p.key, p.right, p.dark, p.all, p.solved], [KEY, 0, STUDS, STUDS, false])
  // Seen from the room, the first letter of a row is on the left.
  assert.ok(wall.spot(0, 0).x > wall.spot(28, 0).x)
})

test('nobody can take, move, loosen or break a piece of the puzzle, before or after a save', () => {
  const first = fresh(),
    n = first.build.parts.size,
    again = fresh(false)
  again.build.load(copy(first.build.save()))
  again.step()
  for (const sim of [first, again]) {
    const { build } = sim,
      kept = [...build.parts.values()]
    assert.equal(kept.length, n)
    assert.ok(kept.every(p => p.kept))
    const tile = kept.at(-1)!,
      put = act(sim, visitor, click(sim, 'plate-2x2', 'Red', 5, 12)).parts![0]
    for (const p of [kept[0], tile]) {
      assert.equal(act(sim, visitor, { do: 'remove', id: p.id }).why, KEPT)
      assert.equal(act(sim, visitor, { do: 'move', id: p.id, by: [0.35, 0, 0] }).why, KEPT)
      build.remove(p)
      build.break(p, 1e9)
    }
    // Whatever is on the wall holds it too.
    for (const p of [tile, put]) assert.equal(act(sim, visitor, { do: 'unground', at: [p.id, 0] }).why, KEPT)
    assert.equal(build.sweep([...kept]), 0)
    assert.equal(build.parts.size, n + 1)
    assert.ok(kept.every(p => p.links[0].group.fixed))
    // What a player put there is theirs to take out.
    assert.equal(act(sim, visitor, { do: 'undo' }).why, '')
    assert.equal(build.parts.size, n)
    assert.equal(act(sim, visitor, { do: 'undo' }).why, 'Nothing to undo')
  }
})

test('a puzzle that cannot stand is left out whole, and nothing throws', () => {
  const sim = fresh(false)
  assert.equal(putUp(sim.build, { ...spec, solution: [] }, X, Z), false)
  assert.equal(putUp(sim.build, null as unknown as typeof spec, X, Z), false)
  // Out on the open sand nothing can be built.
  assert.equal(putUp(sim.build, spec, X + 150, Z), false)
  assert.equal(sim.build.parts.size, 0)
})

test('a piece that lies on a smooth one with only its end stands, as the check says it may', () => {
  const sim = fresh(false),
    p = structuredClone(spec)
  // A smooth tile on the frame, and a longer one on it that reaches out past it: the middle of that has nothing under it.
  p.frame!.push(['tile-1x2', 'Red', 0, 0, 3], ['tile-1x4', 'Red', 1, 0, 4])
  assert.deepEqual(checkPuzzle(p), [])
  assert.equal(putUp(sim.build, p, X, Z), true)
  assert.equal(sim.build.parts.size, PIECES + 2)
})
