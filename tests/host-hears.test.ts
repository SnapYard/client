// Everything that a guest can say to a host once they are in, and what the host does about it. A new kind of message gets a test here.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { OUTFITS, startLook, tidy } from '../src/core/look.ts'
import { packStance } from '../src/net/messages.ts'
import type { Stance } from '../src/core/other.ts'
import { IDLE } from '../src/core/vehicle.ts'
import { brick, hosting, still, type Caller } from './ends.ts'
import { seatOf, start } from './worlds.ts'

/** A world with a car, a flyer and two guests in it, who have said nothing yet. */
function busy() {
  const w = hosting('island', sim => start({ sim } as never)),
    [bo, cy] = ['Bo', 'Cy'].map(w.join)
  w.beat()
  w.lately()
  let t = 1
  const stand = (c: Caller, s: Stance) => c.say([(t += 0.1) * 1e4, ...packStance(s, true)]),
    sit = (c: Caller, seat: number, controls = {}) =>
      stand(c, { ...still(), seat, controls: { ...IDLE, ...controls } }),
    machine = (flyer = false) => w.sim.vehicles.machineOf(seatOf(w.sim, flyer))!,
    seatOfGuest = (id: number) => w.host.guests.get(id)!.seat?.id
  return { ...w, bo, cy, stand, sit, machine, seatOfGuest, car: seatOf(w.sim).id, flyer: seatOf(w.sim, true).id }
}

test('new clothes are made safe, shown here, and then told to everybody', () => {
  const w = busy(),
    { look } = OUTFITS.at(-1)!
  w.bo.say({ k: 'look', look: { ...look, hat: ['nothing we know', 5] } })
  assert.deepEqual(w.log, ['dressed Bo', 'people>1,2'])
  assert.deepEqual(w.last('people')!.list[1].look, tidy({ ...look, hat: ['nothing we know', 5] }))
  // In a hurry only some of them are shown, and the last ones as soon as that may be.
  w.lately()
  for (let i = 0; i < 30; i++) w.bo.say({ k: 'look', look: startLook() })
  w.bo.say({ k: 'look', look })
  const shown = w.lately()
  assert.ok(shown.length < 24, `${shown.length / 2} shown of 31`)
  assert.deepEqual(w.host.guests.get(1)!.who.look, look, 'what they wear is known all the same')
  for (let i = 0; i < 30 && !w.last('people'); i++) w.beat()
  assert.deepEqual(w.last('people')!.list[1].look, look)
  w.lately()
  w.beat(60)
  assert.equal(w.last('people'), undefined, 'and that is told once')
  w.host.close()
})

test('what a guest does is answered at once, and the others see it with the next word', () => {
  const w = busy(),
    p = brick(w.sim, 3)
  w.beat()
  w.lately()
  w.bo.say({ k: 'act', n: 7, a: { do: 'remove', id: p.id } })
  assert.deepEqual(w.log, ['done>1'])
  assert.deepEqual(w.last('done'), { k: 'done', n: 7, why: '' })
  assert.ok(!w.sim.build.parts.has(p.id))
  w.beat()
  assert.equal(w.log[1], 'world>1,2')
  assert.deepEqual([w.last('world')!.patch!.gone, w.last('world')!.seen[0].by], [[p.id], 1])
  // It is theirs to take back, and nobody else's.
  w.lately()
  w.cy.say({ k: 'act', n: 1, a: { do: 'undo' } })
  assert.notEqual(w.last('done')!.why, '')
  w.bo.say({ k: 'act', a: { do: 'undo' } })
  assert.deepEqual(w.last('done'), { k: 'done', n: 0, why: '' }, 'an ask without a number is answered as 0')
  assert.ok(w.sim.build.parts.has(p.id))
  w.host.close()
})

