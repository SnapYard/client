// A companion of the smallest bricks on ground that goes up and down by a plate, which is higher than its belly.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { R, creature } from './builders.mjs'
import { gap, meadow } from './meadow.mjs'
import { Companion } from '../sim/homeward.mjs'
import { moveBody } from '../sim/creature.mjs'
import { freshPersonality } from '../sim/personality.mjs'
import { point, xyz } from '../sim/parts.mjs'
import { limits } from '../sim/trials.mjs'
import { act } from '../../src/core/act.ts'
import { Sim } from '../../src/core/sim.ts'
import { Ground, Terrain } from '../../src/core/terrain.ts'
import { studsAt } from '../../src/core/underfoot.ts'
import { PLATE, STUD, STUD_HEIGHT } from '../../src/core/units.ts'
import { WATER_LEVEL } from '../../src/core/water.ts'

/** The mouth hangs one brick lower here than in the others, just clear of the floor. */
function low(scale = 0) {
  const d = creature({ scale, legs: 4, jaw: false })
  d.cells.push(point(0, 0, -1), point(0, -1, -1, 'jaw'))
  assert.equal(limits(d, 5), '', 'a body that a player can build')
  return d
}
const bodies = {
  'Tiny on four legs': creature({ legs: 4 }),
  'Tiny on two legs': creature({ legs: 2 }),
  'Tiny with a low mouth': low(),
  Standard: creature({ scale: 1, legs: 4 }),
  Large: creature({ scale: 2, legs: 4 }),
}
for (const [name, design] of Object.entries(bodies)) {
  for (const [called, plates, yaw] of [
    ['one plate deep', 1, 0],
    ['one plate deep, at a slant', 1, 0.6],
    ['two plates deep', 2, 0],
  ])
    test(`${name} gets out of a hollow: ${called}`, t => {
      const { world, pet, box, start, run, you, position } = meadow(design)
      t.after(() => world.free())
      const h = plates * PLATE
      for (const s of [-1, 1]) {
        box(0, s * 7, 24, 10, h)
        box(s * 7, 0, 10, 4, h)
      }
      you.x = -6 * Math.sin(yaw)
      you.z = -6 * Math.cos(yaw)
      you.y = h
      start(0, 0, yaw)
      assert.ok(
        run(14, p => gap(p, you) < 3.2 && p.y > h),
        `still at ${JSON.stringify(position())}, ${pet.route.state}`,
      )
      assert.ok(!pet.stowed)
    })
}
test('A Tiny body does not climb a whole brick, and goes round it', t => {
  const { world, box, start, run, you } = meadow(low())
  t.after(() => world.free())
  box(0, -3, 3, 1, 0.42)
  you.z = -7
  start()
  let highest = 0
  assert.ok(
    run(20, p => {
      highest = Math.max(highest, p.y)
      return gap(p, you) < 2.5
    }),
  )
  assert.ok(highest < 0.42, String(highest))
})
test('Somebody who is on the way to bed and gets nowhere is beside the player after some seconds, and goes on from there', t => {
  const { world, pet, box, start, run, you, position } = meadow()
  t.after(() => world.free())
  for (const x of [-1.5, 1.5]) box(x, -5, 0.2, 3.2)
  box(0, -6.5, 3.2, 0.2)
  box(0, -5, 3.2, 3.2, 0.14, 1.4)
  start(7, 3)
  assert.equal(pet.life.bed(you, 0, true), '')
  pet.self.rb.lockTranslations(true, true)
  assert.ok(!run(4, p => gap(p, you) < 4))
  assert.ok(
    run(3, p => gap(p, you) < 4),
    JSON.stringify(position()),
  )
  pet.self.rb.lockTranslations(false, true)
  assert.ok(run(20, () => pet.life.napping))
})
test('A Tiny body stands on top of the studs, and a larger one between them', t => {
  for (const [design, rise] of [
    [low(), STUD_HEIGHT],
    [creature({ legs: 2 }), STUD_HEIGHT],
    [creature({ scale: 1, legs: 4 }), 0],
  ]) {
    const { world, pet, start, run } = meadow(design)
    t.after(() => world.free())
    pet.useStuds(() => STUD_HEIGHT)
    start(1.5, 1)
    run(3)
    const { a, feet } = pet.self
    for (const f of feet) assert.ok(Math.abs(f.p.y - 0.095 * a.u - rise) < 0.02, String(f.p.y))
    const belly = pet.self.rb.translation().y + a.low
    assert.ok(belly > rise && (rise || belly > 0.3), String(belly))
  }
})
/** Green Isle, with a Crown Keep on open ground that lies a plate lower on one side of it. */
const terrain = new Terrain('island'),
  sim = new Sim(R, terrain),
  x = -72 * STUD,
  z = -30 * STUD
