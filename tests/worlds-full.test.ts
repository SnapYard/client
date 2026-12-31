// What becomes of a player's worlds when the browser has no room, or refuses in the middle of something: what is said is what happened,
// and nobody leaves an island that could not be saved.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { registerHooks } from 'node:module'
import { beforeEach, test } from 'node:test'
import { Quaternion, Vector3 } from 'three'
import type { SaveData } from '../src/core/build.ts'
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
  { visit } = await game(),
  { Game } = await import('../src/game/game.ts'),
  { ISLANDS } = await import('../src/core/island.ts'),
  realm = await import('../src/game/realm.ts'),
  LAUNCH = fromStored(readFileSync(new URL('fixtures/saves/launch/snapyard-3.json', import.meta.url), 'utf8')),
  /** Whether each write is refused, by its number from now. */
  refusing = (which: (n: number) => boolean, does: () => unknown) => {
    const { setItem } = localStorage
    let n = 0
    localStorage.setItem = (k, v) => {
      if (which(n++)) throw Error('full')
      setItem.call(localStorage, k, v)
    }
    try {
      return does()
    } finally {
      localStorage.setItem = setItem
    }
  }
beforeEach(() => {
  kept.clear()
  storage.room = Infinity
  page.said.length = 0
  party.joins(null)
})

test('a leader does not take the party on, or hand it over, while what stands here cannot be saved', () => {
  const v = visit('island', {}),
    g = Object.assign(v.game, { kept: Game.prototype.kept }),
    went: string[] = []
  g.idle = false
  assert.ok(g.save())
  v.sim.build.place('brick-2x4', 2, { pos: new Vector3(3, 30, 0), quat: new Quaternion() }, null, 'ground')
  storage.room = [...kept.values()].reduce((n, t) => n + t.length, 0)
  party.joins({ take: (to: string) => (went.push(to), Promise.resolve(true)) })
  Game.prototype.travel.call(g, 'desert')
  assert.deepEqual(went, [])
  assert.deepEqual(page.said, [
    'This browser could not save this island, so your party can’t change islands yet. Delete a saved build to make room, or allow this site to keep data',
  ])
  assert.equal(g.kept('you can’t make somebody else the leader'), false)
  assert.match(page.said[1], /so you can’t make somebody else the leader yet\./)
  storage.room = Infinity
  Game.prototype.travel.call(g, 'desert')
  assert.deepEqual(went, ['desert'])
  const saved = JSON.parse(kept.get('snapyard-3')!) as { places: { island: { build: SaveData } } }
  assert.equal(saved.places.island.build.parts.length, v.sim.build.parts.size)
  // What a match is played on is never kept, so there is nothing to lose.
  page.goes(
    ISLANDS.find(i => i.match),
    {},
  )
  storage.refused = true
  Game.prototype.travel.call(g, 'island')
  storage.refused = false
  assert.deepEqual(went, ['desert', 'island'])
})
for (const [how, which] of [
  ['one write', (at: number) => (n: number) => n === at],
  ['every write from there on', (at: number) => (n: number) => n >= at],
] as const)
  test(`the first world is deleted, or is there as it was, where the browser refuses ${how}`, () => {
    for (let at = 0; at < 5; at++) {
      kept.clear()
      kept.set('snapyard-3', LAUNCH)
      kept.set('snapyard-lost-desert', '{"build":"a copy"}')
      const id = realm.make('Second')
      assert.ok(realm.rename('first', 'Old one') && id)
      const said = refusing(which(at), () => realm.remove('first')),
        { places } = JSON.parse(kept.get('snapyard-3')!) as { places: object }
      if (said) assert.deepEqual([realm.exists('first'), places], [false, {}])
      else {
        assert.equal(kept.get('snapyard-3'), LAUNCH, `refused at ${at}`)
        assert.ok(realm.exists('first') && kept.has('snapyard-lost-desert'))
        if (how === 'one write') assert.equal(realm.nameOf('first'), 'Old one')
      }
    }
  })
test('a world can be deleted in a browser that is full to the last character', () => {
  kept.set('snapyard-3', LAUNCH)
  assert.ok(realm.make('Second'))
  kept.delete('snapyard-card-first')
  storage.room = [...kept.values()].reduce((n, t) => n + t.length, 0)
  assert.ok(realm.remove('first'))
  assert.ok(!realm.exists('first'))
})
test('to open a world works only where the page that loads next will find it', () => {
  const tab = new Map<string, string>([['snapyard-world', 'first']])
  let full = true
  Object.assign(globalThis, {
    sessionStorage: {
      getItem: (k: string) => tab.get(k) ?? null,
      setItem(k: string, v: string) {
        if (full) throw Error('full')
        tab.set(k, v)
      },
      removeItem: (k: string) => void tab.delete(k),
    },
  })
  const id = realm.make('Second')
  for (const refused of [false, true]) {
    tab.set('snapyard-world', 'first')
    const said = refusing(
      () => refused,
      () => realm.choose(id),
    )
    assert.equal(said, realm.chosen() === id, `refused: ${refused}`)
  }
  full = false
  assert.ok(realm.choose(id))
  assert.equal(realm.chosen(), id)
})
