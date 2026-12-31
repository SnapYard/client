// Lift is not switched on under a roof: in a room of the world a machine stays down, and whoever asks is told why.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import { act } from '../src/core/act.ts'
import type { Part } from '../src/core/build.ts'
import { checkDestination, type Destination } from '../src/core/destination.ts'
import { Sim } from '../src/core/sim.ts'
import { placer } from '../src/core/starter.ts'
import { Terrain } from '../src/core/terrain.ts'
import { PLATE } from '../src/core/units.ts'
import { ROOFED } from '../src/core/vehicle.ts'
import { drive, run } from './help.ts'

await RAPIER.init()
/** A flat of 12 plates on the north side of Gull Rock, and a shed of ten meters by ten over the middle of it, eight high. */
const FLOOR = 12 * PLATE,
  X = 0,
  Z = -24,
  /** East of the shed, under the sky. */
  OUT = 9
function rock() {
  const d = JSON.parse(readFileSync(new URL('./fixtures/gull-rock.json', import.meta.url), 'utf8')) as Destination
  d.land.forms!.push({ shape: 'flat', name: 'apron', x: X, z: Z, rx: 13, rz: 11, blend: 3, plates: 12 })
  d.scatter!.clear!.push([X, Z, 15, 13])
  d.rooms = [{ id: 'shed', at: [X, FLOOR, Z], size: [10, 8, 10], entrance: 'south', sound: 'stone-hall' }]
  return d
}
/**
 * A deck with a seat and a balloon on the flat, so far east of the middle of the shed: a large one, which carries it, or
 * a small one, which does not. Whoever sits in it asks as a visitor does, from another computer.
 */
function craft(east: number, { small = false, jacked = false } = {}) {
  const sim = new Sim(RAPIER, new Terrain('island', [rock()])),
    o = sim.terrain.offshore[0],
    at = new Vector3(o.x + X + east, FLOOR, o.z + Z)
  sim.terrain.ensure(at.x, at.z, 40)
  sim.character.teleport(at.clone().add(new Vector3(0, 0.2, 4)))
  run(sim, 0.2)
  const put = placer(sim, at.x, at.z, FLOOR)
  put('jack', 'Yellow', 0, 0, 0)
  put('plate-4x12', 'Red', 0, 9, 0, 2)
  const seat = put('seat', 'Black', 0, 10, 0),
    bags: Part[] = [small ? put('balloon-small', 'Red', 0.5, 10, 1.5) : put('balloon', 'Red', 0, 10, -4)]
  // Ballast behind the small one, so that it cannot carry the craft and does not stand it on end.
  if (small) for (const h of [0, 3]) put('brick-2x4', 'Gray', -1, 10 + h, 3, 2)
  if (!jacked) sim.build.release(seat.links[0])
  run(sim, 1)
  drive(sim, seat)
  const m = () => sim.vehicles.machineOf(seat)!,
    who = { id: 1, pos: sim.character.pos, seat },
    key = (n: number | null) => act(sim, who, { do: 'press', seat: seat.id, n }).why,
    // Not the body's own place, which stays where the build was made.
    y = () => sim.build.worldPose(seat.links[0]).pos.y
  /** Sets the whole craft down somewhere else, as it flies. */
  const move = (by: Vector3) => {
    for (const g of m().groups) {
      const t = g.body.translation()
      g.body.setTranslation({ x: t.x + by.x, y: t.y + by.y, z: t.z + by.z }, true)
    }
  }
  return { sim, seat, bags, m, key, y, move }
}

test('the fixture is a sound destination with its shed', () => {
  assert.deepEqual(checkDestination(rock()), [])
})

test('in a room the key for lift is refused with the reason, and the machine stays where it stands', () => {
  for (const n of [2, null]) {
    const { sim, bags, key, y, m } = craft(0),
      low = y()
    assert.equal(key(n), ROOFED)
    assert.equal(ROOFED, 'A roof is overhead')
    assert.ok(
      bags.every(p => !p.up),
      'nothing is switched on',
    )
    run(sim, 3)
    assert.ok(Math.abs(y() - low) < 0.02, `it moved ${(y() - low).toFixed(3)} m`)
    assert.ok(!m().aloft)
  }
  // The owner of the world is told the same by the machine itself, with what it weighs and lifts as it is.
  const { sim, m } = craft(0),
    told = sim.vehicles.press(m(), 2)!
  assert.deepEqual([told.why, told.up, told.lift], [ROOFED, false, 0])
  assert.ok(told.weight > 0)
})

test('under the sky beside it the same key takes the same machine up', () => {
  const { sim, bags, key, y } = craft(OUT),
    low = y()
  assert.equal(key(2), '')
  assert.ok(bags.every(p => p.up))
  run(sim, 4)
  assert.ok(y() > low + 4, `rose ${(y() - low).toFixed(1)} m`)
})

test('lift that is on already stays on in a room, and can be switched off there but not on again', () => {
  const { sim, bags, key, y, move } = craft(OUT)
  assert.equal(key(2), '')
  run(sim, 0.8)
  // It drifts in under the roof, just off the floor.
  move(new Vector3(-OUT, 0, 0))
  const low = y()
  run(sim, 1)
  assert.ok(bags.every(p => p.up))
  assert.ok(y() > low + 0.5 && y() < FLOOR + 8, `it goes on up in there: ${(y() - low).toFixed(2)} m`)
  assert.equal(key(2), '', 'off')
  assert.ok(bags.every(p => !p.up))
  assert.equal(key(2), ROOFED, 'and not on again')
  assert.ok(bags.every(p => !p.up))
})

test('lift too little to rise by is switched on anywhere, and on a jack lift that would rise is not', () => {
  const light = craft(0, { small: true }),
    low = light.y(),
    { weight } = light.sim.vehicles.balance(light.m())
  assert.ok(weight > light.bags[0].def.lift!, `it weighs ${weight.toFixed(0)} N`)
  assert.equal(light.key(4), '')
  assert.ok(light.bags[0].up)
  run(light.sim, 6)
  // The lighter end comes up a little, and that is all.
  assert.ok(Math.abs(light.y() - low) < 0.5, `and it stays down: ${(light.y() - low).toFixed(2)} m`)
  const jacked = craft(0, { jacked: true })
  assert.equal(jacked.key(2), ROOFED)
  assert.equal(craft(OUT, { jacked: true }).key(2), '')
})

test('a roof of the player’s own pieces is no room, and neither is the air over one', () => {
  const { sim, seat, key, bags } = craft(OUT),
    { pos } = sim.build.worldPose(seat.links[0])
  // A slab on four posts over the seat, three meters up.
  const put = placer(sim, pos.x, pos.z, FLOOR)
  for (const x of [-4, 4]) for (const z of [-4, 4]) for (let h = 0; h < 8; h++) put('brick-2x2', 'Gray', x, h * 3, z)
  put('plate-8x8', 'Gray', 0, 24, 0)
  run(sim, 0.2)
  const ray = new RAPIER.Ray({ x: pos.x, y: pos.y + 1.2, z: pos.z }, { x: 0, y: 1, z: 0 })
  assert.ok(sim.physics.castRay(ray, 6, true), 'the slab is over the seat')
  assert.equal(key(2), '')
  assert.ok(bags.every(p => p.up))
  // Over the shed's roof, higher than its room goes.
  const above = craft(0)
  above.move(new Vector3(0, 9, 0))
  assert.equal(above.key(2), '')
})
