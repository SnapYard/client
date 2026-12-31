// What a browser keeps can be damaged, or come from a newer version than the page that reads it: a tab that was left open, or an
// update that was taken back. Then the game starts, keeps what it understands, and puts a copy of the rest where no save reaches it.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { beforeEach, test } from 'node:test'
import type { SaveData } from '../src/core/build.ts'
import type { Kit } from '../src/core/kit.ts'
import { OUTFITS, sameLook } from '../src/core/look.ts'
import type { Place } from '../src/game/store.ts'
import { game, kept, page, storage } from './saves-page.ts'
import { fromStored } from '../src/game/stored.ts'

const text = (name: string) =>
    fromStored(readFileSync(new URL(`fixtures/saves/launch/${name}.json`, import.meta.url), 'utf8')),
  SAVE = text('snapyard-3'),
  BUILDS = text('snapyard-builds'),
  TIMES = text('snapyard-times')
const { store, visit, Show } = await game()
type All = { places: Record<string, Place & { build: SaveData }> } & Record<string, unknown>
const all = () => JSON.parse(SAVE) as All,
  now = () => JSON.parse(kept.get('snapyard-3')!) as All,
  builds = () => JSON.parse(BUILDS) as Kit[],
  lost = () => JSON.parse(kept.get('snapyard-lost-desert') ?? 'null') as All['places'][string] | null
/** Opens an island of this save, and saves it as the game does every few seconds. */
function plays(save: unknown, id = 'desert') {
  kept.set('snapyard-3', typeof save === 'string' ? save : JSON.stringify(save))
  const w = visit(id)
  assert.ok(w.game.save())
  return w
}
/** Opens Amber Reach with one thing about it changed. */
function changed(change: (place: All['places'][string]) => void) {
  const save = all()
  change(save.places.desert)
  return { save, ...plays(save) }
}
beforeEach(() => {
  kept.clear()
  storage.room = Infinity
  storage.refused = false
  page.said.length = 0
  page.wardrobe.look = OUTFITS[0].look
  page.wardrobe.saved = []
})
/** What a text may turn into: damaged, cut off in the middle, or of another kind. */
const damaged = (whole: string) => ['garbage', whole.slice(0, whole.length >> 1), '[1', '"words"', '17']

