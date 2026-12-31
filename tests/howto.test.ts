import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { Vector3 } from 'three'
import { colorIndex } from '../src/core/catalog.ts'
import type { PuzzleSpec } from '../src/core/puzzles.ts'
import type { Progress } from '../src/core/solving.ts'
import {
  BROKEN,
  copyGives,
  howBriefly,
  howTo,
  justBroken,
  keyNext,
  namesOf,
  riddleAt,
  SWEEP,
  touchNext,
} from '../src/game/howto.ts'

const puzzle = (file: string, id: string) =>
    (
      JSON.parse(readFileSync(new URL(`../islands/destinations/${file}.json`, import.meta.url), 'utf8')) as {
        puzzles: (PuzzleSpec & { id: string })[]
      }
    ).puzzles.find(p => p.id === id)!,
  wall = puzzle('sunstone-temple', 'sun-wall'),
  floor = puzzle('volcano-island', 'casting-floor')

test('the temple’s wall is done with sun stones and sun tiles, straight and with a bend, by keys or by touch', () => {
  assert.deepEqual(namesOf(wall), {
    stone: 'sun stone',
    tile: 'sun tile',
    corner: 'sun tile corner',
    on: 'wall',
    bare: 'dark',
    sweeps: false,
  })
  assert.deepEqual(howTo(wall, false), [
    ['B', 'Start building'],
    ['C', 'Aim at a sun stone on the wall: you get a sun tile in its color'],
    ['C', 'Again: a sun tile corner, for where the path turns'],
    ['Q E', 'Turn it, so that its groove follows the path'],
    ['Click', 'Lay it on a dark square. The groove must run unbroken to its twin'],
    ['X', 'Take a sun tile off'],
  ])
  assert.deepEqual(howTo(wall, true), [
    ['Build', 'Start building'],
    ['Copy', 'Then tap a sun stone: it gives a sun tile in its color'],
    ['Copy', 'Tap it again: a sun tile corner, for where the path turns'],
    ['Turn', 'turns it, so that its groove follows the path'],
    ['Tap', 'a dark square to lay it. The groove must run unbroken to its twin'],
    ['Remove', 'Then tap a sun tile to take it off'],
  ])
  assert.equal(howBriefly(wall, false), 'B builds · C on a sun stone gives a sun tile in its color, and again a corner')
  assert.equal(
    howBriefly(wall, true),
    'Build · Copy, then tap a sun stone, gives a sun tile in its color, and again a corner',
  )
})
test('whoever is building already is not told how to begin', () => {
  const steps = howTo(wall, false, false, true)
  assert.deepEqual(steps, howTo(wall, false).slice(1))
  assert.deepEqual(steps[0], ['C', 'Aim at a sun stone on the wall: you get a sun tile in its color'])
  assert.ok(!howTo(wall, true, false, true).some(([key]) => key === 'Build'))
  // A broken groove still comes first.
  assert.deepEqual(
    howTo(wall, false, true, true)
      .slice(0, 2)
      .map(([key]) => key),
    ['X', 'C'],
  )
  assert.equal(howBriefly(wall, false, true), 'C on a sun stone gives a sun tile in its color, and again a corner')
  assert.equal(howBriefly(floor, true, true), 'Copy, then tap a crucible, gives a cast plate in its color')
  assert.equal(howBriefly(floor, true), 'Build · Copy, then tap a crucible, gives a cast plate in its color')
})
test('beside its key, a stone says which piece it would give next', () => {
  const [teal, blue] = [colorIndex('Teal'), colorIndex('Blue')]
  assert.equal(copyGives(wall, teal, null), 'Get a sun tile')
  assert.equal(copyGives(wall, teal, { id: 'brick-2x4', color: blue }), 'Get a sun tile')
  assert.equal(copyGives(wall, teal, { id: 'sun-tile-2x2', color: teal }), 'Get a sun tile corner')
  assert.equal(copyGives(wall, teal, { id: 'sun-tile-corner', color: teal }), 'Get a sun tile')
  assert.equal(copyGives(wall, teal, { id: 'sun-tile-corner', color: blue }), 'Take its color')
  assert.equal(copyGives({ kind: 'mosaic' } as unknown as PuzzleSpec, teal, null), 'Take its color')
})
test('a broken groove is told of once, to whoever stands at the wall, and stays beside the keys until it is mended', () => {
  const pairs = [{ n: 0 }, { n: 1, snag: 7 }] as unknown as Progress['pairs'],
    w = { spec: wall, at: new Vector3(0, 0, 0), solved: false, pairs } as Progress,
    seen = new Set<number>()
  assert.equal(justBroken(w, { x: 40, z: 0 }, seen), false, 'too far to be told')
  assert.equal(justBroken(w, { x: 2, z: 0 }, seen), false, 'and it is not news any more')
  seen.clear()
  assert.equal(justBroken(w, { x: 2, z: 0 }, seen), true)
  assert.equal(justBroken(w, { x: 2, z: 0 }, seen), false)
  const n = riddleAt([w], { x: 2, z: 0 })!
  assert.equal(n.broken, true)
  assert.deepEqual(keyNext(n), ['X', 'The groove is broken: take off the tile that breaks it'])
  assert.match(BROKEN, /^The groove is broken/)
  ;(pairs[1] as { snag?: number }).snag = undefined
  assert.equal(justBroken(w, { x: 2, z: 0 }, seen), false)
  assert.equal(riddleAt([w], { x: 2, z: 0 })!.broken, false)
  ;(pairs[1] as { snag?: number }).snag = 3
  assert.equal(justBroken(w, { x: 2, z: 0 }, seen), true, 'broken again is news again')
})
test('the forge’s floor is done with crucibles and cast plates', () => {
  assert.deepEqual(namesOf(floor), { stone: 'crucible', tile: 'cast plate', on: 'floor', bare: 'bare', sweeps: true })
  assert.deepEqual(howTo(floor, false), [
    ['B', 'Start building'],
    ['C', 'Aim at a crucible on the floor: you get a cast plate in its color'],
    ['Click', 'Lay it on a bare square. Hold and sweep to fill that crucible’s mold'],
    ['X', 'Take a cast plate off'],
  ])
  assert.deepEqual(howTo(floor, true)[1], ['Copy', 'Then tap a crucible: it gives a cast plate in its color'])
  assert.deepEqual(howTo(floor, true)[2], [
    'Tap',
    'a bare square to lay it. Press and hold, then slide, to fill that crucible’s mold',
  ])
  assert.match(SWEEP, /^Tap a square\. Press and hold, then slide/)
})
test('a picture with gaps has nothing to tell, and a puzzle hints only to who stands at it while it is undone', () => {
  const picture = { kind: 'mosaic' } as unknown as PuzzleSpec
  assert.equal(namesOf(picture), null)
  assert.deepEqual([howTo(picture, false), howBriefly(picture, true)], [[], ''])
  const at = (spec: PuzzleSpec, x: number, solved = false) =>
      ({ spec, at: new Vector3(x, 0, 0), solved, pairs: [] as Progress['pairs'] }) as Progress,
    list = [at(picture, 0), at(wall, 100, true), at(floor, 200)]
  assert.equal(riddleAt(list, { x: 0, z: 0 }), null, 'a picture')
  assert.equal(riddleAt(list, { x: 100, z: 3 }), null, 'one that is done')
  assert.equal(riddleAt(list, { x: 200, z: 14 }), null, 'too far')
  const n = riddleAt(list, { x: 206, z: 8 })!
  assert.equal(n.stone, 'crucible')
  assert.deepEqual(keyNext(n), ['C', 'On a crucible: get a cast plate in its color'])
  assert.equal(touchNext(n, false), 'Copy, then a crucible, gives a cast plate in its color')
  assert.equal(touchNext(n, true), 'Tap a crucible to get a cast plate in its color')
})
