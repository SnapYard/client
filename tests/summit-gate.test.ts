// The way in on top of the mountain at sea, for whoever flies there: where it is, who is pointed to it, and that there is room around it.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Vector3 } from 'three'
import type { SaveData } from '../src/core/build.ts'
import { atSummitGate, beforeSummitGate, dock, onTop, quay, RISEN, rocks, summitGate } from '../src/core/sanctuary.ts'
import { HOME } from '../src/core/island.ts'
import { Sim } from '../src/core/sim.ts'
import { startersOf } from '../src/core/starter.ts'
import { Terrain } from '../src/core/terrain.ts'
import { roundTo, wayIn, type Comer } from '../src/game/way-in.ts'
import type { Place } from '../src/game/store.ts'
import { run } from './help.ts'
import RAPIER from './physics.ts'
import { game } from './saves-page.ts'

const { visit } = await game(),
  site = HOME.sanctuary!,
  gate = summitGate(site),
  pier = quay(site),
  on = { x: gate.x, y: gate.y, z: gate.z - 20 },
  swims = { x: pier.x - 6, y: 0, z: pier.z + 20 },
  /** Which way in somebody is shown, who has the marker off and has never been inside unless it says so. */
  shown = (at: Comer['at'], how: Comer['how'] = 'foot', more: Partial<Comer> = {}) =>
    wayIn(site, { at, how, tracking: false, through: false, ...more })