test('islands that cannot be read are put aside before a new one is saved', () => {
  for (const bad of [...damaged(SAVE), '[]']) {
    kept.clear()
    const { sim } = plays(bad)
    assert.ok(sim.build.parts.size > 0, 'there is an island to play on')
    assert.ok(now().places.desert.build.parts.length > 0)
    assert.equal(kept.get('snapyard-3-unread'), bad)
  }
  // Nothing at all is nothing to keep.
  for (const none of ['', '{}']) {
    kept.clear()
    plays(none)
    assert.equal(kept.has('snapyard-3-unread'), false)
  }
})
test('where there is no room for a second copy, what cannot be read moves aside', () => {
  const bad = SAVE.slice(0, -10)
  kept.set('snapyard-3', bad)
  storage.room = SAVE.length + 100
  assert.deepEqual(store.read(), {})
  assert.equal(kept.get('snapyard-3-unread'), bad)
  // What can be read in part stays where it is.
  kept.clear()
  const part = JSON.stringify({ ...all(), outfits: {} })
  kept.set('snapyard-3', part)
  assert.deepEqual(store.read().places, all().places)
  assert.deepEqual([...kept], [['snapyard-3', part]])
  // The fuller of two copies stays, as it does for one island.
  kept.set('snapyard-3-unread', bad)
  storage.room = Infinity
  kept.set('snapyard-3', '{')
  store.read()
  assert.equal(kept.get('snapyard-3-unread'), bad)
})
test('a tab goes on saving where what it had stored was put aside: that is no newer island of another tab', () => {
  const { game: g, sim } = plays(SAVE)
  assert.ok(now().places.desert.stamp)
  for (const room of [Infinity, SAVE.length]) {
    kept.clear()
    kept.set('snapyard-3', SAVE.slice(0, -10))
    storage.room = room
    store.read()
    assert.equal(kept.get('snapyard-3-unread'), SAVE.slice(0, -10))
    storage.room = Infinity
    g.idle = false
    assert.ok(g.save() && !store.overtaken)
    assert.equal(now().places.desert.build.parts.length, sim.build.parts.size)
  }
  // The same for one island that has moved away for want of room.
  const old = now().places.desert
  storage.room = kept.get('snapyard-3')!.length + kept.get('snapyard-3-unread')!.length + 100
  assert.ok(store.writeLost('desert', old))
  assert.equal(now().places.desert, undefined)
  storage.room = Infinity
  g.idle = false
  assert.ok(g.save() && !store.overtaken)
  assert.deepEqual(lost(), old)
  assert.equal(now().places.desert.build.parts.length, sim.build.parts.size)
})
test('islands or outfits of another shape are put aside, and the rest is still read', () => {
  for (const change of [{ places: [1, 2] }, { places: 'x' }, { places: null }, { outfits: { mine: [] } }]) {
    kept.clear()
    const save = JSON.stringify({ ...all(), ...change })
    kept.set('snapyard-3', save)
    assert.deepEqual(store.read().slots, all().slots)
    plays(save)
    assert.equal(kept.get('snapyard-3-unread'), save)
  }
  kept.clear()
  const one = JSON.stringify({ ...all(), places: { ...all().places, desert: 'x' } })
  plays(one)
  assert.equal(kept.get('snapyard-3-unread'), one)
  assert.deepEqual(now().places.island, all().places.island)
})
test('what a newer version adds beside what we know stays through a save', () => {
  const save = all()
  save.weather = { rain: 1 }
  save.places['moon-base'] = { crater: 3 } as never
  Object.assign(save.places.desert, { garden: ['cactus'] })
  save.world = 'moon-base'
  plays(save)
  assert.deepEqual(now().weather, { rain: 1 })
  assert.deepEqual(now().places['moon-base'], { crater: 3 })
  assert.deepEqual((now().places.desert as { garden?: unknown }).garden, ['cactus'])
  assert.deepEqual(now().places.island, save.places.island)
})

test('one island with something we do not know in it is copied first, and the rest of it is put up', () => {
  for (const [what, says, change] of [
    ['a piece', true, b => (b.parts[5].def = 'piece-of-a-newer-version')],
    ['a color', true, b => (b.parts[5].color = 9999)],
    ['a piece of another shape', true, b => (b.parts[5] = { piece: 'x' } as never)],
    ['a newer version', false, b => (b.version = 2 as never)],
    ['a field', false, b => Object.assign(b, { ropes: [[1, 2]] })],
    ['a field of a piece', false, b => Object.assign(b.parts[5], { sticker: 'star' })],
    ['a join', false, b => (b.edges[3][5] = 'magnet' as never)],
    ['a puzzle', false, b => b.solved!.push('sunstone-temple/moon-wall')],
    ['a building', false, b => (b.opened = [99999])],
  ] as [string, boolean, (b: SaveData) => void][]) {
    kept.clear()
    page.said.length = 0
    const { save, sim } = changed(p => change(p.build)),
      pieces = save.places.desert.build.parts.length
    assert.deepEqual(lost(), save.places.desert, what)
    assert.ok(sim.build.parts.size >= pieces - 1, `${what} costs no more than itself`)
    assert.equal(page.said.length > 0, says, `${what}: only what can be seen to be missing is told`)
  }
})
test('an island that cannot be put up is copied, and a new one takes its place', () => {
  for (const change of [
    { build: { parts: {} } },
    { build: { parts: [{}] } },
    { build: 'x' },
    { build: 7 },
    { build: { pieces: [1] } },
    { build: { ...all().places.desert.build, groups: null } },
    { build: { ...all().places.desert.build, edges: null } },
    { build: { ...all().places.desert.build, solved: 5 } },
  ]) {
    kept.clear()
    const { save, sim } = changed(p => Object.assign(p, change))
    assert.ok(sim.build.parts.size > 0, JSON.stringify(change).slice(0, 60))
    assert.deepEqual(lost(), save.places.desert, JSON.stringify(change).slice(0, 60))
  }
})
test('damage that touches no piece does not cost the island', () => {
  const { save, sim } = changed(p => {
    p.build.groups.push(null as never)
    p.build.repairs = [{ anchor: 1e6 } as never]
  })
  assert.ok(sim.build.parts.size >= save.places.desert.build.parts.length)
  assert.deepEqual(page.said, [])
})
test('a quiet copy never takes the room that the island itself needs', () => {
  const save = all()
  Object.assign(save.places.desert.build, { ropes: [] })
  kept.set('snapyard-3', JSON.stringify(save))
  storage.room = kept.get('snapyard-3')!.length + 500
  visit('desert')
  assert.equal(lost(), null)
  assert.deepEqual(now(), save, 'it stays where it is')
})
test('where somebody stood is only believed if it is a place', () => {
  for (const at of ['here', [1, 2], [null, null, null], [1, 'x', 3], {}]) {
    const { sim, game: g } = changed(p => Object.assign(p, { at, yaw: 'north', seat: 'x' }))
    assert.ok(sim.character.pos.toArray().every(Number.isFinite), JSON.stringify(at))
    assert.ok(Number.isFinite(g.yaw))
  }
})

