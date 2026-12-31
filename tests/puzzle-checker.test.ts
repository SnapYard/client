// What a destination’s file may say of a puzzle, a door or a quest.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { surveyDestination } from '../src/core/destination-land.ts'
import { checkDestination, type Destination } from '../src/core/destination.ts'
import { temple } from './sun-wall.ts'

test('the checker says what is wrong with a puzzle, a door or a quest', () => {
  // oxlint-disable-next-line typescript/no-explicit-any -- this breaks a destination in ways its type forbids
  type Break = (d: any) => void
  const broken = (f: Break) => {
      const d = structuredClone(temple)
      f(d)
      return d as Destination
    },
    says = (f: Break, what: RegExp) => assert.match(checkDestination(broken(f)).join('\n'), what),
    stands = (f: Break, what: RegExp) => assert.match(surveyDestination(broken(f)).join('\n'), what)
  says(d => (d.puzzles[0].id = 'Sun Wall'), /puzzles\[0\]\.id/)
  says(d => (d.puzzles[0].faces = 'up'), /faces should be one of: north, south, east, west/)
  says(d => d.puzzles.push(d.puzzles[0]), /two puzzles are called sun-wall/)
  says(d => (d.doors[0].model = 'gate'), /doors\[0\]\.model should be one of: .*templeDoor/)
  says(d => (d.doors[0].opens = 'moon'), /the door vault opens with moon, and there is no puzzle called that/)
  says(d => (d.people[0].quest.solve = 'moon'), /asks for moon, and there is no puzzle called that/)
  says(d => delete d.people[0].quest.solve, /needs either rings or solve/)
  says(d => (d.people[0].quest.rings = [[0, 0, 0, 1]]), /needs either rings or solve/)
  says(d => (d.people[0].lift = 3), /lift should be a number from 0 to 2/)
  stands(d => (d.puzzles[0].at = [12, 23.2]), /the puzzle sun-wall runs into the temple/)
  stands(d => (d.puzzles[0].plates = 110), /the puzzle sun-wall (runs into the temple|is partly in the ground)/)
  stands(d => (d.puzzles[0].plates = 140), /is as far as anybody reaches/)
  stands(d => (d.doors[0].at[1] = 18), /the door vault is 1\.9 m above the ground\. Its height should be about 16\.1 m/)
  stands(d => (d.doors[0].at = [-40, 6, 0]), /the door vault is out on the soft sand/)
})
