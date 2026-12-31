// What a host tells its guests by itself: how often, in what order, and which of it may be left out for somebody who is behind.
// A new kind of report gets a test here.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Vector3 } from 'three'
import type { Sim } from '../src/core/sim.ts'
import { IDLE } from '../src/core/vehicle.ts'
import { RATE } from '../src/net/messages.ts'
import { brick, hosting, still } from './ends.ts'
import { seatOf, start } from './worlds.ts'

/** A world with a guest in it who has heard the first word about where everything is, and nothing in it that moves by itself. */
function calm(island = 'island', ready?: (sim: Sim) => void) {
  const w = hosting(island, sim => {
    ready?.(sim)
    sim.eagles.list.length = 0
  })
  w.join('Bo')
  w.beat(20)
  w.lately()
  /** The next words about where things are, one for each time that they are due, or null when there was none. */
  const words = (times: number, each?: (i: number) => void) =>
    Array.from({ length: times }, (_, i) => {
      each?.(i)
      w.lately()
      w.beat()
      return w.nows()[0] ?? null
    })
  return { ...w, words }
}
type Word = { m: unknown } | null
const row = (s: Word, at: number) => ((s?.m as unknown[] | undefined)?.[at] || []) as number[][]

test('positions go out thirty times a second, however often the screen is drawn', () => {
  const w = hosting()
  w.join('Bo')
  w.beat()
  for (const [frames, dt] of [
    [120, 1 / 120],
    [60, 1 / 60],
    [30, 1 / 30],
  ]) {
    w.lately()
    for (let i = 0; i < frames; i++) w.host.tick(dt)
    assert.ok(Math.abs(w.nows().length - RATE) <= 1, `${w.nows().length} in a second of ${frames} frames`)
  }
  // A page that was asleep does not make up for it.
  w.lately()
  w.host.tick(5)
  assert.equal(w.nows().length, 1)
  w.host.close()
})

test('changes come before gestures, and where things are comes last', () => {
  const w = hosting()
  w.join('Bo')
  w.beat(3)
  w.lately()
  brick(w.sim, 3)
  w.sim.emotes.start(0, 'wave', 0.5, 1)
  w.beat()
  assert.deepEqual(w.log, ['world>1', 'emotes>1', 'now>1'])
  assert.deepEqual(
    w.sent.map(s => s.drop),
    [false, false, true],
  )
  // Each of them once.
  w.lately()
  w.beat()
  assert.deepEqual(w.log, ['now>1'])
  w.sim.emotes.stop(0)
  w.beat()
  assert.deepEqual(w.last('emotes')!.list, [], 'that one is over is told as well')
  w.host.close()
})

test('what happens is told with the change it made, and too much of it is not kept', () => {
  const w = calm(),
    at = new Vector3(1.23456, 2, 3)
  w.sim.build.emit({ type: 'impact', pos: at, impulse: 300 })
  w.beat()
  assert.equal(w.last('world'), undefined, 'a tap is not worth telling')
  for (let i = 0; i < 100; i++) w.sim.build.emit({ type: 'impact', pos: at, impulse: 400.4 + i })
  w.beat()
  const { patch, seen } = w.last('world')!
  assert.equal(patch, null)
  assert.ok(seen.length >= 40 && seen.length < 100, `${seen.length} of 100`)
  assert.deepEqual(seen[0], { type: 'impact', by: 0, pos: [1.235, 2, 3], force: 400 })
  w.host.close()
})

test('a build that moves is told of each time, and where it comes to rest once more for certain', () => {
  const w = calm('island', sim => {
      brick(sim, 3, true)
    }),
    [g] = [...w.sim.build.groups].filter(o => !o.fixed)
  assert.ok(g, 'something loose')
  const moving = w.words(3, i => g.body.setTranslation({ x: i + 1, y: 40, z: 0.5 }, true))
  assert.deepEqual(
    moving.map(s => [s.drop, (s.m[1] as number[])[0], (s.m[1] as number[])[1], (s.m[1] as number[]).length]),
    [1, 2, 3].map(x => [true, g.id, x * 1000, 8]),
  )
  const [rest, ...quiet] = w.words(3)
  assert.deepEqual([rest.drop, rest.m[1]], [false, moving[2].m[1]])
  assert.deepEqual(quiet, [null, null])
  w.host.close()
})

test('when nothing moves only the time is told, a few times a second', () => {
  const w = calm(),
    words = w.words(32).filter(s => s !== null)
  assert.ok(words.length >= 3 && words.length <= 5, `${words.length} in a second`)
  assert.ok(words.every(s => s.drop && (s.m as unknown[]).length === 1))
  assert.ok(Math.abs((words.at(-1)!.m as number[])[0] - w.sim.time * 1e4) < 1e4)
  w.host.close()
})