test('Rivet Works opens with whatever it has, and copies what it cannot use', () => {
  const book = all().places['rivet-works'].engineering!
  for (const [what, bad] of Object.entries({
    words: 'x',
    list: [1],
    'a job of another shape': { ...book, jump: 'x' },
    'no design': { ...book, jump: { stars: 3 } },
    'a record of another shape': { ...book, jump: { ...book.jump, record: 'x' } },
    'a part that has gone': { ...book, derby: { ...book.derby, design: [99, 1, 1, 0, 0, 0, 0] } },
    'a new job': { ...book, tunnel: { design: [1], stars: 2, best: 4 } },
    nothing: { ...book, jump: null },
  })) {
    kept.clear()
    const save = all()
    save.places['rivet-works'] = { engineering: bad } as never
    const { sim } = plays(save, 'rivet-works')
    if (typeof bad === 'object' && 'bridge' in bad) assert.equal(sim.engineering!.at('bridge').stars, 3, what)
    assert.deepEqual(JSON.parse(kept.get('snapyard-lost-rivet-works') ?? 'null'), { engineering: bad }, what)
  }
})

test('My builds: one that cannot be read stays through every change to the others', () => {
  const newer = builds()
  newer[2].parts[0].def = 'piece-of-a-newer-version'
  Object.assign(newer[3], { parts: { packed: 'x' } })
  Object.assign(newer[4], { cover: 'photo' })
  const before = JSON.stringify(newer)
  kept.set('snapyard-builds', before)
  page.ui.kits = store.readKits()
  assert.equal(page.ui.kits.length, 4)
  const { kits } = visit('desert'),
    saved = () => JSON.parse(kept.get('snapyard-builds')!) as Kit[],
    of = (id: string) => saved().find(k => k.id === id)
  assert.ok(kits.rename(page.ui.kits[0], 'Another name'))
  assert.ok(kits.duplicate(page.ui.kits[1], 'A copy'))
  assert.ok(kits.forget(page.ui.kits.at(-1)))
  assert.equal(saved().length, 6)
  for (const n of [2, 3, 4]) assert.deepEqual(of(newer[n].id), newer[n])
  assert.equal(store.readKits().length, 4)
})
test('My builds that cannot be read at all are put aside', () => {
  for (const bad of [...damaged(BUILDS), '{"builds":[]}']) {
    kept.clear()
    kept.set('snapyard-builds', bad)
    page.ui.kits = store.readKits()
    assert.deepEqual(page.ui.kits, [])
    assert.ok(visit('desert').kits.gain('new', 'New', builds()[0]))
    assert.equal(store.readKits().length, 1)
    assert.equal(kept.get('snapyard-builds-unread'), bad)
  }
})

