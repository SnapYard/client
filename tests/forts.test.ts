import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import { Gait } from '../src/render/gait.ts'
import { nearby } from '../src/audio/forts.ts'
import { OFFSETS } from '../src/audio/cuts.ts'

test('arena sounds follow the player’s camera and fall away before the next fort', () => {
  const right = nearby(4, 0, 0, 0)
  assert.ok(right.pan > 0)
  assert.ok(nearby(4, 0, 0, Math.PI).pan < 0)
  assert.ok(nearby(0, 0, -5, Math.PI / 2).pan > 0)
  assert.equal(nearby(0, 0, 0, 0).pan, 0)
  assert.ok(nearby(0, 0, 0, 0).gain < 1)
  assert.ok(right.gain > nearby(4, 20, 0, 0).gain)
  assert.equal(nearby(60, 0, 0, 0).gain, 0)
})

const wav = new URL('../public/assets/sounds/forts.wav', import.meta.url)
test('each Four Forts effect starts and ends quietly, with an audible middle', { skip: !existsSync(wav) }, () => {
  const data = readFileSync(wav)
  assert.equal(data.toString('utf8', 0, 4), 'RIFF')
  assert.equal(data.readUInt32LE(24), 32000)
  let end = 44
  for (const [name, cut] of Object.entries(OFFSETS)) {
    const start = 44 + Math.round(cut.start * 32000) * 2
    assert.equal(start, end, name)
    end = start + Math.round(cut.length * 32000) * 2
    const pcm = data.subarray(start, end)
    assert.ok(Math.abs(pcm.readInt16LE(0)) <= 1, name)
    assert.ok(Math.abs(pcm.readInt16LE(pcm.length - 2)) <= 1, name)
    let peak = 0
    for (let i = 0; i < pcm.length; i += 2) peak = Math.max(peak, Math.abs(pcm.readInt16LE(i)))
    assert.ok(peak > 2000 && peak < 31500, name)
  }
  assert.equal(end, data.length)
})

test('footfalls follow the running pose at different frame rates and stop in the air', () => {
  function steps(speed: number, fps: number) {
    const g = new Gait()
    let count = 0
    for (let i = 0; i < 10 * fps; i++) {
      g.advance(speed, 1 / fps, true)
      if (g.plant) {
        assert.ok(Math.abs(g.swing) < 0.41)
        count++
      }
    }
    for (let i = 0; i < fps; i++) {
      g.advance(speed, 1 / fps, false)
      assert.ok(!g.plant)
      g.advance(speed, 1 / fps, true, 2.2)
      assert.ok(!g.plant)
    }
    return count
  }
  const full = 7.4 * 1.04
  for (const fps of [30, 60, 120]) {
    assert.equal(steps(0, fps), 0)
    assert.equal(steps(1, fps), 10)
    assert.equal(steps(full * 0.8, fps), 35)
    assert.equal(steps(full, fps), 41)
    assert.equal(steps(24, fps), 43)
  }
})
