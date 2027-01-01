import { test } from 'node:test'
import assert from 'node:assert/strict'
import { meadow, gap } from './meadow.mjs'
import { creature } from './builders.mjs'
import { preset, xyz } from '../sim/parts.mjs'
import { freshPersonality, shape } from '../sim/personality.mjs'

const scout = creature({ legs: 4 }),
  pup = preset('dino'),
  hauler = creature({ scale: 1, legs: 4, weight: 1, tail: 1 })
const yard = (t, d, net) => {
  const stage = meadow(d, net)
  t.after(() => stage.world.free())
  stage.start(1, -1)
  stage.run(0.5)
  return { ...stage, life: stage.pet.life, f: stage.pet.life.fetch }
}
for (const [name, d] of Object.entries({ scout, hauler, pup })) {
  test(name + ' catches a rolling tire, turns with its weight and sets it at my feet', t => {
    const { run, you, f, life, pet, world } = yard(t, d)
    const mass = pet.self.rb.mass()
    const total = world.bodies.len()
    assert.equal(life.throw(you, 0), '')
    let high = 0,
      low = 99,
      bounced = false,
      seen = false
    run(29, () => {
      const wheel = f.position
      high = Math.max(high, wheel.y)
      if (wheel.y < 0.23) low = Math.min(low, wheel.y)
      if (!f.held && wheel.y > low + 0.06) bounced = true
      if (f.held) {
        seen = true
        assert.ok(pet.self.a.mass > mass + 0.13)
        assert.ok(f.joint.isValid())
      }
      return !f.active
    })
    assert.ok(bounced && high > 1.5 && seen)
    assert.equal(f.returns, 1)
    assert.ok(gap(f.position, you) < 1.39)
    assert.equal(life.mood, 'proud')
    assert.equal(world.bodies.len(), total + 1)
    for (let k = 0; k < 12; k++) {
      life.throw(you, 0)
      run(0.1)
    }
    assert.equal(world.bodies.len(), total + 1)
    pet.dispose()
    assert.equal(world.bodies.len(), total - 1)
  })
}

for (const [name, d, why] of [
  ['blind', creature({ eye: false }), /Eye/],
  ['toothless', creature({ jaw: false }), /jaw/],
  ['high', creature({ scale: 2, legs: 4 }), /too high/],
  ['buried', { ...scout, cells: scout.cells.map(v => (v.kind === 'jaw' ? { ...v, r: 2 } : v)) }, /blocked/],
]) {
  test('Can investigate but never cheat a pickup with a ' + name + ' build', t => {
    const { life, f, you, run } = yard(t, d)
    life.throw(you, 0)
    run(19, () => !f.active)
    assert.match(life.message, why)
    assert.equal(f.returns, 0)
    assert.ok(!f.held)
  })
}

