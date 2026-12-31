// A leader whose only world is as the game gave it is not asked where the party plays: closing the page once saved it, and nobody built there.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { beforeEach, test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import type { SaveData } from '../src/core/build.ts'
import { ISLANDS } from '../src/core/island.ts'
import { puzzleKey } from '../src/core/puzzles.ts'
import { run } from './help.ts'
import { game, kept, page, storage } from './saves-page.ts'
import { fromStored } from '../src/game/stored.ts'

const { store, visit } = await game(),
  { untouched } = await import('../src/game/fresh.ts'),
  { settle } = await import('../src/game/realm-party.ts'),
  realm = await import('../src/game/realm.ts'),
  PARTY = 'k7m2p9q4r8s3t6v5w2x7',
  /** Whether the leader is asked, with what is saved now. */
  asked = async () => {
    let times = 0
    store.openRealm('first')
    await settle(
      PARTY,
      () => (times++, { answer: Promise.resolve({ open: 'first' }), end: () => '' }),
      undefined,
      places => Promise.resolve(untouched(places, RAPIER)),
    )
    assert.equal(store.openHere(), 'first')
    return times > 0
  }
type Visit = ReturnType<typeof visit>
/** Opens an island for the first time, does something there, and saves it as closing the page does, or as somebody who has played. */
function saves(id: string, does: (v: Visit) => void = () => {}, idle = false) {
  const v = visit(id, {})
  does(v)
  v.game.idle = idle
  assert.ok(v.game.save())
}
const own = (v: Visit) => [...v.sim.build.parts.values()].filter(p => !p.kept && !p.def.jack)
beforeEach(() => {
  kept.clear()
  storage.room = Infinity
  page.said.length = 0
})

for (const { id, name } of ISLANDS.filter(i => !i.match && !i.battle && !i.football))
  test(`${name}, opened and closed or walked about on, is as it was given`, async () => {
    saves(id, () => {}, true)
    assert.equal(await asked(), false, 'closed at its menu')
    saves(id, v => run(v.sim, 3))
    assert.equal(await asked(), false, 'after a while in the world')
  })
test('a look that fails is a question, not an error', async () => {
  saves('island')
  let times = 0
  const ask = () => (times++, { answer: Promise.resolve({ open: 'first' }), end: () => '' })
  await settle(PARTY, ask, undefined, () => Promise.reject(new Error('no line')))
  assert.equal(times, 1)
})
test('a vehicle that was let off its jack is nothing built', async () => {
  saves('island', ({ sim }) => {
    const seat = [...sim.build.parts.values()].find(p => p.def.seat)!
    assert.ok(sim.build.release(seat.links[0]))
    run(sim, 0.5)
  })
  assert.equal(await asked(), false)
})
test('a piece more, one less, another color, something solved or a copy put aside: then the leader is asked', async () => {
  const changes: Record<string, (v: Visit) => void> = {
    less: v => v.sim.build.remove(own(v).find(p => !p.edges.length) ?? own(v).at(-1)!),
    color: v => (own(v)[0].color = (own(v)[0].color + 1) % 5),
    solved: ({ sim: { terrain } }) => {
      const { spec } = terrain.offshore.find(o => o.spec.puzzles?.length)!
      terrain.solve([puzzleKey(spec, spec.puzzles![0].id)])
    },
    more: ({ sim }) => {
      const pos = sim.character.pos.clone().setX(sim.character.pos.x + 5)
      pos.y = sim.terrain.heightAt(pos.x, pos.z)
      assert.ok(
        sim.build.place(
          'brick-2x4',
          2,
          {
            pos,
            quat: own({ sim } as Visit)[0]
              .links[0].quat.clone()
              .identity(),
          },
          null,
          'ground',
        ),
      )
    },
  }
  for (const [what, does] of Object.entries(changes)) {
    kept.clear()
    saves('island', does)
    assert.equal(await asked(), true, what)
  }
  kept.clear()
  saves('island')
  const all = JSON.parse(kept.get('snapyard-3')!) as { places: { island: { build: SaveData } } },
    { parts, groups } = all.places.island.build
  parts.find(p => !p.kept && p.groups.every(g => groups[g].fixed))!.pos[0] += 0.4
  kept.set('snapyard-3', JSON.stringify(all))
  assert.equal(await asked(), true, 'moved')
  kept.clear()
  saves('island')
  store.writeLost('island', { yaw: 1 })
  assert.equal(await asked(), true, 'a copy')
})
test('what this version does not know, and what could not be read, count as something built', async () => {
  const later: Record<string, (p: { build: SaveData; garden?: unknown }) => void> = {
    place: p => (p.garden = [1]),
    build: p => Object.assign(p.build, { ropes: [1] }),
    piece: p => Object.assign(p.build.parts[0], { text: 'hello' }),
  }
  for (const [what, does] of Object.entries(later)) {
    kept.clear()
    saves('island')
    const all = JSON.parse(kept.get('snapyard-3')!) as { places: { island: { build: SaveData } } }
    does(all.places.island)
    kept.set('snapyard-3', JSON.stringify(all))
    assert.equal(await asked(), true, what)
  }
  for (const text of ['{"places":{"island":"half', '{"places":{"island":"text"}}', '{"places":[1,2]}']) {
    kept.clear()
    kept.set('snapyard-3', text)
    assert.equal(await asked(), true, text)
  }
})
test('a design at a bench, another island, a second world, the launch save and one that cannot be read are asked about', async () => {
  saves('rivet-works', ({ sim }) => {
    const book = sim.engineering!.book(),
      job = Object.values(book).find(b => b && typeof b === 'object') as { stars: number }
    job.stars = 1
    sim.engineering!.book = () => book
  })
  assert.equal(await asked(), true, 'a star')
  for (const text of [
    fromStored(readFileSync(new URL('fixtures/saves/launch/snapyard-3.json', import.meta.url), 'utf8')),
    '{"places":{"no-such-island":{"build":{"parts":[]}}}}',
    '{"places":{"island":{"build":{"parts":[{}]}}}}',
  ]) {
    kept.clear()
    kept.set('snapyard-3', text)
    assert.equal(await asked(), true, text.slice(0, 50))
  }
  kept.clear()
  saves('island')
  assert.ok(realm.make('Second'))
  assert.equal(await asked(), true, 'a second world')
})
