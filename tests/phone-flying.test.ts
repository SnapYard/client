// Down on a phone, in the seat of a flyer on wheels and of one on skids: tapped, held, and what ends it.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Machine } from '../src/core/vehicle.ts'
import { run } from './help.ts'
import { device, pilot, Touch, ui } from './prompts.ts'

/** Milliseconds that the page has been open, as the flying goes. */
let now = 0
performance.now = () => now

/** A flyer at rest, with a thumb on its buttons. */
function thumb(kind: 'plane' | 'skiff') {
  const { sim, game, hints, seat, body } = pilot(kind),
    none = { on: false },
    keys = new Set<string>(),
    machine = () => sim.vehicles.machineOf(seat)!,
    lift = (m: Machine, n: number) => sim.vehicles.press(m, n),
    whole = Object.assign(game, {
      ...{ playing: true, board: none, sling: none, plan: none, above: none, matching: {}, fighting: {} },
      ...{ input: { keys, down() {}, up() {} }, view: { lookout: {}, pet: { on: false } } },
    })
  Object.assign(game.driver, { machine: machine(), lift })
  const touch = new Touch(whole as never),
    finger = { pointerId: 1, clientX: 0, clientY: 0, preventDefault() {}, stopPropagation() {} } as PointerEvent,
    button = (id: string) => [...touch.pads.root.querySelectorAll<HTMLElement>('.pad')].find(e => e.dataset.id === id)!,
    ground = body.translation().y,
    /** One frame of the page, for whoever is in the seat, or has left it. */
    frame = (m: Machine | null) => {
      device.touch = true
      touch.frame(m ? hints.prompts(m, null) : [], m)
      device.touch = false
    },
    fly = (seconds: number, seen = () => {}) =>
      run(sim, seconds, () => {
        now += 1000 / 120
        const m = machine()
        frame(m)
        m.controls.brake = (whole.playing && keys.has('Space')) || touch.sinks(m)
        seen()
      }),
    press = (id: string) => button(id).onpointerdown!(finger),
    letGo = (id: string) => button(id).onpointerup!(finger),
    tap = (id: string) => {
      press(id)
      fly(0.1)
      letGo(id)
    }
  fly(0.05)
  tap('up')
  fly(4)
  const y = {
    ...{ touch, keys, whole, machine, frame, fly, press, letGo, tap, button },
    /** Meters above where it stood, and meters a second upward. */
    height: () => body.translation().y - ground,
    rises: () => body.linvel().y,
    lit: (id: string) => button(id).classList.contains('on'),
    /** Whether the lift that carries it is on. */
    carried: () => sim.vehicles.balance(machine()).lift > sim.vehicles.balance(machine()).weight,
  }
  assert.ok(y.height() > 6 && y.rises() > 3, `up ${y.height().toFixed(1)}`)
  return y
}

for (const kind of ['plane', 'skiff'] as const) {
  test(`a tap on Down lands the ${kind} with no finger on it, and it stays there until Up`, () => {
    const y = thumb(kind),
      { fly, tap, height, lit, carried } = y
    tap('down')
    fly(1.5)
    assert.ok(lit('down') && y.rises() < -2.5, `sinks at ${y.rises().toFixed(1)}`)
    // Lit until the very frame in which its lift goes off.
    fly(8, () => assert.equal(lit('down'), carried()))
    assert.ok(!lit('down') && !lit('up') && !carried() && height() < 0.6, `down to ${height().toFixed(1)}`)
    fly(4)
    assert.ok(height() < 0.6, 'and it stays there')
    tap('up')
    fly(3)
    assert.ok(lit('up') && !lit('down') && height() > 3, 'Up takes off again')
  })
  test(`held, Down sinks the ${kind} for as long, and on the ground it stays there`, () => {
    const { fly, press, letGo, height, rises, lit, tap } = thumb(kind)
    press('down')
    fly(1.5)
    assert.ok(rises() < -2.5 && !lit('down'))
    letGo('down')
    fly(2)
    assert.ok(rises() > 2.5 && !lit('down'), 'let go in the air, it climbs again')
    press('down')
    for (let i = 0; i < 100 && (height() > 1 || Math.abs(rises()) > 0.3); i++) fly(0.1)
    fly(0.3)
    letGo('down')
    fly(3)
    assert.ok(height() < 0.6, `let go on the ground, it is at ${height().toFixed(1)}`)
    tap('up')
    fly(3)
    assert.ok(height() > 3, 'Up takes off again')
  })
}
test('Up ends the sinking, and so does Down again, however short or long that press is', () => {
  const { fly, press, letGo, tap, rises, lit } = thumb('skiff'),
    sinks = () => {
      tap('down')
      fly(1)
      assert.ok(lit('down') && rises() < -1.5)
    },
    climbs = () => {
      fly(2)
      assert.ok(!lit('down') && lit('up') && rises() > 2, `rises at ${rises().toFixed(1)}`)
    }
  sinks()
  tap('up')
  climbs()
  sinks()
  tap('down')
  climbs()
  sinks()
  press('down')
  fly(1)
  assert.ok(!lit('down') && rises() < -2, 'held, it sinks like any other press')
  letGo('down')
  climbs()
})
test('a menu or the map does not end it, nor does a finger that they take off Down switch it on', () => {
  const { touch, whole, fly, press, tap, height, rises, button, lit } = thumb('plane')
  press('down')
  fly(0.1)
  touch.drop()
  fly(1.5)
  assert.ok(!lit('down') && rises() > 2, 'taken off by a menu, it is no tap')
  press('down')
  fly(0.1)
  button('down').onpointercancel!({ pointerId: 1 } as PointerEvent)
  fly(1.5)
  assert.ok(!lit('down') && rises() > 2, 'nor taken off by the browser')
  tap('down')
  touch.drop()
  const window = ui as { panelOpen?: boolean }
  window.panelOpen = true
  fly(0.8)
  window.panelOpen = false
  // In a world with others in it the game goes on under the menu.
  whole.playing = false
  fly(0.8)
  assert.ok(rises() < -2, 'it goes on sinking')
  fly(8)
  whole.playing = true
  fly(1)
  assert.ok(height() < 0.6 && !lit('down'))
})
test('getting out ends it, and leaves no key down', () => {
  const { touch, keys, machine, frame, fly, tap, press, rises } = thumb('skiff')
  tap('down')
  fly(0.5)
  assert.ok(touch.sinks(machine()))
  frame(null)
  assert.ok(!touch.sinks(machine()) && !keys.size)
  fly(2)
  assert.ok(rises() > 2, 'back in the seat it climbs')
  press('down')
  fly(0.1)
  frame(null)
  assert.ok(!keys.size, 'a finger still on Down holds no key')
  frame(machine())
  assert.ok(!touch.sinks(machine()))
})
test('at the top of its climb, where it hangs still, Down does not cut the lift', () => {
  const { fly, press, letGo, tap, carried, height, rises } = thumb('plane')
  fly(40)
  assert.ok(height() > 80 && Math.abs(rises()) < 0.1)
  press('down')
  fly(2)
  assert.ok(carried() && rises() < -2.5, `held: ${carried()} ${rises().toFixed(2)}`)
  letGo('down')
  fly(20)
  tap('down')
  fly(2)
  assert.ok(carried() && rises() < -2.5, `tapped: ${carried()} ${rises().toFixed(2)} at ${height().toFixed(1)}`)
})
