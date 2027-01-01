import { test } from 'node:test'
import assert from 'node:assert/strict'
import { gap, meadow } from './meadow.mjs'
import { R, creature } from './builders.mjs'

for (const scale of [0, 1])
  for (const mirror of [-1, 1]) {
    test('A ' + (scale ? 'walker' : 'scout') + ' backs out of a U, then winds around a staggered wall ' + mirror, t => {
      const { world, pet, box, start, run, you, position } = meadow(creature({ scale, legs: 4 }))
      t.after(() => world.free())
      you.z = -8
      box(0, -2.25, 5, 0.23)
      for (const x of [-2.4, 2.4]) box(x, -0.35, 0.21, 4.1)
      box(2.3 * mirror, -5.4, 7.5, 0.22)
      start()
      let evacuated = false,
        through = false
      const arrived = run(scale ? 23 : 39, p => {
        assert.ok(!pet.stowed && p.y < 1.36)
        if (p.z > 1.68) evacuated = true
        if (p.z < -5.4 && (p.x * mirror < -1.34 || p.x * mirror > 6)) through = true
        return gap(p, you) < 2.65 && p.z < -5.8
      })
      assert.ok(arrived && evacuated && through, JSON.stringify(position()))
      assert.ok(pet.inferences > 0)
    })
  }

test('A door closes as Pip approaches. Turn back, take the opposite door, stay on the ground', t => {
  const { world, pet, box, run, start, you, position } = meadow(creature({ scale: 1, legs: 4 }))
  t.after(() => world.free())
  you.z = -10
  box(-2, -5, 8, 0.3)
  const closed = box(-7, -5, 2.5, 0.3)
  box(7, -5, 3, 0.3)
  start()
  let moved = false,
    other = false
  const arrived = run(26, p => {
    if (!moved && p.z < -2 && p.x > 0.48) {
      moved = true
      world.removeCollider(closed, true)
      box(4, -5, 4.6, 0.32)
      box(0.3, -5, 8, 0.32)
    }
    if (p.z < -5 && p.x < -5.8) other = true
    assert.ok(!pet.stowed && p.y < 1.46)
    return gap(p, you) < 2.9
  })
  assert.ok(moved && other && arrived, JSON.stringify(position()))
})

test('Enclosed target is unreachable until a wall comes off, then noticed without another whistle', t => {
  const { world, pet, box, run, start, you, position } = meadow()
  t.after(() => world.free())
  you.z = -6
  for (const x of [-1.85, 1.85]) box(x, -6, 0.22, 4)
  box(0, -7.95, 4, 0.2)
  const gate = box(0, -4.05, 4, 0.2)
  start()
  run(10, p => {
    assert.ok((!pet.stowed && p.z > -3.95) || Math.abs(p.x) > 1.85 || p.z < -8)
  })
  assert.ok(gap(position(), you) > 1.88)
  world.removeCollider(gate, true)
  assert.ok(
    run(23, p => gap(p, you) < 1.85),
    JSON.stringify(position()),
  )
})

for (const side of [-1, 1])
  test('See cross traffic, let it pass, then resume ' + side, t => {
    for (const startTime of [1, 1.1, 1.2, 1.35]) {
      const { world, pet, start, you, run } = meadow(creature({ scale: 1, legs: 4 }))
      t.after(() => world.free())
      you.z = -8
      const cart = world.createRigidBody(
        R.RigidBodyDesc.kinematicVelocityBased()
          .setTranslation(side * 4 * startTime, 0.5, -3)
          .setLinvel(-side * 4, 0, 0),
      )
      const sidePanel = world.createCollider(R.ColliderDesc.cuboid(0.52, 0.46, 0.31), cart)
      start()
      let stopped = false,
        anticipated = false
      assert.ok(
        run(6, (p, t) => {
          world.contactPairsWith(sidePanel, c => assert.notEqual(c.parent()?.handle, pet.self.rb.handle))
          if (pet.yielding && t < startTime - 0.3) anticipated = true
          if (pet.yielding && pet.self.speed < 0.16) stopped = true
          return gap(p, you) < 2.5
        }),
      )
      assert.ok(anticipated && stopped && !pet.yielding)
    }
  })
