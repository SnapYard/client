// Which world a party plays in: its leader's answer, a new one if they do not give any, and what a party had before it had one.
import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import { clear, kept, own, storage } from './browser-store.ts'

const realm = await import('../src/game/realm.ts'),
  store = await import('../src/game/store.ts'),
  { adoptOld, kept: isKept, partyName, settle } = await import('../src/game/realm-party.ts')
type Answer = import('../src/game/realm-party.ts').Answer
const SAVE = 'snapyard-3',
  ONE = 'k7m2p9q4r8s3t6v5w2x7',
  OTHER = 'z7m2p9q4r8s3t6v5w2x7',
  MINE = JSON.stringify({ world: 'island', places: { island: { build: 'mine', stamp: 'a' } } }),
  build = (what: string) =>
    store.writePlace('island', { build: what } as never, { ...store.read(), world: 'island' } as never),
  /** Someone who answers at once, or never. */
  asks = (answer?: Answer, typed = '') => {
    const a = {
      times: 0,
      ask: () => {
        a.times++
        return { answer: answer ? Promise.resolve(answer) : new Promise<Answer>(() => {}), end: () => typed }
      },
    }
    return a
  },
  at = () => Promise.resolve(),
  never = () => Promise.resolve(false)
beforeEach(() => {
  clear()
  kept.set(SAVE, MINE)
  store.openRealm('first')
})

