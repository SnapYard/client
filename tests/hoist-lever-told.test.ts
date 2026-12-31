// What somebody at a hoist is told about its lever: in the row of keys, by the compass, and on a touch screen.
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import type { Vector3 } from 'three'
import type { Part } from '../src/core/build.ts'
import { ARM } from '../src/core/puzzles/hoists.ts'
import type { Sailing } from '../src/ui/sailing.ts'
import { run } from './help.ts'
import { FLOOR, SMALL, STONE } from './hoisting.ts'
import './page.ts'
import { alone, CRATE, hoist, lay, PLANK, pull, RAISES, SHUTTER, type Lay } from './rigs.ts'

Object.assign(globalThis, { localStorage: { getItem: () => null, setItem() {} }, visualViewport: null })
const stub = `data:text/javascript,${encodeURIComponent(`
  const no = () => {}
  export const ISLAND = {}, map = { isOpen: false }, page = {}, wardrobe = {}, tags = {}, sound = { tick: no, deny: no }
  export const ui = { add: no, toast: no, setColor: no, toasting: false }
`)}`
registerHooks({
  resolve: (s, c, next) => (s.endsWith('/page.ts') ? { url: stub, shortCircuit: true, format: 'module' } : next(s, c)),
})
const { Hints } = await import('../src/game/hints.ts'),
  { Rigging } = await import('../src/game/rigging.ts'),
  { Voyage } = await import('../src/game/voyage.ts'),
  { chip } = await import('../src/game/touch/chips.ts'),
  { device } = await import('../src/ui/device.ts')

const TRY = 'F: At the lever: try it',
  TRY_PLANK = 'F: Long plank: try it at its lever',
  PULL = 'F: Pull the lever',
  GET = 'C: On the rail: get a lifting piece',
  /** On the long plank's rail: enough, and level. */
  LEVEL: Lay[] = [
    [STONE, 2.5],
    [SMALL, 4],
  ]

/** Somebody on the rock, with the real row of keys and the real compass, and nothing in hand. */
function rigger() {
  const s = alone(),
    seat = { near: null as Part | null },
    game = {
      sim: s,
      fly: null as object | null,
      yaw: 0,
      playing: true,
      building: true,
      board: { on: false },
      dressing: {},
      plan: { open: false },
      toolbox: { held: null as { id: string; color: number } | null, kit: null },
      builder: { aim: null as object | null, snap: null, orientation: { flat: true } },
      driver: { machine: null as object | null, nearSeat: () => seat.near },
      voyage: { prompts: () => null, pier: () => undefined },
      rigging: null as unknown as InstanceType<typeof Rigging>,
    },
    hints = new Hints(game as never)
  game.rigging = new Rigging(game as never)
  return {
    s,
    game,
    seat,
    row: () => hints.prompts(null, null).map(([k, t]) => `${k}: ${t}`),
    /** At a hoist, so many meters before its rail and so far to the right of the rail's middle. */
    stand(key: string, right = 0, out = 1) {
      const { at, rig } = hoist(s, key)
      s.character.pos.copy(at).addScaledVector(rig.out, out).addScaledVector(rig.right, right).setY(FLOOR)
    },
    beside: (lever: Vector3) => s.character.pos.copy(lever).setX(lever.x + 0.8),
    /** What the compass shows after a frame, when a keeper would point at the puzzle: `Keeper` where that is left alone. */
    compass() {
      let shown = ''
      const no = () => {},
        voyage = Object.assign(Object.create(Voyage.prototype), {
          g: game,
          compass: {
            root: { hidden: false },
            set: (name: string, meters: number, angle: number) =>
              (shown = `${name} ${meters.toFixed(1)} ${angle.toFixed(2)}`),
          } as unknown as Sailing,
          folk: [{ update: no, talking: false, guide: () => !!(shown = 'Keeper') }],
          finds: { wish: no, walkedOff: no },
          boats: { tryBoard: no },
          passage: { pass: no },
          havens: { visit: no, tell: no },
          greet: no,
        })
      voyage.update(0.016)
      return shown
    },
  }
}

