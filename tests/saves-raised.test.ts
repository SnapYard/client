// The number that tells two players' games apart (VERSION in src/net/messages.ts) goes up when what they say to each other changes. It
// has nothing to do with what a browser keeps: here the page is one number further than the one that saved, and all of it is still there.
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { beforeEach, test } from 'node:test'
import type { SaveData } from '../src/core/build.ts'
import { allBut, FULL, NAMES, placesIn, SAVE, SECOND } from './saves-full.ts'
import { game, kept, page } from './saves-page.ts'

let was = 0
registerHooks({
  load(url, context, next) {
    const got = next(url, context)
    if (!url.endsWith('/src/net/messages.ts')) return got
    const source = String(got.source).replace(/\bVERSION = (\d+)/, (_, n) => `VERSION = ${(was = Number(n)) + 1}`)
    return { ...got, source }
  },
})
function fill() {
  kept.clear()
  for (const [key, text] of Object.entries(FULL)) kept.set(key, text)
  page.said.length = 0
}
fill()
const { store, visit } = await game(),
  realm = await import('../src/game/realm.ts'),
  { VERSION } = await import('../src/net/messages.ts')
beforeEach(fill)

/** The player's own pieces, by number and kind. */
const pieces = (save: SaveData) => save.parts.filter(p => !p.kept).map(p => `${p.id} ${p.def} ${p.color}`)

test('the page here is one version further than the one that saved', () => {
  assert.ok(was > 0)
  assert.equal(VERSION, was + 1)
})
for (const id of ['first', SECOND] as const)
  test(`${NAMES[id]}: its name, its islands and the copies beside them are there after the update, and are saved again`, () => {
    const file = id === 'first' ? SAVE : `snapyard-w-${id}`,
      { places } = JSON.parse(FULL[file])
    assert.deepEqual(
      realm.realms().map(r => [r.id, r.name]),
      [
        [SECOND, NAMES[SECOND]],
        ['first', NAMES.first],
      ],
    )
    store.openRealm(id)
    assert.deepEqual(store.stored.places, places)
    for (const isle of ['island', 'desert']) {
      const { game: g, sim } = visit(isle),
        there = new Set(pieces(sim.build.save()))
      assert.deepEqual(
        pieces(places[isle].build).filter(p => !there.has(p)),
        [],
      )
      assert.ok(g.save() && !store.overtaken)
      const saved = new Set(pieces(JSON.parse(kept.get(file)!).places[isle].build))
      assert.deepEqual(
        pieces(places[isle].build).filter(p => !saved.has(p)),
        [],
      )
    }
    assert.deepEqual(page.said, [], 'and nobody is told of anything lost')
    assert.equal(realm.nameOf(id), NAMES[id])
    const mine = [SAVE, file, `snapyard-card-${id}`],
      { [SAVE]: _, ...rest } = FULL
    assert.deepEqual(allBut(kept, ...mine), allBut(new Map(Object.entries(rest)), ...mine), 'the rest is as it was')
    if (id !== 'first') assert.equal(placesIn(kept.get(SAVE)), placesIn(FULL[SAVE]))
  })
test('a copy that was put aside before the update can still be swapped back in', () => {
  store.openRealm(SECOND)
  const { yard, game: g } = visit('island')
  Object.assign(g, { together: {} })
  page.ui.loose = () => {}
  assert.equal(yard.copy?.whole, true)
  yard.swap()
  assert.deepEqual(page.said, ['Islands swapped'])
})
test('what the very first trials kept, under keys that nothing reads any more, is left where it is', () => {
  const old = { 'snapyard-1': '{"parts":[1]}', 'snapyard-2': '{"places":{"island":{"build":1}}}' }
  for (const [key, text] of Object.entries(old)) kept.set(key, text)
  for (const id of ['first', SECOND]) {
    store.openRealm(id)
    assert.ok(visit('desert').game.save())
  }
  store.openRealm('first')
  assert.ok(realm.remove(SECOND))
  assert.ok(store.writeKits([]) && store.writeTimes({}))
  for (const [key, text] of Object.entries(old)) assert.equal(kept.get(key), text)
})