test('Change the course twice during fetch, including on the way home', t => {
  const { life, pet, f, box, world, run, you } = yard(t, hauler)
  life.throw(you, 0)
  run(1.34)
  const wall = box(-1, -4.96, 6, 0.22)
  let sawRight = false,
    sawLeft = false,
    second = false
  run(28, p => {
    if (f.held && !second) {
      second = true
      world.removeCollider(wall, true)
      box(1, -4.96, 6, 0.22)
    }
    if (p.z < -4.69 && p.x > 2.2 && !f.held) sawRight = true
    if (p.z > -5.12 && p.x < -2.2 && f.held) sawLeft = true
    assert.ok(!pet.stowed && p.y < 1.33)
    return !f.active
  })
  assert.equal(f.returns, 1, life.message)
  assert.ok(sawRight && sawLeft)
  assert.ok(pet.route.plans >= 2)
})
test('A wheel caught in a box is not delivered through the side', t => {
  const { life, f, box, you, run, world, pet } = yard(t, hauler)
  life.throw(you, 0)
  run(1.5)
  const end = f.position
  const front = box(end.x, end.z + 1.5, 5, 0.21)
  for (const side of [-2, 2]) box(end.x + side, end.z, 0.3, 4.5)
  box(end.x, end.z - 2, 5, 0.3)
  run(6)
  assert.ok(!f.held && f.active)
  assert.ok(pet.route.state === 'blocked' || pet.route.state === 'searching')
  world.removeCollider(front, true)
  assert.ok(run(17, () => f.returns > 0))
})
function buildDen(box) {
  box(-1.45, -3, 0.22, 3.2, 1.68)
  box(1.45, -3, 0.22, 3.2, 1.68)
  box(0, -4.54, 3, 0.19, 1.68)
  return box(0, -3, 3.1, 3.25, 0.21, 1.68)
}
test('Shelter is a physical fit. Standalone roof fails. Nap inside, wake as roof comes off', t => {
  const { pet, life, box, run, world, you, position } = yard(t, hauler)
  const shade = box(0, -3, 3.25, 3.25, 0.2, 1.68)
  assert.match(life.bed(you, 0, true), /walls/)
  world.removeCollider(shade, true)
  const roof = buildDen(box)
  run(0.02)
  assert.equal(life.bed(you, 0, true), '')
  assert.ok(run(8, () => life.napping))
  assert.ok(gap(life.shelter.site, position()) < 0.35)
  run(4)
  assert.ok(life.napping && pet.self.onFloor)
  world.removeCollider(roof, true)
  run(0.4)
  assert.equal(life.napping, false)
  assert.match(life.message, /roof/)
})
test('Recognize a home facing the owner, take a nap, wake for the whistle', t => {
  const { pet, life, box, run } = yard(t, hauler)
  const roof = buildDen(box)
  pet.shelterPart = c => c.handle === roof.handle || c.translation().y > 0.3
  assert.ok(run(26, () => life.napping))
  pet.whistle()
  run(1)
  assert.ok(!life.napping && life.activity === 'follow')
})
for (const friendly of [true, false]) {
  test('Keeper lesson transfers to an unfamiliar visitor · ' + (friendly ? 'approach' : 'hide'), t => {
    const net = shape(freshPersonality(37), 24, 3, +friendly, 37).next
    const { pet, life, position, run, you } = yard(t, hauler, net)
    const stranger = { id: 17, x: 0, y: 0.01, z: -5.8 }
    run(9, null, [stranger])
    assert.equal(life.activity, friendly ? 'greet' : 'hide')
    if (friendly) assert.ok(gap(stranger, position()) < 2)
    else assert.ok(position().z > 0.85)
    pet.whistle()
    run(2.4, null, [stranger])
    assert.equal(life.activity, 'follow')
    assert.ok(gap(position(), you) < 2.6)
    assert.deepEqual(pet.identity.personality, net)
  })
}
test('Calling, stay and body disposal release the moving load cleanly', t => {
  const { world, pet, life, you, run, f } = yard(t, pup)
  life.throw(you, 0)
  assert.ok(run(8, () => f.held))
  life.stay()
  assert.equal(f.held, false)
  assert.equal(pet.self.a.mass, pet.self.baseMass)
  assert.equal(world.impulseJoints.len(), 0)
  assert.ok(pet.wait)
  life.pet()
  assert.equal(life.touch, 0)
  assert.ok(run(4.4, () => life.touch > 0))
  assert.equal(life.mood, 'affection')
  assert.equal(f.returns, 0)
})

for (const keen of [0, 1])
  test('A new build prompts an inspection only when curious · ' + keen, t => {
    const psyche = shape(freshPersonality(37), 3, 1, keen, 37).next
    const { run, life, box, position } = yard(t, pup, psyche)
    const company = life.company
    box(0, -5, 1, 0.33)
    company.seenBlock(xyz(0, 0.33, -5), () => true)
    company.see(null, 0, 0.5, true)
    assert.ok(!run(4.5, () => life.activity === 'inspect' || life.activity === 'investigate'))
    company.see(null, 4.5, 0.5, false)
    assert.equal(
      run(6, () => life.activity === 'inspect'),
      !!keen,
    )
    if (keen) assert.ok(position().z < -1.92)
    company.seenBlock(xyz(0, 0.33, -5), () => false)
    run(0.11) // Let the next 10 Hz observation replace the previous intent.
    assert.ok(!run(4, () => life.activity === 'investigate' || life.activity === 'inspect'))
  })

test('The existing emote beat drives the paws. A command takes priority', t => {
  const { life, pet, run } = yard(t, pup)
  const dance = { move: 'dance', start: 0.5 }
  let min = 1,
    max = 0
  run(3.6, (p, s) => {
    life.company.see(dance, 0.5 + s, 0.5, false)
    if (s > 0.65) {
      min = Math.min(min, pet.self.crouch)
      max = Math.max(max, pet.self.crouch)
      assert.equal(life.activity, 'dance')
      assert.ok(Math.abs(s - life.age) < 0.015)
    }
  })
  assert.ok(max - min > 0.04)
  life.stay()
  run(0.65)
  assert.equal(life.activity, 'stay')
  assert.equal(life.mood, 'calm')
})
