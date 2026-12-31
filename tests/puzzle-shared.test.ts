// The temple’s wall and its door in a world with several players in it.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Vector3 } from 'three'
import { stock } from '../src/core/pit.ts'
import { BURST } from '../src/core/puzzles/pairs.ts'
import { OPENING } from '../src/core/terrain/doors.ts'
import { isPatch } from '../src/net/messages.ts'
import { again, click, fill, fresh, KEPT, missing, PIECES, STUDS, X, Z } from './sun-wall.ts'
import { same, world } from './worlds.ts'

test('a guest sees the puzzle, is refused its pieces, and finishes it for everybody', async () => {
  const [last, ...rest] = missing(),
    w = await world(1, 'desert', 3, h => {
      h.sim.terrain.ensure(X + 4, Z + 20, 16)
      stock(h.sim)
      h.sim.step()
      fill(h.sim, rest)
    }),
    [bo] = w.players
  bo.sim.character.teleport(new Vector3(X + 6, 16.3, Z + 17))
  w.run(0.5)
  same(w.h.sim, bo.sim)
  assert.equal([...bo.sim.build.parts.values()].filter(p => p.kept).length, PIECES)
  assert.deepEqual([bo.sim.puzzles.list[0].right, bo.sim.puzzles.list[0].solved], [STUDS - last[4], false])
  const kept = [...bo.sim.build.parts.values()].find(p => p.kept)!
  assert.equal(await w.ask(bo, { do: 'remove', id: kept.id }), KEPT)
  assert.equal(await w.ask(bo, { do: 'unground', at: [kept.id, 0] }), KEPT)
  assert.equal(await w.ask(bo, click(bo.sim, last[0], last[1], last[2], last[3], last[5])), '')
  assert.ok(w.h.sim.puzzles.list[0].solved && bo.sim.puzzles.list[0].solved)
  w.run(BURST)
  assert.ok(bo.sim.terrain.doors[0].open > 0 && bo.sim.terrain.doors[0].open < 0.5, 'it sinks for the guest too')
  w.run(OPENING)
  assert.deepEqual([w.h.sim.terrain.doors[0].open, bo.sim.terrain.doors[0].open], [1, 1])
  const cy = await w.join('Cy')
  assert.ok(cy.sim.puzzles.list[0].solved && cy.sim.terrain.doors[0].open === 1, 'open before they came')
  // Starting over reaches them all, and shuts nobody in: Bo is in the vault.
  const doors = () => [w.h, bo, cy].map(p => p.sim.terrain.doors[0].open)
  bo.sim.character.teleport(new Vector3(X - 2.1, 16.3, Z + 28))
  w.run(0.5)
  again(w.h.sim)
  w.run(OPENING * 1.5)
  same(w.h.sim, bo.sim)
  assert.ok([w.h, bo, cy].every(p => !p.sim.puzzles.list[0].solved))
  assert.deepEqual(doors(), [1, 1, 1])
  const di = await w.join('Di')
  assert.equal(di.sim.terrain.doors[0].open, 1, 'and open for somebody who comes now')
  bo.sim.input.z = -1
  w.run(2.2)
  bo.sim.input.z = 0
  assert.ok(bo.sim.character.pos.z < Z + 22, 'walked out')
  w.run(OPENING / 4)
  assert.ok(Math.max(...doors()) - Math.min(...doors()) < 0.1 && doors()[0] < 1, `together: ${doors()}`)
  w.run(OPENING)
  assert.deepEqual([...doors(), di.sim.terrain.doors[0].open], [0, 0, 0, 0])
})

test('what comes over the wire about a puzzle is checked', () => {
  const sim = fresh(),
    patch = () => ({ ...sim.build.describe(sim.build.parts.values()), ...sim.terrain.told })
  assert.ok(isPatch(patch()))
  assert.ok(!isPatch({ ...patch(), solved: [3] }) && !isPatch({ ...patch(), solved: 'x' }))
  assert.ok(isPatch({ ...patch(), ajar: ['x'] }) && !isPatch({ ...patch(), ajar: [3] }))
  const odd = patch()
  ;(odd.parts[0] as { kept?: unknown }).kept = 'yes'
  assert.ok(!isPatch(odd))
})
