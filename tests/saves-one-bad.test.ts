// One thing in the browser is damaged, or nothing can be written: what is wrong with one key costs nothing under the others, what could
// not be read is still somewhere, and whoever pressed something that could not be kept hears so.
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { beforeEach, test } from 'node:test'
import type { SaveData } from '../src/core/build.ts'
import type { Stored } from '../src/game/store.ts'
import { FULL, NAMES, SAVE, SECOND } from './saves-full.ts'
import { game, kept, page, storage } from './saves-page.ts'

registerHooks({
  resolve: (s, c, next) =>
    s === './islands.ts'
      ? { url: "data:text/javascript,export const picture = () => ''", shortCircuit: true, format: 'module' }
      : next(s, c),
})
function fill() {
  storage.room = Infinity
  storage.refused = false
  kept.clear()
  for (const [key, text] of Object.entries(FULL)) kept.set(key, text)
  page.said.length = 0
}
fill()
const { store, visit } = await game(),
  realm = await import('../src/game/realm.ts'),
  { worldsOf } = await import('../src/game/realm-page.ts')
beforeEach(() => {
  fill()
  store.openRealm('first')
})
const OTHER = `snapyard-w-${SECOND}`,
  builds = JSON.parse(FULL['snapyard-builds']) as { id: string }[]
/** The pieces that a player put on the islands of a world, or nothing where it cannot be read. */
function pieces(text: string | undefined) {
  try {
    const { places } = JSON.parse(text!) as Stored
    return Object.entries(places).flatMap(([isle, p]) =>
      ((p.build as SaveData | undefined)?.parts ?? []).filter(b => !b.kept).map(b => `${isle} ${b.id} ${b.def}`),
    )
  } catch {
    return []
  }
}
/** What a visit does with the storage: it plays in both worlds and writes everything that can be written. */
function plays(worlds: string[]) {
  for (const id of worlds) {
    store.openRealm(id)
    assert.ok(visit('desert').game.save())
  }
  assert.ok(store.writeKits(store.readKits()) && store.writeTimes(store.readTimes()))
  assert.ok(store.discover('voyage') && store.writeName('Rae'))
}
for (const key of [SAVE, OTHER, 'snapyard-builds', 'snapyard-times', 'snapyard-lost-desert', `${OTHER}-lost-island`])
  test(`${key} is damaged: it is kept as it is, and nothing else is lost`, () => {
    for (const worlds of [
      ['first', SECOND],
      [SECOND, 'first'],
    ])
      for (const bad of [FULL[key].slice(0, FULL[key].length >> 1), 'garbage']) {
        fill()
        kept.set(key, bad)
        plays(worlds)
        assert.ok([...kept.values()].includes(bad), 'what could not be read is still there')
        for (const file of [SAVE, OTHER])
          if (file !== key) {
            const now = new Set(pieces(kept.get(file)))
            assert.deepEqual(
              pieces(FULL[file]).filter(p => !now.has(p)),
              [],
              file,
            )
          }
        for (const other of ['snapyard-builds', 'snapyard-times', 'snapyard-lost-desert', `${OTHER}-lost-island`])
          if (other !== key) assert.deepEqual(JSON.parse(kept.get(other)!), JSON.parse(FULL[other]), other)
        for (const [k, text] of Object.entries(FULL))
          if (k.startsWith('snapyard-found-')) assert.equal(kept.get(k), text)
        assert.deepEqual([realm.nameOf('first'), realm.nameOf(SECOND)], [NAMES.first, NAMES[SECOND]])
      }
  })
test('a card that is damaged costs a world its name, and nothing that is in it', () => {
  kept.set(`snapyard-card-${SECOND}`, '{"na')
  plays(['first', SECOND])
  assert.ok(realm.exists(SECOND))
  const now = new Set(pieces(kept.get(OTHER)))
  assert.ok(pieces(FULL[OTHER]).every(p => now.has(p)))
})

for (const [how, stop] of [
  ['full', () => (storage.room = 0)],
  ['refused', () => (storage.refused = true)],
] as const)
  test(`with storage that is ${how}, My builds and Worlds say so, and nothing is changed`, () => {
    const { kits } = visit('desert'),
      said: string[] = [],
      worlds = worldsOf(
        () => ({ save: () => store.write(store.read()) }) as never,
        text => said.push(text),
      ),
      kit = store.readKits()[0]
    page.ui.kits = store.readKits()
    page.ui.saving = { parts: kit.parts, edges: kit.edges }
    const was = [...kept],
      /** Does something that has to be written, and gives what was said about it. */
      tells = (what: () => unknown) => {
        page.said.length = said.length = 0
        what()
        return [...page.said, ...said].join()
      }
    stop()
    assert.match(
      tells(() => kits.keep('New', null)),
      /no room/,
    )
    assert.match(
      tells(() => kits.keep('Again', kit)),
      /no room/,
    )
    assert.match(
      tells(() => kits.rename(kit, 'Other')),
      /no room/,
    )
    assert.match(
      tells(() => kits.forget(kit)),
      /blocking saves/,
    )
    assert.equal(kits.duplicate(kit, 'Copy'), null)
    assert.match(
      tells(() => worlds.make('New')),
      /No room|blocking saves/,
    )
    assert.match(
      tells(() => worlds.rename('first', 'Other')),
      /nothing was changed/,
    )
    // One that is not kept there cannot be opened either. The page does not load again, which would lose what is on it.
    assert.match(
      tells(() => worlds.open('first')),
      /no room to save|was deleted/,
    )
    // Where there is only no room, deleting makes some.
    if (how === 'refused')
      assert.match(
        tells(() => worlds.remove(SECOND)),
        /nothing was changed/,
      )
    storage.room = Infinity
    storage.refused = false
    assert.deepEqual([...kept], was)
    assert.equal(page.ui.kits.length, builds.length)
  })
