// Coming into a shared world and leaving it, seen from the host: what somebody is sent, in what order, and who else is told.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { startLook } from '../src/core/look.ts'
import { ASKS } from '../src/net/budget.ts'
import { VERSION, WORKS_MISMATCH, WORKS_RULES } from '../src/net/messages.ts'
import { brick, hosting, type Caller } from './ends.ts'
import { seatOf, start } from './worlds.ts'

/** So much is on its way to everybody that anything big has to wait. Whoever is here is needed to send it to. */
const fill = (w: ReturnType<typeof hosting>) => {
  const { name } = w.me
  w.me.name = 'x'.repeat(3e6)
  w.host.people()
  w.me.name = name
  w.lately()
}
const now = [1e4, 1, 0, 5000, 0, 0, 0, 0, 0]

test('a hello is answered with a welcome, and the world comes when they are ready for it', () => {
  const w = hosting(),
    bo = w.call()
  bo.say({ k: 'ready' })
  assert.deepEqual(w.lately(), [], 'nothing before the hello')
  w.greet(bo, ' Bo\n the  Builder and more ')
  assert.deepEqual(w.log, ['welcome>1'])
  const hello = w.last('welcome')!
  assert.deepEqual([hello.id, hello.name], [1, 'Bo the Builder a'])
  assert.deepEqual(hello.island, JSON.parse(JSON.stringify(w.sim.terrain.island)))
  assert.ok(!('works' in hello), 'only an island with jobs says which rules it has')
  // Loading takes a while. Until it is done nothing they say counts, and they are sent nothing.
  w.lately()
  for (const m of [now, { k: 'look', look: {} }, { k: 'act', n: 1, a: { do: 'undo' } }, { k: 'hands', v: [] }])
    bo.say(m)
  w.beat(3)
  assert.deepEqual(w.lately(), [])
  assert.deepEqual([w.host.guests.get(1)!.ready, w.sim.others.size], [false, 0])
  bo.say({ k: 'ready' })
  assert.deepEqual(w.lately(), ['start>1', '+Bo the Builder a', 'people>1'])
  assert.deepEqual([w.host.guests.get(1)!.ready, w.sim.others.get(1)?.id], [true, 1])
  w.host.close()
})

test('the game is told of somebody once they count, and before the others are', () => {
  const w = hosting()
  let found: unknown[] = []
  const push = w.log.push.bind(w.log)
  w.log.push = (...lines) => {
    if (lines[0] === '+Cy') found = [w.host.guests.get(2)?.ready, w.sim.others.has(2)]
    return push(...lines)
  }
  w.join('Bo')
  w.join('Cy')
  assert.deepEqual(found, [true, true])
  assert.deepEqual(w.log.slice(-3), ['start>2', '+Cy', 'people>1,2'])
  assert.deepEqual(
    w.last('people')!.list.map(p => [p.id, p.name]),
    [
      [0, 'Ann'],
      [1, 'Bo'],
      [2, 'Cy'],
    ],
  )
  w.host.close()
})

test('whoever is here is level with the world before somebody new is sent all of it', () => {
  const w = hosting()
  w.join('Bo')
  w.beat()
  const cy = w.call()
  w.greet(cy, 'Cy')
  const p = brick(w.sim)
  w.sim.emotes.start(0, 'dance', 1, 2)
  w.lately()
  cy.say({ k: 'ready' })
  assert.deepEqual(w.log, ['world>1', 'start>2', 'emotes>2', '+Cy', 'people>1,2'])
  assert.deepEqual(
    [w.last('world')!.patch!.parts.map(s => s.id), w.last('world')!.seen.map(s => s.type)],
    [[p.id], ['place']],
  )
  assert.ok(w.last('start')!.patch.parts.some(s => s.id === p.id))
  assert.deepEqual(w.last('emotes')!.list, [[0, { move: 'dance', yaw: 1, pitch: 0, start: 2 }]])
  // The change is not told again to either of them.
  w.lately()
  w.beat()
  assert.ok(!w.log.some(l => l.startsWith('world')), w.log.join())
  w.host.close()
})

test('the first word after somebody comes says where everybody is, for certain', () => {
  const w = hosting()
  const bo = w.join('Bo')
  bo.say(now)
  w.beat(4)
  assert.ok(w.nows().at(-1)!.drop, 'nothing but the eagle moves, and that may be left out')
  w.join('Cy')
  w.lately()
  w.beat()
  const [first] = w.nows()
  assert.deepEqual([first.to, first.drop], [[1, 2], false])
  assert.deepEqual(
    (first.m[4] as number[][]).map(p => p[0]),
    [0, 1, 2],
  )
  w.host.close()
})

