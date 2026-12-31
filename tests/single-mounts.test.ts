import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import { v3 } from '../src/core/build.ts'
import { def, extras, PARTS } from '../src/core/catalog.ts'
import { isKit, Plan } from '../src/core/kit.ts'
import { Orientation } from '../src/core/orientation.ts'
import { Sim } from '../src/core/sim.ts'
import { fitWheels, placer } from '../src/core/starter.ts'
import { PLATE, STUD } from '../src/core/units.ts'
import { drive, run, upright } from './help.ts'

await RAPIER.init()

function chassis() {
  const sim = new Sim(RAPIER)
  const put = placer(sim, 0, 0)
  const h = put('jack', 'Yellow', 0, 0, 0).def.h
  put('plate-8x16', 'Navy', 0, h, 0, 2)
  const seat = put('seat', 'Black', 0, h + 1, -1)
  put('engine-small', 'Orange', 0, h + 1, 2)
  const mounts = []
  for (const z of [-6, 1, 6]) {
    const id = z < 0 ? 'axle-single-steer' : 'axle-single'
    for (const side of [-1, 1]) mounts.push(put(id, 'Dark Gray', side * 3, h - 1, z, side < 0 ? 4 : 0))
  }
  sim.step()
  return { sim, seat, mounts }
}

test('on either side of a wide chassis, each mount accepts one wheel on the outside only', () => {
  const { sim, mounts } = chassis()
  for (const mount of mounts) {
    const link = mount.links[0],
      d = mount.def
    assert.equal(d.w, 2)
    assert.equal(d.d, 2)
    assert.equal(d.connectors.filter(c => c.type === 'pin').length, 1)
    assert.equal(extras(d), 2)
    assert.equal(d.axle!.travel, 0.31)
    assert.equal(d.axle!.bar, undefined)
    const sign = Math.sign(link.pos.x)
    const pin = (side: number) => link.pos.clone().add(new Vector3(side * (STUD + 0.05), -0.02, 0))
    const aim = (side: number, wheel = def('wheel-road')) =>
      sim.snapper.solve(wheel, new Orientation(), null, pin(side).add(new Vector3(0, -2, 0)), new Vector3(0, 1, 0), 3)
    assert.equal(aim(-sign), null)
    for (const wheel of PARTS.filter(p => p.wheel)) {
      const snap = aim(sign, wheel)
      assert.ok(snap?.valid, wheel.id)
      assert.ok(snap.pose.pos.distanceTo(pin(sign)) < 1e-6)
      assert.ok(new Vector3(1, 0, 0).applyQuaternion(snap.pose.quat).x * sign > 0.99)
    }
    const { pose, group } = aim(sign)!
    const wheel = sim.build.place('wheel-road', 0, pose, group)
    assert.ok(wheel?.mounted)
    assert.equal(aim(sign), null)
  }
})

function truck() {
  const { sim, seat, mounts } = chassis()
  for (const mount of mounts) assert.ok(fitWheels(sim, mount, 'wheel-offroad', 'Orange')[0]?.mounted)
  return { sim, seat }
}

test('six separate mounts survive a wheel removal, undo and a rotated My Builds copy', () => {
  const { sim, seat } = truck(),
    b = sim.build
  const wheels = () => sim.vehicles.machineOf(seat)!.wheels
  const wheel = wheels().find(w => w.steered)!
  assert.equal(wheels().length, 6)
  b.remove(wheel.part)
  assert.equal(wheels().length, 5)
  assert.ok(b.undo())
  assert.equal(wheels().length, 6)
  const kit = { ...b.pack(seat.links[0])!, id: 'test', name: 'Six wheeler', at: 0 }
  assert.ok(isKit(kit))
  const copy = new Sim(RAPIER),
    plan = new Plan(kit, 1)
  const { y } = plan.rest((x, z) => copy.terrain.heightAt(x, z), 0, 0)
  const parts = copy.build.stamp(plan, new Vector3(0, y, 0))
  const machine = copy.vehicles.machineOf(parts.find(p => p.def.seat)!)!
  assert.equal(machine.wheels.length, 6)
  assert.equal(machine.wheels.filter(w => w.steered).length, 2)
  assert.equal(machine.drivenWheels.length, 4)
  assert.ok(machine.wheels.every(w => !w.opposite))
  assert.equal(new Set(machine.wheels.map(w => w.axle)).size, 6)
  assert.ok(machine.track > 8 * STUD)
})

test('the six-wheeler drives over a one-sided step, steers on both mirrored mounts and brakes', () => {
  const { sim, seat } = truck()
  const link = seat.links[0]
  assert.ok(sim.build.release(link))
  const c = drive(sim, seat),
    m = sim.vehicles.machineOf(seat)!,
    body = link.group.body
  sim.physics.createCollider(RAPIER.ColliderDesc.cuboid(80, 1, 80).setTranslation(0, 149, 0))
  sim.physics.createCollider(RAPIER.ColliderDesc.cuboid(1, 1, 0.6).setTranslation(1.6, 149 + PLATE, 27))
  body.setTranslation(new Vector3(0, 151.2, 36).sub(v3(body.localCom())), true)
  run(sim, 1.5)
  const left = m.wheels.find(w => w.steered && w.side < 0)!,
    right = m.wheels.find(w => w.steered && w.side > 0)!
  assert.ok(m.wheels.every(w => w.contact && w.load > 0 && !w.opposite))
  c.throttle = 1
  let rise = 0
  run(sim, 4, () => {
    rise = Math.max(rise, right.lift - left.lift)
  })
  assert.ok(body.worldCom().z < 25, `z=${body.worldCom().z}`)
  assert.ok(rise > 0.08, `the right spring compressed ${rise} m more than the left`)
  c.steer = 1
  run(sim, 0.45)
  assert.ok(right.steer > left.steer && left.steer > 0)
  assert.ok(m.drivenWheels.every(w => w.steer === 0))
  assert.ok(body.angvel().y < -0.05)
  assert.ok(upright(seat) > 0.94)
  c.steer = 0
  c.throttle = 0
  c.brake = true
  const before = m.speed
  run(sim, 1)
  assert.ok(before > 5 && Math.abs(m.speed) < before * 0.3)
  assert.equal(sim.vehicles.machineOf(seat)!.wheels.length, 6)
})
