// How high a step somebody on foot gets up, and whose.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Quaternion, Vector3 } from 'three'
import type { Part } from '../src/core/build.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import { BRICK, PLATE, STEP, STUD } from '../src/core/units.ts'
import { run } from './help.ts'

await RAPIER.init()
const FOOT = -6 * STUD,
  STEPS = 5
/** A stair of loose plates on the island, each step so many plates high and so many studs deep, and somebody who goes at it. */
function goAt(plates: number, studs: number, pace: number, fast: boolean, mark: (p: Part) => void = () => {}) {
  const sim = new Sim(RAPIER, new Terrain('island', [])),
    { character: c, build } = sim
  sim.terrain.ensure(0, 0, 26)
  const y = sim.terrain.heightAt(0, -3)
  for (let i = 0; i < STEPS; i++)
    for (let l = 0; l < plates; l++)
      for (let z = i * studs + 1; z < STEPS * studs + 8; z += 2) {
        const pos = new Vector3(0, y + (i * plates + l) * PLATE, FOOT - z * STUD)
        mark(build.place('plate-2x4', 0, { pos, quat: new Quaternion() }, null)!)
      }
  c.teleport(new Vector3(0.02, y + 0.05, 0))
  run(sim, 0.4)
  c.pace = pace
  sim.input.z = -1
  sim.input.run = fast
  let high = 0,
    most = 0,
    was = c.pos.y,
    left = false
  run(sim, pace < 1 ? 7 : 3, () => {
    most = Math.max(most, c.pos.y - was)
    was = c.pos.y
    high = Math.max(high, was - y)
    left ||= high < STEPS * plates * PLATE - 0.05 && !c.grounded
  })
  return { up: high, top: STEPS * plates * PLATE, most, left }
}
const PACES: [number, boolean][] = [
  [0.33, false],
  [1, false],
  [1, true],
]

test('steps of up to a whole brick, one stud deep, are walked up', () => {
  for (const plates of [1, 2, 3])
    for (const [pace, fast] of PACES) {
      const { up, top, most, left } = goAt(plates, 1, pace, fast),
        told = `${plates} plates high at ${pace}${fast ? ', running' : ''}`
      assert.ok(Math.abs(up - top) < 0.05, `got ${up} m up of ${top}, ${told}`)
      assert.ok(!left, `left the ground, ${told}`)
      if (plates >= 2) assert.ok(most < 4 * STEP, `was put up by ${most} m at once, ${told}`)
    }
})

test('a step higher than a brick stops everybody, and so does a brick of a puzzle', () => {
  for (const [pace, fast] of PACES) {
    for (const [plates, studs] of [
      [4, 1],
      [4, 2],
      [6, 2],
    ])
      assert.ok(goAt(plates, studs, pace, fast).up < 0.1, `got up ${plates} plates at ${pace}`)
    assert.ok(goAt(3, 1, pace, fast, p => (p.kept = true)).up < 0.1, 'got up a puzzle')
  }
})

test('the rock steps of the island are a brick high, and are walked up', () => {
  const sim = new Sim(RAPIER, new Terrain('island', [])),
    { character: c, terrain } = sim,
    [x, z] = [39, -115]
  terrain.ensure(x, z, 20)
  assert.ok(Math.abs(terrain.heightAt(x, z - 1) - terrain.heightAt(x, z) - BRICK) < 0.01)
  c.teleport(new Vector3(x, terrain.heightAt(x, z + 1) + 0.05, z + 1))
  run(sim, 0.4)
  sim.input.z = -1
  run(sim, 1.5)
  assert.ok(c.pos.y > terrain.heightAt(x, z) + BRICK - 0.05, `at ${c.pos.y}`)
})

test('stopping halfway up a stair comes to rest on a tread, without sliding back down the edge', () => {
  for (const at of [0.4, 0.52, 0.66]) {
    const sim = new Sim(RAPIER, new Terrain('island', [])),
      { character: c, build, terrain } = sim
    terrain.ensure(0, 0, 26)
    const y = terrain.heightAt(0, 0)
    build.place('stairs-4x4', 0, { pos: new Vector3(0, y, 2 * STUD), quat: new Quaternion() }, null)
    c.teleport(new Vector3(0, y + 0.05, -2))
    run(sim, 0.4)
    sim.input.z = 1
    run(sim, at)
    sim.input.z = 0
    run(sim, 0.55)
    const rest = c.pos.clone(),
      delta = rest.y - y
    run(sim, 1.2)
    assert.ok(c.grounded && rest.distanceTo(c.pos) < 0.01, `slid by ${rest.distanceTo(c.pos)} at ${at}`)
    assert.ok(
      Math.abs(delta - Math.round(delta / (2 * PLATE)) * 2 * PLATE) < 0.03,
      `suspended at ${delta}, stopped at ${at}`,
    )
    sim.physics.free()
  }
})

