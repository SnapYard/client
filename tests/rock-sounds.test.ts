// What is heard of a boulder: its landing, its bounces and what it strikes, and nothing of its rolling: src/game/knocks.ts.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Vector3 } from 'three'
import type { Match } from '../src/core/match.ts'
import { BOULDER, type Siege } from '../src/core/siege.ts'
import type { Sim } from '../src/core/sim.ts'
import { BOUNCE, FALL, Knocks, QUIET, rockKnock, STRIKE } from '../src/game/knocks.ts'
import { run } from './help.ts'
import { phase, start } from './sieges.ts'
import { world } from './worlds.ts'

/** The landing and three bounces: a rock is gone after 7 seconds, and of 44 shots measured none was heard more often. */
const MOST = 4

interface Knock {
  time: number
  impulse: number
  loud: number
}
/** Every knock in a world from now on, and how much of each is heard. */
function listen(sim: Sim) {
  const knocks = new Knocks(),
    all: Knock[] = []
  sim.build.listeners.push(e => {
    if (e.type === 'impact') all.push({ time: sim.time, impulse: e.impulse, loud: knocks.heard(sim, e.pos, e.impulse) })
  })
  return all
}
const voiced = (all: Knock[]) => all.filter(k => k.loud > 0)
const text = (all: Knock[]) => all.map(k => `${k.time.toFixed(2)}: ${k.loud.toFixed(0)}`).join(', ')
/** Only the first catapult is loaded, and the bots leave theirs alone. */
function hold(m: Match) {
  const { guns } = m.rules as Siege
  for (const g of guns) g.wait = 99
  guns[0].wait = 0
}
/** A match that has begun. */
function begun() {
  const s = start()
  // The bots build by this count: always the same forts here.
  Object.assign(s.m, { forts: 0 })
  s.m.ready(0)
  s.m.ready(0)
  for (let i = 0; i < 40 * 120 && phase(s.sim) === 'build'; i++) s.sim.step()
  assert.equal(s.m.phase, 'play')
  hold(s.m)
  return s
}
/** Shots that come down on the open ground of the first plot: how far they are turned from its front, how steep and how hard. */
const SHOTS = { flat: [1.9, 0, 0], back: [2.6, -0.1, 0.1], lob: [1.9, 1.3, 0.25], short: [2.2, 0.6, 0.02] }

for (const [name, [turn, pitch, power]] of Object.entries(SHOTS))
  test(`a boulder that rolls after a ${name} shot is heard at most ${MOST} times`, () => {
    const { sim, siege, me } = begun(),
      all = listen(sim)
    assert.ok(siege.fire(me, me.facing + turn, pitch, power))
    run(sim, 8)
    const [first, ...rest] = voiced(all)
    assert.ok(all.length >= 10, `it knocked ${all.length} times`)
    assert.equal(first, all[0])
    assert.equal(first.loud, first.impulse, 'the landing is heard in full')
    assert.ok(rest.length < MOST, text(voiced(all)))
    for (const k of rest) assert.equal(k.loud, k.impulse * BOUNCE, 'a bounce is quieter')
  })

test('a boulder that rolls into a wall or a frog is heard in full, and its rolling is not', () => {
  for (const what of ['wall', 'frog']) {
    const { sim, m, siege, me, put } = start()
    m.ready(0)
    if (what === 'wall')
      for (const y of [0, 3, 6]) for (const z of [-2, 0, 2]) assert.equal(put('brick-2x4', 6, y, z).why, '')
    const to = what === 'wall' ? 6 * 0.35 : 0,
      all = listen(sim),
      from = new Vector3(me.at.x + to - 3.5, me.at.y + 0.43, me.at.z)
    assert.ok(siege.frogs[0])
    sim.build.toss(BOULDER, 0, from, new Vector3(6, 0, 0))
    run(sim, 3)
    const loud = voiced(all)
    assert.ok(loud.length >= 1 && loud.length <= 2, `${what}: ${text(loud)}`)
    assert.ok(loud[0].impulse >= STRIKE)
    assert.equal(loud[0].loud, loud[0].impulse, what)
    assert.equal(loud[0].impulse, Math.max(...all.map(k => k.impulse)), `${what}: the strike is the hardest knock`)
  }
})

test('a boulder that is set down and lies there is not heard', () => {
  const { sim, m, me } = start()
  m.ready(0)
  const all = listen(sim)
  sim.build.toss(BOULDER, 0, new Vector3(me.at.x + 3, me.at.y + 0.43, me.at.z), new Vector3())
  run(sim, 5)
  assert.deepEqual(voiced(all), [])
})

test('a friend hears the same of a boulder as its host, by what friends are told now', async () => {
  for (const [turn, pitch, power] of [SHOTS.flat, SHOTS.short]) {
    const w = await world(1, 'siege-isles'),
      [bo] = w.players,
      m = w.h.sim.match!,
      siege = m.rules as Siege
    m.ready(0)
    m.ready(bo.net.id)
    m.ready(0)
    m.ready(bo.net.id)
    for (let i = 0; i < 60 && m.phase === 'build'; i++) w.run(1)
    assert.equal(m.phase, 'play')
    w.run(0.5)
    hold(m)
    const host = listen(w.h.sim),
      friend = listen(bo.sim)
    assert.ok(siege.fire(m.places[0], m.places[0].facing + turn, pitch, power))
    w.run(8)
    assert.ok(friend.length >= 8, `they were told of ${friend.length} knocks`)
    const round = (all: Knock[]) => voiced(all).map(k => Math.round(k.loud / 10))
    assert.deepEqual(round(friend), round(host), `${text(voiced(friend))} and ${text(voiced(host))}`)
  }
})

test('a rock is heard to fall after a silence, and to strike what is in its way at once', () => {
  const rolling = { last: 10, struck: -Infinity }
  assert.equal(rockKnock(undefined, 10, 5000, 'ground'), 5000)
  assert.equal(rockKnock(undefined, 10, FALL - 1, 'ground'), 0)
  assert.equal(rockKnock(rolling, 10 + QUIET / 2, 1700, 'ground'), 0)
  assert.equal(rockKnock(rolling, 10 + QUIET / 2, 1700, 'floor'), 0)
  assert.equal(rockKnock(rolling, 10.5, 1700, 'ground'), 1700 * BOUNCE)
  assert.equal(rockKnock(rolling, 10.5, 1700, 'floor'), 1700)
  assert.equal(rockKnock(rolling, 10.5, 140, 'ground'), 0)
  assert.equal(rockKnock(rolling, 10.01, STRIKE, 'wall'), STRIKE)
  assert.equal(rockKnock({ last: 10, struck: 10 }, 10.01, STRIKE, 'wall'), 0, 'one strike is told of for several steps')
})

test('without a rock near, a weight at rest is heard once and every blow as before', () => {
  const { sim } = start(),
    knocks = new Knocks(),
    at = new Vector3(300, 5, 0),
    heard = (impulse: number, after = 1 / 120, pos = at) => {
      sim.time += after
      return knocks.heard(sim, pos, impulse)
    }
  assert.equal(heard(142), 142)
  for (let i = 0; i < 600; i++) assert.equal(heard(142), 0)
  assert.equal(heard(900), 900, 'something falls on it')
  assert.equal(heard(400, 1 / 120, new Vector3(301, 5, 0)), 400, 'a blow somewhere else')
  assert.equal(heard(900, 0.35), 900, 'a blow after a silence')
})
