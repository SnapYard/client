// The first steps of somebody new on an island with a mountain at sea: the box is there in a boat as anywhere, and where there is to
// sail is said as on any island. Only the mountain is not spoken of until they are done.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Machine } from '../src/core/vehicle.ts'
import { HOME } from '../src/core/island.ts'
import { said, yard } from './prompts.ts'

const page = (await import('../src/game/page.ts')) as unknown as {
    ISLAND: { sanctuary?: object }
    map: { tracking?: boolean }
  },
  { FirstSteps } = await import('../src/game/first-steps.ts'),
  { VoyageGate } = await import('../src/game/sanctuary.ts'),
  { SettingOut } = await import('../src/game/setting-out.ts'),
  site = HOME.sanctuary!,
  LATER = 'Open the map with M and choose Go to pier to set sail.',
  FIRST = 'Sail to Volcano Island · M for the map'

test('the box is there in a boat, on a berth and at sea', () => {
  const { sim, game, stand, piece } = yard(),
    g = Object.assign(game, {
      board: { on: false },
      dressing: { mirror: null },
      homeward: { busy: false },
      sanctuary: Object.assign(Object.create(VoyageGate.prototype), { site, g: game, traveler: { open: false } }),
    }),
    box = Object.assign(Object.create(FirstSteps.prototype), { g }) as { hidden: boolean }
  stand('ashore')
  assert.equal(box.hidden, false, 'ashore')
  stand('alongside')
  g.driver.machine = sim.vehicles.machineOf(piece('seat')) as Machine
  assert.ok(g.driver.machine.marine.length, 'it is a boat')
  assert.equal(box.hidden, false, 'at the pier')
  sim.character.pos.x += 120
  assert.equal(box.hidden, false, 'at sea')
})

test('where there is to sail is said during the first steps, and the mountain once they are over', () => {
  const { sim, game } = yard(),
    steps = { teaching: true },
    out = new SettingOut(Object.assign(game, { firstSteps: steps }) as never),
    pier = sim.terrain.piers.find(p => !p.land)!,
    tell = () => out.tell(true, pier, () => false)
  page.ISLAND.sanctuary = site
  page.map.tracking = false
  said.length = 0
  sim.character.pos.set(3, 4, 3)
  tell()
  tell()
  assert.deepEqual(said, [FIRST], 'at the first steps')
  // Even one who has asked the map for the way there is not told of it by us.
  page.map.tracking = true
  tell()
  assert.deepEqual(said, [FIRST])
  // They drive off, get out somewhere, and are done.
  game.driver.machine = {} as Machine
  tell()
  game.driver.machine = null
  sim.character.pos.set(60, 4, 60)
  steps.teaching = false
  tell()
  tell()
  assert.deepEqual(said, [FIRST, LATER], 'and then the mountain, once')
  // Whoever had finished before hears of the mountain alone.
  const old = new SettingOut(game as never)
  sim.character.pos.set(3, 4, 3)
  old.tell(true, pier, () => false)
  old.tell(true, pier, () => false)
  assert.deepEqual(said, [FIRST, LATER, LATER])
  delete page.ISLAND.sanctuary
  delete page.map.tracking
})
