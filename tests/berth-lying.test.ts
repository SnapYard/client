// The Emberkeel in the forge’s dock before anybody has her: she lies there, solid, behind a gate with no way around it.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import { act, type Act } from '../src/core/act.ts'
import { boatKit, waterline } from '../src/core/boatyard.ts'
import { def } from '../src/core/catalog.ts'
import { Plan } from '../src/core/kit.ts'
import { Orientation } from '../src/core/orientation.ts'
import { stock } from '../src/core/pit.ts'
import { alignKit } from '../src/core/showroom.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import { wayOut } from '../src/core/terrain/rooms.ts'
import { apart, at, docked, go, me, PIECES_OF_HER, poses, ship, SOLVED } from './dock.ts'
import { DOWN, drive, run } from './help.ts'

test('she lies in the dock as she will float, and nothing can be done to her', () => {
  const sim = docked(false),
    lying = ship(sim)!
  assert.equal(lying.length, PIECES_OF_HER)
  assert.equal(sim.build.parts.size, 0, 'she is not among the builds of the world')
  assert.equal(sim.vehicles.machines.length, 0, 'and nobody can drive her')
  const start = poses(sim, lying)
  let most = [0, 0]
  run(sim, 20, () => {
    const [m, d] = apart(start, poses(sim, lying))
    most = [Math.max(most[0], m), Math.max(most[1], d)]
  })
  console.log(`  at her berth she moves ${most[0].toFixed(3)} m and ${most[1].toFixed(2)} degrees at most`)
  assert.ok(most[0] > 0.005 && most[0] < 0.6 && most[1] < 3, 'she rides the waves and goes nowhere')
  // She is where the file says, with her bow to the east.
  const hulls = lying.filter(p => p.def.marine === 'hull'),
    fore = new Vector3(0, 0, -1).applyQuaternion(sim.build.worldPose(hulls[0].links[0]).quat)
  assert.ok(fore.x > 0.999, 'bow to the east')
  for (const p of hulls) assert.ok(Math.abs(sim.build.worldPose(p.links[0]).pos.z - at(sim, 0, 0, 3.5).z) < 0.1)

  // Building on her, by studs or by a clip, is refused, and so is taking a piece off her.
  const deck = at(sim, 53, 5, 3.5),
    hit = sim.physics.castRay(new RAPIER.Ray(deck, { x: 0, y: -1, z: 0 }), 5, true)!,
    top = deck.y - hit.timeOfImpact
  assert.ok(top > 0.8, `her deck is ${top} m up`)
  for (const id of ['brick-2x2', 'tile-2x2', 'lamp-head']) {
    const aim = sim.snapper.aim(deck, DOWN, 5),
      shown = sim.snapper.solve(def(id), new Orientation(), aim, deck, DOWN, 5)
    assert.ok(shown && !shown.valid && shown.action === 'none', `${id} snaps nowhere on her deck`)
    assert.equal(shown.reason, 'You can’t build on this')
    // A guest who says that it is held there is not believed.
    const pos = [deck.x, top + 0.005, deck.z] as [number, number, number],
      guest = { ...me(sim), id: 1, here: false },
      put: Act = { do: 'place', def: id, color: 3, pos, quat: [0, 0, 0, 1], group: 0, clip: 'ground' }
    assert.notEqual(act(sim, guest, put).why, '', `${id} on her deck`)
  }
  assert.notEqual(act(sim, me(sim), { do: 'remove', id: lying[4].id }).why, '')
  assert.notEqual(act(sim, me(sim), { do: 'release', at: [lying[4].id, 0] }).why, '')
  assert.equal(ship(sim)!.length, PIECES_OF_HER)
})

