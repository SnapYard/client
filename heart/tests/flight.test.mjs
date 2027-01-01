import test from 'node:test'
import assert from 'node:assert/strict'
import R from '@dimforge/rapier3d-compat'
import { Lab } from '../sim/world.mjs'
import { dt } from '../sim/course.mjs'
import { swept } from './wing.mjs'
await R.init()
test('Full wings respond to climb AND descent, then trim to level flight', () => {
  const w = new Lab(R)
  try {
    w.register(0)
    w.load('air')
    const height = () => w.members.get(0).pet.rb.translation().y
    const command = (up, down, time) => {
      w.input(0, { x: 0, z: 0, yaw: 0, up, down })
      const start = height()
      for (let i = 0; i < time / dt; i++) w.step()
      return height() - start
    }
    assert.ok(Math.abs(command(false, false, 1)) < 0.05)
    assert.ok(command(true, false, 0.8) > 1.6)
    command(false, false, 0.8)
    assert.ok(Math.abs(command(false, false, 1)) < 0.035)
    assert.ok(command(false, true, 0.75) < -1.4)
    command(false, false, 0.85)
    assert.ok(Math.abs(command(false, false, 0.8)) < 0.035)
  } finally {
    w.close()
  }
})
test('The visual wing sweep clears the frame at each opening on the flight route', () => {
  const samples = swept()
  for (const [side, bottom, top, intersections] of samples) {
    assert.equal(intersections, 0)
    assert.ok(side > 0.1 && bottom > 0.1 && top > 0.1)
  }
})
