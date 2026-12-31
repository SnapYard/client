// The door that the temple’s wall opens: when it does, and that it shuts on nobody.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import { act } from '../src/core/act.ts'
import { stock } from '../src/core/pit.ts'
import { BURST } from '../src/core/puzzles/pairs.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import { OPENING } from '../src/core/terrain/doors.ts'
import { run } from './help.ts'
import { again, click, copy, fill, fresh, KEY, missing, opened, PIECES, STUDS, visitor, way, X, Z } from './sun-wall.ts'

await RAPIER.init()

test('the right colors solve it and open the door for good, and a wrong one does not', () => {
  const sim = fresh(),
    { build, terrain, puzzles } = sim,
    [door] = terrain.doors,
    [last, ...rest] = missing()
  assert.ok(Math.abs(way(sim) - 2.05) < 0.02, `the door is shut: ${way(sim)}`)
  let right = 0
  for (const one of rest) {
    fill(sim, [one])
    right += one[4]
    assert.equal(puzzles.list[0].right, right)
  }
  const wrong = act(sim, visitor, click(sim, last[0], 'Red', last[2], last[3])).parts![0]
  run(sim, 0.5)
  assert.deepEqual([puzzles.list[0].right, terrain.solved.size, door.open], [right, 0, 0])
  assert.equal(act(sim, visitor, { do: 'remove', id: wrong.id }).why, '')
  sim.step()
  // The right color on every stud is not enough: a piece with no groove leaves its pair dark, and the wall unsolved.
  const plain = act(sim, visitor, click(sim, 'brick-2x2', last[1], last[2], last[3])).parts![0]
  run(sim, 0.5)
  assert.deepEqual([puzzles.list[0].right, terrain.solved.size, door.open], [STUDS, 0, 0])
  assert.equal(puzzles.list[0].pairs.filter(p => p.snag !== undefined).length, 1)
  assert.equal(act(sim, visitor, { do: 'remove', id: plain.id }).why, '')
  sim.step()
  fill(sim, [last])
  assert.ok(puzzles.list[0].solved && terrain.solved.has(KEY))
  run(sim, BURST + OPENING / 2)
  assert.ok(Math.abs(door.open - 0.5) < 0.02 && way(sim) < 3, 'half way it is still in the way')
  run(sim, OPENING / 2 + 0.1)
  assert.deepEqual([door.open, way(sim)], [1, Infinity])

  // Somebody walks over the top of it into the vault, and is never caught: on up the two steps of the tablet's dais.
  const c = sim.character
  c.teleport(new Vector3(X - 2.1, 16.3, Z + 21))
  sim.input.z = 1
  run(sim, 1.25)
  assert.ok(c.pos.z > Z + 25 && Math.abs(c.pos.y - 16.24) < 0.15, `over the door at ${c.pos.z - Z}, ${c.pos.y}`)
  run(sim, 1.75)
  sim.input.z = 0
  assert.ok(c.pos.z > Z + 28 && Math.abs(c.pos.y - 16.54) < 0.15, `at ${c.pos.z - Z}, ${c.pos.y}`)

  const id = [...build.parts.values()].find(p => !p.kept)!.id
  assert.equal(act(sim, visitor, { do: 'remove', id }).why, '')
  sim.step()
  assert.ok(puzzles.list[0].right < STUDS && puzzles.list[0].solved && door.open === 1)

  const later = fresh(false)
  later.build.load(copy(build.save()))
  assert.equal(later.terrain.doors[0].open, 1, 'open already')
  later.step()
  assert.ok(later.puzzles.list[0].solved && way(later) === Infinity)

  // Starting over, with nobody inside: it rises again in its own time.
  c.teleport(new Vector3(X - 2.1, 16.3, Z + 18))
  build.clear()
  stock(sim)
  run(sim, OPENING / 2)
  assert.deepEqual([build.parts.size, puzzles.list[0].right, puzzles.list[0].solved], [PIECES, 0, false])
  assert.ok(Math.abs(door.open - 0.5) < 0.02, `half shut: ${door.open}`)
  run(sim, OPENING / 2 + 0.1)
  assert.equal(door.open, 0)
  assert.ok(Math.abs(way(sim) - 2.05) < 0.02, 'shut again')
  assert.deepEqual([build.save().solved, build.save().ajar], [undefined, undefined])
})

