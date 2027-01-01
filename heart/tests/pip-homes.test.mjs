// The starter homes as they are built, piece by piece, and the companion that each is built for.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Vector3 } from 'three'
import { R, creature } from './builders.mjs'
import { meadow } from './meadow.mjs'
import { point, xyz } from '../sim/parts.mjs'
import { limits } from '../sim/trials.mjs'
import { BuildWorld } from '../../src/core/build.ts'
import { denPlan, onMainland } from '../../src/core/dens.ts'
import { act } from '../../src/core/act.ts'
import { HOMES, roofOver, ROWS, rowsFor } from '../../src/core/pip-homes.ts'
import { Sim } from '../../src/core/sim.ts'
import { Terrain } from '../../src/core/terrain.ts'

const LARGER = 'Pip needs a larger home.'
const body = (scale, more = {}) => creature({ scale, legs: 4, ...more })
/** A Large body with this many more bricks on top of it, or on either side. */
const stretched = (up, out) => {
  const d = body(2, { n: up ? 3.8 : undefined })
  for (let y = 2; y < 2 + up; y++) d.cells.push(point(0, y, 0))
  for (let x = 2; x < 2 + out; x++) for (const s of [-1, 1]) d.cells.push(point(s * x, 0, 0))
  assert.equal(limits(d, 5), '', 'a body that a player can build')
  return d
}
const room = pet => ({ height: pet.life.shelter.clearance, radius: pet.life.shelter.radius })
const terrain = new Terrain('island'),
  isle = new Sim(R, terrain)
/** Pip in a meadow, with a home whose middle is here and whose door faces the player. */
function visit(t, design, home, rows) {
  const stage = meadow(design),
    { pet, world, start } = stage
  t.after(() => world.free())
  const at = xyz(0, 0, -4.9)
  const need = rowsFor(room(pet))
  if (home) {
    const plan = denPlan(isle, home, 0, rows ?? (need || ROWS.least))
    new BuildWorld(R, world, terrain).stamp(plan, new Vector3(at.x, at.y, at.z))
  }
  start(1, 0.5)
  return { ...stage, at, need }
}

const bodies = {
  Tiny: [body(0), 4],
  Standard: [body(1, { weight: 1, tail: 1 }), 4],
  Large: [body(2), 5],
  'long-legged Large': [body(2, { n: 3.8 }), 6],
  tallest: [stretched(3, 0), 8],
  widest: [stretched(0, 2), 5],
}
for (const [name, [design, rows]] of Object.entries(bodies))
  for (const home of Object.keys(HOMES))
    test(`${HOMES[home]} fits the ${name} body it is built for, and Pip sleeps there`, t => {
      const { pet, at, you, run, need } = visit(t, design, home)
      assert.equal(need, rows)
      const { height, radius } = room(pet)
      assert.ok(roofOver(rows) - height >= 0.05 && 1.75 - radius >= 0.05, 'with room to spare')
      assert.ok(pet.life.shelter.read(at), 'the middle of the room is a bed')
      assert.equal(pet.life.bed(you, 0, true), '', 'and Set home finds one from outside')
      assert.ok(
        run(40, () => pet.life.napping),
        'walks in and lies down',
      )
    })
test('A body that no starter home can fit is refused, and a home that is too small says so', t => {
  for (const design of [stretched(4, 0), stretched(0, 3)]) {
    const { pet, at, you, need } = visit(t, design, 'keep')
    assert.equal(need, 0)
    const { shelter } = pet.life
    assert.equal(shelter.read(at), null)
    assert.equal(
      shelter.issue(s => s.read(at)),
      LARGER,
    )
    assert.equal(pet.life.bed(you, 0, true), LARGER)
  }
  const { pet, you } = visit(t, body(2), 'cottage', 4)
  assert.equal(pet.life.bed(you, 0, true), LARGER, 'four rows are too low for a Large body')
  const open = visit(t, body(2))
  assert.equal(open.pet.life.bed(open.you, 0, true), 'Pip needs a roof, three walls and a doorway.')
})
test('The world builds a home as high as it is asked to, and refuses any other number of rows', () => {
  const sim = isle,
    who = { id: 0, here: true, pos: sim.character.pos.clone().set(0, terrain.heightAt(0, 0), 0), seat: null }
  sim.companion = () => {}
  const ask = more => act(sim, who, { do: 'den', style: 'keep', x: 0, z: -19, turns: 0, ...more }).why
  for (const rows of [3, 9, 4.5, '5', NaN, null, Infinity, [5]]) assert.ok(ask({ rows }), `${rows} rows`)
  assert.equal(sim.build.parts.size, 0)
  assert.equal(ask({ rows: 4 }), '')
  assert.equal(sim.build.parts.size, 138)
  assert.equal(act(sim, who, { do: 'undo' }).why, '')
  assert.equal(ask({ rows: 6 }), '')
  assert.ok(sim.build.parts.size > 138)
})
test('Pip can stay at a home on the main island, and not at a destination, on a pier or at sea', () => {
  assert.ok(onMainland(isle, { x: 0, z: -7 }))
  for (const o of terrain.offshore) assert.ok(!onMainland(isle, o), o.spec.id)
  const [pier] = terrain.piers
  assert.ok(!onMainland(isle, { x: pier.x + 1, z: pier.z }))
  assert.ok(!onMainland(isle, { x: 330, z: -240 }))
})