test('a machine that somebody works is told of at once, and that it stands still again for certain', () => {
  const w = calm('island', sim => start({ sim } as never)),
    m = w.sim.vehicles.machineOf(seatOf(w.sim))!,
    id = m.frameLink.part.id
  m.occupied = true
  const [first, again, ...quiet] = w.words(6)
  assert.deepEqual([row(first, 2)[0][0], row(first, 2)[0][1] & 1], [id, 1])
  assert.deepEqual([again.drop, row(again, 2)], [false, row(first, 2)], 'and once more for certain when it is the same')
  assert.ok(quiet.every(s => !row(s, 2).length))
  // How fast it goes is told every other time, what its driver does at once.
  const speeding = w.words(6, i => (m.speed = i + 1)).filter(s => row(s, 2).length)
  assert.equal(speeding.length, 3)
  w.words(4)
  for (const throttle of [0.5, 1, 0.5]) {
    const [s] = w.words(1, () => (m.controls = { ...IDLE, throttle }))
    assert.equal(row(s, 2)[0]?.[6], throttle * 100)
  }
  w.words(4)
  m.occupied = false
  const [last, after] = w.words(2)
  assert.deepEqual([last.drop, row(last, 2)[0][1] & 1], [false, 0])
  assert.ok(!row(after, 2).length)
  w.host.close()
})

test('somebody who moves is told of each time, and one who sits down or stops for certain', () => {
  const w = calm()
  const walk = w.words(2, i => (w.me.stance = still(i + 1)))
  assert.deepEqual(
    walk.map(s => [s.drop, row(s, 4)[0].slice(0, 3)]),
    [1, 2].map(x => [true, [0, 1, x * 1000]]),
  )
  const [stopped, after] = w.words(2)
  assert.deepEqual([stopped.drop, row(stopped, 4)[0][2]], [false, 2000])
  assert.ok(!row(after, 4).length)
  const [sat] = w.words(1, () => (w.me.stance = { ...still(), seat: 9 }))
  assert.deepEqual([sat.drop, row(sat, 4)], [false, [[0, 128, 9]]])
  w.host.close()
})

test('a worm in the deep is told of now and then, one that is up each time, and that it comes up for certain', () => {
  const w = calm('desert'),
    [worm, ...others] = w.sim.worms.list,
    about = (s: Word) => row(s, 3).map(r => r[0])
  assert.ok(others.length, 'the desert has more than one')
  const deep = w.words(9).map(about)
  assert.equal(deep.filter(a => a.includes(0)).length, 3)
  worm.out = 2
  const up = w.words(4)
  assert.ok(up.every(s => about(s).includes(0)))
  assert.deepEqual(
    up.map(s => s.drop),
    [false, true, true, true],
  )
  worm.out = -1
  const [down] = w.words(1)
  assert.deepEqual([down.drop, row(down, 3).find(r => r[0] === 0)![6]], [false, -1])
  w.host.close()
})

test('the eagle is told of every time, because it is never still', () => {
  const w = hosting()
  w.join('Bo')
  w.beat(3)
  w.lately()
  w.beat(5)
  assert.equal(w.nows().length, 5)
  for (const s of w.nows()) assert.deepEqual([s.drop, s.m.slice(1, 5), row(s, 5)[0].length], [true, [0, 0, 0, 0], 8])
  w.host.close()
})

test('when the line is slow positions wait and everything else goes', () => {
  const w = hosting()
  let slow = true
  w.door.busy = () => slow
  w.join('Bo')
  w.lately()
  brick(w.sim, 3)
  w.sim.emotes.start(0, 'wave', 0.5, 1)
  w.beat(3)
  assert.deepEqual(w.lately(), ['world>1', 'emotes>1'])
  slow = false
  w.beat()
  assert.deepEqual(w.log, ['now>1'])
  assert.ok(!w.nows()[0].drop, 'and the first word is still for certain')
  w.host.close()
})

test('without a way to send to all at once each of them is sent the same', () => {
  const w = hosting()
  for (const name of ['Bo', 'Cy']) w.join(name)
  delete w.door.all
  w.beat()
  assert.deepEqual(w.log.slice(-2), ['now>1', 'now>2'])
  assert.deepEqual(w.nows().at(-1)!.m, w.nows().at(-2)!.m)
  w.host.close()
})

test('a battle: how it stands may be left out, what has happened may not', () => {
  const w = hosting('training-ground')
  w.join('Bo')
  assert.deepEqual([w.last('start')!.fight!.h.length, w.last('start')!.place!.player], [w.sim.battle!.heroes.length, 1])
  w.beat(4)
  w.lately()
  brick(w.sim, 3)
  w.sim.battle!.news.push({ type: 'boom', at: new Vector3(), r: 2 })
  w.beat(2)
  const fights = w.sent.filter(s => 'k' in s.m && s.m.k === 'fight')
  assert.equal(fights.length, 1, 'half as often as positions')
  assert.ok(fights[0].drop)
  const about = w.log.filter(l => !l.startsWith('now'))
  assert.deepEqual(about, ['world>1', 'fight>1', 'tales>1'])
  const tales = w.last('tales')!
  assert.deepEqual([tales.t, tales.list.map(t => t.type)], [w.last('fight')!.s.t, ['boom']])
  assert.ok(!w.sent.some(s => s.drop && 'k' in s.m && s.m.k === 'tales'))
  assert.ok(
    w.nows().every(s => !row(s, 4).length),
    'heroes stand in the word about the battle',
  )
  w.lately()
  w.beat(6)
  assert.ok(!w.log.some(l => l.startsWith('tales')), 'each is told once')
  w.host.close()
})

