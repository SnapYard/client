// Playing with others: whatever they send, the only thing of the owner's that they can change is the island that they were let in on.
// Who visits keeps everything of their own as it was, whatever the other island is called.
import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import type { Act } from '../src/core/act.ts'
import { ISLANDS } from '../src/core/island.ts'
import type { Kit } from '../src/core/kit.ts'
import type { Stored } from '../src/game/store.ts'
import { allBut, FULL, NAMES, placesIn, SAVE, SECOND } from './saves-full.ts'
import { game, kept, page } from './saves-page.ts'
import { start, world } from './worlds.ts'

function fill() {
  kept.clear()
  for (const [key, text] of Object.entries(FULL)) kept.set(key, text)
  page.said.length = 0
}
fill()
const { store, visit } = await game(),
  { Game } = await import('../src/game/game.ts'),
  OTHER = `snapyard-w-${SECOND}`,
  green = ISLANDS.find(i => i.id === 'island')!
beforeEach(() => {
  fill()
  page.visits(null)
  page.goes(green, {})
})
/** Things that no message says, from somebody who hopes that one does. */
const JUNK: unknown[] = [
  { k: 'save', places: {} },
  { k: 'places', places: { desert: null } },
  { k: 'remove', world: 'first' },
  { k: 'remove', id: SECOND },
  { k: 'kits', list: [] },
  { k: 'name', name: 'Nobody' },
  { k: 'storage', key: SAVE, value: '{}' },
  { k: '__proto__' },
  { k: 'constructor' },
  { __proto__: null, k: 'look', look: { places: {}, slots: [] } },
  [SAVE, '{}'],
  SAVE,
  null,
]
type Line = { wire: { send(text: string): void } }
/** Saves an island as the page does. */
const saves = (sim: unknown) =>
  Game.prototype.save.call({ sim, driver: {}, yard: { stocked: [] }, yaw: 0, idle: false } as never)

for (const [id, file] of [
  ['first', SAVE],
  [SECOND, OTHER],
] as const)
  test(`${NAMES[id]} is open to guests: they change the island they are on, and nothing else that is kept`, async () => {
    store.openRealm(id)
    const { h, players, run, ask } = await world(1, 'island', 3, start),
      [p] = players,
      before = h.sim.build.parts.size,
      piece = [...h.sim.build.parts.values()].find(x => !x.kept && !x.def.jack)!
    await ask(p, { do: 'remove', id: piece.id })
    assert.ok(h.sim.build.parts.size < before, 'a guest may take a piece away: building together is what it is for')
    for (const a of [
      { do: 'clear' },
      { do: 'reset' },
      { do: 'save', id: 'desert' },
      { do: 'world', id: SECOND, remove: true },
      { do: 'keep', kit: { id: 'x' } },
    ])
      assert.ok(await ask(p, a as unknown as Act), 'there is no such thing to ask for')
    for (const m of JUNK) (p.net as unknown as Line).wire.send(JSON.stringify(m))
    run(0.5)
    assert.ok(saves(h.sim) && !store.overtaken)
    const card = `snapyard-card-${id}`,
      now = JSON.parse(kept.get(file)!) as Stored,
      was = JSON.parse(FULL[file]) as Stored
    assert.equal(now.places.island.build!.parts.length, h.sim.build.save().parts.length, 'the island they built on')
    assert.deepEqual({ ...now.places, island: 0 }, { ...was.places, island: 0 }, 'not another one of that world')
    assert.deepEqual(
      allBut(kept, SAVE, file, card),
      allBut(new Map(Object.entries(FULL)), SAVE, file, card),
      'nor anything else',
    )
    if (file !== SAVE) assert.equal(placesIn(kept.get(SAVE)), placesIn(FULL[SAVE]), 'nor the other world')
  })

test('a visit to an island with the name of our own leaves both worlds, the copies, My builds and the times alone', async () => {
  for (const id of ['first', SECOND]) {
    fill()
    store.openRealm(id)
    const { host, players, run } = await world(1, 'island', 3, start),
      [p] = players
    page.visits({ name: 'Bo', island: green })
    const line = [...host.guests.values()][0] as unknown as Line
    for (const m of JUNK) line.wire.send(JSON.stringify(m))
    run(0.5)
    for (let i = 0; i < 2; i++) assert.ok(saves(p.sim))
    assert.deepEqual(allBut(kept, SAVE), allBut(new Map(Object.entries(FULL)), SAVE))
    assert.equal(placesIn(kept.get(SAVE)), placesIn(FULL[SAVE]))
  }
})
test('a find on somebody’s island never takes the place of a saved build of ours, whatever it is called', () => {
  page.visits({ name: 'Bo', island: green })
  const mine = store.readKits(),
    [first, second] = mine,
    { kits } = visit('island')
  page.ui.kits = mine
  assert.ok(kits.gain(first.id, 'Theirs', { parts: second.parts, edges: second.edges }))
  assert.deepEqual(store.readKits(), mine)
  assert.ok(kits.gain('found-reef-boat', 'Theirs', { parts: second.parts, edges: second.edges }))
  const now: Kit[] = store.readKits()
  assert.deepEqual([now.length, now.slice(1)], [mine.length + 1, mine])
})
