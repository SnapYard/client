import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import { Sim } from '../src/core/sim.ts'
import { run } from './help.ts'

await RAPIER.init()

/** Somebody on Volcano Island who walks to places on it, in the destination's own meters. */
function walker() {
  const s = new Sim(RAPIER),
    v = s.terrain.offshore.find(o => o.spec.id === 'volcano-island')!,
    c = s.character,
    at = (x: number, z: number) => [v.x + x, v.z + z] as const
  const go = (x: number, z: number, seconds = 12) => {
    const [wx, wz] = at(x, z)
    for (let i = 0; i < 120 * seconds; i++) {
      const d = Math.hypot(wx - c.pos.x, wz - c.pos.z)
      if (d < 0.3) return
      Object.assign(s.input, { x: (wx - c.pos.x) / d, z: (wz - c.pos.z) / d })
      s.step()
    }
    assert.fail(`stopped before ${[x, z]} at ${[c.pos.x - v.x, c.pos.y, c.pos.z - v.z].map(n => n.toFixed(2))}`)
  }
  return { s, c, at, go }
}

test('somebody in the water of the forge swims to the stairs and walks up them to the quay', () => {
  const { s, c, at, go } = walker()
  // Dropped in the middle of the fairway, well inside the water gate.
  c.teleport(new Vector3(at(82, 3.5)[0], 0.5, at(82, 3.5)[1]))
  run(s, 2)
  assert.ok(c.swimming, 'the fairway is deep')
  go(85.4, -0.6) // off the foot of the stairs
  go(85.4, -2.05) // over the lowest of them
  go(81.65, -2.05) // up them to the top one
  go(81.65, -4.5) // and onto the quay
  run(s, 0.5, () => Object.assign(s.input, { x: 0, z: 0 }))
  assert.ok(!c.swimming && c.grounded, 'standing')
  assert.ok(Math.abs(c.pos.y - 1.54) < 0.1, `on the quay, at ${c.pos.y.toFixed(2)} m`)
})

test('from the top of the beach somebody walks in at the land door, through the hall, out to the landing ground and up to the yard', () => {
  const { s, c, at, go } = walker(),
    [x, z] = at(80.4, -37)
  s.terrain.ensure(x, z, 60)
  c.teleport(new Vector3(x, s.terrain.heightAt(x, z) + 0.2, z))
  run(s, 1)
  go(82.8, -33) // up the steps to the forecourt
  assert.ok(Math.abs(c.pos.y - 2.94) < 0.1, `on the forecourt, at ${c.pos.y.toFixed(2)} m`)
  go(82.8, -24) // through the gatehouse
  go(82.6, -16.5) // and down into the hall
  assert.ok(Math.abs(c.pos.y - 1.54) < 0.1, `in the hall, at ${c.pos.y.toFixed(2)} m`)
  go(84, -11.5)
  go(91, -11.5) // out at the door on the sea's side
  go(89.2, -19.6)
  go(88.4, -24.6) // up from the landing ground to the yard
  assert.ok(Math.abs(c.pos.y - 2.94) < 0.1, `in the yard, at ${c.pos.y.toFixed(2)} m`)
})
