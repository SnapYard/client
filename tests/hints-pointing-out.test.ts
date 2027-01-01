// The messages that point something out, which wait until the building is done.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PerspectiveCamera, Vector3 } from 'three'
import { Game, pilot, said, Show, ui, yard } from './prompts.ts'

/** Somebody on foot with an eagle before them in the sky, and whatever the game has just said. */
function sighting() {
  const camera = new PerspectiveCamera(60, 16 / 9, 0.1, 500),
    eagle: { pos: Vector3 } | null = { pos: new Vector3(0, 12, -60) },
    game = {
      playing: true,
      building: true,
      driver: { machine: null as object | null },
      // The ghost of a piece is showing where it would go.
      builder: { snap: { action: 'place' } as { action: string } | null },
      eye: new Vector3(),
      stage: { camera },
      // Nobody watches a companion.
      view: { pet: { on: false } },
      sim: { character: {}, homeward: { here: false }, eagles: { nearest: () => ({ away: 60, eagle: game.eagle }) } },
      eagle: eagle as typeof eagle | null,
      pointOut: Game.prototype.pointOut,
    },
    show = Object.assign(Object.create(Show.prototype), { game }) as { notice(m: null): void }
  camera.updateMatrixWorld()
  said.length = 0
  ui.toasting = false
  return { game, look: () => show.notice(null) }
}
test('an eagle is not pointed out to somebody who is fitting a piece, and is as soon as they look up from it', () => {
  const { game, look } = sighting()
  look()
  assert.deepEqual(said, [])
  // Nor over a message that is up. Still in building mode: a new player starts in it, and has to hear of it too.
  game.builder.snap = null
  ui.toasting = true
  look()
  assert.deepEqual(said, [])
  ui.toasting = false
  look()
  look()
  assert.deepEqual(said, ['A giant eagle! Get above it and land on its back to ride it'], 'once')
  // A piece that is only shown to say why it cannot go there holds nothing back either: over the sea one is looking around.
  const { game: other, look: again } = sighting()
  other.builder.snap = { action: 'none' }
  again()
  assert.equal(said.length, 1)
})
test('in a seat nobody is building, and an eagle that has gone by then is not spoken of', () => {
  const { game, look } = sighting()
  game.driver.machine = {}
  assert.equal(game.pointOut('Volcano Island', 3), true)
  game.driver.machine = null
  game.eagle = null
  look()
  game.building = false
  look()
  assert.deepEqual(said, ['Volcano Island'])
})
test('where to sail is said to somebody at the start who is not fitting a piece, and once', () => {
  const { game, sim } = yard(),
    voyage = game.voyage as { greet(land: undefined, quiet: boolean): void },
    way = ['Sail to Volcano Island · M for the map']
  said.length = 0
  sim.character.pos.set(3, sim.terrain.heightAt(3, 3), 3)
  game.builder.snap = { action: 'place' } as never
  voyage.greet(undefined, true)
  assert.deepEqual(said, [], 'fitting a piece')
  game.builder.snap = null
  voyage.greet(undefined, true)
  voyage.greet(undefined, true)
  assert.deepEqual(said, way)
  // Whoever has walked off by the time they stop is not sent back to be told.
  const { game: other, sim: world } = yard(),
    later = other.voyage as typeof voyage
  other.builder.snap = { action: 'place' } as never
  later.greet(undefined, true)
  world.character.pos.set(60, 2, 60)
  other.builder.snap = null
  later.greet(undefined, true)
  assert.deepEqual(said, way)
})
test('whoever has taken up a piece or a seat hears of sailing at the pier or in a boat, never in an aircraft', () => {
  const { game, sim, stand, hold, m } = pilot('plane'),
    voyage = game.voyage as { greet(land: undefined, quiet: boolean): void },
    way = ['Sail to Volcano Island · M for the map'],
    start = () => sim.character.pos.set(3, sim.terrain.heightAt(3, 3), 3)
  said.length = 0
  // A piece is in hand from the first moment, and the last one is put away beside the aircraft that it built.
  start()
  hold(true)
  voyage.greet(undefined, false)
  hold(false)
  voyage.greet(undefined, true)
  assert.deepEqual(said, [], 'at the start, after building')
  game.driver.machine = m()
  voyage.greet(undefined, true)
  stand('pier')
  voyage.greet(undefined, true)
  assert.deepEqual(said, [], 'in an aircraft, wherever it is')
  game.driver.machine = null
  start()
  voyage.greet(undefined, true)
  assert.deepEqual(said, [], 'after getting out of it')
  stand('pier')
  voyage.greet(undefined, true)
  voyage.greet(undefined, true)
  assert.deepEqual(said, way, 'on the pier, once')
  // Somebody who sat in a car first, and comes to the pier in a boat.
  const { game: other, sim: sea, stand: put, car, piece } = yard(),
    later = other.voyage as typeof voyage
  other.driver.machine = sea.vehicles.machineOf(car('seat'))!
  later.greet(undefined, true)
  put('alongside')
  later.greet(undefined, true)
  assert.deepEqual(said, way, 'a car is no boat')
  other.driver.machine = sea.vehicles.machineOf(piece('seat'))!
  later.greet(undefined, true)
  assert.deepEqual(said, [...way, ...way], 'in a boat beside the pier')
})