test('after a refusal the piece it was about is told again, and so is the seat they are in', () => {
  const w = busy(),
    p = brick(w.sim, 3)
  w.beat()
  w.sit(w.bo, w.car)
  w.beat()
  w.lately()
  w.beat()
  assert.equal(w.last('world'), undefined)
  w.bo.say({ k: 'act', n: 1, a: { do: 'move', id: p.id, by: [50, 0, 0] } })
  assert.notEqual(w.last('done')!.why, '')
  w.beat()
  assert.deepEqual(
    w
      .last('world')!
      .patch!.parts.map(s => s.id)
      .sort(),
    [p.id, w.car].sort(),
  )
  assert.deepEqual(w.last('world')!.patch!.gone, [])
  // One that has gone meanwhile, they are told of as gone.
  w.sim.build.remove(p)
  w.bo.say({ k: 'act', n: 2, a: { do: 'move', id: p.id, by: [0, 0, 0] } })
  w.beat()
  assert.deepEqual(w.last('world')!.patch!.gone, [p.id])
  w.host.close()
})

test('an ask that goes wrong here is refused, and one of too many is not even tried', () => {
  const w = busy(),
    { warn } = console,
    said: unknown[] = []
  let tried = 0
  w.sim.build.undo = () => {
    tried++
    throw new Error('as if something broke')
  }
  console.warn = (...what: unknown[]) => said.push(what[1])
  try {
    w.bo.say({ k: 'act', n: 1, a: { do: 'undo' } })
  } finally {
    console.warn = warn
  }
  assert.match(w.last('done')!.why, /didn’t work/)
  assert.ok(said[0] instanceof Error, 'and the console says what it was')
  w.sim.build.undo = () => {
    tried++
    return false
  }
  for (let i = 0; i < 100; i++) w.bo.say({ k: 'act', n: i, a: { do: 'undo' } })
  assert.match(w.last('done')!.why, /too much at once/)
  assert.ok(tried < 70, `${tried} of 101 were tried`)
  assert.equal(w.host.guests.size, 2)
  w.host.close()
})

test('nothing else is a message, whatever it is called', () => {
  const w = busy()
  for (const text of ['', '{', 'null', '5', '"hi"', '[]', '{}', '[1e999,0]', '["1",128,5]', '[5]', '[10000,"x"]'])
    w.bo.raw(text)
  // Names that every object has, and things that only turn into a name.
  for (const k of ['constructor', 'toString', '__proto__', 'hasOwnProperty', 'world', 'welcome', '', 5, null, true])
    w.bo.say({ k, look: startLook(), a: { do: 'undo' }, n: 1 })
  for (const k of [['look'], ['act'], { toString: 1, valueOf: 1 }, {}])
    w.bo.say({ k, look: startLook(), a: null, n: 1 })
  assert.deepEqual(w.lately(), [])
  assert.equal(w.host.guests.size, 2)
  w.host.close()
})

test('a guest sits where they say if the seat is free, and works the controls from there', () => {
  const w = busy()
  w.sit(w.bo, w.car, { throttle: 0.5 })
  assert.equal(w.seatOfGuest(1), w.car)
  assert.equal(w.sim.others.get(1)!.claim?.id, w.car, 'at once, before their figure shows it')
  w.host.steer()
  assert.deepEqual([w.machine().occupied, w.machine().controls.throttle], [true, 0.5])
  // From one seat to another: the first machine is let go of.
  w.sit(w.bo, w.flyer, { on: 3 })
  assert.deepEqual([w.machine().occupied, w.machine().controls.throttle, w.seatOfGuest(1)], [false, 0, w.flyer])
  w.host.steer()
  assert.equal(w.machine(true).controls.on, 3)
  // And out of it.
  w.stand(w.bo, still())
  assert.deepEqual([w.machine(true).occupied, w.seatOfGuest(1), w.sim.others.get(1)!.claim], [false, undefined, null])
  assert.deepEqual(w.lately(), [], 'nobody needs to be told what they said themselves')
  w.host.close()
})

test('whoever says they sit where they cannot is told to get out, once, until they have stood up', () => {
  const w = busy(),
    piece = brick(w.sim, 3)
  w.sit(w.bo, w.car)
  for (const seat of [w.car, w.car]) w.sit(w.cy, seat)
  assert.deepEqual(w.lately(), ['out>2'], 'somebody has it')
  assert.deepEqual([w.seatOfGuest(1), w.seatOfGuest(2)], [w.car, undefined])
  w.stand(w.cy, still())
  w.sit(w.cy, w.car)
  assert.deepEqual(w.lately(), ['out>2'])
  // The owner's own seat, a piece that is no seat, and a piece that is none at all.
  w.me.seat = seatOf(w.sim, true)
  for (const seat of [w.flyer, piece.id, 77_777]) {
    w.stand(w.cy, still())
    w.sit(w.cy, seat)
    assert.deepEqual(w.lately(), ['out>2'], String(seat))
  }
  w.host.close()
})

