// Who has the compass on an island with a mountain at sea: whatever somebody is doing comes first, as it did before there was a mountain.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Machine } from '../src/core/vehicle.ts'
import { HOME } from '../src/core/island.ts'
import { said, ui, yard } from './prompts.ts'

const page = (await import('../src/game/page.ts')) as unknown as { map: { tracking?: boolean; asked?: boolean } },
  { VoyageGate } = await import('../src/game/sanctuary.ts'),
  FORGE = 'Sail in through the arch',
  MOUNTAIN = HOME.sanctuary!.name

/** A skipper out of Green Isle with the mountain followed, as it is by default. `at` says what the compass reads somewhere. */
function skipper() {
  const { sim, game, piece } = yard(),
    g = Object.assign(game, { yaw: 0, firstSteps: { teaching: false }, rigging: { guide: () => false } }),
    gate = Object.assign(Object.create(VoyageGate.prototype), { site: HOME.sanctuary, g, returning: false }),
    voyage = Object.assign(game.voyage as object, { g: Object.assign(g, { sanctuary: gate }) }) as unknown as {
      compass: object
      folk: object[]
      havens: { known: Set<string> }
      passage: { pass(p: object, land: unknown): void }
      point(land: unknown, m: Machine | null): void
    },
    boat = sim.vehicles.machineOf(piece('seat')) as Machine,
    { offshore, piers } = sim.terrain,
    forge = offshore[0],
    compass = { root: { hidden: true }, name: '', set: (name: string) => void ((compass.name = name), (compass.root.hidden = false)) } // prettier-ignore
  voyage.compass = compass
  page.map.tracking = true
  page.map.asked = false
  said.length = 0
  ui.toasting = false
  const home = piers.find(p => !p.land)!
  return {
    voyage,
    forge,
    home,
    at(x: number, z: number, m: Machine | null = boat) {
      const c = sim.character
      c.pos.set(x, m ? 1 : 4, z)
      g.driver.machine = m
      compass.root.hidden = true
      compass.name = ''
      const land =
        Math.hypot(x - forge.x, z - forge.z) < 110 || Math.hypot(x - forge.pier!.x, z - forge.pier!.z) < 13
          ? forge
          : undefined
      voyage.passage.pass(c.pos, land)
      voyage.point(land, m)
      return compass.name
    },
  }
}

test("the forge's call has the compass and the line, and the mountain has it again afterwards", () => {
  const { at, forge, home, voyage } = skipper(),
    key = `${forge.spec.id}/forge-hall`
  assert.equal(at(home.x + 20, home.z), MOUNTAIN, 'setting out')
  // Off the arch, from where its entrance can be seen, though not yet close to the island.
  const hall = at(forge.x + 165, forge.z + 3)
  assert.notEqual(hall, MOUNTAIN)
  assert.ok(hall)
  assert.ok(said.at(-1)?.startsWith(hall) && said.at(-1)!.endsWith(FORGE), `${said}`)
  assert.equal(at(forge.x + 105, forge.z - 30), hall, 'and closer by')
  // They have been in, and are out on another voyage from home.
  voyage.havens.known.add(key)
  at(home.x + 5, home.z)
  assert.equal(at(home.x + 60, home.z), MOUNTAIN)
  assert.equal(said.length, 1, 'said once')
})
test('whoever out here has asked for something comes before the mountain', () => {
  const { at, home, voyage } = skipper()
  voyage.folk = [{ guide: () => true }]
  assert.equal(at(home.x + 20, home.z), '')
  voyage.folk = []
  assert.equal(at(home.x + 20, home.z), MOUNTAIN)
})
test('from a destination the way is home and the next thing to find, unless they have asked the map for the mountain', () => {
  const { at, forge, home, voyage } = skipper(),
    pier = forge.pier!
  voyage.havens.known.add(`${forge.spec.id}/forge-hall`)
  assert.equal(at(pier.x + 4, pier.z + 6), 'Green Isle', 'at its pier')
  assert.equal(at(pier.x - 60, pier.z - 40), 'Green Isle', 'and on the way back')
  const find = at(forge.x - 40, forge.z, null)
  assert.notEqual(find, MOUNTAIN, 'on foot there')
  page.map.asked = true
  assert.equal(at(pier.x - 60, pier.z - 40), MOUNTAIN, 'asked for')
  assert.equal(at(forge.x - 40, forge.z, null) || MOUNTAIN, find || MOUNTAIN, 'but never over what there is to find')
  // At home again it is as it was.
  page.map.asked = false
  at(home.x + 5, home.z)
  assert.equal(at(home.x + 40, home.z), MOUNTAIN)
})
