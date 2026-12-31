// What a saved island gets of a destination that has changed since: a puzzle that was added later goes up, and none goes up twice.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { def } from '../src/core/catalog.ts'
import type { Destination } from '../src/core/destination.ts'
import { stock } from '../src/core/pit.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import { drive, only, run } from './help.ts'

await RAPIER.init()
// What stands on the two places that these puzzles are on.
only('volcano-island', 'sunstone-temple')
const world = (island: string) => new Sim(RAPIER, new Terrain(island)),
  ofKind = (s: Sim, id: string) => [...s.build.parts.values()].filter(p => p.def.id === id).length

test('an island saved before the forge had its casting floor gets it on the next visit', () => {
  const whole = world('island'),
    all = stock(whole)
  assert.deepEqual(all, ['volcano-island', 'volcano-island/casting-floor'])
  const crucibles = ofKind(whole, 'crucible-4x4')
  assert.ok(crucibles > 5, `${crucibles} crucibles`)
  // As the save of such an island says it: the destination is up, and nothing is said of puzzles.
  const old = world('island')
  assert.deepEqual(stock(old, ['volcano-island']), all)
  assert.equal(ofKind(old, 'crucible-4x4'), crucibles)
  assert.equal(ofKind(old, 'pit-station'), 0, 'and what stood there before is not put up again')
  assert.equal(old.build.parts.size, [...whole.build.parts.values()].filter(p => p.kept).length)
  // Once its name is noted, a floor that the player has worked on is left as it is.
  const kept = world('island')
  assert.deepEqual(stock(kept, all), all)
  assert.equal(kept.build.parts.size, 0)
})
for (const island of ['island', 'desert'])
  test(`a puzzle that stands on ${island} already is not put up a second time`, () => {
    const s = world(island),
      first = stock(s),
      parts = s.build.parts.size,
      places = first.filter(n => !n.includes('/'))
    assert.ok(
      first.some(n => n.includes('/')),
      first.join(),
    )
    // A save from before puzzles were noted by name: every one of them stands, and none is named.
    assert.deepEqual(stock(s, places), first, 'it is found standing, and noted')
    assert.equal(s.build.parts.size, parts)
    assert.deepEqual(stock(s, first), first)
    assert.equal(s.build.parts.size, parts)
  })

test('a hover pad in a file is on when somebody takes the seat, unless its entry says false', () => {
  const gull = JSON.parse(readFileSync(new URL('./fixtures/gull-rock.json', import.meta.url), 'utf8')) as Destination,
    { h } = def('jack'),
    on = (up?: boolean) => {
      const d = structuredClone(gull)
      d.builds = [
        {
          ...d.builds![0],
          pieces: [
            ['jack', 'Yellow', 0, 0, 0],
            ['plate-8x16', 'Tan', 0, h, 0, 2],
            ['hover-pad', 'Teal', 0, h - def('hover-pad').h, 6, 0, 7, up],
            ['seat', 'Black', 0, h + 1, 0],
          ],
        },
      ]
      const s = new Sim(RAPIER, new Terrain('island', [d]))
      stock(s)
      const seat = [...s.build.parts.values()].find(p => p.def.seat)!
      drive(s, seat)
      run(s, 0.1)
      return [...s.build.parts.values()].find(p => p.def.id === 'hover-pad')!.up
    }
  assert.equal(on(), true)
  assert.equal(on(true), true)
  assert.equal(on(false), false)
})