test('whoever is on top is shown the gate there, and whoever is lower the pier', () => {
  assert.equal(shown(on), 'summit')
  assert.equal(shown(on, 'parked'), 'summit')
  assert.equal(shown({ ...on, y: gate.y + 20 }), 'summit', 'from a ridge')
  assert.equal(shown(swims), 'pier')
  assert.equal(shown({ ...on, y: 10 }), 'pier', 'from a ledge of the cliff')
  assert.equal(shown({ ...swims, x: pier.x - 200 }), null, 'from out at sea')
})
test('nobody is nagged who only passes by, or has been inside', () => {
  const over = { ...on, y: gate.y + 40 }
  assert.equal(shown(over, 'flying'), null)
  assert.equal(shown(over, 'flying', { tracking: true }), 'summit', 'who follows the marker is led to it')
  assert.equal(shown({ ...over, x: over.x - 400 }, 'flying', { tracking: true }), null)
  for (const at of [on, swims, over]) {
    assert.equal(shown(at, 'boat', { tracking: true }), null, 'boats are led to the pier as ever')
    for (const how of ['foot', 'parked', 'flying'] as const) assert.equal(shown(at, how, { through: true }), null)
  }
  assert.equal(shown(on, 'foot', { through: true, tracking: true }), 'summit', 'unless they ask for it')
})
test('a swimmer is led around the mountain to the pier, from every side of it, and never into the rock', () => {
  const [X, Z] = site.at,
    // What stands higher out of the water than a beach that one can walk over.
    tall = rocks(site).filter(r => r.y + r.h / 2 > 1 && r.y - r.h / 2 < 1)
  for (let a = 0; a < 24; a++) {
    // All along the edge of a field that the mountain lies in the middle of.
    const [c, t] = [Math.cos((a * Math.PI) / 12), Math.sin((a * Math.PI) / 12)],
      out = 1 / Math.max(Math.abs(c), Math.abs(t)),
      at = { x: X + 86 * c * out, y: 0, z: Z + 72 * t * out },
      left = roundTo(site, at).far
    let swum = 0
    // To the boards, or to the stairs beside them.
    while (Math.hypot(at.x - pier.x, at.z - pier.z) > 6) {
      const to = roundTo(site, at),
        r = Math.hypot(to.x - at.x, to.z - at.z)
      at.x += ((to.x - at.x) / r) * Math.min(1, r)
      at.z += ((to.z - at.z) / r) * Math.min(1, r)
      swum++
      assert.ok(swum < 330, `from ${a} it goes nowhere`)
      assert.ok(
        !tall.some(r => Math.abs(at.x - r.x) < r.w / 2 && Math.abs(at.z - r.z) < r.d / 2),
        `from ${a} through the rock at ${at.x - X}, ${at.z - Z}`,
      )
    }
    assert.ok(Math.abs(swum + 6 - left) < 9, `from ${a}: said ${left}, was ${swum}`)
  }
})
test('the gate on top opens only from right in front of it', () => {
  const at = (out: number, side = 0, up = 0) =>
    atSummitGate(site, { x: gate.x + side, y: gate.y + up, z: gate.z - out })
  assert.ok(at(2) && at(4, 2))
  for (const [out, side, up] of [
    [-2, 0, 0],
    [8, 0, 0],
    [2, 6, 0],
    [2, 0, 3],
    [2, 0, -6],
  ])
    // prettier-ignore
    assert.equal(at(out, side, up), false, `${out} ${side} ${up}`)
  for (let id = 0; id < 4; id++) assert.equal(atSummitGate(site, beforeSummitGate(site, id)), false)
  assert.equal(dock(site, gate).threshold, false)
})
test('there is paving to walk in on and to come out on, and the doors are solid', () => {
  const sim = new Sim(RAPIER, new Terrain('island')),
    c = sim.character
  for (const at of [0, 1, 2, 3].map(id => beforeSummitGate(site, id))) {
    c.teleport(new Vector3(at.x, at.y, at.z))
    for (let i = 0; i < 120; i++) sim.step()
    assert.ok(c.grounded)
    assert.ok(Math.hypot(c.pos.x - at.x, c.pos.y - gate.y, c.pos.z - at.z) < 0.15, JSON.stringify(c.pos))
  }
  const ahead = (side: number) =>
    sim.physics.castRay(
      new RAPIER.Ray({ x: gate.x + side, y: gate.y + 1, z: gate.z - 5.4 }, { x: 0, y: 0, z: 1 }),
      20,
      true,
    )?.timeOfImpact
  for (const side of [-1.5, 0, 1.5]) assert.ok(Math.abs(ahead(side)! - 5.4) < 0.7, `${side}: ${ahead(side)}`)
  sim.physics.free()
})
test('a friend who joins somebody on top, or in the air over it, arrives on top too', () => {
  const sim = new Sim(RAPIER, new Terrain('island'))
  sim.step()
  for (const up of [0, 30]) {
    const at = sim.clearing(new Vector3(gate.x, gate.y + up, gate.z - 14))
    assert.ok(onTop(site, at) && Math.abs(at.y - gate.y) < 0.5, `${up}: ${JSON.stringify(at)}`)
  }
  sim.physics.free()
})
test('what was parked where the gate now stands is set down in front of it, whole, and the rest stays', () => {
  const old = new Sim(RAPIER, new Terrain('island'))
  old.terrain.ensure(gate.x, gate.z, 40)
  const [car, other] = [-12, 12].map(side => {
      const { seat } = startersOf(old.terrain.island).car(old, 0, 0)
      old.build.release(seat.links[0])
      const from = old.build.worldPose(seat.links[0]).pos.clone()
      for (const { body } of new Set([...old.build.mechanism(seat.links[0])].map(l => l.group))) {
        const { x, y, z } = body.translation()
        body.setTranslation({ x: x - from.x + gate.x + side, y: y + gate.y + 0.4, z: z - from.z + gate.z - 20 }, true)
      }
      return seat
    }),
    bricks = (sim: Sim, id: number) => sim.build.mechanism(sim.build.parts.get(id)!.links[0]).size,
    where = (sim: Sim, id: number) => sim.build.worldPose(sim.build.parts.get(id)!.links[0]).pos.clone(),
    whole = bricks(old, car.id)
  run(old, 4)
  const mine = new Set([...old.build.mechanism(car.links[0])].map(l => l.part.id)),
    was = where(old, car.id)
  // In the doors, across them, as a save from before there was a gate can have it.
  for (const into of [-1, 0]) {
    const build: SaveData = JSON.parse(JSON.stringify(old.build.save()))
    for (const g of new Set(build.parts.filter(p => mine.has(p.id)).flatMap(p => p.groups))) {
      build.groups[g].t[0] += gate.x - was.x
      build.groups[g].t[2] += gate.z + into - was.z
    }
    const saved = { build, at: [gate.x, gate.y, gate.z - 0.3], yaw: 1, stocked: [RISEN] },
      kept = JSON.stringify(saved),
      { sim } = visit('island', saved as Place)
    assert.equal(JSON.stringify(saved), kept, 'the save itself is not touched')
    run(sim, 6)
    const now = where(sim, car.id)
    assert.equal(bricks(sim, car.id), whole, 'in one piece')
    assert.ok(onTop(site, now) && gate.z - now.z > 5 && gate.z - now.z < 16, JSON.stringify(now))
    assert.ok(where(sim, other.id).distanceTo(where(old, other.id)) < 0.05, 'the other one stays')
    assert.ok(onTop(site, sim.character.pos) && sim.character.pos.z < gate.z - 2, 'and so does who stood there')
  }
  old.physics.free()
})
