// The open sand between an island and its destination: where it begins and ends, its height, and walking on it.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import { Sim } from '../src/core/sim.ts'
import { FAR, HALF, Terrain } from '../src/core/terrain.ts'
import { RADIUS } from '../src/core/terrain/offshore.ts'
import { CELL, SAND_CHUNK, type SandMesh } from '../src/core/terrain/sand.ts'
import { run } from './help.ts'
import { dry, land, mark, shelf, spot } from './sands.ts'

await RAPIER.init()

test('a sea world is as it was, and a dry island with nowhere to go still ends at its edge', () => {
  const t = new Terrain('island')
  assert.deepEqual([t.dry, t.far, t.sand, t.verge, t.landings.length, t.trails.length], [false, HALF, null, null, 0, 0])
  // The island's own pier, and one at each place that can be sailed to.
  assert.ok(t.offshore.length >= 1 && t.piers.length === t.offshore.length + 1 && t.routes.length === t.offshore.length)
  assert.ok(t.crossing)
  assert.ok(t.coast.some(s => s.key === 'buoyRed'))
  assert.ok(Math.abs(t.heightAt(400, 400) + 6.44) < 1e-9, 'the sea bed')
  assert.equal(t.isSoft(400, 400, true), false)
  const d = new Terrain('desert', [])
  assert.deepEqual([d.dry, d.far, d.sand, d.offshore.length], [true, HALF, null, 0])
})

test('a dry world has its destination, a landing, and a trail over the sand, with nothing standing on it', () => {
  assert.deepEqual([dry.dry, dry.far, dry.piers.length, dry.routes.length, dry.crossing], [true, FAR, 0, 0, null])
  assert.equal(land.spec.id, 'sun-shelf')
  const [l] = dry.landings,
    [trail] = dry.trails
  assert.equal(l.land, land)
  assert.deepEqual(
    [l.x, l.z, l.mark.x, l.mark.z].map(v => Math.round(v * 10) / 10),
    [474, -56, 465.5, -56],
  )
  assert.equal(trail.landing, l)
  assert.deepEqual([trail.from.x, trail.from.z], [HALF, mark.z])
  assert.deepEqual(trail.to, mark)
  // The lookout and its flags stand on the island. The open sand must stay empty.
  assert.deepEqual(dry.coast, new Terrain('desert', []).coast)
  assert.ok(dry.coast.every(s => Math.max(Math.abs(s.x), Math.abs(s.z)) < HALF))
})

test('the ground meets the sand at the edge of the island and of the destination', () => {
  let worst = 0,
    steep = 0
  const seam = (x: number, z: number, dx: number, dz: number, most: number) => {
    const gap = Math.abs(dry.heightAt(x - dx * 0.02, z - dz * 0.02) - dry.heightAt(x + dx * 0.02, z + dz * 0.02))
    worst = Math.max(worst, gap)
    if (gap > 0.5) steep++
    assert.ok(gap < most, `${gap.toFixed(2)} m at ${x.toFixed(1)}, ${z.toFixed(1)}`)
  }
  for (let a = -HALF + 0.1; a < HALF; a += 0.35)
    for (const s of [-1, 1]) {
      // A table mountain runs over the edge in the north-east, where the ground goes up in whole bricks.
      seam(s * HALF, a, s, 0, 0.7)
      seam(a, s * HALF, 0, s, 0.7)
    }
  assert.ok(steep < 10, `${steep} steps over half a meter`)
  for (let a = -RADIUS + 0.1; a < RADIUS; a += 0.35)
    for (const s of [-1, 1]) {
      seam(land.x + s * RADIUS, land.z + a, s, 0, 0.5)
      seam(land.x + a, land.z + s * RADIUS, 0, s, 0.5)
    }
  console.log(`  the biggest step is ${worst.toFixed(2)} m`)
})

