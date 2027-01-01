import assert from 'node:assert/strict'
import { test } from 'node:test'
import R from '@dimforge/rapier3d-compat'
import { creature } from './builders.mjs'
import { Companion, travelForms } from '../sim/homeward.mjs'
import { freshPersonality } from '../sim/personality.mjs'
import { archive } from '../client/archive.mjs'
import { xyz } from '../sim/parts.mjs'
const scout = creature({ legs: 4 }),
  hauler = creature({ scale: 1, legs: 4, weight: 1, tail: 1 }),
  flyer = creature({ scale: 2, legs: 4, wing: 5.8 })
const book = progress =>
  archive({
    getItem: key =>
      key === 'snapyard.lost-heart.1'
        ? JSON.stringify({
            identity: { name: 'Pip', seed: 37 },
            active: flyer,
            progress,
            forms: { 0: scout, 1: hauler, 3: flyer },
            bodies: [
              { name: 'My wings', design: flyer, id: 'first' },
              { name: 'Bad', design: {}, id: 'next' },
            ],
          })
        : null,
  })
test('Only a cleared trip unlocks a single roster, preserving named bodies and the three winning silhouettes', () => {
  const h = book(5)
  assert.equal(travelForms(book(4)).length, 0)
  assert.deepEqual(
    travelForms(h).map(r => r.name),
    ['My wings', 'Scout', 'Hauler'],
  )
  assert.equal(travelForms({ ...h, joining: true }).length, 0)
})
test('The last active experiment does not become a travel body just by finishing or reloading', () => {
  const h = book(5)
  const trial = creature({ scale: 1, legs: 4, tail: 2 })
  h.identity.design = trial
  assert.deepEqual(
    travelForms(h).map(row => row.name),
    ['My wings', 'Scout', 'Hauler'],
  )
  h.bodies.push({ id: 'named', name: 'Tinkering', design: trial })
  assert.deepEqual(
    travelForms(h).map(row => row.name),
    ['Tinkering', 'My wings', 'Scout', 'Hauler'],
  )
})
function field(design, scene = 'field') {
  const w = new R.World({ x: 0, y: -9.81, z: 0 })
  w.timestep = 1 / 120
  const box = (x, y, z, u, v, d) => w.createCollider(R.ColliderDesc.cuboid(u / 2, v / 2, d / 2).setTranslation(x, y, z))
  const you = xyz(1.51, 1.93, 0)
  if (scene === 'field' || scene === 'hedge') box(0, 1.41, 0, 120, 1, 120)
  if (scene === 'hedge') box(6.2, 2.51, 0, 1, 1.2, 2.8)
  if (scene === 'pier') {
    box(7.1, 1.41, 0, 14.2, 1, 8.7)
    for (const z of [-4.02, 4.02]) {
      box(7.1, 2.3, z, 14.2, 0.79, 0.19)
      for (const x of [0.43, 4.88, 9.33, 13.78]) box(x, -0.55, z, 0.77, 7.63, 0.77)
    }
  }
  w.step()
  const pet = new Companion(R, w, { seed: 37, personality: freshPersonality(37) }, design, 0, undefined, () => {})
  const run = (time, wait = false) => {
    pet.wait = wait
    for (let k = 0; k < time * 120; k++) {
      pet.step(you, -Math.PI / 2, false)
      w.step()
      if (process.env.DEBUG && k % 60 === 0) {
        const rb = pet.self.rb
        const contacts = []
        for (let i = 0; i < rb.numColliders(); i++)
          w.contactPairsWith(rb.collider(i), c => contacts.push([i, c.translation().x, c.translation().z]))
        console.log(k / 120, rb.translation(), pet.self.onFloor, pet.fly, pet.turn, contacts)
      }
    }
    const p = pet.self.rb.translation()
    return Math.hypot(p.x - you.x, p.z - you.z)
  }
  return { w, pet, run, you }
}
for (const [name, design] of Object.entries({ scout, hauler, flyer }))
  for (const site of ['field', 'pier', 'hedge']) {
    test(name + ' · stay, turn and come when called · ' + site, () => {
      const { w, pet, you, run } = field(design, site)
      try {
        run(1)
        you.x = 8.61
        const gap = run(1.5, true)
        assert.ok(gap > 4.45)
        pet.whistle()
        const remaining = run(name === 'scout' ? 12 : 5)
        assert.ok(!pet.stowed && remaining < 3.01, 'gap ' + remaining + ' after call')
        if (site === 'hedge') assert.ok(pet.inferences > 0)
        pet.stow()
        assert.ok(!pet.self.rb.isEnabled())
        run(1)
        assert.ok(pet.self.rb.isEnabled())
      } finally {
        w.free()
      }
    })
  }
test('A scout paddles instead of drowning', () => {
  const { w, pet, you, run } = field(scout, 'water')
  try {
    you.y = -0.29
    run(0.8)
    you.x = 8.72
    const r = run(6)
    assert.ok(r < 3.1 && pet.wet > 3)
    assert.ok(Math.abs(pet.self.rb.translation().y) < 0.25)
  } finally {
    w.free()
  }
})
