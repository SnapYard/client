import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Quaternion, Vector3 } from 'three'
import type { Act } from '../src/core/act.ts'
import { colorIndex } from '../src/core/catalog.ts'
import { STUD } from '../src/core/units.ts'
import { IDLE } from '../src/core/vehicle.ts'
import { isStance, packStance, unpackStance } from '../src/net/messages.ts'
import { world, same, drop, start, seatOf } from './worlds.ts'

await RAPIER.init()

test('a guest gets the whole world, builds in it, and each player undoes only their own', async () => {
  const w = await world(2, 'island', 3, start),
    [bo, cy] = w.players
  same(w.h.sim, bo.sim)
  same(w.h.sim, cy.sim)
  assert.deepEqual(
    [w.h.news, bo.news, cy.news],
    [
      ['+Bo', '+Cy'],
      ['+Ann', '+Cy'],
      ['+Ann', '+Bo'],
    ],
  )
  const n = w.h.sim.build.parts.size
  assert.equal(await w.ask(bo, drop(bo.sim, 'brick-2x4', -5, 5)), '')
  assert.equal(await w.ask(cy, drop(cy.sim, 'brick-2x2', -5, 5)), '')
  assert.equal(w.h.sim.build.parts.size, n + 2)
  same(w.h.sim, bo.sim)
  same(w.h.sim, cy.sim)
  assert.ok(
    cy.events.some(e => e.type === 'place' && e.by === 1),
    'others are told who built it',
  )
  assert.equal(await w.ask(bo, { do: 'undo' }), '')
  assert.equal([...w.h.sim.build.parts.values()].filter(p => p.by === 1).length, 0)
  assert.equal(await w.ask(bo, { do: 'undo' }), 'Nothing to undo')
  assert.equal(w.h.sim.build.undo(), false, 'the host has nothing of their own to undo')
  assert.equal(await w.ask(cy, { do: 'undo' }), '')
  assert.equal(w.h.sim.build.parts.size, n)
  same(w.h.sim, bo.sim)
})
test('undo will not push a piece into something another player has built there since', async () => {
  const w = await world(1),
    [bo] = w.players,
    put = drop(bo.sim, 'brick-2x4', -5, 5)
  assert.equal(await w.ask(bo, put), '')
  const id = [...w.h.sim.build.parts.keys()][0]
  assert.equal(await w.ask(bo, { do: 'remove', id }), '')
  const a = put as Extract<Act, { do: 'place' }>
  assert.ok(w.h.sim.build.place('brick-2x4', 3, { pos: new Vector3(...a.pos), quat: new Quaternion(...a.quat) }, null))
  w.run(0.3)
  assert.equal(await w.ask(bo, { do: 'redo' }), 'Nothing to redo')
  await w.ask(bo, { do: 'undo' })
  assert.equal(w.h.sim.build.parts.size, 1)
  same(w.h.sim, bo.sim)
})
test('a guest drives the car off its jack and everyone sees it go', async () => {
  const w = await world(2, 'island', 3, start),
    [bo, cy] = w.players,
    seat = seatOf(bo.sim)
  assert.equal(await w.ask(bo, { do: 'release', at: [seat.id, 0] }), '')
  w.run(1.5)
  same(w.h.sim, cy.sim)
  bo.sim.character.sit(seat)
  bo.seat = seat
  w.run(0.4)
  assert.equal(w.h.sim.others.get(1)!.seat?.id, seat.id)
  assert.ok(w.h.sim.taken(w.h.sim.build.parts.get(seat.id)!))
  assert.ok(cy.sim.taken(cy.sim.build.parts.get(seat.id)!))
  const from = w.h.sim.build.worldPose(seat.links[0]).pos.clone()
  bo.controls = { ...IDLE, throttle: 1 }
  // Nobody sees it jump: every frame carries it about as far as its speed says.
  const was = new Vector3(),
    now = new Vector3(),
    pose = { pos: now, quat: new Quaternion() }
  let most = 0
  const body = cy.sim.build.parts.get(seat.id)!.links[0]
  cy.sim.build.worldPose(body, pose)
  was.copy(now)
  w.run(2.5, () => {
    cy.sim.build.worldPose(body, pose)
    most = Math.max(most, was.distanceTo(now))
    was.copy(now)
  })
  const here = cy.sim.build.worldPose(cy.sim.build.parts.get(seat.id)!.links[0]).pos,
    speed = w.h.sim.vehicles.machineOf(w.h.sim.build.parts.get(seat.id)!)!.speed
  assert.ok(here.distanceTo(from) > 6, `went ${here.distanceTo(from).toFixed(1)} m`)
  assert.ok(most < (speed / 60) * 1.7 + 0.03, `largest move in a frame ${most.toFixed(3)} m at ${speed.toFixed(1)} m/s`)
  assert.ok(cy.sim.others.get(1)!.pos.distanceTo(here) < 0.6, 'the driver goes with it')
  bo.controls = { ...IDLE, brake: true }
  w.run(3)
  same(w.h.sim, bo.sim)
  same(w.h.sim, cy.sim)
  bo.sim.character.stand()
  bo.seat = null
  bo.controls = { ...IDLE }
  w.run(0.4)
  assert.equal(
    w.h.sim.vehicles.machines.some(m => m.occupied),
    false,
  )
})
test('two players cannot take one seat, and a seat is free again once its driver has gone', async () => {
  const w = await world(2, 'island', 3, start),
    [bo, cy] = w.players
  for (const p of [bo, cy]) {
    const s = seatOf(p.sim)
    p.sim.character.sit(s)
    p.seat = s
  }
  w.run(0.5)
  assert.deepEqual([bo.seat !== null, cy.seat !== null, cy.news.at(-1)], [true, false, 'out'])
  bo.net.leave()
  w.run(0.3)
  assert.equal(w.h.sim.taken(seatOf(w.h.sim)), false)
  assert.equal(w.h.news.at(-1), '-Bo')
  assert.equal(cy.news.at(-1), '-Bo')
  assert.equal(cy.sim.others.size, 1)
  const di = await w.join('Di')
  assert.equal(di.net.id, 1, 'the place they left is used again')
  same(w.h.sim, di.sim)
})
test('somebody who gets the number of a guest that left cannot take back what that guest built', async () => {
  const w = await world(1, 'island', 3, start),
    [bo] = w.players,
    n = w.h.sim.build.parts.size
  assert.equal(await w.ask(bo, drop(bo.sim, 'brick-2x4', -5, 5)), '')
  bo.net.leave()
  w.run(0.3)
  const di = await w.join('Di')
  assert.equal(di.net.id, 1)
  assert.equal(await w.ask(di, { do: 'undo' }), 'Nothing to undo')
  assert.equal(await w.ask(di, { do: 'redo' }), 'Nothing to redo')
  assert.equal(w.h.sim.build.parts.size, n + 1, 'the brick stands')
  // The same person, back after their connection went, has their own steps still.
  assert.equal(await w.ask(di, drop(di.sim, 'brick-2x2', -8, 5)), '')
  di.net.leave()
  w.run(0.3)
  const again = await w.join('Di')
  assert.equal(await w.ask(again, { do: 'undo' }), '')
  assert.equal(w.h.sim.build.parts.size, n + 1)
})
test('a guest can stand on a moving car, and lean on loose things to push them', async () => {
  const w = await world(1, 'island', 3, h => {
      start(h)
      h.sim.build.release(seatOf(h.sim).links[0])
      const b = h.sim.build.place(
        'brick-2x4',
        1,
        { pos: new Vector3(-20 * STUD, h.sim.terrain.heightAt(-7, 5.6), 16 * STUD), quat: new Quaternion() },
        null,
        'ground',
      )!
      h.sim.build.unground(b.links[0])
    }),
    [bo] = w.players
  w.run(1.2)
  const seat = seatOf(w.h.sim),
    top = bo.sim.build.worldPose(bo.sim.build.parts.get(seat.id)!.links[0]).pos.clone()
  bo.sim.character.teleport(top.add(new Vector3(0, 1.6, 0)))
  w.run(1)
  const g = bo.sim.character.on
  assert.ok(g, 'standing on the car')
  w.h.seat = seat
  w.h.sim.character.sit(seat)
  w.h.controls = { ...IDLE, throttle: 0.5 }
  w.run(1.2)
  const me = bo.sim.character.pos,
    car = w.h.sim.build.worldPose(seat.links[0]).pos,
    there = w.h.sim.others.get(1)!
  assert.ok(car.distanceTo(top) > 1.5, 'it moved')
  assert.ok(
    there.pos.distanceTo(car) < 3 && me.distanceTo(car) < 3.5,
    `rider is ${there.pos.distanceTo(car).toFixed(1)} m from the seat`,
  )
  w.h.controls = { ...IDLE, brake: true }
  const loose = [...bo.sim.build.parts.values()].find(p => p.def.id === 'brick-2x4' && p.edges.length === 0)!,
    at = bo.sim.build.worldPose(loose.links[0]).pos.clone()
  bo.sim.character.teleport(new Vector3(at.x, at.y + 0.05, at.z + 1.6))
  w.run(0.3)
  bo.sim.input.z = -1
  w.run(2.5)
  bo.sim.input.z = 0
  w.run(0.5)
  const moved = at.z - w.h.sim.build.worldPose(w.h.sim.build.parts.get(loose.id)!.links[0]).pos.z
  assert.ok(moved > 0.4, `pushed ${moved.toFixed(2)} m`)
  same(w.h.sim, bo.sim)
})
test('a guest cannot shove or weigh on a build from somewhere else', async () => {
  const w = await world(1, 'island', 3, h => {
      start(h)
      h.sim.build.release(seatOf(h.sim).links[0])
    }),
    [bo] = w.players
  w.run(1.2)
  const car = () => w.h.sim.build.worldPose(seatOf(w.h.sim).links[0]),
    was = car(),
    group = seatOf(w.h.sim).links[0].group.id,
    honest = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(bo), 'stance')!.get!
  // As a changed page might say it: a shove at the end of a lever a million meters long, one where they stand themselves, thirty
  // meters from the car, and then their weight from as far.
  const far = new Vector3(was.pos.x + 30, was.pos.y, was.pos.z)
  for (const lie of [
    { push: [group, 1e6, 0, 0, 1, 0] },
    { push: [group, ...far.toArray(), 0, 1] },
    { on: group, p: [30, 0, 0] },
  ]) {
    bo.sim.character.teleport(far)
    Object.defineProperty(bo, 'stance', { configurable: true, get: () => ({ ...honest.call(bo), ...lie }) })
    w.run(1.5)
    const now = car()
    assert.ok(
      now.pos.distanceTo(was.pos) < 0.05,
      `the car is ${now.pos.distanceTo(was.pos).toFixed(2)} m from where it stood`,
    )
    assert.ok(now.quat.angleTo(was.quat) < 0.02, 'and as upright')
  }
})
test('a guest flies: channels, keys and antigravity reach the host', async () => {
  const w = await world(1, 'island', 3, start),
    [bo] = w.players,
    seat = seatOf(bo.sim, true)
  await w.ask(bo, { do: 'release', at: [seat.id, 0] })
  w.run(1)
  bo.sim.character.sit(seat)
  bo.seat = seat
  w.run(0.3)
  const low = bo.sim.character.pos.y
  assert.equal(await w.ask(bo, { do: 'press', seat: seat.id, n: 2 }), '')
  w.run(5)
  assert.ok(bo.sim.character.pos.y > low + 4, `rose ${(bo.sim.character.pos.y - low).toFixed(1)} m`)
  const mine = bo.sim.vehicles.machineOf(seat)!
  assert.ok(mine.aloft)
  const main = mine.balloons.filter(p => p.def.id === 'antigravity')
  assert.equal(main.length, 2)
  for (const p of main) {
    assert.equal(bo.sim.vehicles.balloons.get(p.id)?.fill, 1, 'main core lit on the guest’s screen')
    assert.equal(w.h.sim.build.parts.get(p.id)?.up, true, 'same core powered on the host')
  }
  assert.equal(await w.ask(bo, { do: 'key', id: seat.id, key: 'w', channels: [4, 5] }), '')
  assert.deepEqual(w.h.sim.build.parts.get(seat.id)!.keys?.w, [4, 5])
  assert.deepEqual(bo.sim.build.parts.get(seat.id)!.keys?.w, [4, 5])
})
test('crashes, jacks and saved builds come out the same for everyone', async () => {
  const w = await world(1, 'island', 3, start),
    [bo] = w.players,
    seat = seatOf(bo.sim)
  const kit = bo.sim.build.pack(seat.links[0])!
  assert.equal(await w.ask(bo, { do: 'stamp', kit, turns: 1, at: [-7, bo.sim.terrain.heightAt(-7, 0) + 0.28, 0] }), '')
  same(w.h.sim, bo.sim)
  await w.ask(bo, { do: 'release', at: [seat.id, 0] })
  w.run(1)
  const parts = [...w.h.sim.build.mechanism(w.h.sim.build.parts.get(seat.id)!.links[0])].map(l => l.part)
  for (const p of parts.slice(2, 9)) w.h.sim.build.break(p)
  w.run(2.5)
  same(w.h.sim, bo.sim)
  assert.ok(bo.events.some(e => e.type === 'break'))
  assert.equal(await w.ask(bo, { do: 'lift', at: [seat.id, 0], color: colorIndex('Yellow') }), '')
  same(w.h.sim, bo.sim)
  assert.ok(w.h.sim.build.clearDebris() >= 0)
  w.h.sim.build.clear()
  w.run(0.4)
  assert.equal(bo.sim.build.parts.size, 0)
})
test('worms go the same way for everyone, and a guest can ride one', async () => {
  const w = await world(1, 'desert'),
    [bo] = w.players,
    gap = () => Math.max(...w.h.sim.worms.list.map((o, i) => o.head.distanceTo(bo.sim.worms.list[i].head)))
  assert.ok(gap() < 3, `heads ${gap().toFixed(1)} m apart`)
  const worm = bo.sim.worms.list[0],
    a = new Vector3(),
    b = new Vector3()
  w.run(1)
  assert.ok(
    worm.at(worm.s - 60, a).distanceTo(w.h.sim.worms.list[0].at(worm.s - 60, b)) < 1.5,
    'and so do their bodies',
  )
  for (let i = 0; i < 90 && worm.out < 40; i++) w.run(1)
  assert.ok(worm.out >= 40, 'one comes up')
  worm.at(worm.s - 16, a)
  bo.sim.character.teleport(a.setY(a.y + 6.5))
  w.run(1.2)
  assert.ok(bo.sim.character.perch, 'landed on it')
  assert.ok(bo.sim.worms.mount(bo.sim.character))
  w.run(0.5)
  assert.equal(w.h.sim.worms.list[0].rider, 0)
  const yaw = w.h.sim.worms.list[0].yaw
  bo.steer = bo.sim.input.steer = 1
  w.run(2)
  assert.ok(Math.abs(w.h.sim.worms.list[0].yaw - yaw) > 0.4, 'and steers it')
  assert.ok(w.h.sim.others.get(1)!.pos.distanceTo(bo.sim.character.pos) < 5)
})
test('the eagle is in the same place for everyone, one rider steers it, and others can stand on it', async () => {
  const w = await world(2),
    [bo, cy] = w.players,
    [he, be, ce] = [w.h.sim, bo.sim, cy.sim].map(s => s.eagles.list[0]),
    top = (e: typeof he, x: number, z: number) => new Vector3(x, 3, z).applyQuaternion(e.quat).add(e.pos)
  w.run(1)
  assert.ok(he.pos.distanceTo(be.pos) < 3, `${he.pos.distanceTo(be.pos).toFixed(1)} m apart`)
  bo.sim.character.teleport(top(be, 0, 0))
  cy.sim.character.teleport(top(ce, 0, 1.5))
  w.run(1)
  assert.ok(bo.sim.character.roost && cy.sim.character.roost, 'both land on it')
  assert.ok(bo.sim.eagles.mount(bo.sim.character))
  w.run(0.5)
  assert.ok(he.rider, 'the host knows')
  assert.ok(!cy.sim.eagles.mount(cy.sim.character), 'one set of reins')
  const yaw = he.yaw,
    y = he.pos.y
  Object.assign(bo.sim.input, { steer: 1, pitch: -1 })
  w.run(2)
  assert.ok(he.yaw < yaw - 0.6 && he.pos.y > y + 5, 'and it goes where the guest steers')
  Object.assign(bo.sim.input, { steer: 0, pitch: 0 })
  w.run(1)
  const seen = cy.sim.others.get(1)!
  assert.ok(seen.roost?.riding && seen.pos.distanceTo(ce.pos) < 3.2, 'the others see them riding')
  assert.ok(cy.sim.character.roost, 'and the passenger is still aboard')
  bo.sim.eagles.release(bo.sim.character)
  w.run(0.4)
  assert.ok(!he.rider)
  assert.ok(cy.sim.eagles.mount(cy.sim.character), 'then somebody else can take them')
  const real = bo.stance.bird ? bo.stance : cy.stance
  assert.deepEqual(unpackStance(packStance(real))!.bird!.slice(0, 4), real.bird!.slice(0, 4))
  const p: [number, number, number] = [0, 9, 0]
  assert.ok(isStance({ p, v: p, yaw: 0, bird: [0, 0, 0, true, 1, 1, 0, false] }))
  assert.ok(
    ![
      [0, 0, 0, true, 1, 9, 0, false],
      ['x', 0, 0, true, 1, 0, 0, false],
      [0, NaN, 0, true, 1, 0, 0, false],
    ].some(bird => isStance({ p, v: p, yaw: 0, bird })),
  )
})
test('a vehicle can be jacked up or taken apart while someone else is sitting in it', async () => {
  const w = await world(1, 'island', 3, start),
    [bo] = w.players,
    { build } = w.h.sim,
    seat = seatOf(bo.sim)
  await w.ask(bo, { do: 'release', at: [seat.id, 0] })
  w.run(1)
  bo.sim.character.sit(seat)
  bo.seat = seat
  w.h.sim.character.sit(seatOf(w.h.sim, true))
  w.h.seat = seatOf(w.h.sim, true)
  w.run(0.4)
  assert.ok(build.lift(build.parts.get(seat.id)!.links[0], 0))
  w.run(0.5)
  same(w.h.sim, bo.sim)
  assert.ok(w.h.sim.taken(build.parts.get(seat.id)!))
  assert.equal(bo.sim.character.seat, bo.sim.build.parts.get(seat.id))
  build.remove(build.parts.get(seat.id)!)
  w.run(0.5)
  assert.equal(bo.sim.character.seat, null)
  assert.equal(bo.news.at(-1), 'out')
  same(w.h.sim, bo.sim)
  // The other way around: the guest takes away the seat the host is in.
  assert.equal(await w.ask(bo, { do: 'remove', id: w.h.seat.id }), '')
  assert.equal(w.h.sim.character.seat, null)
  w.h.seat = null
  w.run(0.5)
  same(w.h.sim, bo.sim)
})

test('a vehicle whose driver is cut off is let go of, and one that is held steady is not', async () => {
  const w = await world(1, 'island', 3, start),
    [bo] = w.players,
    s = seatOf(bo.sim)
  await w.ask(bo, { do: 'release', at: [s.id, 0] })
  bo.sim.character.sit(s)
  bo.seat = s
  bo.controls = { ...IDLE, throttle: 0.3 }
  const throttle = () => w.h.sim.vehicles.machineOf(w.h.sim.build.parts.get(s.id)!)!.controls.throttle
  w.run(6)
  assert.equal(throttle(), 0.3, 'nothing new to say is not silence')
  w.cuts[0](true)
  w.run(1)
  assert.equal(throttle(), 0.3, 'a hiccup changes nothing')
  w.run(1)
  assert.equal(throttle(), 0)
  assert.equal(w.host.guests.get(1)!.seat?.id, s.id, 'the seat is still theirs')
  w.cuts[0](false)
  w.run(1)
  assert.equal(throttle(), 0.3)
})
