// The promise to players: what they built, saved, found and won is still there after every update.
// The files in tests/fixtures/saves/launch are what the first public version left in a player's browser. They are never made
// again and never edited. If a test here fails, an update would take something from people: change the update, not the files.
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { Vector3 } from 'three'
import { sameLook } from '../src/core/look.ts'
import { prizes } from '../src/core/prizes.ts'
import type { Stored } from '../src/game/store.ts'
import { fromStored } from '../src/game/stored.ts'
import { run } from './help.ts'
import { nothingLost, stands } from './nothing-lost.ts'
import { game, kept, page } from './saves-page.ts'

const FILES: [name: string, mark: string][] = [
  ['snapyard-3', '0f02f61f6e98d22214cdda66402bf38e73d4a640ceb3299152c5ef5e6609f4e4'],
  ['snapyard-builds', '38b1a7b9a778a59e963e132e798f4c2ad72dfed276b540dd9fbe98899bda6cbe'],
  ['snapyard-times', 'cee8493d8e3fe3996f05ce263c3626ff9cc45ac1aab42dd293460bf6c24c69f1'],
  ['others', '1c4cea9c561a1a276510deb2375b31d576e9b5cd8756ef9a4ab2a3e8fbb642c6'],
]
const text = (name: string) => readFileSync(new URL(`fixtures/saves/launch/${name}.json`, import.meta.url), 'utf8'),
  others = JSON.parse(text('others')) as Record<string, string>
/** Puts back what the launch build left in the browser. */
function fill() {
  kept.clear()
  for (const [name] of FILES.slice(0, 3)) kept.set(name, text(name))
  for (const [key, value] of Object.entries(others)) kept.set(key, value)
  page.said.length = 0
}
fill()
const { store, slots, visit } = await game(),
  was = JSON.parse(fromStored(text('snapyard-3'))) as Stored,
  copies = () => [...kept.keys()].filter(k => /lost|unread/.test(k))

test('the files are the ones that the launch build wrote', () => {
  for (const [name, mark] of FILES)
    assert.equal(createHash('sha256').update(text(name)).digest('hex'), mark, `${name}.json is never changed`)
})

for (const [id, pieces, more] of [
  ['island', 435, 1],
  ['desert', 141, 0],
] as const)
  test(`${id}: every piece stands where it stood, and is saved again whole`, () => {
    fill()
    const build = was.places[id].build!,
      { game: g, sim, driver } = visit(id)
    assert.equal(stands(build).size, pieces, 'as many as the launch build saved')
    assert.deepEqual([page.said, copies()], [[], []], 'nothing was said to be missing')
    nothingLost(build, JSON.parse(JSON.stringify(sim.build.save())))
    assert.ok(sim.character.pos.distanceTo(new Vector3(...(was.places[id].at as [number, number, number]))) < 1e-3)
    assert.equal((driver.machine?.seat as { id: number } | undefined)?.id, was.places[id].seat, 'back in the same seat')
    // Saved again, it says the same, and leaves the other islands and everything else alone.
    page.wardrobe.look = store.stored.look
    page.wardrobe.saved = store.stored.outfits
    Object.assign(page.settings, store.stored.settings)
    assert.ok(g.save())
    const now = store.read() as Stored
    nothingLost(build, now.places[id].build!)
    for (const other of Object.keys(was.places).filter(o => o !== id))
      assert.deepEqual(now.places[other], was.places[other], other)
    assert.deepEqual([now.settings, now.look, now.outfits, now.slots], [was.settings, was.look, was.outfits, was.slots])
    // Nor does anything come apart as soon as the world moves.
    run(sim, 1)
    assert.equal([...sim.build.parts.values()].filter(p => !p.kept && p.loose !== undefined).length, more)
    assert.equal([...sim.build.parts.values()].filter(p => !p.kept).length, pieces)
  })