test('a match: the score goes when it is news, and somebody who has just come is told no old news', () => {
  const w = hosting('siege-isles'),
    bo = w.join('Bo'),
    m = w.sim.match!
  assert.deepEqual(w.last('start')!.match!.e, [])
  assert.deepEqual([m.of(1)!.name, w.last('start')!.match!.n[0]], ['Bo', 'Ann'])
  w.beat(10)
  w.lately()
  w.beat(60)
  assert.equal(w.last('match'), undefined, 'nothing has changed')
  m.of(1)!.points = 5
  brick(w.sim, 3)
  w.beat(10)
  const about = w.log.filter(l => !l.startsWith('now'))
  assert.deepEqual(about, ['world>1', 'match>1'])
  assert.equal(w.last('match')!.s.p[m.of(1)!.n][2], 5)
  // Something that happens is told at the very next chance.
  w.lately()
  m.news.push({ type: 'phase' })
  w.beat()
  assert.equal(w.last('match')!.s.e.length, 1)
  bo.wire.closed()
  assert.ok(
    m.places.every(p => p.id !== 1),
    'and a bot has the place back',
  )
  w.host.close()
})

test('football: each guest is sent a board of their own, and nothing of the rest', () => {
  const w = hosting('blitz-bay'),
    game = w.sim.football!
  for (const name of ['Bo', 'Cy']) w.join(name)
  assert.ok(w.last('start')!.football)
  assert.equal(w.sim.others.size, 0)
  w.beat(3)
  w.lately()
  w.beat(10)
  assert.deepEqual(w.lately(), [], 'nothing changes while teams are picked')
  assert.equal(game.ask(0, { do: 'kickoff' }), '')
  w.sim.emotes.start(0, 'wave', 0, 0)
  w.beat()
  assert.deepEqual(w.log, ['football>1', 'football>2'])
  assert.ok(w.sent.every(s => !s.drop))
  w.lately()
  game.field.phase = 'live'
  w.beat(3)
  assert.deepEqual(
    w.sent.map(s => s.drop),
    Array(6).fill(true),
    'while the ball is in play the next one is as good',
  )
  w.host.close()
})

test('jobs: the crane before the benches, the benches before the world', () => {
  const w = hosting('rivet-works'),
    lab = w.sim.engineering!
  w.join('Bo')
  assert.ok(w.last('start')!.engineering && w.last('start')!.freight)
  w.beat(3)
  w.lately()
  w.beat(3)
  assert.ok(!w.log.some(l => /workshop|dispatch/.test(l)), 'nothing has changed')
  w.lately()
  lab.freight.version++
  lab.benches.get('delivery')!.version++
  brick(w.sim, 3)
  w.beat()
  assert.deepEqual(
    w.log.filter(l => !l.startsWith('now')),
    ['dispatch>1', 'workshop>1', 'world>1'],
  )
  assert.deepEqual(
    w.last('workshop')!.s.map(([job]) => job),
    ['delivery'],
  )
  assert.ok(
    w.sent.every(s => !s.drop || Array.isArray(s.m)),
    'what was changed at a bench goes for certain',
  )
  // A test drive is told step by step. That it began goes for certain, and one step may be left out for the next.
  const cart = lab.benches.get('delivery')!,
    visit = { do: 'workshop', job: 'delivery' } as const
  cart.design = [0, 0, 1, -6, 0, 1, 0, 1, 6, 0, 1, 0, 1, 10, 0, 2, 0, 4, 10, 0]
  assert.equal(lab.ask(0, { ...visit, action: 'join' }), '')
  assert.equal(lab.ask(0, { ...visit, action: 'test', version: cart.version }), '')
  w.lately()
  for (let i = 0; i < 3; i++) {
    lab.step()
    w.beat()
  }
  assert.deepEqual(
    w.sent.filter(s => !Array.isArray(s.m) && s.m.k === 'workshop').map(s => s.drop),
    [false, true, true],
  )
  w.host.close()
})

test('the owner’s new name reaches everybody', () => {
  const w = hosting()
  w.join('Bo')
  w.lately()
  w.me.name = 'Anna'
  w.host.people()
  assert.deepEqual([w.log, w.last('people')!.list[0].name], [['people>1'], 'Anna'])
  w.host.close()
  const alone = hosting()
  alone.host.people()
  assert.deepEqual(alone.log, [], 'with nobody here nothing is said')
  alone.host.close()
})
