// Lists inside lists, and what only passes for a number once something is added to it. Turning a list into a number goes into every
// list in it, and a few thousand of them are more than there is room for. A guest must not stop a host that way, nor the others.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { act, type Act } from '../src/core/act.ts'
import { Football, type Request } from '../src/core/football.ts'
import type { Package } from '../src/core/football/match.ts'
import { Sim } from '../src/core/sim.ts'
import { Terrain } from '../src/core/terrain.ts'
import { DEEPEST, shallow } from '../src/net/checked.ts'
import { accept, board } from '../src/net/football.ts'
import { PLACES } from './asking-places.ts'
import { kits } from './asking.ts'
import { hosting } from './ends.ts'
import { dice, everywhere, shown } from './fuzz.ts'
import RAPIER from './physics.ts'

const lists = (deep: number) => '['.repeat(deep) + ']'.repeat(deep),
  deep = () => JSON.parse(lists(3000)) as unknown

/** A timed game in the huddle, where the guest has the ball or gets it from the kick. */
function huddle(game: Football, unit: Package, theirs: boolean) {
  game.ask(0, { do: 'format', seconds: 180 })
  game.ask(0, { do: 'kickoff' })
  const s = game.field
  Object.assign(s, { offense: Number(theirs), unit })
  assert.deepEqual([s.phase, s.seats[2].owner], ['huddle', 1])
  return s
}
const { spec } = new Sim(RAPIER, new Terrain('blitz-bay')).football!
function playing(unit: Package, theirs: boolean, phase = 'huddle') {
  const game = new Football(spec, () => 0.5)
  game.join(0)
  game.join(1)
  if (phase === 'lobby') return game
  const s = huddle(game, unit, theirs)
  if (phase !== 'huddle') for (const id of [0, 1]) game.ask(id, { do: 'lock', snap: s.snap })
  for (let n = 0; n < 1000 && s.phase !== phase; n++) game.step(1 / 60)
  assert.equal(s.phase, phase)
  return game
}
/** Whether a guest can read what a host says of this game. */
const readable = (game: Football) =>
  accept(new Football(spec), 1, JSON.parse(JSON.stringify(board(game, 1))) as ReturnType<typeof board>)

test('a return lane is a whole number, and nothing that turns into one', () => {
  const game = playing('kickoff', false),
    s = game.field
  for (const lane of [null, true, false, '1', [], [0], {}, 0.5, -2, 2, deep()]) {
    const why = game.ask(1, { do: 'return', snap: s.snap, lane } as never)
    assert.deepEqual([!!why, s.lane, readable(game)], [true, 0, true], `${shown(lane)} is no lane`)
  }
  for (const lane of [-1, 0, 1]) {
    assert.equal(game.ask(1, { do: 'return', snap: s.snap, lane }), '')
    assert.equal(s.lane, lane)
  }
  assert.ok(readable(game))
})

test('whatever stands in a football request, the others can still read the board', () => {
  const asks: Record<string, [() => Football, Request[]]> = {
    lobby: [
      () => playing('regular', true, 'lobby'),
      [
        { do: 'position', seat: 3 },
        { do: 'role', snap: 0, unit: 'attack', role: 0 },
      ],
    ],
    return: [() => playing('kickoff', false), [{ do: 'return', snap: 1, lane: 1 }]],
    punt: [() => playing('punt', false), [{ do: 'return', snap: 1, lane: 2 }]],
    huddle: [
      () => playing('regular', true),
      [
        { do: 'role', snap: 1, unit: 'attack', role: 0 },
        { do: 'team', snap: 1, unit: 'punt' },
        { do: 'call', snap: 1, play: 2, flip: true },
      ],
    ],
    defense: [() => playing('regular', false), [{ do: 'adjust', snap: 1, choice: 1 }]],
    kick: [
      () => playing('kickoff', true, 'set'),
      [
        { do: 'aim', snap: 1, by: 1 },
        { do: 'kick', snap: 1, phase: 'power', elapsed: 0.5 },
      ],
    ],
    live: [
      () => playing('regular', true, 'live'),
      [
        { do: 'steer', snap: 1, x: 0.5, y: 0.5 },
        { do: 'action', snap: 1, button: 'main' },
        { do: 'pass', snap: 1, target: 1 },
      ],
    ],
  }
  for (const [where, [start, requests]] of Object.entries(asks))
    for (const request of requests) {
      const now = () => {
        const game = start()
        return { game, sound: 'snap' in request ? { ...request, snap: game.field.snap } : request }
      }
      const { game, sound } = now()
      assert.equal(game.ask(1, sound), '', `${where}: ${shown(sound)} is sound`)
      for (const key of Object.keys(sound))
        for (const wrong of [null, true, false, '1', [], [1], {}, 0.5, -1, 1e9, deep()]) {
          const { game, sound } = now(),
            a = { ...sound, [key]: wrong } as Request,
            why = () => `${where}: ${shown(a)}`
          assert.doesNotThrow(() => game.ask(1, a), why())
          assert.ok(readable(game), why())
          for (let n = 0; n < 3; n++) game.step(1 / 60)
          assert.ok(readable(game), why())
        }
    }
})

test('a list deep inside another is refused wherever a guest puts it', () => {
  for (const [name, make] of Object.entries(PLACES)) {
    const r = dice(1),
      place = make(r),
      seen = new Set<string>()
    for (let n = 0; n < 4; n++)
      for (const sound of place.asks(r)) {
        const kind = (a: unknown) => (a as Act).do,
          what = `${kind(sound)} ${kind((sound as { request?: Act }).request ?? {})}`
        // The big builds are the same all through: the small one, the last, has everything in it.
        const kit = (sound as { kit?: unknown }).kit
        if (seen.has(what) || (kit && kit !== kits.at(-1))) continue
        seen.add(what)
        for (const a of everywhere(sound, deep, 6)) assert.doesNotThrow(() => act(place.sim, place.who, a as Act), name)
      }
  }
})

test('what is deeper than anything we send does not get past the door of a host', () => {
  const w = hosting('blitz-bay'),
    bo = w.join('Bo'),
    s = huddle(w.sim.football!, 'kickoff', false),
    { warn } = console,
    said: unknown[] = []
  w.beat()
  w.lately()
  console.warn = (...what: unknown[]) => said.push(what)
  const ask = (lane: string) =>
    bo.raw(`{"k":"act","n":1,"a":{"do":"football","request":{"do":"return","snap":${s.snap},"lane":${lane}}}}`)
  try {
    ask(lists(3000))
    ask(lists(DEEPEST))
    bo.raw(`{"k":${lists(3000)}}`)
    bo.raw(lists(3000))
  } finally {
    console.warn = warn
  }
  assert.deepEqual([w.lately(), said], [[], []], 'it is not answered, and nothing went wrong')
  assert.ok(w.host.guests.has(1))
  ask('1')
  assert.deepEqual([w.last('done')!.why, s.lane], ['', 1], 'and they can go on')
  w.host.close()
})

test('a build with keys, the deepest that is really sent, is well within it', () => {
  const m = { k: 'act', n: 1, a: { do: 'stamp', kit: kits.at(-1), turns: 0, at: [0, 0, 0] } }
  assert.ok(shallow(m, DEEPEST - 4))
  assert.ok(shallow(JSON.parse(lists(DEEPEST))) && !shallow(JSON.parse(lists(DEEPEST + 1))))
  assert.ok(!shallow({ a: [1, { b: deep() }] }))
})
