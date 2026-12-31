// What a player saved, long ago or changed by hand since, goes through the same check as what comes from anybody else.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import { act } from '../src/core/act.ts'
import { PARTS } from '../src/core/catalog.ts'
import type { KitBuild, KitPart } from '../src/core/kit.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import { seatOf, start, type Seat } from './worlds.ts'

await RAPIER.init()
const piece = (def: string, y: number, x = 0): KitPart => ({ def, color: 0, pos: [x, y, 0], quat: [0, 0, 0, 1] })
/** Puts down a saved build of our own, and lets the world go on for a while. */
function put(kit: KitBuild, x = 20) {
  const sim = new Sim(RAPIER, new Terrain('island')),
    y = sim.terrain.heightAt(x, 20) + 1,
    before = JSON.stringify(kit),
    { why } = act(
      sim,
      { id: 0, pos: new Vector3(x, y, 20), seat: null, here: true },
      { do: 'stamp', kit, turns: 0, at: [x, y, 20] },
    )
  for (let i = 0; i < 30; i++) sim.step()
  assert.equal(JSON.stringify(kit), before, 'the saved build stays as it was')
  return { why, size: sim.build.parts.size }
}

test('an own saved build whose wheel is on no axle is refused with the reason, and the world goes on', () => {
  const wheel = PARTS.find(p => p.wheel)!.id,
    done = put({
      parts: [piece('jack', 0), piece('seat', 0.42), piece(wheel, 2)],
      edges: [
        [0, 0, 1, 0, 4, 'stud'],
        [1, 0, 2, 0, 1, 'pin'],
      ],
    })
  assert.match(done.why, /wheel that is not on an axle/)
  assert.equal(done.size, 0)
})
test('an own saved build that is a pile in one place is refused, and whatever anybody built goes back', () => {
  const pile: KitBuild = { parts: [piece('jack', 0)], edges: [] }
  for (let i = 0; i < 300; i++) pile.parts.push(piece('brick-2x4', 2))
  assert.match(put(pile).why, /run through each other/)
  // Side by side on their own, as from before builds had to be one: it does no harm.
  const apart: KitBuild = { parts: [piece('jack', 0)], edges: [] }
  for (let i = 0; i < 12; i++) apart.parts.push(piece('brick-2x4', 1, 2 + i * 2))
  assert.deepEqual(put(apart), { why: '', size: 13 })
  const from = new Sim(RAPIER, new Terrain('island'))
  start({ sim: from } as Seat)
  for (const flies of [false, true]) {
    const kit = from.build.pack(seatOf(from, flies).links[0])!
    assert.deepEqual(put(kit), { why: '', size: kit.parts.length })
  }
})