test('neither a swimmer nor a boat goes through her', () => {
  const sim = docked()
  // Swimming south from the quay, straight at her side.
  go(sim, 48, -0.6, -4)
  const c = sim.character
  run(sim, 0.5)
  sim.input.z = 1
  let far = -Infinity
  run(sim, 8, () => (far = Math.max(far, c.pos.z)))
  sim.input.z = 0
  const side = at(sim, 0, 0, 3.5 - 2.8).z
  console.log(`  a swimmer gets to ${(side - far).toFixed(2)} m from her side`)
  assert.ok(far < side + 0.35 && far > side - 1, 'stopped by her side')

  // A skiff driven at her bow from the hall. It comes to a stop, and she does not give way.
  const kit = boatKit(sim, 'launch')!,
    was = sim.build.worldPose(ship(sim)![0].links[0]).pos.clone(),
    from = at(sim, 70, 0, 3.5)
  sim.terrain.ensure(from.x, from.z, 40)
  const plan = new Plan(kit, alignKit(kit, Math.PI / 2)),
    seat = sim.build.stamp(plan, from.setY(waterline(plan))).find(p => p.def.seat)!
  sim.build.release(seat.links[0])
  const m = drive(sim, seat)
  m.throttle = 1
  let least = Infinity
  run(sim, 6, () => (least = Math.min(least, sim.build.worldPose(seat.links[0]).pos.x)))
  const bow = at(sim, 48.3 + 10.2, 0, 0).x
  assert.ok(least > bow, `the skiff's seat got to ${(least - bow).toFixed(2)} m from her stem`)
  assert.ok(sim.build.worldPose(ship(sim)![0].links[0]).pos.distanceTo(was) < 0.3)
})

/** Whether something 36 cm across finds its way from the hall to the dock, through the water, on foot or through the air: it tries every free spot. */
function waysIn(sim: Sim) {
  const step = 0.35,
    [x0, y0, z0] = [28, -2.7, -36],
    [nx, ny, nz] = [160, 110, 180],
    ball = new RAPIER.Ball(0.18),
    turn = { x: 0, y: 0, z: 0, w: 1 },
    seen = new Uint8Array(nx * ny * nz),
    here = [Math.round((68 - x0) / step), Math.round((3.5 - y0) / step), Math.round((3.5 - z0) / step)],
    todo = [(here[0] * ny + here[1]) * nz + here[2]]
  seen[todo[0]] = 1
  for (let c = todo.pop(); c !== undefined; c = todo.pop()) {
    const k = c % nz,
      j = Math.floor(c / nz) % ny,
      i = Math.floor(c / nz / ny),
      [x, y, z] = [x0 + i * step, y0 + j * step, z0 + k * step]
    if (x > 38 && x < 59 && y > -1 && y < 8 && z > -15 && z < 7) return true
    for (const [a, b, d] of [
      [i + 1, j, k],
      [i - 1, j, k],
      [i, j + 1, k],
      [i, j - 1, k],
      [i, j, k + 1],
      [i, j, k - 1],
    ]) {
      const n = (a * ny + b) * nz + d
      if (a < 0 || b < 0 || d < 0 || a >= nx || b >= ny || d >= nz || seen[n]) continue
      seen[n] = 1
      const p = at(sim, x0 + a * step, y0 + b * step, z0 + d * step)
      if (!sim.physics.intersectionWithShape(p, turn, ball, undefined, undefined, sim.character.collider)) todo.push(n)
    }
  }
  return false
}
test('while the gate is shut there is no way around it: not under water, over the roof or through a gap', () => {
  const sim = new Sim(RAPIER, new Terrain('island'))
  stock(sim)
  go(sim, 68, 3, 3.5)
  for (const [x, z] of [
    [40, -10],
    [48, 20],
    [60, 25],
    [30, 25],
    [30, -30],
    [70, -30],
  ]) {
    const p = at(sim, x, 0, z)
    sim.terrain.ensure(p.x, p.z, 45)
  }
  sim.step()
  assert.equal(waysIn(sim), false)
  sim.terrain.solve([SOLVED], true)
  sim.step()
  assert.equal(waysIn(sim), true)
})

test('the way out of the dock leads east through the hall to the open sea', () => {
  const sim = new Sim(RAPIER, new Terrain('island')),
    way = wayOut(sim.terrain.rooms, at(sim, 48, 0.5, 3.5))!
  assert.deepEqual([...way.out], [1, 0])
  assert.ok(Math.abs(way.meters - (87.5 - 48)) < 1.5, `${way.meters} m`)
  assert.equal(wayOut(sim.terrain.rooms, at(sim, 100, 0.5, 3.5)), null)
})
