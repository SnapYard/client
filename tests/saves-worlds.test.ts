// What a browser held on the day before the game's code went over to American spelling, when it had two worlds, a copy from before a
// visit and copies of an island that could not be read. A save says `colour` and `light-grey` for good (src/game/stored.ts). If a test
// here fails, an update would take something from people: change the update, not the files in tests/fixtures/saves/worlds.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import type { SaveData } from '../src/core/build.ts'
import { COLORS } from '../src/core/catalog.ts'
import { DYES, type Look } from '../src/core/look.ts'
import type { Kit } from '../src/core/kit.ts'
import type { Stored } from '../src/game/store.ts'
import { given } from './browser.ts'
import { nothingLost } from './nothing-lost.ts'
import { game, kept, page } from './saves-page.ts'

const file = (name: string) => readFileSync(new URL(`fixtures/saves/worlds/${name}.json`, import.meta.url), 'utf8'),
  browser = JSON.parse(file('browser')) as Record<string, string>,
  hex = JSON.parse(file('colors')) as { pieces: number[]; dyes: Record<string, number> },
  SECOND = '21o640x7zt'
function fill() {
  kept.clear()
  for (const [key, value] of Object.entries(browser)) kept.set(key, value)
  page.said.length = 0
}
const session = new Map<string, string>()
Object.assign(globalThis, {
  sessionStorage: {
    getItem: (k: string) => session.get(k) ?? null,
    setItem: (k: string, v: string) => void session.set(k, v),
    removeItem: (k: string) => void session.delete(k),
  },
})
fill()
const { store, slots, visit } = await game(),
  realm = await import('../src/game/realm.ts'),
  before = await import('../src/game/before.ts')

/** The names of today for what the file says. This is not the game's own way of doing it, which goes over the text. */
function today(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(today)
  if (v === 'light-grey' || v === 'dark-grey') return v.replace('grey', 'gray')
  if (typeof v !== 'object' || !v) return v
  return Object.fromEntries(Object.entries(v).map(([k, x]) => [k === 'colour' ? 'color' : k, today(x)]))
}
const had = <T>(key: string) => today(JSON.parse(browser[key])) as T,
  saved = { first: had<Stored>('snapyard-3'), [SECOND]: had<Stored>(`snapyard-w-${SECOND}`) } as Record<string, Stored>,
  islands = Object.entries(saved).flatMap(([world, s]) => Object.keys(s.places).map(id => [world, id] as const)),
  /** What the browser really has, in the names it was written with. */
  raw = (key: string) => given(kept.get(key))!
/** That everything the browser has can be read by a page of the version before. */
function old() {
  for (const key of kept.keys())
    assert.ok(
      !/(?<!\\)"color":|(?<=[[,])"(light|dark)-gray"(?=[\],])/.test(raw(key)),
      `${key}: an older page can read it`,
    )
}

test('the files are the ones that were written then', () => {
  for (const [name, mark] of [
    ['browser', 'eb51185f222e2bbc33c407eb750857276b7972a112b57af18e17ce38df550642'],
    ['colors', 'cd4004b817bf87a6882c5db92a019957e73a96ea4033d45c481c3ed9b98497ed'],
  ])
    assert.equal(createHash('sha256').update(file(name)).digest('hex'), mark, `${name}.json is never changed`)
})

test('a number or a name that was saved for a color still gives that color', () => {
  assert.deepEqual(
    COLORS.slice(0, hex.pieces.length).map(c => c.hex),
    hex.pieces,
  )
  const dyes = new Map(DYES.map(d => [d.id as string, d.hex]))
  for (const [id, was] of Object.entries(hex.dyes)) assert.equal(dyes.get(today(id) as string), was, id)
})

