// Getting in: from anywhere beside a machine or aboard it, but not through a wall, and never into the wrong one.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import { assemble } from '../src/core/boatyard.ts'
import { DESTINATIONS } from '../src/core/destination.ts'
import { Sim } from '../src/core/sim.ts'
import { buildBuggy, placer } from '../src/core/starter.ts'
import { Terrain } from '../src/core/terrain.ts'
import { STUD } from '../src/core/units.ts'
import { seatFor as find } from '../src/core/vehicle/boarding.ts'
import { run } from './help.ts'
import { carry, FLAT, launch } from './skimmers.ts'

await RAPIER.init()
const { pieces } = DESTINATIONS.find(d => d.id === 'sunstone-temple')!.finds!.find(f => f.id === 'plans')!.build!
const flat = () => {
  const sim = new Sim(RAPIER, new Terrain(FLAT, []))
  sim.worms.list.length = 0
  return sim
}
/** By their ids: to say how two pieces differ, node would write out the whole world. */
const seatFor = (...of: Parameters<typeof find>) => find(...of)?.id ?? null
/** The barge at 60, 150 with its prow to the north, standing empty on the sand or hovering. */
function barge(sim: Sim, up = false) {
  const parts = assemble(sim, pieces),
    r = launch(
      sim,
      parts.find(p => p.def.seat)!,
    )
  carry(r, 60, 150)
  if (!up) sim.vehicles.vacate(r.machine())
  sim.character.seat = null
  run(sim, 4)
  if (up) r.machine().occupied = false
  const at = sim.build.worldPose(r.seat.links[0]).pos
  /** A place on the ground so far across and along from the throne, or so high above the ground. */
  return {
    seat: r.seat.id,
    throne: r.seat.links[0],
    from: (x: number, z: number, y = 0) =>
      new Vector3(at.x + x, sim.terrain.heightAt(at.x + x, at.z + z) + y, at.z + z),
  }
}

test('a barge offers its seat all the way around, on its deck, and from no further off', () => {
  for (const up of [false, true]) {
    const sim = flat(),
      { seat, from } = barge(sim, up)
    let n = 0
    for (let z = -4.5; z <= 4.5; z += 0.25)
      for (const s of [-1, 1]) {
        assert.equal(seatFor(sim, from(s * 2.1, z)), seat, `${s < 0 ? 'left' : 'right'}, ${z} m along`)
        n++
      }
    for (const [what, x, z] of [
      ['before the prow', 0, -6.8],
      ['behind the stern', 0, 6.1],
      ['by the prow', 1, -5.8],
      ['by the stern', 1.5, 5.3],
    ] as const)
      assert.equal(seatFor(sim, from(x, z)), seat, what)
    for (const [z, x] of [
      [-3.6, 0.6],
      [-2, 0],
      [3, 0],
      [3.8, 0.5],
    ])
      assert.equal(seatFor(sim, from(x, z, 1.3 + (up ? 0.65 : 0))), seat, `on deck at ${z}`)
    for (const [x, z] of [
      [4.6, 0],
      [-4.6, -3],
      [0, -9],
      [0, 9],
    ])
      assert.equal(seatFor(sim, from(x, z)), null, `not from ${x}, ${z}`)
    console.log(`  ${up ? 'hovering' : 'at rest'}: ${n} places beside it`)
  }
})

test('a wall in between keeps you out, and a jack keeps a build to its own reach', () => {
  const sim = flat(),
    { seat, from } = barge(sim),
    me = from(2.7, 2.5)
  assert.equal(seatFor(sim, me), seat)
  // Bricks between the hull and you, higher than a figure.
  const put = placer(sim, 177 * STUD, 429 * STUD)
  for (let y = 0; y < 18; y += 3) for (let z = -12; z <= 12; z += 4) put('brick-2x4', 'Red', 0, y, z, 2)
  run(sim, 0.1)
  assert.equal(seatFor(sim, me), null, 'not through the wall')
  assert.equal(seatFor(sim, from(-2.7, 2.5)), seat, 'the other side is open')

  const yard = flat(),
    parts = assemble(yard, pieces),
    high = parts.find(p => p.def.seat)!
  run(yard, 0.1)
  assert.equal(seatFor(yard, new Vector3(2.1, yard.terrain.heightAt(2.1, 4.5), 4.5)), null, 'still on its jack')
  assert.equal(seatFor(yard, yard.build.worldPose(high.links[0]).pos.clone()), high.id)
})

test('between two machines you get the one within reach, or the one you point at, and no taken seat', () => {
  const sim = flat(),
    { seat, throne, from } = barge(sim),
    car = launch(sim, buildBuggy(sim, 0, 0).seat, false)
  carry(car, 60 + 4.4, 150 + 3.6)
  run(sim, 2)
  const me = from(2.4, 4),
    d = sim.build.worldPose(car.seat.links[0]).pos.distanceTo(me)
  assert.ok(d < 3.2, `${d.toFixed(1)} m from the seat of the car`)
  assert.equal(seatFor(sim, me), car.seat.id)
  assert.equal(seatFor(sim, me, throne), seat, 'pointing at the barge')
  // Pointing at one that is out of reach leaves you the one beside you.
  assert.equal(seatFor(sim, from(-2.1, -4), car.seat.links[0]), seat)
  sim.taken = p => p === car.seat
  assert.equal(seatFor(sim, me), seat, 'somebody has the car')
  sim.taken = () => true
  assert.equal(seatFor(sim, me), null)
})

test('looking for a seat costs next to nothing: each piece once, and one look past what is in between', t => {
  const sim = flat(),
    { seat, from } = barge(sim),
    far = launch(sim, buildBuggy(sim, 0, 0).seat, false)
  carry(far, 60, 250)
  run(sim, 2)
  const pieces = sim.vehicles.machines.find(m => m.seat!.id === seat)!.parts.size,
    poses = t.mock.method(sim.build, 'worldPose').mock,
    rays = t.mock.method(sim.build.physics, 'castRay').mock,
    /** What one look from there takes: where so many pieces are, and so many rays. */
    look = (at: Vector3) => {
      poses.resetCalls()
      rays.resetCalls()
      const found = seatFor(sim, at),
        took = [poses.callCount(), rays.callCount()]
      return { found, took }
    }
  assert.ok(sim.vehicles.machines.length === 2 && pieces > 20)
  // Two more are the two seats: a machine that is far away costs no more than that.
  const near = look(from(2.1, 4)),
    away = look(from(40, 0))
  console.log(`  ${pieces} pieces: ${near.took} beside them, ${away.took} far from both`)
  assert.equal(near.found, seat)
  assert.ok(near.took[0] <= pieces + 2 && near.took[1] <= 1, `${near.took} for ${pieces} pieces`)
  assert.equal(away.found, null)
  assert.ok(away.took[0] <= 2 && away.took[1] === 0, `${away.took} from far away`)
  const t0 = performance.now()
  for (let i = 0; i < 300; i++) seatFor(sim, from(2.1, 4))
  console.log(`  ${((performance.now() - t0) / 300).toFixed(3)} ms`)
})
