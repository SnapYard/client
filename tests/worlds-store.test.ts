// A player's several worlds: the first is what a browser kept before there were others, and stays so to the byte. Nothing done in one
// touches another, and deleting one takes only what is its own.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { beforeEach, test } from 'node:test'
import { clear, kept, own, storage } from './browser-store.ts'
import { fromStored } from '../src/game/stored.ts'

const SAVE = 'snapyard-3',
  file = (name: string) =>
    fromStored(readFileSync(new URL(`fixtures/saves/launch/${name}.json`, import.meta.url), 'utf8')),
  LAUNCH = file(SAVE),
  realm = await import('../src/game/realm.ts')
type Store = typeof import('../src/game/store.ts')
let opened = 0
/** A page of the game. A new tab has nothing of its own yet. */
async function open(tab: 'new tab' | 'same tab' = 'same tab') {
  if (tab === 'new tab') own.clear()
  return (await import(`../src/game/store.ts?worlds${opened++}`)) as Store
}
const goes = (id: string) => (realm.choose(id), open()),
  ours = (s: Store) => {
    const { places: _, ...all } = s.read()
    return all as Omit<import('../src/game/store.ts').Stored, 'places'>
  },
  build = (s: Store, what: string, isle = 'island') => s.writePlace(isle, { build: what } as never, ours(s)),
  stands = (s: Store, isle = 'island') => s.read().places?.[isle]?.build as unknown as string,
  /** Everything that is kept but the cards and which world was last open. */
  islands = () => [...kept].filter(([k]) => !/^snapyard-(card-|world$)/.test(k)),
  /** The code of a page from before there were several worlds: what it reads and how it saves an island. */
  before = {
    read: () => JSON.parse(kept.get(SAVE) ?? '{}') as { places?: Record<string, { build?: unknown }> },
    build(what: string) {
      const all = before.read()
      kept.set(SAVE, JSON.stringify({ ...all, places: { ...all.places, island: { build: what } } }))
    },
  }
beforeEach(() => {
  clear()
  kept.set(SAVE, LAUNCH)
})