test('every piece of both worlds stands where it stood, and is saved again whole, time after time', () => {
  fill()
  assert.deepEqual(
    realm.realms().map(r => [r.id, r.name]),
    [
      [SECOND, 'light-grey "colour": world'],
      ['first', realm.nameOf('first')],
    ],
  )
  let pieces = 0
  const kinds = new Set<string>()
  for (let round = 0; round < 2; round++)
    for (const [world, id] of islands) {
      store.openRealm(world)
      const was = saved[world].places[id],
        { game: g, sim } = visit(id)
      g.idle = false
      if (was.build) {
        nothingLost(was.build, JSON.parse(JSON.stringify(sim.build.save())) as SaveData)
        for (const p of round ? [] : was.build.parts) {
          pieces++
          kinds.add(p.def)
        }
      }
      assert.ok(g.save())
      const now = store.read() as Stored
      if (was.build) nothingLost(was.build, now.places[id].build!)
      assert.deepEqual(now.places[id].engineering, was.engineering)
      old()
    }
  assert.deepEqual([pieces, kinds.size], [1477, 272])
  store.openRealm('first')
})

test('what is worn, the outfits, the slots, the settings and My builds', () => {
  fill()
  const was = saved.first
  assert.deepEqual(store.readLook(was.look), was.look)
  assert.equal(was.outfits.length, 12)
  for (const o of was.outfits) assert.deepEqual(store.readLook(o), o)
  assert.ok(
    /-gray"/.test(JSON.stringify([was.look, was.outfits] satisfies [Look, Look[]])),
    'with gray dyes among them',
  )
  assert.deepEqual(slots, was.slots)
  assert.deepEqual(store.stored.settings, was.settings)
  const kits = had<Kit[]>('snapyard-builds')
  assert.deepEqual(store.readKits(), kits)
  // Changing the name of one writes them all.
  page.ui.kits = store.readKits()
  assert.ok(visit('island').kits.rename(page.ui.kits[0], 'My "colour": "light-grey"'))
  assert.deepEqual(store.readKits(), [{ ...kits[0], name: 'My "colour": "light-grey"' }, ...kits.slice(1)])
  old()
})

test('the best times, the name, what was found and what was learned', () => {
  fill()
  assert.deepEqual(store.readTimes(), JSON.parse(browser['snapyard-times']))
  assert.equal(store.readName(), 'Odd "colour": on')
  const finds = Object.keys(browser).filter(k => k.startsWith('snapyard-found-'))
  assert.equal(finds.length, 13)
  for (const k of finds) assert.ok(store.found(k.slice('snapyard-found-'.length)), k)
  assert.deepEqual([...store.learned].join(' '), browser['snapyard-touch'])
  assert.equal(store.browserName(), browser['snapyard-browser'])
})

test('the copies of an island, and the island from before a visit', () => {
  fill()
  const copies = store.readLost('desert')
  assert.deepEqual(
    copies.texts.map(t => JSON.parse(t) as unknown),
    [had('snapyard-lost-desert'), had('snapyard-lost-desert/2')],
  )
  assert.equal(copies.last, copies.texts[1])
  const was = had<Stored['places'][string]>('snapyard-before-desert')
  assert.ok(before.restore('first'))
  old()
  const now = store.read() as Stored
  assert.deepEqual({ ...now.places.desert, stamp: was.stamp }, was)
  for (const id of Object.keys(saved.first.places).filter(i => i !== 'desert'))
    assert.deepEqual(now.places[id], saved.first.places[id], id)
  nothingLost(was.build!, JSON.parse(JSON.stringify(visit('desert').sim.build.save())) as SaveData)
})

test('a party that was under way on an older page keeps its islands', async () => {
  fill()
  const { places } = JSON.parse(browser['snapyard-3']) as { places: object }
  session.set('snapyard-party-places', JSON.stringify({ id: 'p1', places }))
  const { adoptOld, worldOf } = await import('../src/game/realm-party.ts')
  adoptOld('p1')
  const world = worldOf('p1')
  assert.ok(world)
  store.openRealm(world)
  assert.deepEqual(store.read().places, saved.first.places)
  old()
  store.openRealm('first')
})