/** Height of a mesh here, from its own triangles. */
function top(g: SandMesh, x: number, z: number) {
  const p = (n: number) => [0, 1, 2].map(a => g.positions[g.indices[n] * 3 + a])
  for (let n = 0; n < g.top; n += 3) {
    const [a, b, c] = [p(n), p(n + 1), p(n + 2)],
      d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]),
      u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d,
      v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d
    assert.ok(d < 0, 'faces up')
    if (u > -1e-5 && v > -1e-5 && u + v < 1 + 1e-5) return u * a[1] + v * b[1] + (1 - u - v) * c[1]
  }
  return null
}
test('the height of the sand is the height of its mesh, which leaves out everybody’s land', () => {
  const sand = dry.sand!,
    size = CELL * SAND_CHUNK
  for (let n = 0; n < 400; n++) {
    const { x, z } = spot(),
      h = top(sand.chunk(Math.floor(x / size), Math.floor(z / size))!, x, z)
    assert.ok(h !== null && Math.abs(h - dry.heightAt(x, z)) < 1e-3, `${h} at ${x}, ${z}`)
  }
  assert.equal(sand.chunk(0, 0), null, 'the island')
  assert.equal(sand.chunk(24, 0), null, 'past the edge')
  assert.ok(sand.chunk(23, 23) && sand.chunk(-24, -24))
  const at = [Math.floor(land.x / size), Math.floor(land.z / size)]
  assert.equal(sand.chunk(at[0], at[1]), null, 'the destination')
  // Cut by the destination's edge: stays whole, whatever is asked, and has an edge that hangs down.
  const i = Math.floor((land.x - RADIUS) / size),
    cut = sand.chunk(i, at[1], 4)!
  assert.equal(cut.top, sand.chunk(i, at[1])!.top)
  assert.ok(cut.top < SAND_CHUNK ** 2 * 6 && cut.indices.length > cut.top)
  assert.equal(top(cut, land.x - RADIUS + 1, land.z), null)
  const far = sand.chunk(15, 15, 4)!
  assert.equal(far.top, 16 * 6)
  assert.equal(far.indices.length, far.top)
  assert.equal(sand.chunk(15, 15, 4, true)!.indices.length, far.top + 16 * 6)
})

test('the walls stand at the far edge, and nowhere before it', () => {
  const sim = new Sim(RAPIER, new Terrain('desert', [shelf])),
    wall = (x: number, z: number, dx: number, dz: number) =>
      sim.physics.castRay(new RAPIER.Ray({ x, y: 60, z }, { x: dx, y: 0, z: dz }), 3000, true)?.timeOfImpact ?? Infinity
  for (const [dx, dz] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ])
    for (const a of [0, 900]) assert.ok(Math.abs(wall(dz * a, dx * a, dx, dz) - (FAR - 4)) < 0.1)
  const near = new Sim(RAPIER, new Terrain('desert', [])),
    hit = near.physics.castRay(new RAPIER.Ray({ x: 0, y: 60, z: 0 }, { x: 1, y: 0, z: 0 }), 3000, true)!
  assert.ok(Math.abs(hit.timeOfImpact - (HALF - 4)) < 0.1)
})

test('things come to rest on the open sand, and you can walk over the borders', () => {
  const t = new Terrain('desert', [shelf]),
    sim = new Sim(RAPIER, t),
    c = sim.character
  for (const [x, z] of [
    [330, -40],
    [-700, 512],
    [land.x - RADIUS - 0.4, land.z],
  ]) {
    t.ensure(x, z, 12)
    const y = t.heightAt(x, z),
      body = sim.physics.createRigidBody(
        RAPIER.RigidBodyDesc.dynamic()
          .setTranslation(x, y + 4, z)
          .setLinearDamping(0.5),
      )
    sim.physics.createCollider(RAPIER.ColliderDesc.cuboid(0.4, 0.3, 0.4).setFriction(1), body)
    run(sim, 5, s => {
      if (s % 0.5 < 0.01) t.ensure(body.translation().x, body.translation().z, 12)
    })
    const p = body.translation(),
      up = p.y - t.heightAt(p.x, p.z)
    assert.ok(up > 0.1 && up < 0.7, `rests ${up.toFixed(2)} m up`)
    assert.ok(Math.hypot(body.linvel().x, body.linvel().y, body.linvel().z) < 0.3, 'lies still')
  }
  // Off the island, over the sand, and onto the land of the destination.
  for (const [from, to] of [
    [HALF - 8, HALF + 12],
    [land.x - RADIUS - 8, land.x - RADIUS + 12],
  ]) {
    c.teleport(new Vector3(from, t.heightAt(from, -70) + 0.2, -70))
    sim.input.x = 1
    for (let n = 0; n < 120 * 12 && c.pos.x < to; n++) {
      sim.step()
      const up = c.pos.y - t.heightAt(c.pos.x, c.pos.z)
      assert.ok(up > -0.4, `sank ${up.toFixed(2)} m at ${c.pos.x.toFixed(1)}`)
    }
    sim.input.x = 0
    assert.ok(c.pos.x >= to, `stuck at ${c.pos.x.toFixed(1)}`)
  }
})
