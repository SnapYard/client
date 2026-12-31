// What the file of a destination may say of a berth.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { surveyDestination } from '../src/core/destination-land.ts'
import { checkDestination, type Destination } from '../src/core/destination.ts'
import { volcano } from './dock.ts'

test('the checker says what is wrong with a berth', () => {
  assert.deepEqual([...checkDestination(volcano), ...surveyDestination(volcano)], [])
  const bad = (change: (f: NonNullable<Destination['finds']>[number]) => void) => {
    const d = structuredClone(volcano),
      f = d.finds!.find(f => f.id === 'emberkeel')!
    change(f)
    const says = checkDestination(d)
    return (says.length ? says : surveyDestination(d)).join('; ')
  }
  assert.match(
    bad(f => (f.berth!.after = 'nothing')),
    /waits for nothing, and there is no puzzle/,
  )
  assert.match(
    bad(f => delete f.berth),
    /needs either a model or a berth/,
  )
  assert.match(
    bad(f => (f.model = 'boatPlans')),
    /needs either a model or a berth/,
  )
  assert.match(
    bad(f => (f.build!.pieces = f.build!.pieces.filter(p => p[0] !== 'ironclad-screw'))),
    /needs a seat, a motor/,
  )
  assert.match(
    bad(f => (f.berth!.bow = 'up' as 'east')),
    /bow should be one of: north, east, south, west/,
  )
  assert.match(
    bad(f => (f.berth!.at = [48.3, 12])),
    /runs onto land/,
  )
  assert.match(
    bad(f => (f.at = [66, 1.94, -14])),
    /from the side of its ship/,
  )
})
