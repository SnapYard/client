// The waves of a battle: how they grow, what comes in them and when each ends.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import { FOES, wave } from '../src/core/horde.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import { alone } from './alone.ts'

await RAPIER.init()

test('the first wave already bites, and they get steeper from there', () => {
  for (const id of ['training-ground', 'beacon-keep']) {
    const b = new Sim(RAPIER, new Terrain(id)).battle!,
      start = () => {
        b.phase = 'rest'
        b.left = 0
        b.step(1 / 120)
      },
      seen: number[] = []
    b.start()
    while (b.round < b.spec.waves) {
      start()
      seen.push(b.enemies)
      if (b.round === 1)
        assert.ok(
          b.enemies > 35 && [...b.coming, ...b.foes.map(f => f.foe!.id)].some(f => FOES[f].big),
          `${id} begins with ${b.enemies}`,
        )
      if (b.round === b.spec.waves) assert.ok(b.coming.includes('giant'), 'a giant at the end')
      b.foes.length = 0
      b.coming = []
    }
    for (let i = 1; i < seen.length; i++) assert.ok(seen[i] > seen[i - 1], `${id} ${seen}`)
    assert.ok(seen.at(-1)! > seen[0] * 1.5, `${id} ${seen}`)
  }
})
test('a wave ends even if nobody can get at what is left of it', () => {
  const { b, run } = alone('ranger')
  b.coming = []
  b.foes.length = 0
  for (let i = 0; i < 9; i++) {
    const f = b.spawn('goblin', new Vector3(60 + i, 3, 0))
    f.until.hold = 1e9
    f.mind = 1e9
  }
  const me = b.of(0)!
  run(50, () => {
    me.health = me.max
  })
  assert.equal(b.phase, 'wave')
  run(12, () => {
    me.health = me.max
  })
  assert.notEqual(b.phase, 'wave')
})
test('waves grow, and always have big ones among many small', () => {
  for (let n = 1; n < 12; n++) {
    const w = wave(n, 1, 0),
      big = w.filter(f => FOES[f].big).length
    assert.ok(wave(n + 1, 1, 0).length > w.length)
    if (n > 1) assert.ok(big > 0 && w.length > big * 8, `${n}: ${big} of ${w.length}`)
  }
  const five = wave(5, 1, 2)
  assert.equal(five.filter(f => f === 'giant').length, 2)
  assert.ok(five.lastIndexOf('runt') > five.length * 0.5)
})
test('giants come from the middle of a long battle on, and only at the end of a short one', () => {
  for (const [id, want] of [
    ['beacon-keep', [0, 0, 0, 1, 1, 1, 2]],
    ['training-ground', [0, 0, 0, 0, 1]],
  ] as const) {
    const b = new Sim(RAPIER, new Terrain(id)).battle!
    b.start()
    const got = want.map(() => {
      b.go('wave')
      return b.coming.filter(f => f === 'giant').length
    })
    assert.equal(b.round, b.spec.waves)
    assert.deepEqual(got, want, id)
  }
})
test('what a battle adds to a wave brings more of the horde but no more of those that fly', () => {
  const count = (w: string[], id: string) => w.filter(f => f === id).length
  const steady = wave(10, 1.5, 0),
    more = wave(11, 1.5, 0, 10)
  assert.ok(more.length > steady.length)
  assert.equal(count(more, 'bat'), count(steady, 'bat'))
  assert.ok(count(more, 'goblin') > count(steady, 'goblin'))
  assert.equal(count(wave(11, 1.5, 0), 'bat'), 17, 'and left alone, they grow with the rest')
})
