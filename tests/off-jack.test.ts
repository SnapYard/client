// Letting a machine down off its jack from its own seat, as a visitor whose words take a while to reach the island's owner.
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import type { Act } from '../src/core/act.ts'
import type { Part } from '../src/core/build.ts'
import type { Sim } from '../src/core/sim.ts'
import { seatOf, start, world } from './worlds.ts'
import { click, find, fresh } from './page.ts'

const stub = `data:text/javascript,${encodeURIComponent(`
  const no = () => {}
  export const said = [], keysWindow = { toggle: no }, sound = { tick: no, deny: no, snap: no }
  export const ui = { toast: t => said.push(t), add: no }, map = {}
`)}`
registerHooks({
  resolve: (s, c, next) => (s.endsWith('/page.ts') ? { url: stub, shortCircuit: true, format: 'module' } : next(s, c)),
})
const { said, ui } = (await import(stub)) as { said: string[]; ui: object },
  { Board } = await import('../src/game/board.ts'),
  { Driver } = await import('../src/game/driver.ts'),
  { device } = await import('../src/ui/device.ts')

/** Somebody in a seat. `do_` is what becomes of whatever they ask for. */
function driver(sim: Sim, do_: (a: Act, then?: (why: string) => void) => void, more: object = {}) {
  const d = new Driver({ sim, together: { do: do_ }, view: {}, ...more } as never)
  return Object.assign(d, {
    sits(seat: Part) {
      d.machine = sim.vehicles.machineOf(seat)
    },
  })
}

test('pressed again before the owner has answered, the button that drops a machine off its jack asks once', async () => {
  const w = await world(1, 'island', 6, start),
    [bo] = w.players,
    seat = seatOf(bo.sim),
    jacks = () => bo.sim.build.jacksOf(seat.links[0]).length,
    answers: string[] = [],
    d = driver(bo.sim, (a, then) => {
      void bo.net.ask(a).then(why => {
        answers.push(why)
        then?.(why)
      })
    }),
    /** Lets time go by, a frame at a time, with the answers heard as they come. */
    go = async (frames: number, each?: () => void) => {
      for (let i = 0; i < frames; i++) {
        each?.()
        w.run(1 / 60)
        await null
      }
    }
  bo.sim.character.sit(seat)
  bo.seat = seat
  await go(30)
  d.sits(seat)
  assert.equal(jacks(), 1)
  d.service()
  // Pressed in every frame until it is down here too: the answer comes a little before that.
  let pressed = 0
  await go(60, () => {
    if (!jacks()) return
    d.service()
    pressed++
  })
  assert.ok(pressed > 10, `pressed ${pressed} times more`)
  assert.deepEqual([answers, jacks()], [[''], 0])
  // Up on a jack again, it can be dropped again.
  assert.equal(await w.ask(bo, { do: 'lift', at: [seat.id, 0], color: 1 }), '')
  const again = bo.sim.build.parts.get(seat.id)!
  d.sits(again)
  assert.equal(bo.sim.build.jacksOf(again.links[0]).length, 1)
  d.service()
  await go(60)
  assert.deepEqual([answers, bo.sim.build.jacksOf(bo.sim.build.parts.get(seat.id)!.links[0]).length], [['', ''], 0])
})
test('a machine that may not be dropped yet can be tried again once that has been said', async () => {
  const w = await world(0, 'island', 3, start),
    seat = seatOf(w.h.sim),
    asked: ((why: string) => void)[] = [],
    d = driver(w.h.sim, (_, then) => asked.push(then!))
  d.sits(seat)
  d.service()
  d.service()
  assert.equal(asked.length, 1)
  asked[0]('Too heavy')
  d.service()
  assert.equal(asked.length, 2)
})
test('the button on the building screen of a phone asks once as well', async () => {
  const w = await world(0, 'island', 3, start),
    { sim } = w.h,
    seat = seatOf(sim),
    root = fresh(),
    asked: ((why: string) => void)[] = []
  Object.assign(ui, { add: (e: HTMLElement) => root.append(e) })
  const together = { do: (_: Act, then?: (why: string) => void) => void asked.push(then!) },
    d = driver(sim, together.do),
    board = new Board({ sim, together, driver: d, voyage: { berthed: () => null } } as never),
    { pos } = sim.build.worldPose(seat.links[0]),
    drop = find(root, 'button', 'Drop it off the jack')
  board['site'].bench = { at: pos.clone(), half: 3, high: 3, facing: 0 }
  said.length = 0
  click(drop)
  click(drop)
  assert.equal(asked.length, 1)
  asked[0]('Too heavy')
  assert.deepEqual(said, [])
  click(drop)
  assert.equal(asked.length, 2)
  asked[1]('')
  assert.deepEqual(said, ['Off the jack. Press Done to drive it'])
})
test('let down in a garage, it names the key to drive out with, or what a phone has in its place', async () => {
  const w = await world(0, 'island', 3, start),
    { sim } = w.h
  Object.assign(sim.garage, { bay: () => ({ id: 1 }), spot: () => null })
  const says = (flyer: boolean, touch: boolean) => {
    said.length = 0
    device.touch = touch
    const d = driver(sim, (a, then) => {
      assert.equal(a.do === 'service' && a.action, 'lower')
      then?.('')
    })
    d.sits(seatOf(sim, flyer))
    d.service()
    return said.join()
  }
  assert.equal(says(false, false), 'W to drive out')
  assert.equal(says(false, true), 'Gas to drive out')
  assert.equal(says(true, true), 'Stick forward to drive out')
  device.touch = false
})
