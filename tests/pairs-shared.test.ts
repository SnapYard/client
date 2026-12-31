// The wall of pairs in a world with several players in it.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Vector3 } from 'three'
import { colorIndex } from '../src/core/catalog.ts'
import { stock } from '../src/core/pit.ts'
import { middleOf } from '../src/core/puzzles/pairs.ts'
import { cellsOf, lay, letters, linked, put, spec, wall, X, Z } from './pairs.ts'
import { world } from './worlds.ts'

test('everybody in a shared world sees a pair link, break and the wall solved, with no message about it', async () => {
  const w = await world(1, 'desert', 3, h => {
      h.sim.terrain.ensure(X + 4, Z + 20, 16)
      stock(h.sim)
      h.sim.step()
      for (const c of 'owsytr') for (const n of cellsOf(c)) if (n !== cellsOf('o')[0]) put(h.sim, n, spec.key[c])
      for (const n of cellsOf('b').slice(1)) put(h.sim, n, 'Blue')
    }),
    [bo] = w.players,
    told = [w.h, bo].map(p => {
      const list: string[] = []
      p.sim.puzzles.listeners.push(e => list.push(e.type === 'solved' ? e.type : `${e.type} ${letters[e.pair.n]}`))
      return list
    })
  bo.sim.character.teleport(new Vector3(X + 8, 16.3, Z + 17))
  w.run(0.5)
  assert.deepEqual([linked(w.h.sim), linked(bo.sim), ...told.flat()], ['wsytr', 'wsytr'])
  assert.equal(await w.ask(bo, lay(cellsOf('o')[0], 'Orange')), '')
  w.run(0.3)
  assert.deepEqual(told, [['linked o'], ['linked o']])
  assert.deepEqual(bo.sim.puzzles.list[0].pairs[0].way, w.h.sim.puzzles.list[0].pairs[0].way)
  const gone = [...w.h.sim.build.parts.values()].find(p => !p.kept && p.color === colorIndex('White'))!
  assert.equal(await w.ask(bo, { do: 'remove', id: gone.id }), '')
  w.run(0.3)
  assert.deepEqual(told[1], ['linked o', 'unlinked w'])
  const n = cellsOf('w').find(c => {
    const [i, j] = middleOf(spec, c)
    return wall.spot(i, j, 0.14).distanceTo(gone.links[0].pos) < 0.05
  })!
  assert.equal(await w.ask(bo, lay(n, 'White')), '')
  assert.equal(await w.ask(bo, lay(cellsOf('b')[0], 'Blue')), '')
  w.run(0.3)
  assert.deepEqual(told[0], ['linked o', 'unlinked w', 'linked w', 'linked b', 'solved'])
  assert.deepEqual(told[1], told[0])
  // Somebody who comes now finds it so, and nothing happens for them.
  const cy = await w.join('Cy')
  assert.ok(cy.sim.puzzles.list[0].solved && linked(cy.sim) === 'owsytrb')
  assert.ok(cy.sim.puzzles.list[0].pairs.every(p => p.since < -1e6) && cy.sim.puzzles.list[0].solvedAt < -1e6)
})
