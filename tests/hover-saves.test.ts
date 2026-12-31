// Hover pads in saves, in saved builds and in the world of a guest.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Vector3 } from 'three'
import { assemble } from '../src/core/boatyard.ts'
import { def } from '../src/core/catalog.ts'
import { Plan } from '../src/core/kit.ts'
import type { Sim } from '../src/core/sim.ts'
import { channelOf } from '../src/core/vehicle.ts'
import { run } from './help.ts'
import { flat } from './hovering.ts'
import { raft } from './skimmers.ts'
import { world } from './worlds.ts'

test('what is on, and on which key, is kept in saves, saved builds and the pieces of a file', () => {
  const sim = flat(),
    { seat, pads } = raft(sim)
  sim.build.setChannel(pads[0], 9)
  run(sim, 0.1)
  assert.ok(
    pads.every(p => p.up === true),
    'on from the start',
  )
  sim.vehicles.press(sim.vehicles.machineOf(seat)!, 9)
  const tell = (s: Sim) =>
      [...s.build.parts.values()]
        .filter(p => p.def.hover)
        .map(p => `${p.def.id} ${channelOf(p)} ${p.up}`)
        .sort(),
    want = ['hover-pad 7 true', 'hover-pad 7 true', 'hover-pad 7 true', 'hover-pad 9 false']
  assert.deepEqual(tell(sim), want)
  const back = flat()
  back.build.load(JSON.parse(JSON.stringify(sim.build.save())))
  assert.deepEqual(tell(back), want)
  const kit = JSON.parse(JSON.stringify(sim.build.pack(seat.links[0]))),
    stamped = flat(),
    plan = new Plan(kit, 0),
    at = new Vector3(0, plan.rest((x, z) => stamped.terrain.heightAt(x, z), 0, 0).y, 0)
  stamped.build.stamp(plan, at)
  run(stamped, 0.1)
  assert.deepEqual(tell(stamped), want)
  const h = def('jack').h
  const [, , on, off] = assemble(flat(), [
    ['jack', 'Yellow', 0, 0, 0],
    ['plate-4x12', 'Red', 0, h, 0, 2],
    ['hover-pad', 'Red', 0, h - 3, 4],
    ['hover-pad', 'Red', 0, h - 3, -4, 0, 8, false],
  ])
  assert.deepEqual([on.up ?? true, off.up, channelOf(on), channelOf(off)], [true, false, 7, 8])
})

test('a guest sees the pads light up and the machine where the host has it', async () => {
  const w = await world(1, 'desert', 3, h => {
      h.sim.worms.list.length = 0
      raft(h.sim)
    }),
    [bo] = w.players,
    seat = [...w.h.sim.build.parts.values()].find(p => p.def.seat)!
  w.h.sim.build.release(seat.links[0])
  w.h.sim.character.sit(seat)
  w.h.seat = seat
  w.run(4)
  const mine = bo.sim.build.parts.get(seat.id)!,
    m = bo.sim.vehicles.machineOf(mine)!
  assert.ok(m.hovering && m.aloft)
  for (const p of m.pads) assert.equal(bo.sim.vehicles.pads.get(p.id)!.fill, 1)
  const y = (s: Sim) => s.build.worldPose(s.build.parts.get(seat.id)!.links[0]).pos.y
  assert.ok(Math.abs(y(bo.sim) - y(w.h.sim)) < 0.02, `${y(bo.sim).toFixed(3)} for ${y(w.h.sim).toFixed(3)}`)
  w.h.sim.vehicles.press(w.h.sim.vehicles.machineOf(seat)!, 7)
  w.run(4)
  for (const p of m.pads) assert.ok(p.up === false && bo.sim.vehicles.pads.get(p.id)!.fill === 0, 'and go out')
})
