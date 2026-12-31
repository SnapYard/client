// The way back to an island that was put aside: it changes places with the one that is there, and the same again undoes that.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { beforeEach, test } from 'node:test'
import type { SaveData } from '../src/core/build.ts'
import type { Place } from '../src/game/store.ts'
import { game, kept, page, storage } from './saves-page.ts'
import { same, world } from './worlds.ts'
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
const LOST = 'snapyard-lost-desert',
  SPOILED = '{"build":{"parts":[{}]}}',
  places = () => JSON.parse(kept.get('snapyard-3')!).places as Record<string, Whole>,
  /** The desert as the player left it, with a stamp as every save has now. */
  old = () => ({ ...JSON.parse(SAVE).places.desert, stamp: 'before' }) as Whole,
  piecesIn = (text = '{}') => (JSON.parse(text) as Whole).build.parts.length
Object.assign(page.ui, { loose() {} })
/** Opens the desert, where a new island has taken the place of one that could not be read, with these copies put aside. */
function opens(...copies: string[]) {
  copies.forEach((text, i) => kept.set(i ? `${LOST}/${i + 1}` : LOST, text))
  const all = JSON.parse(SAVE)
  delete all.places.desert
  kept.set('snapyard-3', JSON.stringify(all))
  const v = visit('desert')
  Object.assign(v.game, { together: { host: null } })
  v.game.idle = false
  assert.ok(v.game.save())
  return v
}
beforeEach(() => {
  kept.clear()
  storage.room = Infinity
  page.said.length = 0
  party.joins(null)
})

