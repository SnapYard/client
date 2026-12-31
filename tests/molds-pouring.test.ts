// When a mold is poured, and what happens when all of them are.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { colorIndex, def } from '../src/core/catalog.ts'
import { Resident } from '../src/core/people.ts'
import { middleOf } from '../src/core/puzzles/board.ts'
import { moldsOf } from '../src/core/puzzles/molds.ts'
import { BURST } from '../src/core/puzzles/pairs.ts'
import { footAt } from '../src/core/terrain/doors.ts'
import { PLATE } from '../src/core/units.ts'
import { run } from './help.ts'
import { at, fresh, letters, path, QUAY, spec, stones, volcano } from './molds.ts'

await RAPIER.init()

test('a mold is poured by its own rectangle around its crucible, and by nothing else', () => {
  const { sim, told, wall, floor, put, poured } = fresh()
  assert.deepEqual([poured(), floor.right, floor.all, floor.solved], ['', 0, 640, false])
  assert.deepEqual(
    floor.pairs.map(p => [p.count, p.ends[0] === p.ends[1], p.way, p.home?.length]),
    moldsOf(spec).map(m => [m.cells, true, null, m.cells]),
  )

  // h pours two. North of its crucible is a rectangle of two as well, but the finished floor has it to the south.
  const north = put(at(3, 3), 'Orange')
  assert.deepEqual([poured(), told, floor.right], ['', [], 0])
  // Three in a line are one too many.
  const south = put(at(5, 3), 'Orange')
  assert.deepEqual([poured(), told], ['', []])
  sim.build.remove(north)
  sim.step()
  assert.deepEqual([poured(), told.at(-1), floor.right], ['h', 'linked h', 16])
  assert.deepEqual(floor.pairs[7].way, [at(4, 3), at(5, 3)])
  // Another color does not pour it.
  sim.build.remove(south)
  const wrong = put(at(5, 3), 'Teal')
  assert.deepEqual([poured(), told.at(-1)], ['', 'unlinked h'])
  sim.build.remove(wrong)
  put(at(5, 3), 'Orange')

  // e pours four. Three and one round the corner are four cells, but no rectangle.
  put(at(3, 0), 'Yellow')
  put(at(5, 0), 'Yellow')
  const corner = put(at(5, 1), 'Yellow')
  assert.equal(poured(), 'h')
  sim.build.remove(corner)
  const fourth = put(at(6, 0), 'Yellow')
  assert.deepEqual([poured(), told.at(-1)], ['eh', 'linked e'])
  assert.deepEqual(floor.pairs[4].way, [at(3, 0), at(4, 0), at(5, 0), at(6, 0)])
  // Part of a cell of its color does not make the cell so.
  sim.build.remove(fourth)
  const [i, j] = middleOf(spec, at(6, 0)),
    quarter = { pos: wall.spot(i - 1, j - 1, 0.14), quat: wall.quat.clone() }
  assert.ok(sim.build.place('tile-2x2', colorIndex('Yellow'), quarter, null))
  sim.step()
  assert.equal(poured(), 'h')

  // c pours six. These six lie around its crucible as a rectangle, but not where the finished floor has them: nothing
  // runs. One of them is against the crucible of h, which is orange too, and is one too many for it.
  const beside = [at(2, 3), at(2, 5), at(3, 3), at(3, 4), at(3, 5)].map(n => put(n, 'Orange'))
  assert.deepEqual([poured(), told.at(-1)], ['', 'unlinked h'])
  // Its own six are to the north.
  for (const part of beside) sim.build.remove(part)
  for (const n of [at(0, 4), at(0, 5), at(1, 4), at(1, 5), at(2, 5)]) put(n, 'Orange')
  assert.deepEqual([poured(), told.at(-1)], ['ch', 'linked c'])
  assert.deepEqual(floor.pairs[2].way, [at(0, 4), at(0, 5), at(1, 4), at(1, 5), at(2, 4), at(2, 5)])
  // One more of its color beside them, and it is no longer its own mold. The crucible of a is on the far side of
  // that one: what is poured does not run through a crucible, and a has nothing.
  put(at(2, 3), 'Orange')
  assert.deepEqual([poured(), told.at(-1)], ['h', 'unlinked c'])
  assert.deepEqual([floor.pairs[0].way, floor.pairs[2].way], [null, null])
  assert.ok(!floor.solved && sim.terrain.doors[0].open === 0)
})