test('starting over does not shut the door on somebody inside, and it shuts once they are out', () => {
  const { sim, c, door } = opened(4)
  again(sim)
  run(sim, OPENING * 2)
  assert.deepEqual([door.open, sim.puzzles.list[0].solved, way(sim)], [1, false, Infinity], 'waits')
  // A save made now has it open too, and it is still nobody's trap.
  const later = fresh(false)
  later.build.load(copy(sim.build.save()))
  later.character.teleport(c.pos)
  run(later, 1)
  assert.deepEqual([later.terrain.doors[0].open, later.terrain.solved.size], [1, 0])

  // Out they walk. Until they are off the slot it does not stir, and nothing throws them.
  let high = 0,
    fast = 0,
    early = false
  sim.input.z = -1
  run(sim, 2, () => {
    high = Math.max(high, c.pos.y)
    fast = Math.max(fast, Math.abs(c.vel.y))
    if (door.open < 1 && c.pos.z > Z + 23.3 - 0.5) early = true
  })
  sim.input.z = 0
  assert.ok(!early && c.pos.z < Z + 22 && high < 16.45 && fast < 2, `${c.pos.z - Z}, ${high}, ${fast}`)
  run(sim, OPENING)
  assert.deepEqual([door.open, sim.build.save().ajar], [0, undefined])
  assert.ok(way(sim) < 2.1, 'shut behind them')
  run(sim, OPENING)
  assert.equal(door.open, 0, 'and stays shut')
})

test('a door that is shutting goes down again for whoever steps over it, and never lifts or throws them', () => {
  const { sim, c, door } = opened(0)
  again(sim)
  run(sim, 2)
  assert.equal(door.open, 1, 'somebody stands over the slot')
  // One step back into the hall and it comes up. Then they run at it while it is still low enough to climb.
  c.teleport(new Vector3(X - 2.1, 16.3, Z + 23.3 - 0.75))
  run(sim, 0.06)
  assert.ok(door.open < 1 && door.open > 0.97)
  let high = 0
  sim.input.z = 1
  sim.input.run = true
  run(sim, 0.8, () => (high = Math.max(high, c.pos.y)))
  sim.input.z = 0
  sim.input.run = false
  assert.ok(c.pos.z > Z + 24 && high < 16.7, `got through at ${c.pos.z - Z}, ${high} m up`)
  run(sim, OPENING)
  assert.equal(door.open, 1)
  // Against its face, it goes on up past them.
  c.teleport(new Vector3(X - 2.1, 16.3, Z + 23.3 - 1.2))
  run(sim, 2)
  sim.input.z = 1
  run(sim, OPENING)
  sim.input.z = 0
  assert.equal(door.open, 0)
  assert.ok(c.pos.z < Z + 23 && c.pos.y < 16.4, 'they are left outside')
  // On the roof over the vault nobody is inside.
  sim.terrain.solve([KEY], true)
  c.teleport(new Vector3(X - 2.1, 24, Z + 27))
  sim.terrain.solve([])
  sim.terrain.moveDoors(1, [c])
  assert.ok(door.open < 1)
})

test('a door that is made and dropped with the land keeps its state', () => {
  const sim = new Sim(RAPIER, new Terrain('desert')),
    { terrain } = sim,
    solid = terrain.solid.size
  terrain.solve([KEY, 'sunstone-temple/nothing', 'x'])
  assert.deepEqual([...terrain.solved], [KEY])
  terrain.solve([])
  terrain.ensure(X, Z + 23, 10)
  sim.step()
  assert.ok(way(sim) < 2.1)
  for (let i = 0; i < 500; i++) terrain.ensure(0, 0, 10)
  terrain.trim(1)
  sim.step()
  assert.equal(way(sim), Infinity)
  assert.ok(terrain.solid.size <= solid + 5)
  terrain.solve([KEY], true)
  terrain.ensure(X, Z + 23, 10)
  sim.step()
  assert.equal(way(sim), Infinity, 'open when it comes back')
  terrain.solve([], true)
  sim.step()
  assert.ok(way(sim) < 2.1)
})