test('a copy and the island change places, and the same again puts both back to the letter', () => {
  const before = JSON.stringify(old()),
    { game: g, sim, yard } = opens(before)
  g.idle = false
  assert.equal(yard.copy?.pieces, 181)
  yard.swap()
  assert.deepEqual(page.said, ['Islands swapped'])
  assert.equal(JSON.stringify(places().desert), before)
  assert.equal(sim.build.parts.size, 181, 'and it stands there')
  const fresh = kept.get(LOST)!
  assert.ok(piecesIn(fresh) > 0 && piecesIn(fresh) !== 181)
  yard.swap()
  assert.equal(JSON.stringify(places().desert), fresh)
  assert.equal(kept.get(LOST), before)
  assert.equal(sim.build.parts.size, piecesIn(fresh))
  yard.swap()
  assert.deepEqual([JSON.stringify(places().desert), kept.get(LOST)], [before, fresh])
  // The other islands are as they were, and there is one copy as before.
  assert.deepEqual(places().island, JSON.parse(SAVE).places.island)
  assert.equal([...kept.keys()].filter(k => k.startsWith(LOST)).length, 1)
  // It is saved from now on, like any island, and opens again as itself.
  g.idle = false
  assert.ok(g.save() && !store.overtaken)
  assert.equal(visit('desert').sim.build.parts.size, 181)
})
test('what is built after a swap goes with the island when it is swapped again', () => {
  const { game: g, sim, yard } = opens(JSON.stringify(old()))
  yard.swap()
  sim.build.remove(
    [...sim.build.parts.values()].find(p => !p.kept && !p.edges.length) ?? [...sim.build.parts.values()][0],
  )
  g.idle = false
  const left = sim.build.parts.size
  yard.swap()
  assert.equal(piecesIn(kept.get(LOST)), left)
  yard.swap()
  assert.equal(sim.build.parts.size, left)
})
test('a copy from before saves had stamps gets one, or another tab would save over it', () => {
  const { stamp: _, ...was } = old(),
    { yard } = opens(JSON.stringify(was))
  yard.swap()
  const { stamp, ...now } = places().desert
  assert.ok(stamp)
  assert.equal(JSON.stringify(now), JSON.stringify(was))
})
test('a copy that cannot be read is not offered, and stays as it is', () => {
  for (const bad of [SPOILED, '{"build":{"par', 'null', '[]', '{}', '{"build":{"parts":[]}}', '{"build":"x"}']) {
    kept.clear()
    page.said.length = 0
    const { yard } = opens(bad),
      before = [...kept]
    assert.equal(yard.copy, null, bad)
    yard.swap()
    assert.deepEqual(
      [...kept].map(([k, v]) => (k === 'snapyard-3' ? k : [k, v])),
      before.map(([k, v]) => (k === 'snapyard-3' ? k : [k, v])),
    )
    assert.deepEqual(page.said, ['The copy can’t be read, so nothing was changed'])
  }
  assert.equal(visit('island').yard.copy, null, 'nor is there one where nothing was put aside')
  // One that can be read is offered beside it.
  const { yard } = opens(SPOILED, JSON.stringify(old()))
  yard.swap()
  assert.equal(kept.get(LOST), SPOILED)
  assert.equal(places().desert.stamp, 'before')
})
test('a copy that can be read in part keeps what could not be, however often it changes places', () => {
  const newer = old()
  newer.build.parts[5].def = 'piece-of-a-newer-version'
  const text = JSON.stringify(newer),
    { sim, yard } = opens(text)
  yard.swap()
  assert.deepEqual(page.said, ['Some of your island could not be loaded. A copy was kept'])
  assert.equal(sim.build.parts.size, 180)
  const fresh = kept.get(`${LOST}/2`)!
  for (let i = 0; i < 3; i++) {
    yard.swap()
    assert.equal(JSON.stringify(places().desert), fresh)
    yard.swap()
    assert.equal(sim.build.parts.size, 180)
    assert.equal(kept.get(LOST), text)
    assert.equal(kept.get(`${LOST}/2`), fresh)
  }
  assert.ok(!kept.has(`${LOST}/3`))
})
test('of several copies the fullest is offered, then the one that it changed places with, until another is put aside', () => {
  const small = old()
  small.build.parts.length = 60
  small.build.edges = []
  small.build.repairs = []
  const { yard } = opens(JSON.stringify(old()), JSON.stringify({ ...small, stamp: 'small' }))
  assert.equal(yard.copy?.pieces, 181)
  yard.swap()
  const fresh = kept.get(LOST)!
  assert.equal(yard.copy?.text, fresh, 'the same button undoes it')
  assert.ok(store.writeLost('desert', old()))
  assert.equal(yard.copy?.pieces, 181)
  assert.equal(kept.get(LOST), fresh)
  assert.equal(piecesIn(kept.get(`${LOST}/2`)), 60)
})
test('without room, or with a newer island of another tab, nothing is changed', () => {
  const before = JSON.stringify(old())
  // Either may be the longer of the two, and whichever it is, one of them goes back.
  for (const turned of [false, true]) {
    kept.clear()
    const { game: g, yard } = opens(before)
    if (turned) yard.swap()
    // Once saved, only the swap itself wants room.
    g.idle = true
    yard.swap()
    yard.swap()
    const was = [...kept],
      set = localStorage.setItem
    for (const [key, times] of [
      ['snapyard-3', 1],
      [LOST, 1],
    ] as const) {
      let left: number = times
      localStorage.setItem = (k, v) => {
        if (k === key && left-- > 0) throw Error('full')
        set(k, v)
      }
      page.said.length = 0
      yard.swap()
      localStorage.setItem = set
      assert.deepEqual([...kept].sort(), was.sort(), key)
      assert.deepEqual(page.said, ['There is no room to save in this browser, so nothing was changed'])
    }
  }
  kept.clear()
  const { yard, sim } = opens(before),
    all = JSON.parse(kept.get('snapyard-3')!)
  all.places.desert = { ...all.places.desert, yaw: 3, stamp: 'theirs' }
  kept.set('snapyard-3', JSON.stringify(all))
  page.said.length = 0
  const stood = sim.build.parts.size
  yard.swap()
  assert.deepEqual([kept.get(LOST), places().desert, sim.build.parts.size], [before, all.places.desert, stood])
  assert.deepEqual(page.said, [store.OVERTAKEN])
})
test('a party swaps the copies of the world that it plays in, and nothing of the leader’s others', () => {
  opens(JSON.stringify(old()))
  const first = [...kept],
    id = realm.make('Party')
  store.openRealm(id)
  party.joins({})
  const { game: g, yard, sim } = visit('desert')
  assert.equal(yard.copy, null, 'the copy of another world is not offered')
  Object.assign(g, { together: { host: null } })
  g.idle = false
  assert.ok(g.save())
  const fresh = sim.build.parts.size
  assert.ok(store.writeLost('desert', old()))
  yard.swap()
  assert.equal(sim.build.parts.size, 181)
  yard.swap()
  assert.equal(sim.build.parts.size, fresh)
  assert.deepEqual(
    [...kept].filter(([k]) => first.some(([f]) => f === k)),
    first,
  )
  store.openRealm('first')
})
test('those who are visiting stay, see the other island, and are out of a seat that is no more', async () => {
  const v = opens(JSON.stringify(old())),
    { h, host, players, run } = await world(1, 'desert', 3, s => {
      Object.assign(v.game, { sim: s.sim })
      v.yard.populate()
    }),
    [bo] = players
  Object.assign(v.game, { together: { host } })
  same(h.sim, bo.sim)
  for (let i = 0; i < 2; i++) {
    bo.news.length = 0
    bo.seat = [...bo.sim.build.parts.values()].find(p => p.def.seat)!
    bo.sim.character.sit(bo.seat)
    run(0.5)
    assert.ok([...host.guests.values()][0].seat, 'the host has them in it')
    v.yard.swap()
    run(1)
    assert.deepEqual(bo.news, ['out'])
    assert.equal(host.guests.size, 1)
    assert.equal([...host.guests.values()][0].seat, null)
    same(h.sim, bo.sim)
  }
})
