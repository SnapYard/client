// What cannot be read is put aside before anything takes its place. Nothing that is put aside may cost anything else: not what was
// put aside before it, not a newer island of another tab, and not what is somebody's own while they are in a party.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { beforeEach, test } from 'node:test'
import type { SaveData } from '../src/core/build.ts'
import type { Place } from '../src/game/store.ts'
import { game, kept, page, storage } from './saves-page.ts'
import { fromStored } from '../src/game/stored.ts'

const PARTY = `data:text/javascript,${encodeURIComponent(`
  export let band = null
  export const PARTY = null, PATIENCE = 90, reach = null, seeking = null
  export const joins = b => (band = b)
`)}`
registerHooks({
  resolve: (s, c, next) =>
    s.endsWith('/game/party.ts') || s === './party.ts'
      ? { url: PARTY, shortCircuit: true, format: 'module' }
      : next(s, c),
})
const party = (await import(PARTY)) as { joins(b: unknown): void },
  SAVE = fromStored(readFileSync(new URL('fixtures/saves/launch/snapyard-3.json', import.meta.url), 'utf8')),
  { store, visit } = await game(),
  realm = await import('../src/game/realm.ts')
type Whole = Place & { build: SaveData }
const places = () => JSON.parse(kept.get('snapyard-3')!).places as Record<string, Whole>,
  aside = (what: string) => [...kept].filter(([k]) => k.startsWith(what)).map(([, text]) => text),
  /** The desert with one piece that this version does not have, and only so many pieces. */
  newer = (pieces: number) => {
    const place = JSON.parse(SAVE).places.desert as Whole
    place.build.parts.length = pieces
    place.build.parts[5].def = 'piece-of-a-newer-version'
    return place
  }
beforeEach(() => {
  kept.clear()
  storage.room = Infinity
  page.said.length = 0
  party.joins(null)
  store.openRealm('first')
  kept.set('snapyard-3', SAVE)
})

test('an island put aside later never takes the place of an earlier one, whichever is the longer', () => {
  for (const sizes of [
    [100, 150],
    [150, 100],
  ]) {
    kept.clear()
    const both = sizes.map(newer)
    for (const place of both) {
      kept.set('snapyard-3', JSON.stringify({ places: { desert: place } }))
      assert.ok(visit('desert').game.save())
    }
    assert.deepEqual(
      aside('snapyard-lost-desert').map(t => JSON.parse(t)),
      both,
    )
    // The same one again is there already.
    assert.ok(store.writeLost('desert', both[0]) && store.writeLost('desert', both[1]))
    assert.equal(aside('snapyard-lost-desert').length, 2)
  }
})
test('text that cannot be read never takes the place of an earlier one either', () => {
  const both = [SAVE.slice(0, 5000), SAVE.slice(0, 9000)]
  for (const text of [...both, both[0]]) {
    kept.set('snapyard-3', text)
    store.read()
  }
  assert.deepEqual(aside('snapyard-3-unread'), both)
})
test('a party’s island that cannot be read touches nothing of the leader’s first world, with room or without', () => {
  party.joins({})
  for (const full of [true, false]) {
    storage.room = Infinity
    for (const key of [...kept.keys()]) if (key !== 'snapyard-3') kept.delete(key)
    const id = realm.make('Party'),
      others = () => [...kept].filter(([k]) => !k.includes(id) && !k.startsWith('snapyard-card-'))
    store.openRealm(id)
    if (full) storage.room = [...kept.values()].reduce((n, text) => n + text.length, 0)
    const { sim } = visit('desert', newer(150))
    assert.ok(sim.build.parts.size > 100)
    visit('desert', { build: { parts: [{}] } } as never)
    visit('desert', { build: { ...newer(150).build, ropes: [] } } as never)
    assert.deepEqual(others(), [['snapyard-3', SAVE]], full ? 'full' : 'room')
    // What was put aside is a copy of that world's own, and nobody is told of one that is not there.
    const copies = [...kept.keys()].filter(k => k.startsWith(`snapyard-w-${id}-lost-`)).length
    assert.equal(copies > 0, !full)
    assert.equal(
      page.said.some((t: string) => t.includes('copy')),
      !full,
    )
    page.said.length = 0
  }
  store.openRealm('first')
})
test('an island is copied before a puzzle that is no more takes along what was fixed to it', () => {
  const place = JSON.parse(SAVE).places.desert as Whole,
    { parts, edges } = place.build,
    own = new Set(parts.filter(p => !p.kept).map(p => p.id)),
    [one, , other] = edges.find(([a, , b]) => own.has(a) && own.has(b))!
  parts.find(p => p.id === one)!.kept = true
  kept.set('snapyard-3', JSON.stringify({ places: { desert: place } }))
  const { game: g, sim } = visit('desert')
  assert.ok(!sim.build.parts.has(other), 'it went with the puzzle')
  assert.ok(g.save())
  assert.deepEqual(
    aside('snapyard-lost-desert').map(t => JSON.parse(t)),
    [place],
  )
  assert.deepEqual(page.said, ['Some of your island could not be loaded. A copy was kept'])
})
test('where there is no room, an island that another tab has saved since is not moved away', () => {
  const old = newer(150)
  storage.room = SAVE.length + 50
  assert.equal(store.writeLost('desert', old), false)
  assert.deepEqual(places().desert, JSON.parse(SAVE).places.desert)
})
