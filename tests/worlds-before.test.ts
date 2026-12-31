// A world as it stood before others came to it: whatever a guest does and however often it is saved, its owner can have it back. Real
// islands, a real host, and a guest who says what a stranger's program might.
import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import { Quaternion, Vector3 } from 'three'
import { startLook } from '../src/core/look.ts'
import { VERSION } from '../src/net/messages.ts'
import type { Door, Wire } from '../src/net/wire.ts'
import type { Game } from '../src/game/game.ts'
import type { Place } from '../src/game/store.ts'
import { game, kept, page, storage } from './saves-page.ts'

Object.assign(page.games, { busy() {} })
Object.assign(page.together, { show() {} })
Object.assign(page.friends, { closed() {} })
Object.assign(page.tags, { add() {}, remove() {} })
class Quiet {
  postMessage() {}
  terminate() {}
}
Object.assign(globalThis, { Worker: Quiet })
/** The party that this page is in, as far as a test says so. */
const PARTY = 'k7m2p9q4r8s3t6v5w2x7',
  tab = new Map<string, string>()
Object.assign(location, { search: `?party=${PARTY}&island=island` })
const { store, visit } = await game(),
  { Together } = await import('../src/game/together.ts'),
  before = await import('../src/game/before.ts'),
  realm = await import('../src/game/realm.ts'),
  SAVE = 'snapyard-3',
  COPY = 'snapyard-before-island',
  MINUTE = 60_000
let clock = Date.now()
Date.now = () => clock

const placesOf = (id = 'first') =>
    (JSON.parse(kept.get(realm.fileOf(id)) ?? '{}') as { places?: Record<string, Place> }).places ?? {},
  bare = (p?: Place) => JSON.parse(JSON.stringify({ ...p, stamp: undefined })) as object,
  wholesale = (v: ReturnType<typeof visit>) => [...v.sim.build.parts.values()].filter(p => !p.kept)
/** An island with a tower of ours on it, that others can come to. */
async function open(id = 'island', building = true) {
  const v = visit(id),
    said: unknown[] = []
  Object.assign(v.game, { people: { add() {}, remove() {} }, playing: true, builder: {} })
  v.game.idle = false
  if (building)
    v.sim.build.place('brick-2x4', 1, { pos: new Vector3(3, 30, 0), quat: new Quaternion() }, null, 'ground')
  const together = new Together(v.game as unknown as Game),
    door: Door = { answer: () => {}, close() {} }
  Object.assign(v.game, { together })
  await together.openIsland({ door, code: 'x', island: id, hand() {} } as never)
  assert.ok(together.host)
  const joins = (name = 'Bo') => {
    const wire: Wire = { send: t => said.push(JSON.parse(t)), hear() {}, closed() {}, gap() {}, close() {} }
    door.answer(wire)
    const say = (m: object) => wire.hear(JSON.stringify(m))
    say({ k: 'hi', version: VERSION, name, look: startLook() })
    say({ k: 'ready' })
    return { say, leaves: () => wire.closed() }
  }
  /** Takes apart whatever a guest may, as fast as their own program can ask for it. */
  const wrecks = () => {
    const g = [...together.host!.guests.values()][0],
      was = v.sim.build.parts.size
    for (const p of wholesale(v)) {
      if (!v.sim.build.parts.has(p.id)) continue
      g.other.pos.copy(v.sim.build.worldPose(p.links[0]).pos)
      together.host!.clock += 1
      together.host!.hear(g, { k: 'act', n: 1, a: { do: 'remove', id: p.id } } as never)
    }
    assert.ok(v.sim.build.parts.size < was / 2, `${was} pieces, and ${v.sim.build.parts.size} are left`)
  }
  return { ...v, together, joins, wrecks }
}
beforeEach(() => {
  kept.clear()
  storage.room = Infinity
  clock = Date.now() + 24 * 60 * MINUTE
  page.said.length = 0
  store.openRealm('first')
})

