import assert from 'node:assert/strict'
import { test } from 'node:test'
import R from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import { greet, groundsPlan, testPlan } from '../src/core/engineering/layout.ts'
import { benches, point } from '../src/core/engineering/sites.ts'
import { trails } from '../src/core/engineering/walks.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'

await R.init()
const island = 'rivet-works'

// Follow the complete route from the clock, including the approach shared with another job.
function routes() {
  const { jump, bridge, climb, egg, derby, lift, flood, rescue } = trails
  const cart = greet('delivery')
  return {
    delivery: [...jump.slice(0, 2), [cart.x, cart.z]],
    jump,
    bridge: [...jump.slice(0, 6), ...bridge],
    climb: [jump[0], ...climb],
    egg: [jump[0], ...climb.slice(0, 4), ...egg],
    derby,
    lift: [...derby.slice(0, 3), ...lift],
    flood,
    rescue: [flood[0], ...rescue],
  }
}

test('both faces of the signs send walkers down the next trail at the square and each fork', () => {
  const terrain = new Terrain(island)
  const { items } = groundsPlan(terrain)
  const paths = routes()
  const boards = items.filter(i => i.model.startsWith('Title'))
  const arrows = items.filter(i => i.model === 'GuideArrow')
  assert.equal(boards.length, arrows.length)
  for (const j of benches) {
    const title = testPlan(j).items.find(i => i.model.startsWith('Title'))!.model
    const path = paths[j]
    const forks = new Set<number>()
    for (const [i, panel] of boards.entries()) {
      if (panel.model !== title) continue
      const { x, z, yaw } = panel.at
      const arrow = arrows[i]
      assert.equal(arrow.at.yaw, yaw)
      const angle = yaw + arrow.roll!
      let leg = -1,
        nearest = 8
      for (let n = 0; n + 1 < path.length; n++) {
        const [a, b] = path[n]
        const [u, v] = path[n + 1]
        const length = Math.hypot(u - a, v - b)
        const dx = (u - a) / length,
          dz = (v - b) / length
        const along = Math.max(0, Math.min(length, (x - a) * dx + (z - b) * dz))
        const distance = Math.hypot(x - a - along * dx, z - b - along * dz)
        if (distance < nearest && Math.hypot(dx + Math.sin(angle), dz + Math.cos(angle)) < 1e-6) {
          nearest = distance
          leg = n
        }
      }
      assert.ok(leg >= 0, j + ' points off the path at ' + [x, z])
      assert.ok(
        boards.some(b => b.model === title && b.at.x === x && b.at.z === z && Math.cos(b.at.yaw - yaw) < -0.999),
        'missing reverse of ' + title,
      )
      forks.add(leg)
    }
    // The first three roads lead out of the plaza. Only the south road goes straight to its first fork.
    const start = j === 'rescue' || j === 'flood' ? 0 : 1
    assert.ok(forks.has(start), 'missing in the square: ' + j)
    for (const [i, [x, z]] of path.slice(0, -1).entries()) {
      const split = Object.values(paths).some(other =>
        other.some(
          ([a, b], n) =>
            a === x &&
            b === z &&
            other[n + 1] &&
            (other[n + 1][0] !== path[i + 1][0] || other[n + 1][1] !== path[i + 1][1]),
        ),
      )
      if (split) assert.ok(forks.has(i), 'no sign for ' + j + ' at ' + [x, z])
    }
  }
})

test('a runner reaches every foreman from the access paths with no jumps or flying', () => {
  const sim = new Sim(R, new Terrain(island)),
    c = sim.character
  const paths = routes()
  for (const job of benches) {
    c.teleport(new Vector3(0, sim.terrain.heightAt(0, 8) + 0.35, 8))
    sim.input.x = sim.input.z = 0
    for (let i = 0; i < 50; i++) sim.step()
    sim.input.run = true
    for (const [a, b] of paths[job]) {
      let left = 150 + Math.ceil(Math.hypot(a - c.pos.x, b - c.pos.z) * 22)
      while (left-- > 0) {
        const dx = a - c.pos.x,
          dz = b - c.pos.z,
          d = Math.hypot(dx, dz)
        if (d < 0.3) break
        sim.input.x = dx / d
        sim.input.z = dz / d
        sim.step()
      }
      assert.ok(left >= 0, job + ' path blocked by ' + c.pos.toArray().join(', '))
    }
    assert.ok(c.pos.distanceTo(greet(job)) < 5, job)
  }
})

test('the enamel inlays lie flat, including the narrow treads on the canyon stairs', () => {
  const terrain = new Terrain(island)
  const marks = groundsPlan(terrain).items.filter(i => i.model.startsWith('GuideTrail'))
  assert.equal(new Set(marks.map(m => m.model)).size, 4)
  // Tip, elbows and tail of the chevron in blender/works_signs.py.
  for (const { at, size } of marks)
    for (const [x, z] of [
      [0, -0.415],
      [-0.67, -0.035],
      [0.67, -0.035],
      [-0.67, 0.415],
      [0.67, 0.415],
      [0, 0.035],
    ]) {
      const corner = point(at, x, 0, z * size[2])
      assert.equal(terrain.heightAt(corner.x, corner.z), at.y, 'tilted inlay at ' + [at.x, at.z])
    }
})
