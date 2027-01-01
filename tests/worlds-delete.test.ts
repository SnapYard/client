// Deleting a world, from the button to the storage: the question names the world that goes and says what is in it, and every other world
// is still there to the letter, also where two have the same name or another tab changes their order while the question is up.
import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import { beforeEach, test } from 'node:test'
import { find, fresh } from './page.ts'
import { clear, kept } from './browser-store.ts'

registerHooks({
  resolve: (s, c, next) =>
    s === './islands.ts'
      ? { url: "data:text/javascript,export const picture = () => ''", shortCircuit: true, format: 'module' }
      : next(s, c),
})
const realm = await import('../src/game/realm.ts'),
  store = await import('../src/game/store.ts'),
  { askWorld, worldsOf } = await import('../src/game/realm-page.ts'),
  { WorldsWindow } = await import('../src/ui/worlds.ts')
const place = (n: number) => ({ build: { parts: Array.from({ length: n }, (_, id) => ({ id })) } }),
  /** Everything that belongs to a world. */
  of = (id: string) =>
    [...kept].filter(([k]) =>
      id === 'first' ? /^snapyard-(3|card-first|lost-|swapped-)/.test(k) : k.startsWith('snapyard-') && k.includes(id),
    )
/** What the question says would go with each of them, after the number of pieces. */
const GONE = 'pieces on 1 island, 1 kept copy, and a part that can’t be read, gone for good'
let ids: string[], said: string[]
/** Four worlds, two of them with one name, and each with so many pieces, a copy put aside and something that could not be read. */
beforeEach(() => {
  clear()
  said = []
  kept.set('snapyard-3', JSON.stringify({ world: 'island', places: { island: place(11) }, slots: [] }))
  kept.set('snapyard-lost-island', '"copy"')
  ids = ['Garage', 'Garage', 'Harbor'].map(name => realm.make(name))
  ids.forEach((id, i) => {
    kept.set(`snapyard-w-${id}`, JSON.stringify({ world: 'island', places: { island: place(22 + i) } }))
    for (const what of ['lost-island', 'swapped-island', 'unread']) kept.set(`snapyard-w-${id}-${what}`, `${what} ${i}`)
  })
  store.openRealm('first')
  // It was played in last, also when the others were not all made within one thousandth of a second.
  kept.set('snapyard-card-first', JSON.stringify({ at: Date.now() + 1 }))
})
/** Longer than the moment in which a second click does nothing. */
const later = () => new Promise(done => setTimeout(done, 400))
const rowOf = (ui: HTMLElement, id: string) => [...ui.querySelectorAll('li')].find(li => li.dataset.world === id)!
const others = (id: string) => ['first', ...ids].filter(x => x !== id).map(of)

test('in the window each world is asked about by its own name and pieces, and only that one goes', async () => {
  const keeper = worldsOf(
    () => null,
    text => said.push(text),
  )
  for (const [i, name] of ['Garage', 'Garage', 'Harbor'].entries()) {
    const ui = fresh(),
      id = ids[i]
    new WorldsWindow(
      ui,
      keeper,
      () => assert.fail('no world is opened'),
      () => {},
    ).open()
    ;[...rowOf(ui, id).querySelectorAll<HTMLElement>('button')].find(b => b.ariaLabel === `Delete ${name}`)!.click()
    assert.match(rowOf(ui, id).textContent, new RegExp(`Delete ${name}\\?${22 + i} ${GONE}`))
    // Meanwhile somebody plays in another one in another tab, which puts that first in the list.
    const last = ids.at(-1)!
    if (id !== last)
      kept.set(`snapyard-card-${last}`, JSON.stringify({ name: 'Harbor', at: Date.now() + 1000 * (i + 1) }))
    const rest = others(id)
    await later()
    find(ui, 'button', 'Delete it').click()
    assert.deepEqual(of(id), [], 'nothing of it is left')
    assert.deepEqual(others(id), rest, 'and all of the others is')
  }
  assert.deepEqual(said, [])
  assert.deepEqual(
    realm.realms().map(r => r.id),
    ['first'],
  )
})
test('the leader’s question does the same, and a world that is kept after all is as it was', async () => {
  const ui = fresh(),
    asking = askWorld(30),
    [, id] = ids,
    at = realm.realms().findIndex(r => r.id === id),
    all = [...kept]
  assert.ok(at > 0, 'the first in the list has no button to delete it')
  const row = () => ui.querySelectorAll('li')[at - 1]
  find(row(), 'button', 'Delete').click()
  assert.match(row().textContent, new RegExp(`Delete Garage\\?23 ${GONE}`))
  await later()
  find(row(), 'button', 'Keep it').click()
  assert.deepEqual([...kept], all)
  const rest = others(id)
  find(row(), 'button', 'Delete').click()
  await later()
  find(row(), 'button', 'Delete it').click()
  assert.deepEqual([of(id), others(id)], [[], rest])
  asking.end()
})
test('the world that is open here cannot be deleted from here, whoever asks', () => {
  const keeper = worldsOf(
      () => null,
      text => said.push(text),
    ),
    was = [...kept]
  keeper.remove('first')
  assert.deepEqual([...kept], was)
  assert.match(said.join(), /nothing was changed/)
})

test('deleting a world retires that den for each run but keeps Pip, the chosen body and the other homes', () => {
  const root = 'snapyard.lost-heart.1'
  const shared = [
    root,
    root + '.runs',
    root + '.travel.42',
    root + '.play.1-2-3',
    root + '.travel.42.yard.first',
    root + '.travel.42.yard.' + ids[1],
  ]
  const own = [root + '.travel.42.yard.' + ids[0], root + '.play.1-2-3.travel.43.yard.' + ids[0]]
  for (const key of [...shared, ...own]) kept.set(key, 'saved: ' + key)
  assert.ok(realm.remove(ids[0]))
  for (const key of own) assert.equal(kept.has(key), false)
  for (const key of shared) assert.equal(kept.get(key), 'saved: ' + key)
})
