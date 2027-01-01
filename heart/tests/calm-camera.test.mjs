import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import { creature } from './builders.mjs'
import { walk } from './camera-walk.mjs'
import { Steady, followHeading, swing } from '../client/steady.mjs'

const flyer = creature({ scale: 2, legs: 4, wing: 5.8, seat: 1 })
const tasks = {
  'the key, past the gears': { stage: 0, design: creature({ legs: 2 }), pick: ['bold'] },
  'the key, with the brake': { stage: 0, design: creature({ legs: 2 }), pick: ['curious'] },
  'the core, by the side stairs': {
    stage: 1,
    design: creature({ scale: 1, legs: 4, weight: 1, tail: 1 }),
    pick: [0, 'cautious'],
  },
  'the gorge': { stage: 3, design: flyer, pick: [0, 0, 0, 'bold'] },
  'the spark, by way of the shut gate': {
    stage: 4,
    design: creature({ legs: 2 }),
    pick: [0, 0, 0, 0, 'friendly'],
  },
  'the spark, by way of the shut gate, on a phone': {
    stage: 4,
    design: creature({ legs: 2 }),
    pick: [0, 0, 0, 0, 'friendly'],
    aspect: 0.5,
  },
}
for (const [screen, aspect] of [
  ['a computer', 1.78],
  ['an upright phone', 390 / 844],
  ['a phone on its side', 844 / 390],
])
  tasks['the spark, while a friend opens the gate, on ' + screen] = {
    stage: 4,
    design: creature({ legs: 4 }),
    pick: [0, 0, 0, 0, 'friendly'],
    story: { lessons: [], events: ['keeper'] },
    aspect,
  }
// A picture is 1/60 s. The old camera swung 168 degrees between two of them.
for (const [name, task] of Object.entries(tasks))
  test(`The camera moves without a jump on the way to ${name} and back`, () => {
    const dir = new T.Vector3()
    let last = null,
      carried = false
    const { done, why } = walk({
      ...task,
      frame({ s, me, cam, cuts }) {
        cam.getWorldDirection(dir)
        const now = { p: cam.position.clone(), d: dir.clone(), cuts }
        if (last && last.cuts === cuts) {
          const turned = T.MathUtils.radToDeg(now.d.angleTo(last.d)),
            moved = now.p.distanceTo(last.p)
          const where = `${me.mind.phase} at ${s.t.toFixed(2)} s`
          assert.ok(turned < 4, `${turned.toFixed(1)} degrees in one picture, ${where}`)
          assert.ok(moved < 0.75, `${moved.toFixed(2)} m in one picture, ${where}`)
        }
        assert.ok(now.p.distanceTo(new T.Vector3(me.pet.p.x, me.pet.p.y, me.pet.p.z)) < 34, 'Pip stays in the picture')
        if (s.key?.holder === 0) carried = true
        last = now
      },
    })
    assert.ok(done, why || 'The task was not finished')
    if (task.stage !== 3) assert.ok(carried)
  })

test('A blend between two headings half a turn apart keeps to one side', () => {
  const memo = {}
  let last = 0
  for (let i = 0; i <= 100; i++) {
    const wobble = Math.PI + (i % 2 ? 0.05 : -0.05)
    const yaw = swing(memo, 'turn', 0, wobble, i / 100)
    assert.ok(Math.abs(Math.atan2(Math.sin(yaw - last), Math.cos(yaw - last))) < 0.2, `step ${i}`)
    last = yaw
  }
  const state = { heading: 0 }
  let to = 0
  for (let i = 0; i < 300; i++) {
    const next = followHeading(state, i % 2 ? 3.1 : -3.1, 1 / 60)
    const step = Math.abs(Math.atan2(Math.sin(next - to), Math.cos(next - to)))
    assert.ok(step < 0.043)
    to = next
  }
  assert.ok(Math.abs(to) > 3)
})

test('A new way of framing Pip is eased into, but the player’s own hand and a real cut are followed at once', () => {
  const view = { camera: new T.PerspectiveCamera(56, 1, 0.1, 100), shift: 0, projection() {} }
  const steady = new Steady()
  const put = (x, hand) => {
    view.camera.position.set(x, 0, 0)
    steady.apply(view, { x: 0, y: 0, z: 0 }, hand, 1 / 60)
    return view.camera.position.x
  }
  for (let i = 0; i < 5; i++) put(0, 'a')
  assert.ok(Math.abs(put(4, 'a')) < 0.01)
  let last = 0
  for (let i = 0; i < 120; i++) {
    const x = put(4, 'a')
    assert.ok(x - last < 0.2 && x >= last - 1e-9 && x <= 4)
    last = x
  }
  assert.equal(last, 4)
  assert.equal(put(1, 'b'), 1)
  steady.clear()
  assert.equal(put(9, 'b'), 9)
})
