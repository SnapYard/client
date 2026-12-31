// Where the figure gets to on a few set walks, to the millimeter. Nothing else says so exactly: a change to how it asks the physics for
// its way shows here, and if that is meant, so are the new numbers. The ground has no destinations, whose changes are none of its business.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Vector3 } from 'three'
import { Sim } from '../src/core/sim.ts'
import { buildRoadster, placer } from '../src/core/starter.ts'
import { Terrain } from '../src/core/terrain.ts'
import { drive, run } from './help.ts'
import RAPIER from './physics.ts'

const bare = (id: string) => new Sim(RAPIER, new Terrain(id, []))
/** Sets the figure down here and runs a step at a time, with what `each` presses. Gives where it is every second. */
function walk(sim: Sim, x: number, z: number, seconds: number, each: (t: number) => void, up = 0.05) {
  const { character: c, terrain: t } = sim,
    been: number[][] = []
  t.ensure(x, z, 26)
  c.teleport(new Vector3(x, t.heightAt(x, z) + up, z))
  for (let s = 0; s < seconds; s++) {
    run(sim, 1, u => each(s + u))
    been.push(c.pos.toArray().map(v => Math.round(v * 1000) / 1000 + 0))
  }
  return been
}
const WALKS: Record<string, () => number[][]> = {
  'still, then around in a ring on Green Isle'() {
    const sim = bare('island')
    return walk(sim, 0, 0, 6, t => Object.assign(sim.input, { x: t < 1 ? 0 : Math.cos(t), z: t < 1 ? 0 : Math.sin(t) }))
  },
  'over the dunes of Amber Reach, running and jumping'() {
    const sim = bare('desert')
    return walk(sim, 60, 60, 6, t => Object.assign(sim.input, { x: 0.8, z: 0.6, run: true, jump: t % 2 < 0.05 }))
  },
  'into a wall and along it, and past its end'() {
    const sim = bare('island'),
      put = placer(sim, 0, 0)
    for (const x of [-4, 0, 4]) for (const y of [0, 3, 6]) put('brick-2x4', 'Red', x, y, -8)
    run(sim, 0.5)
    return walk(sim, 0, 0, 6, t => Object.assign(sim.input, { x: t < 2 ? 0 : 0.5, z: -0.7 }))
  },
  'up a step, off it, into a loose brick, and onto the step again with a jump'() {
    const sim = bare('island'),
      put = placer(sim, 0, 0)
    put('plate-4x12', 'Blue', 0, 0, -8)
    sim.build.toss('brick-2x4', 0, new Vector3(0, sim.terrain.heightAt(0, -5) + 0.5, -5), new Vector3())
    run(sim, 1)
    return walk(sim, 0, 0, 7, t => Object.assign(sim.input, { x: 0, z: t < 4 ? -0.6 : 0.6, jump: t > 5 && t < 5.05 }))
  },
  'on a car that drives off'() {
    const sim = bare('island'),
      car = buildRoadster(sim, 0, 2, { wheel: 'wheel-offroad' })
    sim.build.release(car.seat.links[0])
    run(sim, 2)
    const controls = drive(sim, car.seat),
      plate = [...sim.build.parts.values()].find(p => p.def.id === 'plate-2x4')!,
      { x, y, z } = sim.build.worldPose(plate.links[0]).pos
    return walk(sim, x, z, 4, t => (controls.throttle = t < 1 ? 0 : 0.3), y + 0.24 - sim.terrain.heightAt(x, z))
  },
  'out into the sea, and back'() {
    const sim = bare('island'),
      { terrain } = sim
    let x = 60
    while (terrain.heightAt(x, 0) > -2) x += 2
    const been = walk(sim, x, 0, 8, t => Object.assign(sim.input, { x: t < 4 ? 1 : -1, z: 0.2, jump: t > 2 && t < 3 }))
    assert.ok(sim.character.swimming)
    return been
  },
}
const WERE: Record<string, number[][]> = {
  'still, then around in a ring on Green Isle': [
    [0, 2.54, 0],
    [0.41, 2.54, 3.735],
    [-2.647, 2.54, 6.387],
    [-6.592, 2.54, 5.223],
    [-7.668, 2.54, 1.457],
    [-5.049, 2.54, -1.488],
  ],
  'over the dunes of Amber Reach, running and jumping': [
    [64.263, 8.814, 63.408],
    [69.573, 9.409, 66.982],
    [75.493, 7.341, 71.422],
    [80.394, 5.746, 75.273],
    [85.875, 7.08, 79.561],
    [90.973, 8.173, 83.046],
  ],
  'into a wall and along it, and past its end': [
    [0.001, 2.54, -2.1],
    [0.001, 2.54, -2.1],
    [1.984, 2.54, -2.1],
    [4.166, 2.54, -4.739],
    [6.228, 2.54, -7.621],
    [8.341, 2.54, -10.58],
  ],
  'up a step, off it, into a loose brick, and onto the step again with a jump': [
    [0, 2.64, -1.936],
    [0, 2.54, -4.324],
    [0.002, 2.54, -6.206],
    [0.003, 2.54, -8.776],
    [0.004, 2.54, -6.629],
    [0.004, 2.541, -4.07],
    [0.004, 2.635, -1.928],
  ],
  'on a car that drives off': [
    [0, 4.449, 3.907],
    [0, 4.445, 3.576],
    [0, 4.442, 2.489],
    [0, 4.439, 0.652],
  ],
  'out into the sea, and back': [
    [204.849, -0.652, 0.57],
    [208.198, -0.782, 1.24],
    [212.728, -0.735, 2.146],
    [216.286, -0.648, 2.857],
    [213.938, -0.711, 3.527],
    [210.59, -0.728, 4.197],
    [207.24, -0.718, 4.867],
    [203.89, -0.776, 5.537],
  ],
}
for (const [name, go] of Object.entries(WALKS))
  test(`the figure gets as far as ever: ${name}`, () => {
    assert.deepEqual(go(), WERE[name])
  })

test('asking the physics for its way leaves nothing behind: nothing is thrown, and the world can be freed', () => {
  const sim = bare('island'),
    { physics } = sim,
    { isSensor } = RAPIER.Collider.prototype,
    threw: unknown[] = []
  // Rapier swallows what goes wrong in a filter, and is left holding the colliders for good.
  RAPIER.Collider.prototype.isSensor = function () {
    try {
      return isSensor.call(this)
    } catch (e) {
      threw.push(e)
      throw e
    }
  }
  try {
    walk(sim, 0, 0, 1, () => (sim.input.x = 1))
  } finally {
    RAPIER.Collider.prototype.isSensor = isSensor
  }
  assert.equal(threw.length, 0)
  physics.free()
})