test('best times that cannot be read are put aside, and the others stay on their boards', () => {
  for (const bad of [...damaged(TIMES), '[]']) {
    kept.clear()
    kept.set('snapyard-times', bad)
    assert.deepEqual(store.readTimes(), {})
    assert.equal(kept.get('snapyard-times-unread'), bad)
  }
  for (const change of [
    { 'desert/Hoopworm Run': { best: 1 } },
    { 'desert/Hoopworm Run': [{ name: 'x', laps: [1] }] },
  ]) {
    kept.clear()
    const bad = JSON.stringify({ ...JSON.parse(TIMES), ...change })
    kept.set('snapyard-times', bad)
    assert.equal(store.readTimes()['island/Ring Flight'].length, 3)
    assert.equal(kept.get('snapyard-times-unread'), bad)
  }
  kept.clear()
  const newer = JSON.stringify({
    ...JSON.parse(TIMES),
    'moon-base/Crater Run': [{ name: 'x', time: 4, at: 1, ghost: 'y' }],
  })
  kept.set('snapyard-times', newer)
  assert.ok(store.writeTimes(store.readTimes()))
  assert.equal(kept.get('snapyard-times'), newer, 'a course that we do not have stays')
})

test('outfits with things to wear that we do not have are saved again as they were, until they are changed', () => {
  const save = all(),
    look = { ...OUTFITS[1].look, head: ['moon-helmet', 'red', 'gold'], tail: ['fox', 'red', 'red'] } as never
  Object.assign(save, { look, outfits: [look, 'x', OUTFITS[2].look] })
  page.wardrobe.look = store.readLook(look)
  page.wardrobe.saved = (save.outfits as unknown[]).map(store.readLook)
  assert.equal(page.wardrobe.look.head[0], OUTFITS[1].look.head[0] === 'none' ? 'none' : page.wardrobe.look.head[0])
  plays(save)
  assert.deepEqual(now().look, look)
  assert.deepEqual((now().outfits as unknown[])[0], look)
  assert.ok(sameLook((now().outfits as never[])[2], OUTFITS[2].look))
  // Another save by the same tab neither tidies nor doubles them.
  const worn = now().outfits
  plays(now())
  assert.deepEqual([now().look, now().outfits], [look, worn])
  // Another outfit is put on.
  page.wardrobe.look = { ...page.wardrobe.look, head: ['none', 'red', 'red'] }
  plays(now())
  assert.deepEqual(now().look, page.wardrobe.look)
})

test('small things that cannot be read are as if they were not there', () => {
  for (const bad of ['{', 'null', '\u0000', 'x'.repeat(9000)]) {
    for (const key of ['name', 'browser', 'signed', 'touch', 'found-voyage']) kept.set(`snapyard-${key}`, bad)
    assert.ok(store.readName().length <= 40)
    assert.match(store.browserName(), /^[\w-]{8,64}$/)
    assert.equal(store.readSigned(), false)
    assert.equal(store.found('voyage'), false)
    assert.ok(store.discover('voyage') && store.found('voyage'))
  }
})

test('with storage that is full or refused the game goes on, and says once that the island is not saved', () => {
  kept.set('snapyard-3', SAVE)
  const { game: g, kits } = visit('desert'),
    show = new Show(g) as unknown as { saved(ok: boolean): void }
  for (const [stop, go] of [
    [() => (storage.room = 0), () => (storage.room = Infinity)],
    [() => (storage.refused = true), () => (storage.refused = false)],
  ]) {
    page.said.length = 0
    stop()
    for (let i = 0; i < 3; i++) show.saved(g.save())
    assert.deepEqual(page.said, [
      'This browser has no room to save your island. Delete a saved build or start an island over',
    ])
    assert.equal(kits.gain('new', 'New', builds()[0]), false)
    assert.equal(store.discover('voyage'), false)
    assert.equal(store.writeTimes({}), false)
    assert.equal(store.writeName('x'), false)
    store.learn('sling')
    go()
    assert.equal(kept.get('snapyard-3'), SAVE, 'what was saved before is still there')
    show.saved(g.save())
    kept.set('snapyard-3', SAVE)
  }
  storage.refused = true
  assert.deepEqual([store.read(), store.readKits(), store.readTimes(), store.readName()], [{}, [], {}, ''])
  assert.ok(visit('desert').sim.build.parts.size > 0, 'a new island to play on')
})

test('whoever cannot leave an island because it cannot be saved is told both reasons that there may be', async () => {
  const { Game } = await import('../src/game/game.ts'),
    g = { driver: { leave() {} }, save: () => false } as never
  Game.prototype.travel.call(g, 'four-forts')
  assert.match(page.said.join(), /could not save this island.*Delete a saved build to make room, or allow this site/)
})
