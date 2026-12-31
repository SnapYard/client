// Walking about on a vehicle: a person is carried by it and weighs on it, and does nothing else to it.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import { Sim } from '../src/core/sim.ts'
import { buildPlane, buildRoadster, FLYER_SPOT } from '../src/core/starter.ts'
import { run } from './help.ts'

await RAPIER.init()

/** The plane off its jack and at rest, as a save has it. */
const saved = (() => {
  const sim = new Sim(RAPIER),
    plane = buildPlane(sim, ...FLYER_SPOT)
  run(sim, 0.5)
  sim.build.remove(plane.jack)
  run(sim, 3)
  return JSON.stringify(sim.build.save())
})()
/** Somebody set down over the right wing, so far along it and across it, who then does as `each` says. What came of it. */
function onTheWing(dx: number, dy: number, dz: number, seconds: number, each: (sim: Sim, t: number) => void) {
  const sim = new Sim(RAPIER)
  sim.build.load(JSON.parse(saved))
  run(sim, 1)
  const wing = [...sim.build.parts.values()].find(p => p.def.id === 'wing-right')!,
    at = sim.build.worldPose(wing.links[0]).pos,
    body = wing.links[0].group.body,
    off: string[] = []
  sim.build.listeners.push(e => {
    if (e.type === 'break') off.push(e.part.def.id)
  })
  let fastest = 0
  sim.character.teleport(new Vector3(at.x + dx, at.y + dy, at.z + dz))
  run(sim, seconds, t => {
    each(sim, t)
    const v = body.linvel()
    fastest = Math.max(fastest, Math.hypot(v.x, v.y, v.z))
  })
  return { off, fastest, feet: sim.character.pos.y - at.y, groups: sim.build.groups.size }
}

test('running to and fro along a wing knocks nothing off it and does not throw the plane', () => {
  // These lines go over the small cores that stand on the wing by one stud each, and off their edges.
  for (const dz of [-0.4, -0.35, -0.2, 0.35])
    for (const fast of [true, false]) {
      const { off, fastest, groups } = onTheWing(-0.5, 0.8, dz, 12, (sim, t) => {
        sim.input.run = fast
        sim.input.x = t < 0.8 ? 0 : Math.floor(t / 1.5) % 2 ? -1 : 1
      })
      assert.deepEqual(off, [], `${dz} ${fast ? 'running' : 'walking'}`)
      assert.equal(groups, 1)
      assert.ok(fastest < 1, `${dz} ${fast ? 'running' : 'walking'}: the plane went at ${fastest.toFixed(2)} m/s`)
    }
})

test('dropping onto a wing from high up leaves the plane whole and where it was', () => {
  for (const high of [1.5, 6]) {
    const { off, fastest, feet } = onTheWing(-0.5, high, -0.35, 4, () => {})
    assert.deepEqual(off, [])
    assert.ok(fastest < 0.5, `from ${high} m: ${fastest.toFixed(2)} m/s`)
    assert.ok(feet > 0 && feet < 0.8, `stands on it: ${feet.toFixed(2)}`)
  }
})

test('standing still on a car that leans and never comes to rest, nobody slides along it', () => {
  // A boat or a craft in the air is never at rest. On land a loose car is, after a moment, and that hid this.
  const sim = new Sim(RAPIER),
    car = buildRoadster(sim, 0, 2, { wheel: 'wheel-offroad' }),
    c = sim.character,
    body = car.seat.links[0].group.body
  sim.build.release(car.seat.links[0])
  run(sim, 2)
  const plate = [...sim.build.parts.values()].find(p => p.def.id === 'plate-2x4')!
  c.teleport(sim.build.worldPose(plate.links[0]).pos.add(new Vector3(0, 0.24, 0)))
  run(sim, 1)
  const at = c.pos.clone()
  run(sim, 6, () => body.wakeUp())
  assert.ok(c.grounded)
  assert.ok(c.pos.distanceTo(at) < 0.03, `slid ${c.pos.distanceTo(at).toFixed(3)} m in six seconds`)
})
