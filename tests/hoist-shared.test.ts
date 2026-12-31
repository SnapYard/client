// A hoist in an older save, and in a world with several players in it.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Quaternion, Vector3 } from 'three'
import type { SaveData } from '../src/core/build.ts'
import { stock } from '../src/core/pit.ts'
import { LASTS, NOT_TRAY, WAIT } from '../src/core/puzzles/rig.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import { run } from './help.ts'
import { AX, AZ, BERTH, BIG, door, FLOOR, kept, SMALL, STONE } from './hoisting.ts'
import { CRATE, hoist, lay, placing, PLANK, pull, RAISES, rock, SHUTTER, TILTS } from './rigs.ts'
import { world } from './worlds.ts'

await RAPIER.init()

test('a world saved with the wall of winds solved has the shutter up, and what is left of the wall is cleared away', () => {
  const old = new Sim(RAPIER, new Terrain('island', [rock]))
  // As it stood then: pieces of the wall that nobody can take, a tile of somebody's on them, and no rails yet.
  const at = new Vector3(AX - 0.875, FLOOR, AZ - 38.15),
    quat = new Quaternion(),
    stone = old.build.place('brick-2x4', 4, { pos: at, quat }, null, 'ground')!,
    tile = old.build.place('tile-2x2', 2, { pos: at.clone().setY(FLOOR + 0.42), quat }, null),
    mine = old.build.place('brick-2x4', 5, { pos: at.clone().setX(AX + 2.975), quat }, null, 'ground')
  assert.ok(stone && tile && mine)
  stone.kept = true
  const save = { ...(JSON.parse(JSON.stringify(old.build.save())) as SaveData), solved: ['kestrel-rock/wind-wall'] }
  const s = new Sim(RAPIER, new Terrain('island', [rock]))
  s.build.load(save)
  assert.deepEqual([...s.terrain.solved], [SHUTTER])
  assert.deepEqual(stock(s, [rock.id, 'kestrel-rock/wind-wall']).sort(), [rock.id, CRATE, PLANK, SHUTTER].sort())
  run(s, 0.3)
  assert.equal(door(s, SHUTTER).open, 1, 'the shutter is up')
  assert.ok(hoist(s, SHUTTER).solved && s.berths.open(s.berths.of(BERTH)!))
  assert.equal(s.terrain.fresh.size, 0, 'and that is no news')
  assert.deepEqual(
    [...s.build.parts.values()].filter(p => !p.kept).map(p => [p.def.id, p.color]),
    [['brick-2x4', 5]],
    'what they built themselves stands, and the wall has gone with what was on it',
  )
  assert.equal(kept(s), 6, 'the crate and the plank have their rails, and the shutter needs none')
  // Saved again, it is solved under its own name.
  assert.deepEqual(s.build.save().solved, [SHUTTER])
})

test('a guest pulls the lever as the host does: everybody sees the same, and a late guest finds it up', async () => {
  const w = await world(1, 'island', 3, h => {
      h.sim.terrain.ensure(AX + 10, AZ - 50, 80)
      stock(h.sim)
    }),
    [bo] = w.players,
    host = w.h.sim,
    rigs = () => [host, bo.sim].map(s => hoist(s, SHUTTER).rig),
    lever = hoist(host, SHUTTER).rig.lever
  bo.sim.terrain.ensure(AX + 10, AZ - 50, 80)
  bo.sim.character.teleport(new Vector3(lever.x, FLOOR + 0.2, lever.z + 0.9))
  w.run(1)
  // Bo builds on the rail, and is refused what the host refuses.
  assert.equal(await w.ask(bo, placing(bo.sim, SHUTTER, ['brick-1x1', 3])), NOT_TRAY)
  for (const l of TILTS) assert.equal(await w.ask(bo, placing(bo.sim, SHUTTER, l)), '')
  w.run(0.5)
  assert.deepEqual(
    rigs().map(r => [r.on.length, r.lift, r.left]),
    [0, 1].map(() => [3, 1915, { [BIG]: 1, [SMALL]: 3, [STONE]: 0 }]),
  )
  assert.equal(await w.ask(bo, { do: 'pull', rig: SHUTTER }), '')
  assert.deepEqual(
    rigs().map(r => [r.play?.outcome, r.play?.lift, r.play?.lifted.length]),
    [0, 1].map(() => ['tilt', 1915, 3]),
  )
  assert.equal(await w.ask(bo, { do: 'pull', rig: SHUTTER }), WAIT)
  w.run(LASTS.tilt)
  // The host puts it right and pulls.
  lay(host, SHUTTER, RAISES)
  w.run(0.5)
  assert.equal(pull(host, SHUTTER), '')
  w.run(1)
  assert.deepEqual(
    [host, bo.sim].map(s => [hoist(s, SHUTTER).solved, hoist(s, SHUTTER).rig.play?.outcome, kept(s)]),
    [0, 1].map(() => [true, 'up', kept(host)]),
  )
  assert.equal(
    hoist(bo.sim, SHUTTER).rig.play!.lifted.filter(l => l.spread).length,
    1,
    'the balloon that Bo saw full goes up full',
  )
  assert.deepEqual([...bo.sim.terrain.fresh], [SHUTTER])
  w.run(12)
  assert.deepEqual(
    [host, bo.sim].map(s => door(s, SHUTTER).open),
    [1, 1],
  )
  // Cy comes when it is all over.
  const cy = await w.join('Cy')
  w.run(1)
  assert.deepEqual(
    [hoist(cy.sim, SHUTTER).solved, door(cy.sim, SHUTTER).open, cy.sim.terrain.fresh.size, kept(cy.sim)],
    [true, 1, 0, kept(host)],
  )
  assert.equal(hoist(cy.sim, SHUTTER).rig.play, null, 'and sees no lifting pieces let go')
})
