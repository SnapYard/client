// A file of its own, since it is about the first step of all: the physics looks for the page's clock then, and never again.
import test from 'node:test'
import assert from 'node:assert/strict'
import R from '../../tests/physics.ts'
import './crew.mjs'

test('The physics can take its first step on the page that a crew stands in for', () => {
  assert.equal(typeof window.performance?.now, 'function', 'a page has a clock')
  const world = new R.World({ x: 0, y: -9.8, z: 0 })
  assert.doesNotThrow(() => world.step())
  world.free()
})
