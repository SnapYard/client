import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import { isKit, Plan } from '../src/core/kit.ts'
import { buildPit } from '../src/core/pit.ts'
import { alignKit, examples, liftSpot, outsideSpot, roomFor, throughDoor } from '../src/core/showroom.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import { run } from './help.ts'

await RAPIER.init()

test('browsing all four example sizes leaves the world, saves and undo stack alone', () => {
  const s = new Sim(RAPIER)
  const kits = examples(s)
  assert.ok(kits.every(k => isKit(k)))
  assert.deepEqual(
    kits.map(k => roomFor(new Plan(k))),
    [0, 1, 2, 3],
  )
  assert.equal(s.build.parts.size, 0)
  assert.equal(s.build.undoStack.length, 0)
  const k = kits[0]
  const tall = structuredClone(k)
  tall.parts[1].pos[1] = 11
  assert.equal(roomFor(new Plan(tall)), 3)
  assert.equal(alignKit(k, -Math.PI / 2), 3)
  assert.ok(throughDoor(new Plan(k)))
  assert.ok(!throughDoor(new Plan(k), 2.8, 3.22, 2))
  assert.ok(!throughDoor(new Plan(k), 2.8, 2))
  assert.ok(!throughDoor(new Plan(kits[2])))
})

for (const island of ['island', 'desert'])
  test(island + ': preview by the bench, or outside if the wings would clip the door', () => {
    const s = new Sim(RAPIER, new Terrain(island)),
      [car, buggy, plane, skiff] = examples(s)
    buildPit(s)
    const stations = s.garage.stations(),
      at = stations.at(-1)!
    s.character.teleport(at.clone().add(new Vector3(0, 0.05, -3.6)))
    run(s, 1.1)
    const bay = s.garage.spot(s.garage.at(s.character.pos)!)!
    const opening = s.garage.doorway(bay)
    if (island === 'island') {
      assert.ok(opening)
      assert.ok(Math.abs(opening.halfWidth - 2.8) < 0.005)
      assert.ok(Math.abs(opening.height - 3.22) < 0.005)
    }
    // Its roll bar is above the door on the lift. Once down on the tires it will clear the frame.
    const raised = new Plan(buggy)
    assert.ok(raised.max.y > 3.22 && raised.max.y - raised.drop < 3.22)
    assert.ok(liftSpot(s, buggy))
    const pos = liftSpot(s, car)
    assert.ok(pos)
    assert.equal(pos.turns, 0)
    assert.ok(Math.hypot(pos.x - at.x, pos.z - at.z) < 0.01)
    for (const k of [plane, skiff]) {
      assert.equal(liftSpot(s, k), null)
      const out = outsideSpot(s, k, Math.PI)
      assert.ok(out)
      assert.ok(out.z < at.z - 4)
      const plan = new Plan(k, out.turns),
        { y, gap } = plan.rest((x, z) => s.terrain.heightAt(x, z), out.x, out.z)
      assert.ok(gap < 0.61)
      assert.ok(!s.build.blocked(plan, new Vector3(out.x, y, out.z)))
    }
    s.build.stamp(new Plan(car), at)
    run(s, 0.2)
    assert.equal(liftSpot(s, car), null)
  })
