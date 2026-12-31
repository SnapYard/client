import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Quaternion, Vector3 } from 'three'
import { act } from '../src/core/act.ts'
import { q4 } from '../src/core/build.ts'
import { boundsOf, def } from '../src/core/catalog.ts'
import { Sim } from '../src/core/sim.ts'
import { buildPlane, buildRoadster, placer } from '../src/core/starter.ts'
import { PLATE } from '../src/core/units.ts'
import { drive, run, upright } from './help.ts'

await RAPIER.init()

/** The plane in a steady turn, built at this place. */
function turning(x: number, z: number) {
  const sim = new Sim(RAPIER)
  sim.terrain.ensure(x, z, 30)
  const { seat } = buildPlane(sim, x, z)
  sim.build.release(seat.links[0])
  run(sim, 1)
  const c = drive(sim, seat)
  sim.vehicles.press(sim.vehicles.machineOf(seat)!, 2)
  run(sim, 5)
  c.on = 1 << 5
  run(sim, 1)
  return { sim, seat, group: seat.links[0].group }
}

test('a turning build is drawn moving evenly, however far from the middle it was made', () => {
  for (const [x, z] of [
    [9.8, -1],
    [150, 104],
  ]) {
    const { sim, seat, group } = turning(x, z),
      pos = new Vector3(),
      quat = new Quaternion(),
      moved: number[] = []
    assert.ok(Math.abs(group.body.angvel().y) > 0.5, 'turning')
    let last: Vector3 | null = null
    for (let i = 0; i < 90; i++) {
      // A screen that is never quite in step with the physics.
      sim.advance((1 + 0.1 * Math.sin(i * 2.1)) / 60)
      sim.bodyPose(group, pos, quat)
      const at = seat.links[0].pos.clone().applyQuaternion(quat).add(pos)
      if (last) moved.push(at.distanceTo(last))
      last = at
    }
    const least = Math.min(...moved),
      most = Math.max(...moved)
    console.log(`  built at ${x}, ${z}: ${(least * 1000).toFixed(0)} to ${(most * 1000).toFixed(0)} mm a frame`)
    assert.ok(most < least * 1.35, `${least} to ${most}`)
  }
})
test('a build is drawn part of the way through its turn, and not smeared when it is put somewhere else', () => {
  const { sim, group } = turning(150, 104),
    pos = new Vector3(),
    quat = new Quaternion()
  sim.advance(1 / 120)
  const from = q4(group.body.rotation())
  group.body.setAngvel({ x: 0, y: 3, z: 0 }, true)
  while (sim.alpha < 0.4 || sim.alpha > 0.6) sim.advance(1 / 500)
  sim.advance(1 / 120)
  const to = q4(group.body.rotation())
  sim.bodyPose(group, pos, quat)
  assert.ok(from.angleTo(to) > 0.01)
  const left = quat.angleTo(to) * 120
  assert.ok(left > 1 && left < 2.2, `${left.toFixed(2)} radians a second still to go`)
  const t = group.body.translation()
  group.body.setTranslation({ x: t.x + 30, y: t.y, z: t.z }, true)
  sim.bodyPose(group, pos, quat)
  assert.ok(Math.abs(pos.x - t.x - 30) < 1e-3)
})
test('flipping sets a car on its wheels, and leaves what stands on the ground alone', () => {
  const sim = new Sim(RAPIER),
    car = buildRoadster(sim, 0, 2),
    b = sim.build
  b.release(car.seat.links[0])
  run(sim, 1)
  const body = car.seat.links[0].group.body
  body.setRotation({ x: 0, y: 0, z: 1, w: 0 }, true)
  const c = body.worldCom(),
    t = body.translation()
  body.setTranslation({ x: t.x - c.x, y: t.y + 4 - c.y, z: t.z - c.z }, true)
  assert.ok(upright(car.seat) < -0.9)
  assert.ok(sim.vehicles.flip(sim.vehicles.machineOf(car.seat)!))
  run(sim, 3)
  assert.ok(upright(car.seat) > 0.98)

  const put = placer(sim, 9, -9),
    base = put('brick-4x4', 'Yellow', 0, 0, 0),
    turn = put('turntable-motor', 'Dark Gray', 0, 3, 0).links[1],
    add = (id: string, y: number) =>
      b.place(id, 2, { pos: turn.pos.clone().add(new Vector3(0, y * PLATE, 0)), quat: new Quaternion() }, turn.group)!
  add('plate-4x12', 2)
  const seat = add('seat', 3)
  run(sim, 0.5)
  const y = () => b.worldPose(base.links[0]).pos.y,
    was = y()
  assert.ok(base.links[0].group.fixed && !seat.links[0].group.fixed)
  assert.equal(sim.vehicles.flip(sim.vehicles.machineOf(seat)!), false)
  run(sim, 1)
  assert.equal(y(), was)
  // Whoever asks is told why nothing happened.
  const who = { id: 0, pos: sim.character.pos, seat, here: true }
  sim.vehicles.machineOf(seat)!.occupied = true
  assert.equal(act(sim, who, { do: 'flip', seat: seat.id }).why, 'It’s fixed in place')
})
test('flipping a tall build stands it on the ground, not in it', () => {
  const sim = new Sim(RAPIER),
    put = placer(sim, 6, 6),
    h = def('jack').h
  sim.build.rules.breakage = false
  put('jack', 'Yellow', 0, 0, 0)
  put('plate-4x4', 'Red', 0, h, 0)
  const seat = put('seat', 'Black', -1, h + 1, 0)
  for (let k = 0; k < 10; k++) put('brick-2x2', 'Red', 1, h + 1 + k * 3, 0)
  put('weight', 'Black', 1, h + 31, 0)
  sim.build.release(seat.links[0])
  const body = seat.links[0].group.body,
    m = () => sim.vehicles.machineOf(seat)!
  body.setRotation({ x: 0, y: 0, z: -Math.SQRT1_2, w: Math.SQRT1_2 }, true)
  const c = body.worldCom(),
    t = body.translation()
  body.setTranslation({ x: t.x + 6 - c.x, y: t.y + 4 - c.y, z: t.z + 6 - c.z }, true)
  run(sim, 4)
  assert.ok(Math.abs(upright(seat)) < 0.3, 'lies on its side')
  assert.ok(sim.vehicles.flip(m()))
  const under = () =>
    Math.min(
      ...[...m().parts].map(p => {
        const w = sim.build.worldPose(p.links[0])
        return w.pos.y + boundsOf(p.def, w.quat).min.y - sim.terrain.heightAt(w.pos.x, w.pos.z)
      }),
    )
  assert.ok(under() > 0, `starts ${under().toFixed(2)} m above the ground`)
  run(sim, 4)
  assert.ok(under() > -0.05, `stands ${under().toFixed(2)} m above the ground`)
})
