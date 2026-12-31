// The waves are heard on the shore and out at sea, and not inland.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { surfLevel } from '../src/audio/tides.ts'
import { Terrain } from '../src/core/terrain.ts'
import { offshoreOf, shoreFade } from '../src/core/terrain/shore.ts'

test('the sea is the water that reaches the edge of the map, and a pond or a stream is not', () => {
  // A round island 60 m across the middle of it a pond, and a stream two meters wide from the pond to the sea.
  const land = (x: number, z: number) => Math.hypot(x, z) < 60,
    pond = (x: number, z: number) => Math.hypot(x, z) < 14,
    stream = (x: number, z: number) => x > 0 && Math.abs(z) < 1,
    off = offshoreOf((x, z) => !land(x, z) || pond(x, z) || stream(x, z), 100)
  assert.ok(Math.abs(off(60, 0.5)) < 4 && Math.abs(off(0, -60)) < 4, 'nothing at the waterline')
  assert.ok(Math.abs(off(0, 80) - 20) < 4 && Math.abs(off(-90, 0) - 30) < 4, 'meters out to sea')
  assert.ok(Math.abs(off(0, 30) + 30) < 4 && Math.abs(off(-40, 0) + 20) < 4, 'and meters inland')
  assert.ok(off(0, 0) < -40 && off(8, 8) < -40, 'the pond is inland, though the stream runs to the sea')
  assert.ok(off(40, 0) < -15, 'and so is the stream')
  assert.ok(
    Math.abs(off(300, 0) - 240) < 6 && Math.abs(off(200, 200) - (Math.hypot(200, 200) - 60)) < 12,
    'past the edge too',
  )
  assert.equal(offshoreOf(() => false, 50)(0, 0) < -1e6, true, 'an island with no sea has no shore')
})
test('on Green Isle the waves stop some way inland, wherever its coast runs', () => {
  const t = new Terrain('island'),
    coast = (turn: number) => {
      for (let r = 0; ; r++) if (t.offshoreAt(Math.cos(turn) * r, Math.sin(turn) * r) > 0) return r
    }
  assert.ok(t.offshoreAt(0, 0) < -150, 'the middle is far from the sea')
  for (let turn = 0; turn < 6.2; turn += 0.4) {
    const r = coast(turn),
      at = (d: number) => [Math.cos(turn) * (r + d), Math.sin(turn) * (r + d)] as const,
      loud = (d: number) => surfLevel(t.offshoreAt(...at(d)), 1)
    assert.ok(r > 150 && r < 260, `the coast is ${r} m out`)
    assert.ok(
      t.heightAt(...at(-12)) > 0 && t.heightAt(...at(12)) < 0.1,
      'land on one side of it and water on the other',
    )
    assert.ok(loud(0) > 0.15 && loud(40) > 0.13, 'heard at the waterline and out at sea')
    assert.ok(loud(-25) < loud(0) * 0.85 && loud(-25) > 0, 'less a little way inland')
    assert.equal(loud(-100), 0, 'and not at all far inland')
    // Halfway to the middle they were plainly heard under the old rule, which took the coast for a ring 130 m out.
    assert.equal(surfLevel(t.offshoreAt(Math.cos(turn) * 110, Math.sin(turn) * 110), 1), 0)
  }
  // Where a destination is, its own coast counts.
  const [v] = t.offshore
  assert.ok(t.offshoreAt(v.x, v.z) < -60 && t.offshoreAt((v.x + 200) / 2, v.z / 2) > 30)
})
test('high above the shore they are not heard either', () => {
  assert.equal(surfLevel(0, 25), 0)
  assert.ok(surfLevel(0, 11) < surfLevel(0, 2) && surfLevel(0, 11) > 0)
  assert.deepEqual([shoreFade(5), shoreFade(-25), shoreFade(-50), shoreFade(-400)], [1, 0.5, 0, 0])
})
