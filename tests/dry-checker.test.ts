// What the file of a destination in the sand may say.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { surveyDestination } from '../src/core/destination-land.ts'
import { checkDestination } from '../src/core/destination.ts'
import { ISLANDS } from '../src/core/island.ts'
import { changed, shelf } from './sands.ts'

test('the checker says plainly what is wrong with a destination in the sand', () => {
  assert.deepEqual(checkDestination(shelf), [])
  assert.deepEqual(surveyDestination(shelf), [])
  // oxlint-disable-next-line typescript/no-explicit-any -- this breaks a destination in ways its type forbids
  const first = (f: (d: any) => void, says: RegExp) => assert.match(checkDestination(changed(f)).join('\n'), says)
  first(d => delete d.landing, /Amber Reach is dry, so this needs a landing/)
  first(d => (d.pier = { at: [60, 0], out: 1, name: 'Pier', deck: 10 }), /Amber Reach is dry: leave out pier/)
  first(d => (d.at = [505, -56.7]), /use whole multiples of 2\.8\. The nearest is 504, -56/)
  first(d => (d.at = [280, 0]), /at is on the island/)
  first(d => (d.landing.out = 0), /landing\.out should be 1, for east, or -1, for west/)
  first(d => (d.surfaces.sand = '#d9a766'), /surfaces\.sand is first, so it is the open sand/)
  first(d => (d.surfaces.rock = { color: '#a8593a', soft: 'yes' }), /surfaces\.rock\.soft should be true or false/)
  first(d => (d.world = 'island'), /Green Isle has a sea around it: leave out landing/)
  first(d => (d.world = 'training-ground'), /is for a game|needs a pier/)
  first(d => (d.sites = [{ kind: 'spire', x: 0, z: 0 }]), /sites\[0\]\.kind should be one of/)
  first(
    d =>
      (d.people[0].quest = {
        title: 'Rings',
        offer: 'a',
        helping: 'b',
        finished: 'c',
        ready: 'd',
        rings: [[0, 0, 1, 0]],
        reward: { name: 'x', look: {} },
      }),
    /Sefa asks for rings, which are for water/,
  )
  assert.deepEqual(checkDestination(shelf, [...ISLANDS], [shelf]), [], 'not in its own way')
})

test('the survey of a destination in the sand says what stands badly', () => {
  // oxlint-disable-next-line typescript/no-explicit-any -- this breaks a destination in ways its type forbids
  const stands = (f: (d: any) => void, says: RegExp) => assert.match(surveyDestination(changed(f)).join('\n'), says)
  stands(d => (d.landing.deck = 130), /the deck is 2\.\d+ m above a worm’s back\. It should be 115 plates/)
  stands(d => (d.landing.deck = 108), /the shelf is 115 plates high at its edge, and deck says 108/)
  stands(d => (d.landing.out = 1), /the lane is not all soft sand/)
  stands(d => (d.land.forms[0].rz = 5), /the lane is not level: .* Put a flat there, about \d+ plates high/)
  stands(
    d => d.ground.unshift({ ground: 'rock', x: { below: -20 }, z: { above: 50 } }),
    /a worm cannot leave to the south: .* It needs 80 m of soft sand each way/,
  )
  stands(d => (d.finds[0].at = [40, 6, 0]), /the find visor is out on the soft sand/)
  stands(d => (d.finds[0].at[1] = 30), /the find visor is 13\.9 m above the ground/)
  stands(d => (d.people[0].walk[1] = [60, 0]), /Sefa would walk out onto the soft sand at 60, 0/)
  stands(
    d => d.land.forms.push({ shape: 'flat', name: 'box', x: -14, z: 4, rx: 1, rz: 1, blend: 0.5, plates: 120 }),
    /Sefa has a step of 0\.7 m/,
  )
})