test('at the middle of the long plank’s rail the row says where F works, and at its lever F pulls it', () => {
  const { s, row, stand, beside, game } = rigger(),
    { rig } = hoist(s, PLANK)
  stand(PLANK)
  assert.ok(s.character.pos.distanceTo(rig.lever) > ARM)
  assert.deepEqual(row(), [GET, TRY_PLANK, 'Tab: Find a piece', 'B: Stop building'])
  // With a piece of its tray in hand too: the next goes on by itself, and the hand is seldom empty.
  game.toolbox.held = { id: SMALL, color: 0 }
  assert.ok(row().includes(TRY_PLANK))
  game.toolbox.held = null
  beside(rig.lever)
  assert.deepEqual(row(), [GET, 'F: Long plank: pull the lever', 'Tab: Find a piece', 'B: Stop building'])
})
test('on foot it is said once something is on the rail: before that, building comes first', () => {
  const { s, row, stand, game } = rigger()
  game.building = false
  stand(PLANK)
  assert.deepEqual(row(), ['B: Build'])
  lay(s, PLANK, LEVEL)
  assert.deepEqual(row(), [TRY_PLANK, 'B: Build'])
})
test('it is not said where F has another use, from a seat, or in free flight', () => {
  const { s, row, stand, seat, game } = rigger()
  stand(PLANK)
  seat.near = [...s.build.parts.values()][0]
  assert.deepEqual(
    row().filter(k => k.startsWith('F:')),
    ['F: Drive'],
  )
  seat.near = null
  game.driver.machine = {}
  assert.ok(!row().includes(TRY_PLANK))
  game.driver.machine = null
  game.fly = {}
  assert.ok(!row().includes(TRY_PLANK))
})
test('far from any hoist, and at one that has been raised, the row is as it was', () => {
  const { s, row, stand, beside, compass, game } = rigger(),
    PLAIN = ['Tab: Find a piece', 'B: Stop building']
  stand(PLANK, 0, 25)
  assert.deepEqual(row(), PLAIN)
  // Nor with a piece of a tray in hand that has been carried away from it.
  Object.assign(game.rigging, { given: { key: PLANK, id: SMALL } })
  game.toolbox.held = { id: SMALL, color: 0 }
  assert.ok(!row().some(k => k.startsWith('F:')))
  assert.equal(compass(), 'Keeper')
  game.toolbox.held = null
  // The shutter stands alone: at the plank the crate would still be near.
  lay(s, SHUTTER, RAISES)
  stand(SHUTTER)
  assert.ok(row().includes(TRY))
  assert.equal(pull(s, SHUTTER), '')
  run(s, 0.1)
  assert.deepEqual(row(), PLAIN)
  beside(hoist(s, SHUTTER).rig.lever)
  assert.deepEqual(row(), PLAIN)
  assert.equal(compass(), 'Keeper')
})
test('with something on the rail the compass points at the lever of that hoist, and at the lever at nothing', () => {
  const { s, stand, beside, compass } = rigger(),
    { rig } = hoist(s, PLANK)
  stand(PLANK)
  assert.equal(compass(), 'Keeper', 'an empty rail has nothing to try')
  lay(s, PLANK, LEVEL)
  // Looking north, along the bench: its lever is ahead and a little to the left, 2.1 m along and 1 m across.
  assert.equal(compass(), `Lever 2.3 ${Math.atan2(-1, 2.1).toFixed(2)}`)
  // By the lever of the crate, which stands between the two benches, it is still the plank's.
  stand(PLANK, -1.2)
  assert.ok(s.character.pos.distanceTo(hoist(s, CRATE).rig.lever) < ARM)
  assert.equal(compass(), `Lever 3.4 ${Math.atan2(-1, 3.3).toFixed(2)}`)
  beside(rig.lever)
  assert.equal(compass(), '')
})
test('where two levers are in reach F pulls the nearer one, and the row says whose it is', () => {
  const { s, game, row, stand } = rigger(),
    pulled: string[] = [],
    keys = () => row().filter(k => k.startsWith('F:')),
    both = () => [CRATE, PLANK].every(k => s.character.pos.distanceTo(hoist(s, k).rig.lever) < ARM)
  Object.assign(game, { together: { do: (a: { rig: string }) => pulled.push(a.rig) }, figure: { reach() {} } })
  // Close to the middle of the plank's rail, a little toward the one lever and then the other.
  for (const [right, name, key] of [
    [0.03, 'Long plank', PLANK],
    [-0.03, 'Test crate', CRATE],
  ] as const) {
    stand(PLANK, right, 0.3)
    assert.ok(both())
    assert.deepEqual(keys(), [`F: ${name}: pull the lever`])
    assert.ok(game.rigging.pull())
    assert.equal(pulled.pop(), key)
  }
  // While the nearer one is being tried, F does not go on to the other.
  assert.equal(pull(s, CRATE), '')
  assert.ok(!game.rigging.pull())
  assert.deepEqual([keys(), pulled], [[], []])
  run(s, 3)
  // With the crate up there is only the plank's, and no need to name it.
  lay(s, CRATE, [
    [SMALL, 1],
    [SMALL, 4],
  ])
  assert.equal(pull(s, CRATE), '')
  assert.ok(hoist(s, CRATE).solved)
  assert.ok(both())
  assert.deepEqual(keys(), [PULL])
  assert.ok(game.rigging.pull())
  assert.deepEqual(pulled, [PLANK])
  stand(PLANK)
  assert.deepEqual(keys(), [TRY])
})
test('on a touch screen it is said and is no button, and the workbench says it once the lever would raise the thing', t => {
  const { s, game, row, stand } = rigger(),
    next = () => game.rigging.touchNext(false)
  device.touch = true
  t.after(() => (device.touch = false))
  stand(PLANK)
  assert.equal(next(), 'Copy, then the rail, gives a lifting piece')
  lay(s, PLANK, [[SMALL, 1]])
  assert.equal(next(), 'Copy, then the rail, gives a lifting piece')
  lay(s, PLANK, LEVEL)
  assert.equal(next(), 'Done, then its lever, tries it')
  game.building = false
  assert.deepEqual(row(), [': Long plank: try it at its lever', 'B: Build'])
  assert.deepEqual(
    chip(game as never, '', 'Long plank: try it at its lever').map(p => p.kind),
    ['note'],
  )
})
