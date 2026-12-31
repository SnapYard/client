// The row of keys that a builder on foot sees: on land, on a pier, in the water and in the air.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { inSlip } from '../src/core/boatyard.ts'
import { CAR_SPOT } from '../src/core/starter.ts'
import { slip } from '../src/core/terrain/offshore.ts'
import { run } from './help.ts'
import { device, NUDGE, Rigging, said, yard } from './prompts.ts'

test('at a berth the row has the keys that work on the piece pointed at, and F and P as the pier has them', () => {
  const { row, aim, stand, piece, game } = yard()
  stand('pier')
  assert.deepEqual(row(), ['F: Launch boat', 'P: Save boat', 'Tab: Find a piece'])
  aim(piece('boat-deck'))
  assert.deepEqual(row(), [NUDGE, 'X: Remove', 'C: Copy', 'F: Launch boat', 'P: Save boat', 'B: Stop building'])
  // Whoever is not building can do nothing to the piece.
  game.building = false
  assert.deepEqual(row(), ['F: Launch boat', 'P: Save boat', 'Tab: Find a piece'])
})
test('afloat in the berth, a boat that is pointed at has the keys for its pieces, and F boards it', () => {
  const { row, aim, stand, piece, sim } = yard()
  sim.build.release(piece('seat').links[0])
  run(sim, 1.5)
  stand('pier')
  assert.deepEqual(row(), ['F: Board boat', 'H: Build a boat', 'P: My builds'])
  aim(piece('boat-deck'))
  assert.deepEqual(row(), [
    NUDGE,
    'X: Remove',
    'C: Copy',
    'F: Board boat',
    'P: My builds',
    'G: Put on a jack',
    'B: Stop building',
  ])
})
test('in the water with a piece in hand the row has the keys for building, and F still climbs out', () => {
  const { row, aim, stand, piece, hold } = yard()
  stand('water')
  assert.deepEqual(row(), ['F: Climb onto pier', 'Space: Swim faster'])
  hold(true)
  aim(piece('pontoon-2x14'))
  assert.deepEqual(row(), [
    'Q E: Turn',
    'T: Stand up',
    NUDGE,
    'Right click: Center on it',
    'Esc: Put away',
    'X: Remove',
    'C: Copy',
    'F: Climb onto pier',
  ])
  // With empty hands and the crosshair on a piece: the keys for that piece, and those for a swimmer. Right alongside the pier,
  // where P is the pier's, it is the same.
  hold(false)
  for (const where of ['water', 'alongside'] as const) {
    stand(where)
    assert.deepEqual(
      row(),
      [NUDGE, 'X: Remove', 'C: Copy', 'F: Climb onto pier', 'P: Save boat', 'Space: Swim faster', 'B: Stop building'],
      where,
    )
  }
})
test('on a berth F launches whatever stands on the jack, and ashore it drops it off the jack', () => {
  const { row, aim, stand, piece, hold, sim, car } = yard(),
    f = () => row().filter(k => /^[FP]:/.test(k))
  // Our own deck, with no seat on it yet.
  sim.build.remove(piece('seat'))
  run(sim, 0.05)
  aim(piece('boat-deck'))
  for (const where of ['pier', 'over'] as const) {
    stand(where)
    hold(true)
    assert.deepEqual(f(), ['F: Launch boat'], where)
    hold(false)
    // On a pier P opens the garage unless a boat with a seat is on the jack, so it is not offered for this.
    assert.deepEqual(f(), where === 'pier' ? ['F: Launch boat'] : ['F: Launch boat', 'P: Save boat'], where)
  }
  stand('ashore')
  aim(car('seat'))
  assert.deepEqual(f(), ['F: Drop it off the jack', 'P: Save this build'])
  hold(true)
  assert.deepEqual(f(), ['F: Drop it off the jack'])
})
test('a berth is the water beside a pier, not the pier and not the open sea', () => {
  const { sim } = yard(),
    piers = sim.terrain.piers,
    p = piers[0],
    at = (x: number, z: number, y = 0) => inSlip(piers, { x, y, z })
  for (const port of [false, true]) assert.ok(at(slip(p, port).x, slip(p, port).z))
  assert.ok(!at(p.x, p.z, p.y), 'on the deck of the pier')
  assert.ok(!at(p.x + 30 * p.out, p.z), 'out at sea')
  assert.ok(!at(slip(p).x, slip(p).z, 9), 'high above it')
  assert.ok(!at(CAR_SPOT[0], CAR_SPOT[1]))
})
test('in the air with a piece in hand the row is one that fits: eight keys, and none for flying', () => {
  const { row, aim, stand, hold, car } = yard()
  stand('aloft')
  aim(car('seat'))
  hold(true)
  assert.deepEqual(row(), [
    'Q E: Turn',
    'T: Stand up',
    NUDGE,
    'Right click: Center on it',
    'Esc: Put away',
    'X: Remove',
    'C: Copy',
    'F: Drop it off the jack',
  ])
  // With empty hands there is room to say what Space does up there.
  hold(false)
  assert.deepEqual(row(), [
    NUDGE,
    'X: Remove',
    'C: Copy',
    'F: Drop it off the jack',
    'P: Save this build',
    'Space: Hold to rise, tap to drop',
    'B: Stop building',
  ])
})
test('at a hoist whose tray is empty, copying says how a piece comes off its rail: by its key, or by the button of a phone', () => {
  const { game, piece } = yard(),
    rig = { spec: { tray: { balloon: 1 } }, left: { balloon: 0 }, seen: game.sim.build.revision },
    at = Object.assign(Object.create(game), {
      sim: { build: game.sim.build, puzzles: { hoists: { rigOf: () => ({ key: 'h', rig }) } } },
    }),
    rigging = new Rigging(at as never),
    says = (touch: boolean) => {
      device.touch = touch
      said.length = 0
      assert.ok(rigging.copy(piece('seat')))
      device.touch = false
      return [...said]
    }
  assert.deepEqual(says(false), ['Its tray is empty: X takes a piece off the rail'])
  assert.deepEqual(says(true), ['Its tray is empty: Remove takes a piece off the rail'])
})