test('the launch save goes through being loaded and saved time after time, by a tab that is played in or only closed', async () => {
  for (const id of ['island', 'desert']) {
    fill()
    const build = was.places[id].build!,
      { places: _, ...ours } = was
    // Two tabs open it. The one that nobody plays in writes back what was there.
    const [idle, other] = [
      await import(`../src/game/store.ts?${id}-idle`),
      await import(`../src/game/store.ts?${id}-other`),
    ]
    assert.ok(idle.writePlace(id, idle.stored.places[id], ours, true))
    assert.deepEqual((store.read() as Stored).places[id], was.places[id])
    for (let i = 0; i < 3; i++) {
      const { game: g } = visit(id)
      assert.ok(g.save() && !store.overtaken)
      nothingLost(build, (store.read() as Stored).places[id].build!)
    }
    const played = store.read().places![id]
    assert.ok(played.stamp)
    assert.deepEqual([page.said, copies()], [[], []])
    // Neither tab puts what it had over that, played in or not.
    assert.ok(idle.writePlace(id, idle.stored.places[id], ours, true) && !idle.overtaken)
    assert.ok(other.writePlace(id, other.stored.places[id], ours) && other.overtaken)
    assert.deepEqual(store.read().places![id], played)
  }
})

test('the machines keep their channels and their keys', () => {
  fill()
  const { sim } = visit('island'),
    parts = [...sim.build.parts.values()]
  assert.deepEqual(parts.flatMap(p => (p.channel && !p.kept ? [p.channel] : [])).sort(), [3, 4, 4, 5, 5, 6, 6, 7, 7, 8])
  assert.deepEqual(
    parts.flatMap(p => (p.keys ? [p.keys] : [])),
    [
      { w: [1, 3], s: [2] },
      { w: [4, 8], a: [7] },
    ],
  )
})

test('My builds has every build, whole, and a change to one leaves the others', () => {
  fill()
  const before = JSON.parse(fromStored(text('snapyard-builds'))),
    names = ['Dune car', 'Emberkeel', 'Firecrest', 'Hover deck', 'My flyer', 'Red car']
  assert.deepEqual(store.readKits(), before)
  assert.deepEqual(
    store.readKits().map(k => [k.name, k.parts.length]),
    names.map((n, i) => [n, [36, 34, 23, 8, 39, 31][i]]),
  )
  page.ui.kits = store.readKits()
  const { kits } = visit('island')
  assert.ok(kits.rename(page.ui.kits[0], 'Another name'))
  assert.deepEqual(store.readKits().slice(1), before.slice(1))
  // The one that was in a slot is still there.
  assert.equal(slots[8].id, before[5].id)
})

test('Rivet Works keeps its stars, its best designs and the one that was begun', () => {
  fill()
  const { game: g, sim } = visit('rivet-works'),
    book = was.places['rivet-works'].engineering!
  for (const [job, stars, best] of [
    ['bridge', 3, 26],
    ['jump', 3, 12],
    ['climb', 3, 12],
  ] as const) {
    const { stars: s, best: b, record, design } = sim.engineering!.at(job)
    assert.deepEqual([s, b, record, design], [stars, best, book[job]!.record, book[job]!.design])
  }
  assert.deepEqual(sim.engineering!.at('derby').design, [1, 1, 1, 0, 0, 0, 0])
  assert.ok(g.save())
  assert.deepEqual(store.read().places!['rivet-works'].engineering, book)
  assert.deepEqual(copies(), [])
})

test('what the figure wears, the outfits, the settings and the slots', () => {
  const look = store.readLook(was.look)
  assert.ok(sameLook(look, was.look))
  assert.equal(was.outfits.length, 3)
  for (const o of was.outfits) assert.ok(sameLook(store.readLook(o), o))
  assert.deepEqual(store.stored.settings, {
    quality: 'medium',
    sound: true,
    music: false,
    emoteFX: true,
    breakage: true,
    look: 'fast',
  })
  assert.deepEqual(slots, was.slots)
  assert.equal(store.stored.world, 'desert')
})

test('what was found and won, the best times, the name and what was learned', () => {
  fill()
  const finds = Object.keys(others).filter(k => k.startsWith('snapyard-found-'))
  assert.equal(finds.length, 12)
  for (const k of finds) assert.ok(store.found(k.slice('snapyard-found-'.length)), k)
  assert.deepEqual(
    prizes()
      .filter(p => store.found(p.key))
      .map(p => p.key)
      .sort(),
    ['volcano-island/crown', 'volcano-island/finn/reward', 'volcano-island/odell/reward'],
  )
  assert.deepEqual(store.readTimes(), JSON.parse(text('snapyard-times')))
  assert.equal(store.readName(), 'Player')
  assert.deepEqual([...store.learned].sort(), ['board', 'look', 'move', 'place'])
  assert.equal(store.browserName(), others['snapyard-browser'])
})
