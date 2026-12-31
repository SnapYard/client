// The keys that somebody in a seat is offered, and a phone’s buttons for them.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { act, type Act } from '../src/core/act.ts'
import type { Part } from '../src/core/build.ts'
import { ISLANDS } from '../src/core/island.ts'
import { FLYER_SPOT, startersOf, VEHICLES } from '../src/core/starter.ts'
import { drive, run } from './help.ts'
import { device, Driver, pilot, Touch, yard } from './prompts.ts'

test('a flying seat has one row at rest and in the air, with what flies it first', () => {
  const { sim, row, m, body, hints, seat, keys } = pilot('plane'),
    rest = [
      ...['1: Propeller', '5: Turn left', '6: Turn right', '2: Take off', '3: Rocket', '4: Soft landing (on)'],
      ...['Space: Descend', 'F: Get out', 'R: Flip upright', 'J: Flight keys'],
    ]
  // Standing asleep on its wheels with its landing cores on: W, A, S and D are offered, since they move it.
  assert.ok(body.isSleeping() && !m().aloft)
  assert.ok(hints.flying(m()))
  assert.deepEqual(row(m()), rest)
  sim.vehicles.press(m(), 2)
  run(sim, 4)
  assert.ok(m().aloft && hints.flying(m()))
  assert.deepEqual(
    row(m()),
    rest.map(k => (k === '2: Take off' ? '2: Land' : k)),
  )
  // What the pilot puts on W comes first.
  sim.build.setKey(seat, 'w', [3])
  assert.deepEqual(keys(), ['3', '5', '6', '1', '2', '4', 'Space', 'F', 'R', 'J'])
  sim.build.setKey(seat, 'w', [])
  // With all its lift off it is a car: the same keys in the same places, and nothing about flying.
  sim.vehicles.press(m(), 2)
  run(sim, 9)
  sim.vehicles.press(m(), 4)
  run(sim, 2)
  assert.ok(!hints.flying(m()))
  assert.deepEqual(keys(), ['1', '5', '6', '2', '3', '4', 'F', 'R', 'J'])
})
test('on skids the letters are offered while the lift is on, and not when W would do nothing', () => {
  const { sim, m, body, hints, keys } = pilot('skiff')
  assert.ok(body.isSleeping() && !m().aloft)
  assert.ok(hints.flying(m()), 'at rest on its landing cores')
  assert.deepEqual(keys(), ['1', '5', '6', '2', '4', 'Space', 'F', 'R', 'J'])
  const from = body.translation().z,
    c = m().controls
  c.throttle = 1
  run(sim, 0.5)
  assert.ok(from - body.translation().z > 0.5, 'W moves it from rest')
  c.throttle = 0
  run(sim, 6)
  sim.vehicles.press(m(), 4)
  run(sim, 3)
  assert.ok(!hints.flying(m()), 'with its lift off')
  const still = body.translation().z
  c.throttle = 1
  run(sim, 0.5)
  assert.ok(Math.abs(still - body.translation().z) < 0.05, 'W does nothing then')
  assert.deepEqual(keys(), ['1', '5', '6', '2', '4', 'F', 'R', 'J'])
})
test('a car keeps its row, and a jacked flyer its two keys', () => {
  const { sim, row, car } = yard(),
    seat = car('seat')
  sim.build.release(seat.links[0])
  run(sim, 1.5)
  drive(sim, seat)
  assert.deepEqual(row(sim.vehicles.machineOf(seat)!), ['F: Get out', 'R: Flip upright'])
  const plane = startersOf(ISLANDS.find(i => i.id === 'island')!).flyer(sim, ...FLYER_SPOT)
  run(sim, 0.05)
  drive(sim, plane.seat)
  assert.deepEqual(row(sim.vehicles.machineOf(plane.seat)!), [
    'G: Drop it off the jack',
    'F: Get out',
    'J: Flight keys',
  ])
})
/** The buttons that a phone shows to whoever sits in this seat, by where they are. */
function buttons(y: ReturnType<typeof yard>, seat: Part) {
  const none = { on: false },
    game = Object.assign(y.game, {
      ...{ playing: true, board: none, sling: none, plan: none, above: none, matching: {}, fighting: {} },
      ...{ input: { keys: new Set(), down() {}, up() {} } },
    }),
    touch = new Touch(game as never),
    m = y.sim.vehicles.machineOf(seat)!
  y.game.driver.machine = m
  device.touch = true
  try {
    touch.frame(y.hints.prompts(m, null), m)
  } finally {
    device.touch = false
  }
  y.game.driver.machine = null
  const of = (box: string) => [...touch.pads.root.querySelectorAll(`.${box}`)].map(e => e.textContent)
  return { main: of('main'), wheel: of('wheel').length, side: of('side'), chip: of('chip'), stick: of('stick')[0] }
}
test('whoever sits in a car on a jack is offered to drop it, on a phone in place of pedals that do nothing', () => {
  const y = yard(),
    { sim, car, row } = y,
    seat = car('seat'),
    machine = () => sim.vehicles.machineOf(seat)!
  drive(sim, seat)
  assert.deepEqual(row(machine()), ['G: Drop it off the jack', 'F: Get out'])
  let now = buttons(y, seat)
  assert.deepEqual([now.main, now.wheel, now.side], [[], 0, []])
  assert.deepEqual(now.chip, ['Drop it off the jack', 'Get out'])
  // G, with the driver in the seat all the while.
  const did: object[] = [],
    driver = Object.assign(Object.create(Driver.prototype), {
      machine: machine(),
      game: {
        ...y.game,
        together: { do: (a: Act) => did.push(a, act(sim, { id: 0, pos: sim.character.pos, seat, here: true }, a)) },
      },
    })
  driver.service()
  assert.deepEqual(did, [{ do: 'release', at: [seat.id, 0] }, { why: '' }])
  assert.equal(sim.build.jacksOf(seat.links[0]).length, 0)
  run(sim, 1.5)
  now = buttons(y, seat)
  assert.deepEqual([now.main, now.wheel], [['Gas'], 2])
  const from = sim.build.worldPose(seat.links[0]).pos.clone()
  drive(sim, seat).throttle = 1
  run(sim, 2)
  assert.ok(sim.build.worldPose(seat.links[0]).pos.distanceTo(from) > 3, 'and it drives away')
})
test('on a phone the button that turns a craft left is further left than the one that turns it right', () => {
  const css = readFileSync(new URL('../src/ui/style/pads.css', import.meta.url), 'utf8'),
    // Pixels from the right edge, by place.
    places = [1, 2, 3, 4].map(n =>
      Number(css.match(new RegExp(`child\\(${n}\\) \\{\\s*right: calc\\(var\\(--r\\) \\+ (\\d+)`))![1]),
    ),
    y = yard(),
    { sim } = y
  let seen = 0
  for (const [i, { put }] of Object.values(VEHICLES).entries()) {
    const { seat, jack } = put(sim, 30 + i * 12, 30)
    run(sim, 0.05)
    sim.build.release(jack.links[0])
    run(sim, 1)
    const { side } = buttons(y, seat),
      [left, right] = ['Turn left', 'Turn right'].map(t => places[side.indexOf(t)])
    if (left === undefined) continue
    seen++
    assert.ok(left > right, side.join())
  }
  assert.ok(seen)
})
test('channel 5 of the sand skiff turns it left and 6 right, as their buttons say', () => {
  const { sim } = yard(),
    { seat, jack } = VEHICLES.skiff.put(sim, 30, 30)
  run(sim, 0.05)
  sim.build.release(jack.links[0])
  drive(sim, seat)
  const turning = (n: number) => {
    sim.vehicles.machineOf(seat)!.controls.on = 1 << n
    run(sim, 0.5)
    return Math.sign(seat.links[0].group.body.angvel().y)
  }
  sim.vehicles.press(sim.vehicles.machineOf(seat)!, 2)
  run(sim, 2)
  assert.equal(turning(5), 1, 'to the left is counterclockwise from above')
  for (let i = 0; i < 2; i++) turning(6)
  assert.equal(turning(6), -1)
})
