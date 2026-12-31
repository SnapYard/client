// Two players at the forge: one takes the Emberkeel, and the other's boats lie in her way. Both see the same afterwards.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import type { Part } from '../src/core/build.ts'
import type { Sim } from '../src/core/sim.ts'
import { roomAt } from '../src/core/terrain/rooms.ts'
import { KEY, PIECES_OF_HER, SOLVED, TAKE, adrift, at, go, poses, take, touching } from './dock.ts'
import { same, world } from './worlds.ts'

/** The same pieces in the other copy of the world. */
const theirs = (s: Sim, parts: readonly Part[]) => parts.map(p => s.build.parts.get(p.id)!)
/** A host and a guest at the gangway, each with an island of their own to look at. */
async function together() {
  const w = await world(1, 'island', 3, h => h.sim.terrain.solve([SOLVED], true)),
    [bo] = w.players
  w.h.sim.berths.want(0, KEY, true)
  go(w.h.sim, 49.9, 1.6, -6.2)
  go(bo.sim, 49.9, 1.6, -5.2)
  w.run(3)
  assert.equal(await w.ask(bo, { do: 'want', find: KEY, on: true }), '')
  return { w, bo, h: w.h }
}
const middle = (s: Sim, parts: readonly Part[]) => {
  const { pos } = s.build.worldPose(parts.find(p => p.def.seat)!.links[0])
  return pos.clone()
}
const indoors = (s: Sim, parts: readonly Part[]) => !!roomAt(s.terrain.rooms, middle(s, parts))
/** Both worlds have every piece in the same place, once the last of the news has arrived. */
const agree = (a: Sim, b: Sim) => same(a, b, 0.25)

for (const taker of ['host', 'guest'] as const)
  test(`the ${taker} takes the ship, and the other's empty boat in the fairway is moved, for both of them`, async () => {
    const { w, bo, h } = await together(),
      boat = adrift(h.sim, 'launch', 32, 0, 0)
    w.run(1)
    assert.ok(indoors(h.sim, boat) && indoors(bo.sim, theirs(bo.sim, boat)), 'it lies in the hall for both')
    const from = middle(h.sim, boat)
    if (taker === 'host') h.seat = take(h.sim).seat
    else assert.equal(await w.ask(bo, TAKE), '')
    w.run(1.5)
    const to = middle(h.sim, boat)
    assert.ok(!indoors(h.sim, boat) && to.distanceTo(from) > 15, `moved ${to.distanceTo(from).toFixed(1)} m`)
    assert.ok(!indoors(bo.sim, theirs(bo.sim, boat)), 'and out of the hall for the guest')
    assert.ok(middle(bo.sim, theirs(bo.sim, boat)).distanceTo(to) < 0.3)
    assert.equal(h.sim.build.parts.size, boat.length + PIECES_OF_HER)
    assert.equal(touching(h.sim, boat).length, 0, 'it touches nothing where it lies')
    agree(h.sim, bo.sim)
  })

/** Lets one take the ship while the other is about a boat in the hall, and says how far that boat went for each of them. */
async function leftAlone(taker: 'host' | 'guest', about: (who: { sim: Sim }, boat: Part[]) => void, stays = true) {
  const { w, bo, h } = await together(),
    boat = adrift(h.sim, 'launch', 32, 0, 0)
  w.run(1)
  if (taker === 'host') about(bo, theirs(bo.sim, boat))
  else about(h, boat)
  w.run(0.5)
  const was = middle(h.sim, boat)
  if (taker === 'host') take(h.sim)
  else assert.equal(await w.ask(bo, TAKE), '')
  w.run(0.5)
  const gone = [middle(h.sim, boat), middle(bo.sim, theirs(bo.sim, boat))].map(p => p.distanceTo(was))
  assert.ok(
    stays ? gone[0] < 1 && gone[1] < 1 : gone[0] > 15 && gone[1] > 15,
    `it went ${gone.map(n => n.toFixed(2)).join(' and ')} m`,
  )
  assert.equal(poses(h.sim, boat).length, theirs(bo.sim, boat).filter(Boolean).length)
  agree(h.sim, bo.sim)
}

for (const taker of ['host', 'guest'] as const) {
  test(`a boat with somebody at its wheel stays when the ${taker} takes the ship`, () =>
    leftAlone(taker, (who, boat) => {
      const seat = boat.find(p => p.def.seat)!
      ;(who as { seat?: Part }).seat = seat
      who.sim.character.sit(seat)
    }))
  test(`a boat with somebody standing on it stays when the ${taker} takes the ship`, () =>
    leftAlone(taker, (who, boat) => {
      const p = middle(who.sim, boat)
      p.y += 1
      p.x += 0.8
      who.sim.character.teleport(p)
    }))
  const quayside = (holding: boolean) => (who: { sim: Sim }, boat: Part[]) => {
    const p = middle(who.sim, boat),
      quay = at(who.sim, 0, 1.6, -6.2)
    go(who.sim, p.x - at(who.sim, 0, 0, 0).x, 1.6, -6.2)
    assert.ok(Math.abs(p.z - quay.z) > 3, 'not beside it')
    // The stance of a guest is told from the figure and what is in hand; a host's own is on the figure.
    ;(who as { holding?: boolean }).holding = holding
    who.sim.character.holding = holding
  }
  test(`a boat that somebody is building on from the quay stays when the ${taker} takes the ship`, () =>
    leftAlone(taker, quayside(true)))
  test(`and it goes when they stand there with nothing in hand`, () => leftAlone(taker, quayside(false), false))
}
