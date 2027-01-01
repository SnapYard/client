import { test } from 'node:test'
import assert from 'node:assert/strict'
import { creature } from './builders.mjs'
import { walk } from './camera-walk.mjs'

// Left and right take turns. Both in the air is a hop, which a walking body never does.
const bodies = {
  'two legs': creature({ legs: 2 }),
  'two short legs': creature({ legs: 2, n: 0.8 }),
  'two legs and a tail': creature({ legs: 2, tail: 2 }),
  'three legs': creature({ legs: 3 }),
  'four legs': creature({ legs: 4 }),
  'four short legs': creature({ legs: 4, n: 0.8 }),
}
function steps(task) {
  const seen = { there: [], back: [] },
    beats = [[], []]
  const result = walk({
    ...task,
    frame({ s, m }) {
      const { feet, a, speed } = m.pet
      if (speed < 0.5 || m.pet.air > 0) return
      const leg = s.key.holder === 0 ? 'back' : 'there'
      feet.forEach((f, i) => {
        const j = feet.findIndex((g, j) => j > i && a.legs[j].x === -a.legs[i].x && a.legs[j].z === a.legs[i].z)
        if (j > 0 && a.legs[i].x) seen[leg].push(Math.min(f.lift, feet[j].lift) > 0.2)
      })
      for (const k of [0, 1]) if (feet[k]?.from && !(s.t - beats[k].at(-1) < 0.25)) beats[k].push(s.t)
    },
  })
  return { ...result, ...seen, beats }
}
const hops = a => a.filter(Boolean).length / a.length
for (const [name, design] of Object.entries(bodies))
  test(`Pip puts one foot before the other to the key and back, on ${name}`, () => {
    for (const pick of ['bold', 'cautious', 'curious']) {
      const walked = steps({ stage: 0, design, pick: [pick] })
      assert.ok(walked.done, `${pick}: ${walked.why}`)
      assert.ok(walked.there.length > 300 && walked.back.length > 300)
      assert.ok(hops(walked.there) < 0.01, `${pick}: both feet up on the way there, ${hops(walked.there)}`)
      assert.ok(hops(walked.back) < 0.01, `${pick}: both feet up on the way back, ${hops(walked.back)}`)
    }
  })

test('The feet of the first body keep an even beat between the gears', () => {
  const { beats } = steps({ stage: 0, design: creature({ legs: 2 }), pick: ['bold'] })
  const [left, right] = beats
  let even = 0,
    all = 0
  for (let i = 1; i < left.length; i++) {
    const whole = left[i] - left[i - 1],
      between = right.find(t => t > left[i - 1])
    if (whole > 0.7 || !between) continue
    all++
    if (Math.abs((between - left[i - 1]) / whole - 0.5) < 0.15) even++
  }
  assert.ok(all > 30 && even / all > 0.9, `${even} of ${all}`)
})

test('Stairs are climbed one foot after the other too', () => {
  for (const legs of [2, 4]) {
    const walked = steps({
      stage: 1,
      design: creature({ scale: 1, legs, weight: 1, tail: 1 }),
      pick: [0, 'bold'],
      seconds: 30,
    })
    assert.ok(walked.back.length > 200)
    assert.ok(hops(walked.back) < 0.02)
  }
})