test('who cannot come in is told why, once, and is shut out a moment later', () => {
  const w = hosting('rivet-works'),
    tries: [object, RegExp][] = [
      [{ version: VERSION - 1 }, /different versions/],
      [{ version: undefined }, /different versions/],
      // An older game has older rules as well, and the first reason is the one to do something about.
      [{ version: VERSION - 1, works: 0 }, /different versions/],
      [{ works: WORKS_RULES + 1 }, new RegExp(WORKS_MISMATCH)],
    ]
  for (const [more, why] of tries) {
    const c = w.call()
    w.greet(c, 'Bo', more)
    assert.deepEqual(w.log, [`no>${c.n}`])
    assert.match(w.last('no')!.why, why)
    w.greet(c, 'Bo')
    c.say({ k: 'ready' })
    assert.equal(w.log.length, 1, 'a second try on the same line is not heard')
    w.beat(29)
    assert.equal(w.log.length, 1)
    w.beat(2)
    assert.deepEqual(w.lately(), [`no>${c.n}`, `closed ${c.n}`], 'and it is not held against them')
  }
  assert.equal(w.host.guests.size, 0)
  const cy = w.call()
  w.greet(cy, 'Cy')
  assert.equal(w.last('welcome')!.works, WORKS_RULES)
  w.host.close()
})

test('a world takes three guests, and somebody who is still loading has a place', () => {
  const w = hosting()
  const bo = w.join('Bo')
  for (const name of ['Cy', 'Di']) w.greet(w.call(), name)
  w.lately()
  const ed = w.call()
  w.greet(ed, 'Ed')
  assert.match(w.last('no')!.why, /full/)
  // The lowest number that is free goes to whoever comes next.
  bo.wire.closed()
  const flo = w.call()
  w.greet(flo, 'Flo')
  assert.equal(w.last('welcome')!.id, 1)
  w.host.close()
})

test('somebody without a name gets one, and a name that is taken gets a number', () => {
  const w = hosting(),
    called = (name: unknown) => {
      const c = w.call()
      w.greet(c, name as string)
      return w.last('welcome')!.name
    }
  assert.equal(called(''), 'Player 2')
  assert.equal(called('ANN'), 'ANN 2')
  assert.equal(called('ann'), 'ann 3')
  w.host.close()
  const v = hosting()
  v.me.name = 'Sixteen letters!'
  v.greet(v.call(), 'Sixteen letters!')
  assert.equal(v.last('welcome')!.name, 'Sixteen lette 2')
  v.host.close()
})

test('saying hello again while loading is answered again, but not without end', () => {
  const w = hosting(),
    bo = w.join('Bo'),
    cy = w.call()
  w.greet(cy, 'Cy')
  w.greet(cy, 'Somebody else')
  assert.deepEqual([w.last('welcome')!.name, w.host.guests.size], ['Cy', 2], 'who they are stays as it was')
  w.lately()
  for (let i = 0; i < 20; i++) w.greet(cy, 'Cy')
  const answers = w.lately()
  assert.ok(answers.length > 2 && answers.length < 10, `${answers.length} answers to 20`)
  assert.ok(answers.every(l => l === 'welcome>2'))
  for (let i = 0; i < ASKS.most; i++) w.greet(cy, 'Cy')
  // They never were here, so the others hear nothing of it.
  assert.deepEqual(w.lately(), ['barred 2', 'closed 2'])
  assert.deepEqual([...w.host.guests.keys()], [1])
  w.greet(bo, 'Bo')
  bo.say({ k: 'ready' })
  assert.deepEqual(w.lately(), [], 'and whoever is in needs neither')
  w.host.close()
})

test('whoever never says that they are ready loses the place, and only then', () => {
  const w = hosting()
  const silent = w.call(),
    slow = w.call()
  w.greet(slow, 'Slow')
  w.lately()
  w.beat(30 * 15 - 2)
  assert.deepEqual(w.lately(), [])
  w.beat(4)
  assert.deepEqual(w.lately(), [`late ${silent.n}`, `closed ${silent.n}`])
  w.beat(30 * 105 - 8)
  assert.deepEqual(w.lately(), [])
  w.beat(10)
  assert.deepEqual(w.lately(), [`late ${slow.n}`, `closed ${slow.n}`])
  assert.equal(w.host.guests.size, 0)
  // Those who went by themselves meanwhile are not waited for, nor is anybody who came in.
  const gone = w.call()
  gone.wire.closed()
  w.join('Bo')
  w.lately()
  w.beat(30 * 130)
  assert.ok(!w.log.some(l => /late|closed/.test(l)))
  w.host.close()
})

test('when somebody goes the game is told and then the others, once', () => {
  const w = hosting(),
    [bo, cy] = ['Bo', 'Cy'].map(w.join)
  w.sim.emotes.start(1, 'dance', 0, 0)
  w.lately()
  bo.wire.closed()
  assert.deepEqual(w.lately(), ['closed 1', '-Bo', 'people>2'])
  assert.deepEqual([w.sim.others.has(1), w.sim.emotes.playing.size], [false, 0])
  bo.wire.closed()
  assert.deepEqual(w.lately(), [])
  // Somebody who is still loading was never here.
  const di = w.call()
  w.greet(di, 'Di')
  w.lately()
  di.wire.closed()
  assert.deepEqual(w.lately(), ['closed 3'])
  // One who is sent away is kept out as well, before the line is closed.
  w.host.remove(2)
  assert.deepEqual(w.lately(), ['barred 2', 'closed 2', '-Cy'])
  w.host.remove(2)
  cy.wire.closed()
  assert.deepEqual(w.lately(), [])
  w.host.close()
})

