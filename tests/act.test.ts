import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import { act, type Act, type Actor } from '../src/core/act.ts'
import { def } from '../src/core/catalog.ts'
import { Sim } from '../src/core/sim.ts'
import { islandOf } from '../src/core/island.ts'
import { CAR_SPOT, placer, startersOf } from '../src/core/starter.ts'
import { Terrain } from '../src/core/terrain.ts'
import { PLATE } from '../src/core/units.ts'

await RAPIER.init()

/** A world, and somebody on another computer who can ask for anything at all. */
function visitor(island = 'island') {
  const sim = new Sim(RAPIER, new Terrain(island)),
    y = sim.terrain.heightAt(0, 0),
    who: Actor = { id: 2, pos: new Vector3(0, y, 0), seat: null }
  return { sim, y, ask: (a: unknown) => act(sim, who, a as Act) }
}
const kit = () => ({
  parts: [
    { def: 'jack', color: 0, pos: [0, 0, 0], quat: [0, 0, 0, 1] },
    { def: 'seat', color: 0, pos: [0, def('jack').h * PLATE, 0], quat: [0, 0, 0, 1] } as Record<string, unknown>,
  ],
  edges: [[0, 0, 1, 0, 4, 'stud']] as unknown[][],
})

test('a build that makes no sense is turned away and leaves nothing behind', () => {
  const { sim, y, ask } = visitor(),
    bad: [string, (k: ReturnType<typeof kit>) => void][] = [
      ['a joint to no half of a piece', k => (k.edges[0][1] = -1)],
      ['half a half', k => (k.edges[0][1] = 0.5)],
      ['far more studs than there are', k => (k.edges[0][4] = 1e9)],
      ['a kind of joint there is not', k => (k.edges[0][5] = 'zzz')],
      ['a piece beyond counting', k => (k.parts[1].pos = [1e17, 0, 0])],
      ['a piece that belongs to a match', k => (k.parts[1].def = 'golden-frog')],
      ['a color that is a word', k => (k.parts[1].color = 'length')],
      ['a long channel', k => (k.parts[1].channel = '1'.repeat(50))],
      ['long keys', k => (k.parts[1].keys = { w: 'x'.repeat(1e5) })],
    ]
  for (const [name, spoil] of bad) {
    const k = kit()
    spoil(k)
    assert.ok(ask({ do: 'stamp', kit: k, turns: 0, at: [0, y, 0] }).why, name)
    assert.equal(sim.build.parts.size, 0, name)
    assert.doesNotThrow(() => sim.build.save(), name)
  }
  assert.equal(ask({ do: 'stamp', kit: kit(), turns: 0, at: [0, y, 0] }).why, '')
  assert.equal(sim.build.parts.size, 2)
})

test('a saved build of any size goes back into its owner’s world, and a friend is told why theirs does not', () => {
  const { sim, y, ask } = visitor(),
    k = kit(),
    h = def('brick-2x4').h * PLATE
  for (let i = 0; i < 3000; i++)
    k.parts.push({
      def: 'brick-2x4',
      color: 0,
      pos: [3 + (i % 60) * 1.5, Math.floor(i / 60) * h, 0],
      quat: [0, 0, 0, 1],
    })
  const stamp = { do: 'stamp', kit: k, turns: 0, at: [0, y, 0] } as unknown as Act
  assert.match(ask(stamp).why, /more than 3,000 pieces/)
  assert.equal(sim.build.parts.size, 0)
  assert.equal(act(sim, { id: 0, pos: new Vector3(0, y, 0), seat: null, here: true }, stamp).why, '')
  assert.equal(sim.build.parts.size, 3002)
})

test('a friend’s pile of pieces in one place is turned away, joined up or not, and a real build is not', () => {
  const { sim, y, ask } = visitor(),
    h = def('jack').h * PLATE,
    pile = (joined: boolean, n = 600) => {
      const k = kit()
      for (let i = 0; i < n; i++) {
        k.parts.push({ def: 'brick-2x4', color: 0, pos: [3, h, 0], quat: [0, 0, 0, 1] })
        if (joined) k.edges.push([1, 0, 2 + i, 0, 8, 'stud'])
      }
      return { do: 'stamp', kit: k, turns: 0, at: [0, y, 0] }
    },
    began = performance.now()
  for (const joined of [false, true]) {
    assert.match(ask(pile(joined)).why, /loose or run through each other/, joined ? 'joined' : 'loose')
    assert.equal(sim.build.parts.size, 0)
  }
  // Five in one place is a pile too, and so are five loose lots side by side.
  assert.match(ask(pile(true, 5)).why, /loose or run through/)
  const spread = kit()
  for (let i = 0; i < 5; i++)
    spread.parts.push({ def: 'brick-2x4', color: 0, pos: [3 + i * 2, h, 0], quat: [0, 0, 0, 1] })
  assert.match(ask({ do: 'stamp', kit: spread, turns: 0, at: [0, y, 0] }).why, /loose or run through/)
  assert.ok(performance.now() - began < 2000, 'and none of it takes long to tell')
  // The car that everybody starts with, as a friend would send it.
  const from = new Sim(RAPIER, new Terrain('island')),
    car = startersOf(islandOf('island')).car(from, ...CAR_SPOT),
    saved = JSON.parse(JSON.stringify(from.build.pack(car.seat.links[0])!)) as object
  assert.equal(ask({ do: 'stamp', kit: saved, turns: 0, at: [20, sim.terrain.heightAt(20, 20) + 1, 20] }).why, '')
  assert.equal(sim.build.parts.size, from.build.parts.size)
})

test('only what a build is made of gets into the world', () => {
  const { sim, y, ask } = visitor(),
    k = Object.assign(kit(), { note: 'x' })
  Object.assign(k.parts[1], { keys: { w: [2] }, channel: 3, note: 'x', by: 9, of: 1 })
  assert.equal(ask({ do: 'stamp', kit: k, turns: 1, at: [0, y, 0] }).why, '')
  const seat = [...sim.build.parts.values()].find(p => p.def.seat)!
  assert.deepEqual([seat.keys, seat.channel, seat.by, seat.of], [{ w: [2] }, 3, 2, undefined])
  const step = sim.build.histories.get(2)!.undo[0]
  assert.ok(!JSON.stringify(step).includes('note'))
})

test('a color is a place in the list, not a word', () => {
  const { sim, y, ask } = visitor(),
    place = { do: 'place', def: 'brick-2x4', pos: [0, y, 0.7], quat: [0, 0, 0, 1], group: 0, clip: null }
  for (const color of ['length', 'map', -1, 0.5, 9999, null]) assert.ok(ask({ ...place, color }).why, String(color))
  assert.equal(sim.build.parts.size, 0)
})

for (const island of ['island', 'siege-isles'])
  test(`${island}: nonsense never leaves the world in somebody else’s name`, () => {
    const { sim, ask } = visitor(island)
    if (sim.match) {
      sim.match.places[1].id = 2
      sim.match.phase = 'build'
      sim.match.places[1].ready = false
      const p = sim.match.places[1].at
      placer(sim, p.x, p.z)('brick-2x2', 'Red', 0, 0, 0).by = 2
    }
    for (const a of [null, undefined, 5, 'place', [], {}, { do: 'move', id: 1 }, { do: 'place', pos: [] }]) {
      try {
        assert.ok(ask(a).why)
      } catch {
        // The host tells them it did not work.
      }
      assert.equal(sim.build.actor, 0)
    }
    assert.ok(ask(null).why)
  })
