// Which of the things that happen to builds are heard: src/game/earshot.ts.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Vector3 } from 'three'
import { CLOSE, EARSHOT, heard, nearness } from '../src/game/earshot.ts'

const eye = new Vector3(0, 2, 0),
  near = new Vector3(10, 0, 0),
  off = new Vector3(EARSHOT + 60, 0, 0)

test('a build that knocks far away is not heard by the island’s owner', () => {
  // Nobody did it, so it carries nobody's number: the owner, who is number 0, used to hear every one of them.
  for (const type of ['impact', 'break', 'pop']) {
    assert.equal(heard({ type, pos: off }, 0, eye, false), false, type)
    assert.equal(heard({ type, pos: near }, 0, eye, false), true, type)
    assert.equal(heard({ type, pos: off }, 2, eye, false), false, type)
    assert.equal(heard({ type, pos: near }, 2, eye, false), true, type)
  }
})

test('what a player does is heard by that player wherever it is, and by others only nearby', () => {
  for (const type of ['place', 'remove', 'release']) {
    assert.equal(heard({ type, by: 1, pos: off }, 1, eye, false), true)
    assert.equal(heard({ type, by: 1, pos: off }, 0, eye, false), false)
    assert.equal(heard({ type, by: 1, pos: near }, 0, eye, false), true)
    // Alone, nothing says who did it, and it was whoever is playing.
    assert.equal(heard({ type, pos: off }, 0, eye, false), true)
  }
})

test('in a match others’ building is silent and damage is heard as it always was', () => {
  assert.equal(heard({ type: 'place', by: 1, pos: near }, 0, eye, true), false)
  assert.equal(heard({ type: 'place', by: 0, pos: off }, 0, eye, true), true)
  assert.equal(heard({ type: 'impact', pos: near }, 2, eye, true), true)
  assert.equal(heard({ type: 'impact', pos: off }, 2, eye, true), false)
  assert.equal(heard({ type: 'impact', pos: off }, 0, eye, true), true)
  assert.equal(nearness({ type: 'impact', pos: off }, eye, true), 1)
})

test('a knock fades with distance, from all of it close by to nothing where it stops being heard', () => {
  const at = (d: number) => nearness({ type: 'impact', pos: new Vector3(d, 2, 0) }, eye, false)
  assert.equal(at(0), 1)
  assert.equal(at(CLOSE), 1)
  assert.ok(Math.abs(at((CLOSE + EARSHOT) / 2) - 0.5) < 1e-9)
  assert.equal(at(EARSHOT), 0)
  assert.equal(at(EARSHOT + 100), 0)
  assert.equal(nearness({ type: 'impact' }, eye, false), 1)
})