test('whoever was sent away is not listened to any more, whatever still comes down their line', () => {
  const w = hosting('island', sim => start({ sim } as never)),
    [bo] = ['Bo', 'Cy'].map(w.join),
    di = w.call()
  w.greet(di, 'Di')
  const seat = seatOf(w.sim)
  w.host.remove(1)
  w.host.remove(3)
  w.lately()
  for (const c of [bo, di]) {
    w.greet(c, 'Bo')
    for (const m of [{ k: 'ready' }, { k: 'look', look: startLook() }, { k: 'act', n: 1, a: { do: 'undo' } }]) c.say(m)
    c.say([1e4, 128, seat.id])
    c.wire.gap()
  }
  assert.deepEqual(w.lately(), [], 'nothing is sent, and nothing is told to the game')
  assert.deepEqual([w.host.guests.size, w.sim.others.has(1)], [1, false])
  w.host.close()
})

test('what somebody missed cannot be told, so they are sent the whole world again and stay who they are', () => {
  const w = hosting('island', sim => start({ sim } as never)),
    [bo] = ['Bo', 'Cy'].map(w.join),
    di = w.call()
  w.beat()
  w.greet(di, 'Di')
  w.lately()
  di.wire.gap()
  assert.deepEqual(w.lately(), [], 'whoever is still loading has missed nothing')
  brick(w.sim)
  bo.wire.gap()
  assert.deepEqual(w.lately(), ['world>1,2', 'start>1', 'people>1,2'])
  const other = w.sim.others.get(1)
  bo.wire.gap()
  assert.equal(w.sim.others.get(1), other)
  assert.deepEqual(w.lately(), ['start>1', 'people>1,2'])
  w.beat()
  assert.ok(!w.nows()[0].drop, 'and where everybody is comes for certain')
  w.host.close()
})

test('while the line is full nobody is let in and no change is told, and all of it comes in turn', () => {
  const w = hosting()
  w.join('Bo')
  w.beat()
  fill(w)
  const waiting: Caller[] = ['Cy', 'Di'].map(name => {
    const c = w.call()
    w.greet(c, name)
    return c
  })
  w.lately()
  for (const c of [...waiting, ...waiting]) c.say({ k: 'ready' })
  brick(w.sim)
  w.sim.emotes.start(0, 'wave', 0, 0)
  w.beat(10)
  assert.deepEqual(w.lately(), ['emotes>1'], 'only what is small')
  // One of them goes before there is room.
  waiting[0].wire.closed()
  assert.deepEqual(w.lately(), ['closed 2'])
  for (let i = 0; i < 100 && !w.log.length; i++) w.beat()
  assert.deepEqual(w.log.slice(0, 5), ['world>1', 'start>3', 'emotes>3', '+Di', 'people>1,3'])
  w.beat(10)
  assert.ok(!w.nows()[0].drop, 'and then where everybody is')
  w.host.close()
})

test('what happened while nobody was here is not news to whoever comes', () => {
  const w = hosting()
  brick(w.sim)
  w.beat()
  w.join('Bo')
  w.beat()
  assert.ok(!w.log.some(l => l.startsWith('world')), w.log.join())
  assert.equal(w.last('start')!.patch.parts.length, 1)
  w.host.close()
})

test('closing a world ends every line, and what happens there afterwards is nobody’s business', () => {
  const w = hosting(),
    listening = w.sim.build.listeners.length
  w.join('Bo')
  w.greet(w.call(), 'Cy')
  w.call()
  w.lately()
  w.host.close()
  assert.equal(w.log[0], 'door closed', 'so that nobody comes in meanwhile')
  assert.deepEqual([...new Set(w.log.filter(l => /^closed/.test(l)))].sort(), ['closed 1', 'closed 2', 'closed 3'])
  assert.deepEqual(
    w.log.filter(l => /^-/.test(l)),
    ['-Bo'],
  )
  assert.deepEqual([w.host.guests.size, w.sim.others.size], [0, 0])
  assert.equal(w.sim.build.listeners.length, listening - 1)
})

test('where somebody arrives is open ground beside the owner, and says how the world is', () => {
  const w = hosting('desert')
  w.sim.time = 12.5
  w.sim.build.rules.clips = false
  w.join('Bo')
  const s = w.last('start')!,
    { x, z } = w.sim.character.pos
  assert.ok(Math.hypot(s.at[0] - x, s.at[2] - z) < 13)
  assert.deepEqual([s.t, s.clips, s.worms.length], [12.5, false, w.sim.worms.list.length])
  assert.ok(s.worms.every((l, i) => Math.abs(l[0] - w.sim.worms.list[i].s) < 0.001))
  w.host.close()
})