test('the launch save opens as the first world, and an idle save changes nothing', async () => {
  const s = await open('new tab'),
    was = JSON.parse(LAUNCH)
  assert.deepEqual(realm.realms(), [{ id: 'first', name: 'My world', at: 0 }])
  assert.equal(s.openHere(), 'first')
  assert.deepEqual(s.stored.places, was.places)
  for (const [id, place] of Object.entries(was.places)) assert.ok(s.writePlace(id, place as never, ours(s), true))
  assert.equal(kept.get(SAVE), LAUNCH)
  assert.deepEqual([...kept.keys()], [SAVE], 'and there is no other key')
})
test('nothing done in a second world changes a byte of the first, and the reverse', async () => {
  const id = realm.make('Second'),
    s = await goes(id)
  assert.equal(s.stored.places, undefined)
  assert.deepEqual(s.stored.look, JSON.parse(LAUNCH).look, 'the player wears what they wore')
  assert.ok(build(s, 'a tower') && build(s, 'a dune', 'desert'))
  assert.ok(s.writeLost('island', { build: 'half' } as never))
  assert.ok(s.swapLost('island', JSON.stringify({ build: 'half' }), true))
  assert.equal(kept.get(SAVE), LAUNCH)
  assert.ok(![...kept.keys()].some(k => /^snapyard-(lost|swapped)-/.test(k)), 'its copies are its own')
  const theirs = islands().filter(([k]) => k !== SAVE)
  const f = await goes('first')
  assert.deepEqual(f.readLost('island').texts, [])
  assert.ok(build(f, 'a shed') && f.writeLost('island', { build: 'other half' } as never))
  assert.ok(f.swapLost('island', JSON.stringify({ build: 'other half' }), true))
  assert.deepEqual(
    islands().filter(([k]) => k.startsWith('snapyard-w-')),
    theirs,
  )
  const again = await goes(id)
  assert.equal(stands(again), 'half')
  assert.deepEqual(
    again.readLost('island').last,
    JSON.stringify({ build: 'a tower', stamp: JSON.parse(again.readLost('island').texts[0]).stamp }),
  )
})
test('clothes, bar and settings go along to every world, and leave the first one’s islands as they were', async () => {
  const s = await goes(realm.make('Second')),
    look = { ...s.stored.look!, tie: 'new' }
  assert.ok(s.write({ ...s.read(), look }))
  const now = JSON.parse(kept.get(SAVE)!)
  assert.deepEqual(now.look, look)
  assert.equal(JSON.stringify(now.places), JSON.stringify(JSON.parse(LAUNCH).places))
  assert.deepEqual((await goes('first')).stored.look, look)
})
test('a save that fails half way for want of room is no newer island of another tab the next time', async () => {
  const s = await goes(realm.make('Second'))
  assert.ok(build(s, 'a tower'))
  storage.room = [...kept].reduce((n, [k, v]) => n + k.length + v.length, 0) + 100
  const more = { ...ours(s), outfits: [...(s.read().outfits ?? []), { name: 'x'.repeat(500) }] } as never
  assert.equal(s.writePlace('island', { build: 'a shed' } as never, more), false)
  storage.room = Infinity
  assert.ok(s.writePlace('island', { build: 'a shed' } as never, more) && !s.overtaken)
  assert.equal(stands(s), 'a shed')
})
test('a page from before there were several reads the first world as ever, and what it saves is found', async () => {
  const id = realm.make('Second'),
    s = await goes(id)
  build(s, 'a tower')
  assert.deepEqual(before.read(), JSON.parse(LAUNCH))
  assert.ok(realm.remove(id) === true && realm.realms().length === 1)
  assert.equal(kept.get(SAVE), LAUNCH)
  before.build('by the older page')
  assert.equal(stands(await goes('first')), 'by the older page')
})
test('the first world can be deleted too: its key and the player’s own things stay', async () => {
  const f = await open('new tab')
  f.writeLost('island', { build: 'half' } as never)
  const id = realm.make('Second')
  assert.ok(realm.remove('first'))
  const { places, ...rest } = JSON.parse(kept.get(SAVE)!)
  const { places: _, ...own } = JSON.parse(LAUNCH)
  assert.deepEqual([places, rest], [{}, own])
  assert.ok(!kept.has('snapyard-lost-island'))
  assert.deepEqual(
    realm.realms().map(r => r.id),
    [id],
  )
  assert.equal(realm.remove(id), false, 'the last one is not deleted')
  assert.equal((await open('new tab')).openHere(), id)
  // The tab that still had it open hears of it, and writes nothing there.
  assert.ok(build(f, 'too late') && f.overtaken)
  assert.equal(f.notSaved(), f.DELETED)
  assert.deepEqual(before.read().places, {})
  // An older page may save there all the same. Then it is a world again.
  before.build('by the older page')
  assert.deepEqual(
    realm
      .realms()
      .map(r => r.id)
      .sort(),
    ['first', id].sort(),
  )
})
test('deleting a world frees its keys, and a tab that has it open writes nothing more and says why', async () => {
  const id = realm.make('Second'),
    s = await goes(id)
  build(s, 'a tower')
  s.writeLost('island', { build: 'half' } as never)
  kept.set(`snapyard-w-${id}-unread`, 'x')
  assert.ok(realm.remove(id))
  const left = [...kept]
  assert.deepEqual(
    left.filter(([k]) => k.includes(id)),
    [],
  )
  assert.ok(build(s, 'more') && s.overtaken && s.notSaved() === s.DELETED)
  assert.equal(s.writeLost('island', { build: 'half' } as never), false)
  assert.equal(s.swapLost('island', 'x', true), null)
  assert.deepEqual(
    [...kept].filter(([k]) => k !== SAVE),
    left.filter(([k]) => k !== SAVE),
  )
  assert.equal((await open()).openHere(), 'first', 'loaded again it is in one that is there')
})
test('four worlds at most, and fewer where there is no room, which leaves nothing behind', async () => {
  const ids = [1, 2, 3].map(n => realm.make(`World ${n}`))
  assert.ok(ids.every(Boolean))
  assert.equal(realm.realms().length, realm.MOST)
  assert.match(realm.noMore(), /^4 worlds is the most\. Delete one/)
  assert.equal(realm.make('One more'), '')
  assert.ok(realm.remove(ids[0]))
  assert.equal(realm.noMore(), '')
  storage.room = LAUNCH.length + 200_000
  const was = [...kept]
  assert.match(realm.noMore(), /^No room .* Delete one/)
  assert.equal(realm.make('No room'), '')
  assert.deepEqual([...kept], was)
})
test('a party’s world that has no room for its card says so with each save, and is kept as soon as there is some', async () => {
  storage.room = [...kept].reduce((n, [k, v]) => n + k.length + v.length, 0)
  const s = await open('new tab'),
    id = realm.make('Party', true)
  assert.ok(id && !realm.exists(id))
  s.openRealm(id, 'Party')
  assert.equal(build(s, 'a tower'), false)
  assert.equal(kept.get(SAVE), LAUNCH)
  storage.room = Infinity
  assert.ok(build(s, 'a tower') && !s.overtaken)
  assert.deepEqual([realm.nameOf(id), stands(s)], ['Party', 'a tower'])
})
test('a tab keeps to its world whatever others open, and a new one opens the last', async () => {
  const id = realm.make('Second')
  const first = await open('new tab'),
    session = new Map(own)
  own.clear()
  realm.choose(id)
  assert.equal((await open('new tab')).openHere(), id)
  own.clear()
  for (const [k, v] of session) own.set(k, v)
  assert.equal((await open()).openHere(), first.openHere())
})
test('what is in a world is told, also what cannot be shown: only a new one has nothing', () => {
  const id = realm.make('Ours'),
    file = realm.fileOf(id),
    place = (places: object) => JSON.stringify({ places }),
    works = (design: number[], stars = 0) => ({
      'rivet-works': { engineering: { carried: 0, bridge: { design, stars } } },
    }),
    all: [string, string, Partial<ReturnType<typeof realm.standing>>][] = [
      [file, place({ island: { build: { parts: [{}, {}] } } }), { pieces: { island: 2 } }],
      [file, place(works([1, 0, 0])), { begun: 1 }],
      [file, place(works([1, 0, 0], 2)), { jobs: 1 }],
      [file, place(works([0, 0, 0])), {}],
      [realm.lostOf(id, 'island'), '{"build":', { copies: 1 }],
      [file, '{"places":{"island":{"build":{"par', { unread: true }],
      [file, '{"places":[1]}', { unread: true }],
      [file, place({ island: 'text' }), { unread: true }],
      [`${file}-unread`, 'x', { unread: true }],
      [`snapyard-w-${id}-unread/2`, 'x', { unread: true }],
    ],
    none = { pieces: {}, jobs: 0, begun: 0, copies: 0, unread: false }
  assert.deepEqual(realm.standing(id), { ...none, bare: true })
  for (const [key, text, says] of all) {
    kept.delete(file)
    kept.set(key, text)
    assert.deepEqual(realm.standing(id), { ...none, bare: false, ...says }, text)
    kept.delete(key)
  }
})
test('each thing that is saved is with its world or with the player, as said at `Stored`, and a card keeps what it does not know', async () => {
  const id = realm.make('Second'),
    s = await goes(id),
    all = Object.fromEntries(s.FIELDS.map(f => [f, { [f]: 1 }])) as never
  kept.set(SAVE, '{}')
  assert.ok(s.write(all))
  assert.deepEqual(Object.keys(JSON.parse(kept.get(realm.fileOf(id))!)).sort(), ['places', 'world'])
  assert.deepEqual(Object.keys(JSON.parse(kept.get(SAVE)!)).sort(), ['look', 'outfits', 'settings', 'slots'])
  assert.deepEqual(Object.keys(s.read()).sort(), [...s.FIELDS].sort())
  const card = `snapyard-card-${id}`
  kept.set(card, JSON.stringify({ ...JSON.parse(kept.get(card)!), at: 1, later: 'x' }))
  assert.ok(realm.rename(id, 'Other'))
  realm.touch(id)
  assert.equal(JSON.parse(kept.get(card)!).later, 'x')
})
test('with more worlds than the most it says how many have to go', () => {
  for (let n = 0; n < 4; n++) realm.make('A party’s', true)
  assert.equal(realm.noMore(), 'You have 5 worlds, and 4 is the most. Delete 2 to make another')
})
test('names, and a card that cannot be read', () => {
  const id = realm.make('Second')
  assert.ok(realm.rename(id, '  Rae’s   garage ') && realm.rename('first', 'Old one'))
  assert.deepEqual([realm.nameOf(id), realm.nameOf('first')], ['Rae’s garage', 'Old one'])
  kept.set(`snapyard-card-${id}`, '{"na')
  assert.equal(realm.nameOf(id), 'World')
  assert.ok(realm.exists(id))
  assert.equal(realm.rename('nosuchone1', 'x'), false)
})
test('text that only tried for room, and stayed because the page went in the middle of it, goes at the next start', async () => {
  const was = [...kept]
  // As a page leaves it that is gone before it could take it away: what follows is refused for want of room.
  kept.set('snapyard-trial', 'x'.repeat(1_000_000))
  storage.room = [...kept].reduce((n, [k, v]) => n + k.length + v.length, 0)
  const s = await open('new tab')
  assert.deepEqual([...kept], was, 'and nothing else')
  assert.equal(realm.realms().length, 1)
  assert.ok(build(s, 'mine'))
  assert.equal(stands(s), 'mine')
  storage.room = Infinity
})