test('the whole floor poured as the file has it is solved, and the sluice gate sinks out of the way of a boat', () => {
  const { sim, told, land, floor, put, poured } = fresh(),
    door = sim.terrain.doors.find(d => d.key === 'volcano-island/sluice')!,
    // Along the channel at the water, from the hall toward the dock.
    way = () =>
      sim.physics.castRay(new RAPIER.Ray({ x: land.x + 66, y: 0.3, z: land.z + 1.4 }, { x: -1, y: 0, z: 0 }), 12, true)
        ?.timeOfImpact ?? Infinity
  sim.terrain.ensure(land.x + 62, land.z + 1.4, 40)
  sim.step()
  assert.deepEqual([door.model, door.opens, door.open], ['forgeGate', floor.key, 0])
  assert.deepEqual([door.size, door.sinks], [[16.8, 15.3, 1], 15.5])
  assert.ok(Math.abs(way() - 5.3) < 0.01, `shut, the gate is ${way()} m up the channel`)

  // The forgemaster stands on the quay beside it, and asks for it.
  const odell = new Resident(
      land,
      volcano.people!.find(p => p.id === 'odell')!,
      undefined,
      key => sim.puzzles.of(key),
    ),
    quest = odell.quest!
  assert.ok(Math.abs(odell.body.pos.y - QUAY) < 0.03 && odell.spec.voice === 'forgemaster-odell')
  assert.ok(quest.solves && quest.accept())
  assert.deepEqual([quest.state, quest.left, quest.stuck], ['helping', 40, false])
  const bare = [...stones].flatMap((c, n) => (c === '.' ? [n] : []))
  for (const n of bare.slice(0, -1)) put(n, spec.key[path[n]])
  assert.ok(!floor.solved && floor.right === 640 - 16)
  // Everything is covered, and one cell is wrong: no mold that it touches is poured.
  const last = bare.at(-1)!,
    wrong = put(last, 'Red')
  assert.deepEqual([floor.dark, floor.solved, poured()], [0, false, 'abcdefgh'])
  assert.ok(quest.stuck && quest.helping.startsWith('No stud is bare'))
  sim.build.remove(wrong)
  put(last, spec.key[path[last]])
  assert.ok(floor.solved && sim.terrain.solved.has(floor.key))
  assert.deepEqual([quest.state, quest.left, quest.keys.reward], ['ready', 0, 'volcano-island/odell/reward'])
  assert.deepEqual([poured(), floor.right, told.at(-1)], ['abcdefghi', 640, 'solved'])
  assert.deepEqual(
    told.filter(t => t !== 'solved').sort(),
    letters.map(l => `linked ${l}`),
    'each once',
  )
  for (const p of floor.pairs)
    assert.deepEqual(
      p.way,
      [...path].flatMap((c, n) => (c === letters[p.n] ? [n] : [])),
    )
  // What is poured ends level with the quay.
  const laid = [...sim.build.parts.values()].filter(p => !p.kept && p.def.id === spec.tile)
  assert.equal(laid.length, 40)
  for (const p of laid) assert.ok(Math.abs(p.links[0].pos.y + def(spec.tile!).h * PLATE - QUAY) < 1e-6)

  // The molds flare in their turn first, and then the gate goes.
  run(sim, BURST - 0.1)
  assert.equal(door.open, 0)
  run(sim, 0.1 + door.seconds / 2)
  assert.ok(Math.abs(door.open - 0.5) < 0.02 && way() < 6, 'half way down it is still in the way')
  run(sim, door.seconds / 2 + 0.1)
  assert.deepEqual([door.open, way()], [1, Infinity])
  // Its top is under the bed of the channel, which is 2.7 m down.
  assert.ok(footAt(door) + door.size[1] < -2.9)
  // Taking a tile out again shuts nothing.
  sim.build.remove(laid[0])
  run(sim, 0.5)
  assert.deepEqual([floor.solved, [door.open], poured().length], [true, [1], 8])
})