test('approaching a flight at an angle keeps the heading, and walking back off is allowed', () => {
  const sim = new Sim(RAPIER, new Terrain('island', [])),
    { character: c, build, terrain, input } = sim
  terrain.ensure(0, 0, 26)
  const y = terrain.heightAt(0, 0),
    a = Math.PI / 6
  for (let n = -1; n <= 1; n++)
    for (let j = 0; j < 5; j++)
      build.place(
        'brick-2x4',
        0,
        { pos: new Vector3(n * STUD * 4, y + j * BRICK, (j + 1) * STUD), quat: new Quaternion() },
        null,
      )
  c.teleport(new Vector3(-2 * Math.tan(a), y + 0.05, -1.25))
  run(sim, 0.4)
  input.x = Math.sin(a)
  input.z = Math.cos(a)
  for (let i = 0; i < 4 / STEP && c.pos.z < 4.2 * STUD; i++) sim.step()
  assert.ok(c.pos.y - y > 5 * BRICK - 0.05, 'did not get to the top')
  assert.ok(Math.abs(c.pos.x - (c.pos.z - 0.75) * Math.tan(a)) < 0.17, `went sideways to ${c.pos.x}`)
  input.x = -input.x
  input.z = -input.z
  run(sim, 1.25)
  assert.ok(c.grounded && c.pos.y - y < 0.05 && c.pos.z < 0, 'was left on the steps')
  sim.physics.free()
})

test('taking away a tread under a stopped builder lets them fall', () => {
  const sim = new Sim(RAPIER, new Terrain('island', [])),
    { character: c, build, terrain, input } = sim
  terrain.ensure(0, 0, 26)
  const y = terrain.heightAt(0, 0)
  const block = build.place('brick-2x4', 0, { pos: new Vector3(0, y, STUD), quat: new Quaternion() }, null)!
  c.teleport(new Vector3(0, y + 0.05, -2))
  run(sim, 0.4)
  input.z = 1
  run(sim, 0.55)
  input.z = 0
  run(sim, 0.7)
  assert.ok(c.grounded && c.pos.y - y > BRICK - 0.03, 'did not settle on the step')
  build.remove(block)
  run(sim, 0.6)
  assert.ok(c.grounded && c.pos.y - y < 0.05, 'still standing on the missing step')
  sim.physics.free()
})

test('sprinting up a steep flight does not catch the toe on a riser', () => {
  const sim = new Sim(RAPIER, new Terrain('island', [])),
    { character: c, build, terrain, input } = sim
  terrain.ensure(0, 0, 26)
  const y = terrain.heightAt(0, 4)
  for (let i = 0; i < 9; i++)
    build.place('brick-2x4', 0, { pos: new Vector3(0, y + i * BRICK, (i + 1) * STUD), quat: new Quaternion() }, null)
  for (const start of [0.37, 1.01, 2, 2.34, 2.85]) {
    c.teleport(new Vector3(0.03, y + 0.05, -start))
    input.z = 0
    run(sim, 0.4)
    input.z = 1
    input.run = true
    let still = 0
    for (let i = 0; i < 3 / STEP && c.pos.z < 8 * STUD + 0.05; i++) {
      const z = c.pos.z,
        h = c.pos.y
      sim.step()
      still = c.pos.z - z < 0.001 && c.pos.y - h < 0.001 ? still + STEP : 0
      assert.ok(still < 0.1, `stuck at ${z} from ${start} m`)
      assert.ok(c.grounded, `lost contact at ${z} from ${start} m`)
    }
    assert.ok(c.pos.y - y > 9 * BRICK - 0.03, `did not reach the top from ${start} m`)
  }
  sim.physics.free()
})

test('small steps work even at a crawl, and a high step takes bare land and headroom', () => {
  for (const [plates, cap, roof] of [
    [1, false, false],
    [2, false, false],
    [5, false, false],
    [6, false, false],
    [4, true, false],
    [5, false, true],
  ] as const) {
    const terrain = new Terrain('island', []),
      y = terrain.heightAt(0, 0)
    // A bank of tiles, before the physics gets its ground.
    for (let x = -3; x < 3; x++)
      for (let z = 0; z < 4; z++) terrain.level[terrain.tileIndex((2 * x + 1) * STUD, (2 * z + 1) * STUD)] += plates
    const sim = new Sim(RAPIER, terrain),
      c = sim.character
    terrain.ensure(0, 0, 10)
    if (cap)
      sim.build.place('plate-2x4', 0, { pos: new Vector3(0, y + plates * PLATE, STUD), quat: new Quaternion() }, null)
    if (roof) sim.physics.createCollider(RAPIER.ColliderDesc.cuboid(1, 0.2, 2).setTranslation(0, y + 2.3, 1))
    for (const [pace, fast] of PACES) {
      c.teleport(new Vector3(0.05, y + 0.1, -2))
      Object.assign(sim.input, { z: 0, run: fast })
      run(sim, 0.4)
      c.pace = pace
      sim.input.z = 1
      const told = [plates, cap, roof, pace, fast].join(', ')
      for (let i = 0; i < 3 / STEP && c.pos.z < 0.1; i++) {
        const h = c.pos.y
        sim.step()
        assert.ok(c.grounded && c.pos.y - h < 4 * STEP, 'popped up at ' + told)
      }
      if (cap || roof || plates > 5) assert.ok(c.pos.z < 0 && c.pos.y < y + 0.05, 'got up at ' + told)
      else assert.ok(c.pos.z >= 0 && c.pos.y > y + plates * PLATE - 0.01, 'stopped at ' + told)
    }
    sim.physics.free()
  }
})