test('a guest takes an island apart and it is saved so, and its owner has it back as it was when they came', async () => {
  const at = await open()
  at.game.save()
  at.sim.build.place('brick-2x4', 1, { pos: new Vector3(9, 30, 0), quat: new Quaternion() }, null, 'ground')
  const mine = JSON.stringify(at.sim.build.save()),
    guest = at.joins()
  assert.equal(JSON.stringify(placesOf().island.build), mine, 'what was built since the last save as well')
  at.wrecks()
  for (let i = 0; i < 3; i++) assert.ok(at.game.save())
  assert.notEqual(JSON.stringify(placesOf().island.build), mine)
  const [{ island, was, now }] = before.changes('first')
  assert.deepEqual([island, was], ['island', JSON.parse(mine).parts.length])
  assert.ok(now < was / 2)
  guest.leaves()
  assert.ok(before.restore('first'))
  assert.equal(JSON.stringify(placesOf().island.build), mine)
  // The page that still shows the wreck goes, and saves as it does. Then the same where somebody has played on in it.
  at.game.save()
  assert.equal(JSON.stringify(placesOf().island.build), mine)
  at.game.idle = false
  at.game.save()
  assert.ok(store.overtaken)
  assert.equal(JSON.stringify(placesOf().island.build), mine, 'which the page that goes does not write over')
  assert.equal(before.keptAt('first'), null, 'and the copy is used up')
  store.openRealm('first')
  assert.equal(JSON.stringify(visit('island').sim.build.save().parts), JSON.stringify(JSON.parse(mine).parts))
})
test('who comes again on the same visit does not replace the copy with what they left, on this page or the next', async () => {
  const at = await open(),
    guest = at.joins(),
    copy = kept.get(COPY),
    when = before.keptAt('first')
  assert.ok(copy)
  at.wrecks()
  guest.leaves()
  clock += 90 * MINUTE
  at.together.advance(61)
  at.joins('Bo')
  assert.equal(kept.get(COPY), copy, 'an hour and a half later, for it was open all that time')
  at.together.closeIsland()
  clock += 29 * MINUTE
  store.openRealm('first')
  const again = await open('island', false)
  again.joins()
  assert.deepEqual(
    [kept.get(COPY), before.keptAt('first')],
    [copy, when],
    'nor soon after, from a page that loaded again',
  )
  again.together.closeIsland()
  clock += 31 * MINUTE
  store.openRealm('first')
  const next = await open()
  next.joins()
  assert.notEqual(kept.get(COPY), copy, 'the next visit has a copy of its own')
  assert.equal(before.keptAt('first'), clock)
  assert.equal(JSON.stringify(JSON.parse(kept.get(COPY)!).build), JSON.stringify(placesOf().island.build))
})
test('a party that goes on to another island has both copied, and an island nobody came to stays as it is', async () => {
  visit('desert').game.save()
  const at = await open()
  at.joins()
  at.together.closeIsland()
  store.openRealm('first')
  const on = await open('desert')
  on.joins()
  const { desert, island } = placesOf()
  on.wrecks()
  on.game.save()
  on.together.closeIsland()
  assert.deepEqual(
    before.changes('first').map(c => c.island),
    ['island', 'desert'],
  )
  const works = { engineering: { carried: 1 } }
  store.writePlace('rivet-works', works, store.read() as never)
  assert.ok(before.restore('first'))
  assert.deepEqual([bare(placesOf().desert), bare(placesOf().island)], [bare(desert), bare(island)])
  assert.deepEqual(bare(placesOf()['rivet-works']), bare(works))
})
test('the jobs of Rivet Works are copied too, and a game with rules of its own keeps nothing', async () => {
  const at = await open('rivet-works', false)
  at.together.host!.side.joined({ id: 1, name: 'Bo', look: startLook() })
  assert.ok(JSON.parse(kept.get('snapyard-before-rivet-works')!).engineering)
  for (const id of ['siege-isles', 'beacon-keep', 'four-forts', 'blitz-bay']) {
    kept.clear()
    const { ISLANDS } = await import('../src/core/island.ts'),
      island = ISLANDS.find(i => i.id === id)
    assert.ok(island, id)
    page.goes(island, {})
    const g = { save: () => assert.fail(id), people: { add() {} }, sim: {} } as unknown as Game,
      t = new Together(g)
    t.host = { guests: new Map() } as never
    ;(t as unknown as { arrived(w: object): void }).arrived({ id: 1, name: 'Bo' })
    assert.equal(kept.size, 0, id)
  }
})
test('with no room for the copy they come in all the same, it is said once, and nothing that was kept is lost', async () => {
  const first = await open()
  first.joins()
  first.together.closeIsland()
  const copy = kept.get(COPY)!,
    when = before.keptAt('first')
  clock += 60 * MINUTE
  store.openRealm('first')
  const at = await open()
  // The island is saved, and the copy would fit. It is that all that is built after it might not.
  storage.room = [...kept.values()].reduce((n, t) => n + t.length, 0) + 200_000
  at.joins()
  at.joins('Cy')
  assert.equal(at.together.host!.guests.size, 2)
  assert.equal(page.said.filter((t: string) => /could not keep a copy/.test(t)).length, 1)
  assert.deepEqual(
    [kept.get(COPY), before.keptAt('first')],
    [copy, when],
    'the one from before stays, with its own time',
  )
  assert.ok(!kept.has('snapyard-trial'))
  assert.ok(at.game.save())
  storage.refused = true
  assert.equal(before.setAside('island'), false)
  assert.equal(before.keptAt('first'), null)
  assert.equal(before.restore('first'), false)
  storage.refused = false
})
test('a match that a party plays in between is part of its visit, however long it takes, and time that it is closed is not', async () => {
  Object.assign(globalThis, {
    sessionStorage: {
      getItem: (k: string) => tab.get(k) ?? null,
      setItem: (k: string, v: string) => void tab.set(k, v),
      removeItem: (k: string) => void tab.delete(k),
    },
  })
  const world = realm.make('Ours'),
    copyOf = () => kept.get(realm.beforeOf(world, 'island'))
  tab.set('snapyard-party-world', JSON.stringify({ id: PARTY, world, name: 'Ours' }))
  store.openRealm(world)
  const at = await open()
  at.joins()
  const copy = copyOf()
  assert.ok(copy)
  at.wrecks()
  assert.ok(at.game.save())
  at.together.closeIsland()
  /** The page of the match has the leader's own world open. */
  const plays = async (minutes: number) => {
    store.openRealm('first')
    clock += MINUTE
    const match = await open('siege-isles', false)
    for (let i = 0; i < minutes; i++) {
      clock += MINUTE
      match.together.advance(61)
    }
    match.together.closeIsland()
    clock += MINUTE
    store.openRealm(world)
  }
  await plays(50)
  const back = await open('island', false)
  back.joins()
  assert.ok(copyOf() === copy, 'the good one, not what was left')
  back.together.closeIsland()
  // The same party again another day. Its match does not bring the visit from before back.
  clock += 31 * MINUTE
  await plays(5)
  const next = await open('island', false)
  next.joins()
  assert.notEqual(copyOf(), copy)
  assert.equal(before.keptAt(world), clock)
  tab.clear()
  Reflect.deleteProperty(globalThis, 'sessionStorage')
})
test('a copy from an earlier visit that had to stay is not taken for this visit’s: the next that there is room for has its own', async () => {
  const first = await open()
  first.joins()
  first.together.closeIsland()
  const copy = kept.get(COPY),
    when = before.keptAt('first')
  clock += 20 * 24 * 60 * MINUTE
  store.openRealm('first')
  const at = await open()
  storage.room = [...kept.values()].reduce((n, t) => n + t.length, 0) + 200_000
  const guest = at.joins()
  assert.equal(page.said.filter((t: string) => /could not keep a copy/.test(t)).length, 1)
  at.together.advance(61)
  guest.leaves()
  at.together.closeIsland()
  assert.deepEqual([kept.get(COPY), before.keptAt('first')], [copy, when], 'it stays, and says when it is from')
  storage.room = Infinity
  clock += 5 * MINUTE
  store.openRealm('first')
  const again = await open()
  again.joins()
  assert.equal(before.keptAt('first'), clock)
  assert.equal(JSON.stringify(JSON.parse(kept.get(COPY)!).build), JSON.stringify(placesOf().island.build))
})
test('a copy without a note of its visit is offered all the same, and goes like any other: put back, deleted, or with the next visit', async () => {
  const at = await open()
  at.joins()
  at.together.closeIsland()
  const mine = bare(placesOf().island),
    copy = kept.get(COPY)!
  // The page went between the copy and its note, or the note cannot be read.
  for (const note of [undefined, '{"at":', '{"at":"soon","seen":5}']) {
    const leaves = () => {
      kept.set(COPY, copy)
      if (note) kept.set('snapyard-visit', note)
      else kept.delete('snapyard-visit')
    }
    leaves()
    assert.equal(before.keptAt('first'), 0, `it is there, and nobody knows since when: ${note}`)
    before.forget('first')
    assert.deepEqual([before.keptAt('first'), kept.has(COPY), kept.has('snapyard-visit')], [null, false, false])
    leaves()
    assert.ok(before.restore('first'))
    assert.deepEqual([before.keptAt('first'), bare(placesOf().island)], [null, mine])
    leaves()
    store.openRealm('first')
    assert.ok(before.setAside('island'))
    assert.equal(before.keptAt('first'), clock)
  }
})
test('it is put back whole or not at all, also where there is no room for both', async () => {
  const at = await open()
  at.joins()
  const mine = bare(placesOf().island)
  at.wrecks()
  assert.ok(at.game.save())
  storage.room = [...kept.values()].reduce((n, t) => n + t.length, 0) + 10
  assert.ok(before.restore('first'), 'the copy makes way')
  assert.deepEqual(bare(placesOf().island), mine)
  storage.room = Infinity
  for (const bad of ['{"build":', 'null']) {
    kept.set(COPY, bad)
    kept.set('snapyard-visit', JSON.stringify({ at: 5, seen: 5 }))
    const was = [...kept]
    assert.equal(before.restore('first'), false)
    assert.deepEqual([...kept], was)
  }
})
test('another tab with the island open does not save over what was put back, and where one has the newer island none is copied', async () => {
  const at = await open()
  at.joins()
  const mine = bare(placesOf().island)
  // Another tab of ours has built here since: what is saved is theirs.
  const all = JSON.parse(kept.get(SAVE)!)
  all.places.island.stamp = 'theirs'
  kept.set(SAVE, JSON.stringify(all))
  for (const idle of [true, false]) {
    before.forget('first')
    at.together.closeIsland()
    at.game.idle = idle
    await at.together.openIsland({ door: { answer() {}, close() {} }, code: 'x', island: 'island', hand() {} } as never)
    ;(at.together as unknown as { arrived(w: object): void }).arrived({ id: 1, name: 'Bo', look: startLook() })
    assert.ok(!kept.has(COPY), `nobody has played here: ${idle}`)
  }
  assert.ok(!page.said.some((t: string) => /could not keep/.test(t)))
  assert.deepEqual(bare(placesOf().island), mine)
})
test('each world has its own copy, a deleted one leaves none, and other worlds are not touched', async () => {
  const at = await open()
  at.joins()
  at.together.closeIsland()
  const was = [...kept],
    id = realm.make('Ours')
  store.openRealm(id)
  const ours = await open()
  ours.joins()
  ours.wrecks()
  ours.game.save()
  assert.ok(before.keptAt(id) && before.keptAt('first'))
  assert.ok(before.restore(id))
  for (const [k, text] of was) if (k !== SAVE) assert.equal(kept.get(k), text, k)
  assert.deepEqual(placesOf(), (JSON.parse(was.find(([k]) => k === SAVE)![1]) as { places: object }).places)
  ours.together.closeIsland()
  assert.ok(before.setAside('island'))
  assert.ok(realm.remove('first'))
  assert.ok(![...kept.keys()].some(k => /^snapyard-(before|visit)/.test(k)))
  const third = realm.make('Third')
  assert.ok(realm.remove(id) && third)
  assert.ok(![...kept.keys()].some(k => k.includes(id)))
})