test('somebody who was refused a seat and then got it is told again when they may not have the next', () => {
  const w = busy()
  w.sit(w.bo, w.car)
  w.sit(w.cy, w.car)
  assert.deepEqual(w.lately(), ['out>2'])
  // Bo gets up while Cy still asks, so the seat is Cy's.
  w.stand(w.bo, still())
  w.sit(w.cy, w.car)
  assert.deepEqual([w.lately(), w.seatOfGuest(2)], [[], w.car])
  // Straight from there to one that the owner has, without standing up between.
  w.me.seat = seatOf(w.sim, true)
  w.sit(w.cy, w.flyer)
  assert.deepEqual([w.lately(), w.seatOfGuest(2)], [['out>2'], undefined])
  w.host.close()
})

test('hands stay on the controls for a moment after the last word, and then come off', () => {
  const w = busy()
  w.sit(w.bo, w.car, { throttle: 0.5 })
  const throttle = () => {
    w.host.steer()
    return w.machine().controls.throttle
  }
  w.beat(42)
  assert.equal(throttle(), 0.5)
  w.beat(6)
  assert.deepEqual([throttle(), w.machine().occupied, w.seatOfGuest(1)], [0, true, w.car], 'the seat stays theirs')
  w.sit(w.bo, w.car, { throttle: 0.25 })
  assert.equal(throttle(), 0.25)
  w.host.close()
})

test('a seat that goes from under a guest is not theirs any more, and they hear of it', () => {
  const w = busy()
  w.sit(w.bo, w.car)
  w.host.steer()
  w.sim.build.remove(w.sim.build.parts.get(w.car)!)
  assert.deepEqual(w.lately(), [])
  w.host.steer()
  assert.deepEqual([w.lately(), w.seatOfGuest(1)], [['out>1'], undefined])
  w.host.steer()
  assert.deepEqual(w.lately(), [])
  w.host.close()
})

test('a machine is let go of when its driver leaves', () => {
  const w = busy()
  w.sit(w.bo, w.car, { throttle: 1 })
  w.host.steer()
  w.bo.wire.closed()
  assert.deepEqual([w.machine().occupied, w.machine().controls.throttle], [false, 0])
  w.sit(w.cy, w.car)
  assert.equal(w.seatOfGuest(2), w.car)
  w.host.close()
})

test('where they stand is where their figure goes, and from there they can reach', () => {
  const w = busy()
  w.stand(w.bo, still(100, 8, 40))
  for (let i = 0; i < 30; i++) w.sim.others.get(1)!.step(1 / 120, w.sim.worms, w.sim.eagles)
  assert.deepEqual(w.sim.others.get(1)!.pos.toArray(), [100, 8, 40])
  const p = brick(w.sim, 3)
  w.bo.say({ k: 'act', n: 1, a: { do: 'remove', id: p.id } })
  assert.notEqual(w.last('done')!.why, '', 'the piece is a hundred meters away')
  w.cy.say({ k: 'act', n: 1, a: { do: 'remove', id: p.id } })
  assert.equal(w.last('done')!.why, '')
  w.host.close()
})

test('in a battle only their hands count, and where they say they stand or sit does not', () => {
  const w = hosting('training-ground'),
    bo = w.join('Bo'),
    battle = w.sim.battle!
  w.beat()
  w.lately()
  assert.equal(battle.of(1)?.player, 1)
  assert.equal(w.sim.others.size, 0, 'they are their hero, and have no other figure')
  bo.say([1e4, ...packStance({ ...still(), seat: 5 }, true)])
  bo.say({ k: 'hands', v: 'nothing of the kind' })
  assert.deepEqual([w.lately(), w.host.guests.get(1)!.seat], [[], null])
  w.host.close()
  // And where there is no battle nobody has hands.
  const v = busy()
  v.bo.say({ k: 'hands', v: [] })
  assert.deepEqual(v.lately(), [])
  v.host.close()
})
