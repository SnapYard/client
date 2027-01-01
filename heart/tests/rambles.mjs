// Unlike the fan training task these are complete trips in the Rapier lab.
// Boxes are real colliders, not waypoints. The driver only sets the endpoint.
import { R, creature } from './builders.mjs'
import { FixedHeart as Expedition } from './fixed-heart.mjs'
import { moveBody } from '../sim/creature.mjs'
import { pathToFileURL } from 'node:url'
import assert from 'node:assert/strict'
export const scenes = {
  clear: [],
  column: [[0, 0, 1.05, 1.08]],
  slalom: [
    [-3, -1, 0.64, 4.9],
    [0, 1.67, 0.68, 4.56],
    [2.94, -1.4, 0.45, 4.36],
  ],
  corridor: [
    [-1, 1.05, 5, 0.55],
    [1, -1.05, 6, 0.55],
  ],
  elbow: [
    [-1, 0, 0.76, 4.38],
    [-2.65, -2, 3.5, 0.64],
    [-2.65, 2, 3.5, 0.64],
  ],
  door: [
    [0.5, -3, 0.6, 5.05],
    [0.5, 3, 0.6, 5.05],
  ],
  block: [[0, 0, 1, 38]],
  cage: [
    [6, -1.36, 3.6, 0.42],
    [6, 1.36, 3.6, 0.42],
    [4.3, 0, 0.52, 3.04],
    [7.7, 0, 0.5, 3.04],
  ],
}
export function trip(
  scene,
  { start = 0, finish = 0, seed = 72, dir = 1, design = creature({ legs: 4 }), ceiling = 25, debug = false } = {},
) {
  const w = new Expedition(R, () => {}, { progress: 1 })
  try {
    const boxes = scene.map(([x, z, width, depth]) => [dir * x, 11.8 + z, width, depth])
    for (const [x, z, width, depth] of boxes)
      w.world.createCollider(R.ColliderDesc.cuboid(width / 2, 1.1, depth / 2).setTranslation(x, 1.1, z))
    w.register(0, { seed, design })
    const m = w.members.get(0)
    moveBody(m.pet, { x: -6 * dir, y: 0, z: 11.8 + start }, (-dir * Math.PI) / 2)
    const goal = { x: 6 * dir, y: 0, z: 11.8 + finish }
    assert.equal(w.action(0, { type: 'intent', mode: 'point', p: goal }), '')
    let state,
      traversed = 0,
      old = m.pet.rb.translation(),
      penetrated = false,
      turns = 0,
      inferences = 0,
      recoveries = 0
    for (let step = 0; step < ceiling * 120; step++) {
      w.step()
      const p = m.pet.rb.translation(),
        b = m.brain
      if (boxes.some(([x, z, width, depth]) => Math.abs(p.x - x) < width * 0.5 && Math.abs(p.z - z) < depth * 0.5))
        penetrated = true
      if (b.nav) ({ turns, inferences, recoveries } = b.nav)
      traversed += Math.hypot(p.x - old.x, p.z - old.z)
      if (debug && step % 50 === 0)
        console.log(
          w.t.toFixed(2),
          p.x.toFixed(2),
          (p.z - 11.8).toFixed(2),
          b.nav?.turns,
          b.nav?.recoveries,
          b.nav?.route?.length,
          b.nav?.misses,
          b.phase,
        )
      old = p
      if (b.reason || b.mode === 'stay') {
        state = b.reason || 'ok'
        break
      }
    }
    return {
      state: state || 'timed out',
      turns,
      inferences,
      recoveries,
      t: +w.t.toFixed(2),
      length: +traversed.toFixed(2),
      penetrated,
      remaining: +Math.hypot(old.x - goal.x, old.z - goal.z).toFixed(2),
    }
  } finally {
    w.close()
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  for (const k of process.argv.length > 2 ? process.argv.slice(2) : Object.keys(scenes)) {
    const outcomes = {}
    for (const dir of [1, -1])
      for (const start of [0, 0.3, -0.8]) {
        const r = trip(scenes[k], { start, dir, seed: start === 0 ? 72 : 75, debug: !!process.env.TRACE })
        if (process.env.TRACE || r.penetrated || r.state === 'timed out') console.log(k, dir, start, JSON.stringify(r))
        outcomes[r.state] = (outcomes[r.state] || 0) + 1
      }
    console.log(k, JSON.stringify(outcomes))
  }
}
