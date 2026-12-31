// What all worlds and all tabs share: My builds, the best times, and the names of the worlds. A tab that opened long ago still has them as
// they were then. Whatever it changes, it starts from what is there now, so that nothing another tab has kept since is lost.
import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import type { Score } from '../src/core/course.ts'
import type { Kit } from '../src/core/kit.ts'
import { FULL, SECOND } from './saves-full.ts'
import { game, kept, page } from './saves-page.ts'

const BUILDS = 'snapyard-builds',
  TIMES = 'snapyard-times'
function fill() {
  kept.clear()
  for (const [key, text] of Object.entries(FULL)) kept.set(key, text)
}
fill()
const { store, visit } = await game(),
  realm = await import('../src/game/realm.ts'),
  { Runs } = await import('../src/game/runs.ts')
/** The same code as another tab has it, with a memory of its own. */
const other = (await import(`../src/game/store.ts?${'other'}`)) as typeof store
beforeEach(() => {
  fill()
  store.openRealm('first')
  page.ui.kits = store.readKits()
})
const names = () => (JSON.parse(kept.get(BUILDS)!) as Kit[]).map(k => k.name)

test('a build that another tab has saved stays through everything this one does with its own', () => {
  const { kits } = visit('desert'),
    [mine, second] = store.readKits() as Kit[],
    { parts, edges } = second,
    theirs = (name: string) => assert.ok(other.writeKits([{ ...second, id: `kit-${name}`, name }, ...other.readKits()]))
  theirs('one')
  assert.ok(kits.rename(mine, 'Renamed'))
  theirs('two')
  const copy = kits.duplicate(mine, 'Copied')!
  theirs('three')
  assert.ok(kits.forget(copy))
  theirs('four')
  assert.ok(kits.gain('found', 'Found', { parts, edges }))
  const now = names()
  for (const name of ['one', 'two', 'three', 'four', 'Renamed', 'Found', second.name])
    assert.ok(now.includes(name), name)
  assert.ok(!now.includes('Copied'))
  // One that was deleted there does not come back because this tab still shows it.
  assert.ok(other.writeKits(other.readKits().filter(k => k.id !== second.id)))
  assert.ok(kits.rename(mine, 'Again'))
  assert.ok(!names().includes(second.name))
})
test('a time that another tab has put on the board stays when one is ridden here', () => {
  const runs = new Runs({ gates: { write() {} } } as never) as unknown as { record(c: object, time: number): string },
    course = { spec: { name: 'Shared run' } },
    key = 'island/Shared run',
    score = (time: number): Score => ({ name: 'Bo', time, at: 1 }),
    was = JSON.parse(FULL[TIMES])
  visit('island')
  runs.record(course, 50)
  const all = other.readTimes()
  assert.ok(other.writeTimes({ ...all, [key]: [score(40), ...all[key]], 'desert/Theirs': [score(9)] }))
  runs.record(course, 45)
  const now = store.readTimes()
  assert.deepEqual(
    now[key].map(s => s.time),
    [40, 45, 50],
  )
  assert.deepEqual(now['desert/Theirs'], [score(9)])
  for (const board of Object.keys(was)) assert.deepEqual(now[board], was[board])
})
test('worlds that another tab makes, names or deletes are so here too, and playing on takes nothing back', () => {
  const { game: g } = visit('desert'),
    id = realm.make('Made there')
  other.openRealm(id)
  assert.ok(other.writePlace('island', { yaw: 1 }, { ...other.read(), world: 'island' } as never))
  assert.ok(realm.rename('first', 'Named there'))
  const theirs = kept.get(`snapyard-w-${id}`)
  assert.ok(g.save() && !store.overtaken)
  assert.deepEqual([realm.nameOf('first'), realm.nameOf(id)], ['Named there', 'Made there'])
  assert.equal(kept.get(`snapyard-w-${id}`), theirs)
  assert.ok(realm.remove(SECOND))
  assert.ok(g.save())
  assert.ok(!realm.exists(SECOND) && !kept.has(`snapyard-w-${SECOND}`))
  assert.equal(kept.get(`snapyard-w-${id}`), theirs)
})
