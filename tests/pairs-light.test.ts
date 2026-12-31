// The light of a pair that is linked, and the door that waits for it.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import type { SaveData } from '../src/core/build.ts'
import { stock } from '../src/core/pit.ts'
import { BURST } from '../src/core/puzzles/pairs.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import { arrival, CALM, RAYS, raysOf, runAt, runTime, stoneLight, surge } from '../src/render/world/pairs/timing.ts'
import { cellsOf, fresh, lay, letters, put, spec, X, Z } from './pairs.ts'
import { world } from './worlds.ts'

await RAPIER.init()

test('a stone smolders until its pair is linked, blazes when the light is there, and then shines steadily', () => {
  const { sim, wall: w } = fresh(),
    [pair] = w.pairs
  assert.ok(stoneLight(w, pair, 0, sim.time) < 0.2)
  for (const n of cellsOf('o')) put(sim, n, 'Orange')
  const there = runTime(pair.way!.length),
    at = (end: 0 | 1, t: number) => stoneLight(w, pair, end, pair.since + t)
  assert.ok(at(0, 0.3) > 1.4 && at(1, 0.3) < 0.6, 'the first one before the light sets off')
  assert.ok(at(1, there + 0.2) > 1.4, 'the second when it arrives')
  for (const end of [0, 1] as const)
    for (let t = 8; t < 30; t += 0.1)
      assert.ok(Math.abs(at(end, t) - 1) < 0.1 && Math.abs(at(end, t + 0.1) - at(end, t)) < 0.02)
  assert.deepEqual([runAt(9, -1), runAt(9, there + 1)], [0, 1])
  for (const end of [0, 1] as const) {
    const from = pair.since + arrival(pair.way!.length, end)
    assert.deepEqual([raysOf(pair, end, from - 0.01), raysOf(pair, end, from + RAYS + 0.01)], [-1, -1])
    assert.ok(Math.abs(raysOf(pair, end, from + RAYS / 2) - 0.5) < 1e-6)
  }
  assert.ok(surge(-1) === 0 && surge(CALM) < 0.4 && surge(1e9) === surge(CALM))
})

test('the door waits for the light to burst, for everybody, and is open at once where it was solved before', async () => {
  const all = (sim: Sim, but = -1) => {
      for (const c of letters) for (const n of cellsOf(c)) if (n !== but) put(sim, n, spec.key[c])
    },
    w = await world(1, 'desert', 3, h => {
      h.sim.terrain.ensure(X + 12, Z + 20, 16)
      stock(h.sim)
      all(h.sim, 1)
    }),
    [bo] = w.players,
    doors = () => [w.h, bo].map(p => p.sim.terrain.doors[0].open)
  bo.sim.character.teleport(new Vector3(X + 12, 16.3, Z + 19))
  w.run(0.5)
  assert.equal(await w.ask(bo, lay(1, 'Blue')), '')
  const since = (p: { sim: Sim }) => p.sim.time - p.sim.puzzles.list[0].solvedAt
  assert.ok(w.h.sim.puzzles.list[0].solved && since(bo) < 1 && since(w.h) < 1)
  // Each by the clock of their own world, since it was solved there.
  while (Math.max(since(w.h), since(bo)) < BURST - 0.1) w.run(1 / 60)
  assert.deepEqual(doors(), [0, 0], 'still shut')
  const cy = await w.join('Cy')
  assert.equal(cy.sim.terrain.doors[0].open, 1, 'open for somebody who comes in the middle of it')
  w.run(0.5)
  const [a, b] = doors()
  assert.ok(a > 0 && b > 0 && a < 0.3 && Math.abs(a - b) < 0.05, `together: ${a}, ${b}`)

  const { sim } = fresh(s => all(s))
  assert.equal(sim.puzzles.list[0].solved, true)
  const later = new Sim(RAPIER, new Terrain('desert'))
  later.build.load(JSON.parse(JSON.stringify(sim.build.save())) as SaveData)
  assert.equal(later.terrain.doors[0].open, 1)
  later.step()
  assert.equal(later.terrain.doors[0].open, 1)
})

test('what a world is found with has not just happened', () => {
  const { sim } = fresh(s => cellsOf('o').forEach(n => put(s, n, 'Orange'))),
    save = JSON.parse(JSON.stringify(sim.build.save())) as SaveData,
    later = new Sim(RAPIER, new Terrain('desert')),
    told: string[] = []
  later.puzzles.listeners.push(e => told.push(e.type))
  later.build.load(save)
  later.step()
  const [pair] = later.puzzles.list[0].pairs
  assert.ok(pair.way && pair.since < -1e6 && !told.length)
})