test('the leader is asked once in each party, and what they say holds from page to page', async () => {
  const id = realm.make('Ours'),
    a = asks({ open: id })
  await settle(ONE, a.ask, at)
  assert.equal(store.openHere(), id)
  assert.ok(build('together'))
  await settle(ONE, a.ask, at)
  assert.deepEqual([a.times, store.openHere(), kept.get(SAVE)], [1, id, MINE])
  await settle(OTHER, a.ask, at)
  assert.equal(a.times, 2, 'another party is another question')
  // Next time they play it is all there.
  own.clear()
  await settle(ONE, a.ask, at)
  assert.equal(store.stored.places?.island.build as unknown, 'together')
})
test('no answer in time opens a new world, never one that is there, with the name that was being typed', async () => {
  for (const typed of ['', 'Bricks']) {
    const were = realm.realms().map(r => r.id)
    await settle(typed || ONE, asks(undefined, typed).ask, at, never, 0.02)
    assert.ok(!were.includes(store.openHere()))
    assert.match(realm.nameOf(store.openHere()), typed ? /^Bricks$/ : /^Party, /)
    assert.ok(build('theirs'))
    assert.equal(kept.get(SAVE), MINE)
  }
})
test('so it is at the most worlds, and with no room at all: then nothing that is there is written over', async () => {
  while (realm.make('Another'));
  assert.equal(realm.realms().length, realm.MOST)
  await settle(ONE, asks().ask, at, never, 0.02)
  assert.equal(realm.realms().length, realm.MOST + 1)
  storage.room = [...kept].reduce((n, [k, v]) => n + k.length + v.length, 0)
  const was = [...kept]
  await settle(OTHER, asks().ask, at, never, 0.02)
  assert.equal(build('no room for it'), false)
  assert.deepEqual(
    [...kept].filter(([k]) => k !== 'snapyard-world'),
    was.filter(([k]) => k !== 'snapyard-world'),
  )
  // The next page of the same party is in that same world, and not in one of the others.
  const id = store.openHere()
  store.openRealm('first')
  await settle(OTHER, asks().ask, at)
  assert.equal(store.openHere(), id)
  storage.room = Infinity
  assert.ok(build('room again') && realm.exists(id))
})
test('parties that nobody answers for never make more than one world beyond the most, and only that one is used again', async () => {
  const mine = [realm.make('Mine two'), realm.make('Mine three')],
    were = [...kept].filter(([k]) => k !== 'snapyard-world')
  for (let n = 0; n < 12; n++) {
    own.clear()
    await settle(`k7m2p9q4r8s3t6v5w2x${n}`, asks().ask, at, never, 0.001)
    assert.ok(!['first', ...mine].includes(store.openHere()), 'never one that they made')
    assert.ok(build(`party ${n}`))
    assert.ok(realm.realms().length <= realm.MOST + 1)
  }
  for (const [k, text] of were) assert.equal(kept.get(k), text)
  // One that got a name since is the player's own, like any other.
  const theirs = store.openHere()
  assert.ok(realm.rename(theirs, 'Skyhaven'))
  own.clear()
  await settle(ONE, asks().ask, at, never, 0.001)
  assert.notEqual(store.openHere(), theirs)
  assert.ok(realm.realms().length <= realm.MOST + 1)
})
test('a world made for a party that nobody answered for is the leader’s own once they pick it, or name it', async () => {
  const unanswered = (n: number) => settle(`${ONE}${n}`, asks().ask, at, never, 0.02),
    ways: [string, (id: string) => unknown][] = [
      ['in the question', id => settle(OTHER, asks({ open: id }).ask, at)],
      ['in the window', id => realm.choose(id)],
    ]
  for (const [where, picks] of ways) {
    clear()
    kept.set(SAVE, MINE)
    store.openRealm('first')
    await unanswered(1)
    const id = store.openHere()
    await picks(id)
    store.openRealm(id)
    assert.ok(build('by hand'))
    while (realm.make('Another'));
    await unanswered(2)
    assert.notEqual(store.openHere(), id, where)
    assert.equal(realm.realms().length, realm.MOST + 1)
  }
  // A name typed in the question counts too, where the world has its card only later.
  clear()
  kept.set(SAVE, MINE)
  store.openRealm('first')
  storage.room = [...kept].reduce((n, [k, v]) => n + k.length + v.length, 0)
  await settle(OTHER, asks({ make: 'Bricks' }).ask, at)
  const named = store.openHere()
  storage.room = Infinity
  assert.ok(build('named'))
  while (realm.make('Another'));
  await unanswered(3)
  assert.notEqual(store.openHere(), named)
})
test('a party has its own world in this tab alone: whoever leaves it, or opens another tab, is in the one from before', async () => {
  const mine = realm.make('Mine two'),
    ours = realm.make('Ours')
  assert.ok(realm.choose(mine))
  await settle(ONE, asks({ open: ours }).ask, at)
  assert.equal(store.openHere(), ours)
  assert.ok(build('together'))
  assert.equal(realm.chosen(), mine, 'without the party')
  own.clear()
  assert.equal(realm.chosen(), mine, 'in a new tab')
})
test('who has built nothing anywhere is not asked, and who has one world with something in it is', async () => {
  const a = asks({ make: 'Party' })
  await settle(ONE, a.ask, at)
  assert.equal(a.times, 1)
  clear()
  store.openRealm('first')
  await settle(ONE, a.ask, at)
  assert.deepEqual([a.times, store.openHere(), realm.realms().length], [1, 'first', 1])
})
test('a world that another tab deleted while the question was up is not opened: a new one is', async () => {
  const id = realm.make('Ours')
  await settle(
    ONE,
    () => {
      realm.remove(id)
      return asks({ open: id }).ask()
    },
    at,
  )
  assert.ok(![id, 'first'].includes(store.openHere()))
})
test('where the relay gives the leader up meanwhile, no world is made', async () => {
  const was = [...kept.keys()]
  void settle(ONE, asks().ask, () => new Promise(() => {}), never, 0.02)
  await new Promise(done => setTimeout(done, 60))
  assert.deepEqual([[...kept.keys()], store.openHere()], [was, 'first'])
})
test('islands that a party had before it had a world become one, and nothing of them is lost', async () => {
  const places = { island: { build: 'a bridge', stamp: 'x' }, desert: { build: 'a camp', stamp: 'y' } }
  own.set('snapyard-party-places', JSON.stringify({ id: ONE, places }))
  // Without room they stay where they are.
  storage.room = MINE.length + SAVE.length
  adoptOld(ONE)
  assert.ok(own.has('snapyard-party-places'))
  assert.deepEqual([...kept], [[SAVE, MINE]])
  storage.room = Infinity
  adoptOld(ONE)
  assert.ok(!own.has('snapyard-party-places'))
  const a = asks({ open: 'first' })
  await settle(ONE, a.ask, at)
  assert.equal(a.times, 0, 'the party goes on in it')
  assert.deepEqual(store.stored.places, places)
  assert.equal(realm.nameOf(store.openHere()), partyName().replace(/ \(2\)$/, ''))
  assert.equal(kept.get(SAVE), MINE)
  // Those of a party that is over are kept too, and no other party opens them unasked.
  own.set('snapyard-party-places', JSON.stringify({ id: ONE, places }))
  adoptOld(null)
  assert.equal(realm.realms().length, 3)
})
test('a leader is asked on the islands that are kept, and not on those for a game', async () => {
  const { ISLANDS } = await import('../src/core/island.ts')
  for (const i of ISLANDS) assert.equal(isKept(i), !(i.match || i.battle || i.football), i.name)
})
