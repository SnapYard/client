import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import { Sim } from '../src/core/sim.ts'

await RAPIER.init()

/** Walks into a loose piece for three seconds. How far it went, and how far we did. */
function walkInto(id: string) {
  const sim = new Sim(RAPIER),
    { build, character } = sim,
    y = sim.terrain.heightAt(3, 3),
    link = build.toss(id, 0, new Vector3(3, y + 1, 3), new Vector3()).links[0]
  for (let i = 0; i < 240; i++) sim.step()
  const from = build.worldPose(link).pos
  character.teleport(new Vector3(3, y + 0.05, 7))
  for (let i = 0; i < 360; i++) {
    Object.assign(sim.input, { x: 0, y: 0, z: -1, run: false, jump: false })
    sim.step()
  }
  return { it: build.worldPose(link).pos.distanceTo(from), we: 7 - character.pos.z }
}

test('walking into a brick pushes it along, but nobody shoves a V8 about', () => {
  const brick = walkInto('brick-2x4'),
    engine = walkInto('engine-v8')
  assert.ok(brick.it > 3 && brick.we > 5, `${brick.it.toFixed(1)} m, ${brick.we.toFixed(1)} m`)
  assert.ok(engine.it < 0.1, `${engine.it.toFixed(2)} m`)
})
