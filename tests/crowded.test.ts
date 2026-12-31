// What stands where it should not, in the files of islands and destinations: in the air, or in one place with something else.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { checkCrowd, surveyWalks } from '../src/core/destination-crowd.ts'
import { surveyDestination } from '../src/core/destination-land.ts'
import { checkDestination, type Destination } from '../src/core/destination.ts'
import { surveyIsland } from '../src/core/island-land.ts'
import { checkIsland, ISLANDS, type Island } from '../src/core/island.ts'

await RAPIER.init()
// An island and a destination that were each made by somebody new to the game, from the guides alone.
const read = (name: string) => JSON.parse(readFileSync(new URL(`fixtures/${name}.json`, import.meta.url), 'utf8')),
  heron = read('heron-light') as Destination,
  curlew = read('curlew-holm') as Island
/** Everything the checks say of a destination, whatever else lies in the sea. */
const all = (d: Destination) => [
  ...checkDestination(d, ISLANDS, []),
  ...checkCrowd(d, RAPIER),
  ...surveyWalks(d, RAPIER),
  ...surveyDestination(d),
]
// oxlint-disable-next-line typescript/no-explicit-any -- these tests break a destination in ways its type forbids
const says = (f: (d: any) => void) => {
  const d = structuredClone(heron)
  f(d)
  return all(d)
}
const landmarks = (...l: object[]) => surveyIsland({ ...structuredClone(curlew), landmarks: l as Island['landmarks'] })

test('a good island and a good destination pass clean', () => {
  assert.deepEqual([...checkIsland(curlew), ...surveyIsland(curlew)], [])
  assert.deepEqual(all(heron), [])
})

test('two pieces in one place are refused, in a build that stands there and in one to find', () => {
  assert.deepEqual(
    says(d => d.finds[1].build.pieces.push(['brick-2x4', 'Red', 0, 10, 1])),
    [
      'the build Heron Dory: the brick-2x4 at 0, 10, 1 is in the same place as the seat at 0, 10, 0. Move one of them, or take it out',
    ],
  )
  assert.deepEqual(
    says(d => d.builds[0].pieces.push(['brick-4x4', 'Red', 2, 0, 0])),
    [
      'builds[0]: the brick-4x4 at 2, 0, 0 is in the same place as the brick-4x4 at 0, 0, 0. Move one of them, or take it out',
    ],
  )
  assert.deepEqual(
    says(d => d.builds[0].pieces.push(['brick-4x4', 'Red', 4, 0, 0])),
    [],
    'side by side they only touch',
  )
})

test('two builds in one place are refused, the ready-made hangar too', () => {
  assert.deepEqual(
    says(d => d.builds.push(structuredClone(d.builds[0]))),
    [
      'builds[1] runs into builds[0]: the brick-4x4 at 0, 0, 0 is in the same place as the brick-4x4 at 0, 0, 0 in the other. Move one of the two builds, or take it out',
    ],
  )
  // Its back wall goes through the lamp house.
  const hangar = says(d => d.builds.push({ prefab: 'hangar', x: -13.3, z: -10.15, plates: 10 }))
  assert.match(hangar.join('\n'), /builds\[1\] runs into builds\[0\]: the pit-panel at /)
})

test('a build off the stud grid is refused, with the nearest place on it', () => {
  assert.deepEqual(
    says(d => (d.builds[0].x += 0.1)),
    ['builds[0] at -20.9, 5.6 is off the stud grid: use whole multiples of 0.35. The nearest is -21, 5.6'],
  )
})

test('a find inside a build is refused, and one beside it or on top is not', () => {
  assert.deepEqual(
    says(d => (d.finds[1].at = [-21, 1.8, 5.6])),
    ['the find plans at -21, 1.8, 5.6 is inside builds[0], in the brick-4x4 at 0, 3, 0. Move it clear of the build'],
  )
  assert.deepEqual(
    says(d => (d.finds[1].at = [-22.4, 1.8, 5.6])),
    [],
  )
  assert.deepEqual(
    says(d => {
      d.builds[0].pieces = [['brick-4x4', 'White', 0, 0, 0]]
      d.finds[1].at = [-21, 2.2, 5.6]
    }),
    [],
  )
})

test('a walk through a build is refused, and one over a plate is not', () => {
  const across = [
    [-26, 5.6],
    [-16, 5.6],
  ]
  assert.deepEqual(
    says(d => (d.people[0].walk = across)),
    [
      'Tamsin Reed would walk through builds[0] between -26, 5.6 and -16, 5.6: the brick-4x4 at 0, 0, 0 is in the way. Move the build, or lead the walk around it',
    ],
  )
  assert.deepEqual(
    says(d => {
      d.people[0].walk = across
      d.builds[0].pieces = [['plate-4x4', 'White', 0, 0, 0]]
    }),
    [],
  )
})

test('a landmark in the air or down in the ground is refused, with the height to use', () => {
  const at = { kind: 'brazier', x: 48, z: 52 }
  assert.deepEqual(landmarks({ ...at, y: 5 }), [
    'landmarks[0]: the brazier at 48, 52 hangs 1.92 m above the ground. Its y should be about 3.08 m',
  ])
  assert.deepEqual(landmarks({ ...at, y: 2 }), [
    'landmarks[0]: the brazier at 48, 52 is 0.94 m down in the ground. Its y should be about 3.08 m',
  ])
  assert.deepEqual(landmarks({ ...at, y: 3.1 }), [], 'a height that was rounded')
  assert.deepEqual(landmarks({ kind: 'columns', x: 48, y: 3.4, z: 52 }), [], 'its foot goes half a meter down')
  assert.deepEqual(landmarks({ kind: 'sunlamp', x: 48, y: 9, z: 52 }), [], 'a lamp that hangs')
  // On top of another, and out at sea.
  const guardian = { kind: 'guardian', x: 48, y: 3.08, z: 52 }
  assert.deepEqual(landmarks(guardian, { ...at, y: 9.38 }), [])
  assert.match(landmarks(guardian, { ...at, y: 12 }).join(), /^landmarks\[1\]: the brazier .* above what is under it/)
  assert.match(
    landmarks({ ...at, x: 240, y: 0, z: 0 }).join(),
    /hangs over the sea, .* above its bed\. Move it onto land$/,
  )
  assert.deepEqual(landmarks({ kind: 'buoyRed', x: 240, y: 0, z: 0 }), [])
})