sim.character.teleport(new Vector3(x, terrain.heightAt(x, z) + 0.05, z + 7))
sim.step()
sim.companion = () => {}
const who = { id: 0, here: true, pos: new Vector3(x, terrain.heightAt(x, z), z + 6), seat: null }
assert.equal(act(sim, who, { do: 'den', style: 'keep', rows: 4, x: -72, z: -30, turns: 0 }).why, '')
sim.step()

for (const name of ['Tiny on four legs', 'Tiny on two legs', 'Tiny with a low mouth'])
  for (const studs of [true, false])
    test(`${name} goes home to a Crown Keep from the lower ground beside it, ${studs ? 'on' : 'without'} studs`, () => {
      const personality = freshPersonality(37),
        you = sim.character.pos
      const pet = new Companion(
        R,
        sim.physics,
        { name: 'Pip', seed: 37, personality },
        bodies[name],
        WATER_LEVEL,
        sim.character.collider,
        () => {},
      )
      if (studs) pet.useStuds((...at) => studsAt(sim, ...at))
      sim.companion = () => pet.step(you, 0, false, [])
      const low = xyz(x - 12.5 * STUD, 0, z - 6.4 * STUD)
      low.y = terrain.heightAt(low.x, low.z)
      assert.ok(terrain.heightAt(x, z) - low.y > 0.13)
      pet.stowed = false
      pet.self.rb.setEnabled(true)
      moveBody(pet.self, xyz(low.x, low.y + 0.018, low.z), -1.5)
      sim.step()
      pet.life.shelter.site = pet.life.shelter.read(xyz(x, terrain.heightAt(x, z), z))
      assert.equal(pet.life.bed(you, 0), '')
      let deepest = 0
      for (let i = 0; i < 25 * 120 && !pet.life.napping; i++) {
        sim.step()
        for (const { p } of pet.self.feet) if (p) deepest = Math.max(deepest, low.y - p.y)
      }
      assert.ok(pet.life.napping, `still at ${JSON.stringify(pet.self.rb.translation())}, ${pet.route.state}`)
      assert.ok(deepest < 0.3, `a foot ${deepest} m below the ground`)
      sim.companion = () => {}
      pet.dispose()
    })
test('There are studs on the ground and on bricks, and none on a road', () => {
  const ray = new R.Ray(xyz(0, 0, 0), xyz(0, -1, 0))
  const at = (x, z) => {
    terrain.ensure(x, z, 20)
    sim.step()
    const from = terrain.heightAt(x, z) + 1
    Object.assign(ray.origin, { x, y: from, z })
    const hit = sim.physics.castRay(ray, 6, true, R.QueryFilterFlags.EXCLUDE_DYNAMIC)
    return studsAt(sim, hit.collider, x, from - hit.timeOfImpact, z)
  }
  assert.equal(at(x + 0.1, z + 0.1), STUD_HEIGHT)
  const top = r => r.type === 'stud' && r.dir.y > 0.99,
    link = [...sim.build.parts.values()].flatMap(p => p.links).find(l => l.refs.some(top)),
    { pos } = link.refs.find(top)
  assert.equal(studsAt(sim, link.colliders[0], pos.x + 0.1, pos.y, pos.z), STUD_HEIGHT)
  assert.equal(studsAt(sim, link.colliders[0], pos.x, pos.y - 0.14, pos.z), 0)
  const road = terrain.ground.indexOf(Ground.Road),
    side = Math.sqrt(terrain.ground.length),
    middle = n => (n + 0.5 - side / 2) * STUD * 2,
    east = middle(road % side),
    south = middle(Math.floor(road / side))
  assert.equal(terrain.ground[terrain.tileIndex(east, south)], Ground.Road)
  assert.equal(at(east, south), 0)
})
