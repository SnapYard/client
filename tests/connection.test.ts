import assert from 'node:assert/strict'
import { test } from 'node:test'
import RAPIER from '@dimforge/rapier3d-compat'
import { Vector3 } from 'three'
import type { Act } from '../src/core/act.ts'
import { OUTFITS, startLook, tidy } from '../src/core/look.ts'
import { IDLE } from '../src/core/vehicle.ts'
import { PIECES } from '../src/net/budget.ts'
import { hearTale } from '../src/net/battle.ts'
import { isPatch, isStance, unpackStance, VERSION, WORLD } from '../src/net/messages.ts'
import { pair, type Door } from '../src/net/wire.ts'
import { world, facts, same, drop, start, seatOf } from './worlds.ts'

await RAPIER.init()

test('nonsense from a guest changes nothing', async () => {
  const w = await world(1, 'island', 0, start),
    [bo] = w.players,
    n = w.h.sim.build.parts.size,
    good = drop(bo.sim, 'brick-2x4', -5, 5) as Extract<Act, { do: 'place' }>,
    id = [...w.h.sim.build.parts.keys()][0]
  const bad: unknown[] = [
    null,
    5,
    {},
    { do: 'explode' },
    { ...good, def: 'nothing' },
    { ...good, color: 999 },
    { ...good, pos: [NaN, 0, 0] },
    { ...good, pos: [900, 3, 0], clip: 'ground' },
    { ...good, pos: [good.pos[0], good.pos[1] + 9, good.pos[2]], clip: 'ground' },
    { ...good, quat: [1, 1, 1, 1] },
    { ...good, group: 77777 },
    { do: 'remove', id: -4 },
    { do: 'press', seat: id, n: 2 },
    { do: 'flip', seat: id },
    { do: 'move', id, by: [50, 0, 0] },
    { do: 'stamp', kit: { parts: [], edges: [] }, turns: 0, at: [0, 0, 0] },
    { do: 'stamp', kit: null, turns: 0, at: [0, 0, 0] },
    { do: 'channel', id, n: 99 },
    { do: 'release', at: 'x' },
  ]
  const warn = console.warn
  console.warn = () => {}
  for (const a of bad) assert.notEqual(await w.ask(bo, a as Act), '', JSON.stringify(a))
  console.warn = warn
  assert.equal(w.h.sim.build.parts.size, n)
  same(w.h.sim, bo.sim)
  assert.equal(await w.ask(bo, good), '')
  assert.equal(
    [
      null,
      {},
      { p: [0, 0], v: [0, 0, 0], yaw: 0 },
      { p: [0, NaN, 0], v: [0, 0, 0], yaw: 0 },
      { p: [0, 1, 0], v: [0, 0, 0], yaw: 0, controls: { throttle: 50, steer: 0, turn: 0, on: 0 } },
    ].some(isStance),
    false,
  )
  assert.equal(
    [
      null,
      [],
      [0, 1, 2],
      [-1, 0, 0, 0, 0, 0, 0, 0],
      [128],
      [128 | 1024, 1, 0, 5000, 0, 0],
      [0, 9e9, 0, 0, 0, 0, 0, 0],
      [512, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 2000, 2000],
    ].some(x => unpackStance(x) !== null),
    false,
  )
})
test('four players at most, and everyone hears when the world closes', async () => {
  const w = await world(3)
  await assert.rejects(w.join('Ed'), /full/)
  w.host.close()
  assert.ok(w.players.every(p => p.news.at(-1) === 'over'))
  assert.equal(w.h.sim.others.size, 0)
  w.h.sim.step()
})
test('after a dropped connection everything matches again', async () => {
  const w = await world(2, 'island', 3, start),
    [bo, cy] = w.players,
    { build } = w.h.sim,
    car = seatOf(w.h.sim),
    flyer = seatOf(w.h.sim, true)
  assert.equal(await w.ask(bo, drop(bo.sim, 'brick-2x4', -5, 5)), '')
  w.cuts[0](true)
  let why = ''
  void bo.net.ask({ do: 'undo' }).then(s => {
    why = s
  })
  bo.sim.character.teleport(new Vector3(-8, bo.sim.terrain.heightAt(-8, 2), 2))
  // While Bo hears nothing: a piece comes, a piece goes, the car drops and drives off, and somebody else arrives.
  assert.equal(await w.ask(cy, drop(cy.sim, 'brick-2x2', -7, 8)), '')
  build.remove([...build.parts.values()].at(-2)!)
  build.release(car.links[0])
  w.h.sim.character.sit(car)
  w.h.seat = car
  w.h.controls = { ...IDLE, throttle: 1 }
  await w.join('Di')
  w.run(1.5)
  w.h.controls = { ...IDLE, brake: true }
  assert.notDeepEqual(facts(bo.sim), facts(w.h.sim))
  w.cuts[0](false)
  w.run(0.5)
  await null
  assert.deepEqual(facts(bo.sim), facts(w.h.sim))
  w.run(2.5)
  same(w.h.sim, bo.sim)
  same(w.h.sim, cy.sim)
  assert.match(why, /dropped/)
  assert.deepEqual(
    [bo.news, w.h.news],
    [
      ['+Ann', '+Cy', '+Di'],
      ['+Bo', '+Cy', '+Di'],
    ],
  )
  assert.ok(w.h.sim.others.get(1)!.pos.distanceTo(bo.sim.character.pos) < 0.1, 'and Bo stands where they walked to')
  assert.equal(await w.ask(bo, { do: 'release', at: [flyer.id, 0] }), '')
  w.run(2)
  same(w.h.sim, bo.sim, 0.1)
})
test('two people with one name are told apart', async () => {
  const w = await world(1),
    other = await w.join('bo'),
    ann = await w.join('Ann')
  assert.deepEqual(
    [other, ann].map(p => w.host.guests.get(p.net.id)!.who.name),
    ['bo 2', 'Ann 2'],
  )
})
test('a quiet caller that never finishes joining is dropped so it cannot hold a place', async () => {
  const w = await world(0)
  const line = pair(0)
  let closed = false
  line.b.closed = () => {
    closed = true
  }
  // Connect straight to the host's door without sending hi.
  ;(w.host as unknown as { door: Door }).door.answer(line.a)
  w.run(16)
  assert.equal(closed, true, 'silent wire timed out and closed')
})
test('whoever takes a place and never arrives is told of as that, and whoever was told why they cannot come in is not', async () => {
  const w = await world(0),
    door = (w.host as unknown as { door: Door }).door,
    late: string[] = [],
    lines = ['silent', 'never ready', 'turned away'].map(name => {
      const line = pair(0)
      line.a.late = () => late.push(name)
      door.answer(line.a)
      return line
    }),
    hi = (version: number) => JSON.stringify({ k: 'hi', version, name: 'Slow', look: startLook() })
  lines[1].b.send(hi(VERSION))
  lines[2].b.send(hi(-1))
  for (const l of lines) l.carry()
  w.run(16)
  assert.deepEqual(late, ['silent'])
  w.run(106)
  assert.deepEqual(late, ['silent', 'never ready'])
})
test('what it costs to send', async t => {
  const w = await world(3, 'island', 3, start)
  for (const p of w.players.slice(0, 2)) {
    const s = seatOf(p.sim, p === w.players[1])
    await w.ask(p, { do: 'release', at: [s.id, 0] })
    p.sim.character.sit(s)
    p.seat = s
    p.controls = { ...IDLE, throttle: 0.5, steer: 0.4 }
  }
  const from = w.host.sent
  w.run(5)
  const each = (w.host.sent - from) / 5 / 1024
  t.diagnostic(`${each.toFixed(1)} KB a second to each of 3 guests, with two vehicles moving`)
  assert.ok(each < 60)
})
test('something facing back the way it came is drawn at the right angle', async () => {
  const w = await world(1, 'island', 3, start),
    [bo] = w.players,
    part = seatOf(w.h.sim),
    theirs = () => bo.sim.build.parts.get(part.id)!.links[0].group
  await w.ask(bo, { do: 'release', at: [part.id, 0] })
  w.run(1)
  const g = part.links[0].group
  assert.ok(!g.fixed)
  let worst = 0
  for (const deg of [179, 179.4, 179.8, 180.3]) {
    const h = (deg * Math.PI) / 360
    g.body.setBodyType(RAPIER.RigidBodyType.KinematicPositionBased, true)
    g.body.setRotation({ x: 0, y: Math.sin(h), z: 0, w: Math.cos(h) }, true)
    w.run(0.6)
    const a = g.body.rotation(),
      b = theirs().body.rotation()
    worst = Math.max(
      worst,
      (2 *
        Math.hypot(
          a.x * b.w - a.w * b.x + a.y * b.z - a.z * b.y,
          a.y * b.w - a.w * b.y + a.z * b.x - a.x * b.z,
          a.z * b.w - a.w * b.z + a.x * b.y - a.y * b.x,
        ) *
        180) /
        Math.PI,
    )
  }
  assert.ok(worst < 0.06, `${worst.toFixed(2)} degrees out`)
})
test('a guest on a slow line still learns that a seat is taken, and a slow first visit is waited for', async () => {
  const w = await world(1, 'island', 0, start),
    [bo] = w.players,
    s = seatOf(w.h.sim),
    wire = [...w.host.guests.values()][0].wire,
    send = wire.send.bind(wire)
  let losing = false
  wire.send = (text, drop) => {
    if (!(losing && drop)) send(text, drop)
  } // as the relay does when somebody is behind
  await w.ask(bo, { do: 'release', at: [s.id, 0] })
  w.run(2)
  losing = true
  w.h.sim.character.sit(s)
  w.h.seat = s
  w.run(3)
  const v = bo.sim.vehicles.machineOf(bo.sim.build.parts.get(s.id)!)!
  assert.ok(v.occupied, 'they can see that the seat is taken')
  const line = pair(0)
  let closed = false
  line.b.hear = () => {}
  line.b.closed = () => {
    closed = true
  }
  ;(w.host as unknown as { door: Door }).door.answer(line.a)
  line.b.send(JSON.stringify({ k: 'hi', version: VERSION, name: 'Slow', look: startLook() }))
  w.run(0.1, () => line.carry())
  w.run(45, () => line.carry())
  assert.ok(!closed && w.host.guests.size === 2, 'still loading, still welcome')
})
/** What a page that is not our game would send. */
const say = (p: { net: unknown }, m: unknown) =>
  (p.net as { wire: { send(s: string): void } }).wire.send(JSON.stringify(m))

test('asking for the world again and again gets nothing more, and whoever floods is sent away', async () => {
  const w = await world(2, 'island', 0, start),
    [bo, cy] = w.players
  let from = w.host.sent
  w.run(1)
  const usual = w.host.sent - from
  from = w.host.sent
  w.run(1, () => {
    for (let i = 0; i < 3; i++) for (const k of ['hi', 'ready']) say(bo, { k })
  })
  assert.ok(w.host.sent - from < usual + 2000, `${w.host.sent - from} instead of ${usual}`)
  assert.equal(w.host.guests.size, 2)
  // Somebody quick is only told to wait. Somebody who goes on and on has to leave, and the others stay.
  for (let i = 0; i < 90; i++) say(bo, { k: 'act', n: 1000 + i, a: { do: 'undo' } })
  w.run(2)
  assert.equal(w.host.guests.size, 2)
  assert.match((await w.ask(bo, { do: 'undo' }))!, /Nothing to undo/)
  for (let i = 0; i < 400; i++) say(bo, { k: 'act', n: 2000 + i, a: { do: 'undo' } })
  w.run(0.2)
  assert.deepEqual([[...w.host.guests.keys()], bo.news.at(-1)], [[cy.net.id], 'over'])
  assert.equal(await w.ask(cy, drop(cy.sim, 'brick-2x4', -5, 5)), '')
})
test('a host is told that there is a newer game, and only by one that says so', async () => {
  const w = await world(0),
    { door, side } = w.host as unknown as { door: Door; side: { outdated?: () => void } }
  let told = 0
  const knocks = (version: unknown) => {
    const line = pair(0),
      heard: string[] = []
    line.b.hear = text => heard.push(text)
    door.answer(line.a)
    line.b.send(JSON.stringify({ k: 'hi', version, name: 'New', look: startLook() }))
    line.carry()
    line.carry()
    return heard.join()
  }
  assert.match(knocks(VERSION + 1), /different versions/, 'also where nobody listens for it')
  side.outdated = () => told++
  for (const v of [VERSION - 1, VERSION + 0.5, `${VERSION + 1}`, null]) assert.match(knocks(v), /different versions/)
  assert.equal(told, 0)
  assert.match(knocks(VERSION + 1), /different versions/)
  assert.equal(told, 1)
  assert.match(knocks(VERSION), /welcome/)
  assert.equal(told, 1)
})
test('news of a battle that nobody watches does not pile up in a hidden tab', async () => {
  const w = await world(1, 'training-ground', 0),
    { news } = w.players[0].sim.battle!
  for (let i = 0; i < 1000; i++) news.push({ type: 'boom', at: new Vector3(), r: i })
  w.run(0.2)
  assert.ok(news.length <= 400 && news.length > 100, `${news.length} are kept`)
  assert.ok(
    news.some(n => n.type === 'boom' && n.r === 999),
    'the latest among them',
  )
})
test('somebody turned away cannot go on asking', async () => {
  const w = await world(0),
    line = pair(0)
  let heard = 0
  line.b.hear = () => heard++
  ;(w.host as unknown as { door: Door }).door.answer(line.a)
  for (let i = 0; i < 50; i++) line.b.send(JSON.stringify({ k: 'hi', version: -1 }))
  line.carry()
  line.carry()
  assert.equal(heard, 1)
})
test('changing clothes in a hurry is told now and then, and the last ones are right', async () => {
  const w = await world(2, 'island', 0),
    [bo, cy] = w.players,
    look = tidy(OUTFITS.at(-1)!.look),
    from = w.host.sent
  for (let i = 0; i < 100; i++) say(bo, { k: 'look', look: startLook() })
  assert.notDeepEqual(look, startLook())
  bo.net.wear(look)
  w.run(4)
  assert.ok(w.host.sent - from < 100_000, `${w.host.sent - from}`)
  assert.deepEqual(cy.net.people.get(bo.net.id)!.look, look)
})
test('friends cannot fill a world until it is too big to send, but its owner still builds', async () => {
  const w = await world(1, 'island', 0),
    [bo] = w.players,
    { build } = w.h.sim,
    piece = { color: 1, quat: [0, 0, 0, 1] },
    at = [-5, w.h.sim.terrain.heightAt(-5, 5), 5],
    kit = {
      parts: [
        { ...piece, def: 'jack', pos: [0, 0, 0] },
        ...Array.from({ length: 60 }, (_, i) => ({ ...piece, def: 'brick-2x4', pos: [0, 2 + i * 0.42, 0] })),
      ],
      edges: Array.from({ length: 60 }, (_, i) => [i, 0, i + 1, 0, 8, i ? 'stud' : 'clip']),
    } as unknown as Extract<Act, { do: 'stamp' }>['kit'],
    act = { do: 'stamp', kit, turns: 0, at } as Act
  const real = build.parts,
    { size } = real
  // As if so much stood here already.
  Object.defineProperty(real, 'size', { value: PIECES - 30, configurable: true })
  assert.match((await w.ask(bo, act))!, /pieces is the most/)
  Object.defineProperty(real, 'size', { value: PIECES, configurable: true })
  assert.match((await w.ask(bo, drop(bo.sim, 'brick-2x4', -5, 5)))!, /pieces is the most/)
  delete (real as { size?: number }).size
  assert.equal(real.size, size)
  assert.equal(await w.ask(bo, act), '')
  assert.equal(real.size, size + 61)
})
test('a big build costs a friend what it costs the host, and a flood of asks is not answered one by one', async () => {
  const w = await world(1, 'island', 0),
    [bo] = w.players,
    piece = { color: 1, quat: [0, 0, 0, 1] },
    kit = {
      parts: [
        { ...piece, def: 'jack', pos: [0, 0, 0] },
        ...Array.from({ length: 300 }, (_, i) => ({
          ...piece,
          def: 'brick-2x4',
          pos: [(i % 10) * 1.4, 2 + Math.floor(i / 10) * 0.42, 0],
        })),
      ],
      edges: Array.from({ length: 300 }, (_, i) => [
        i < 10 ? Math.max(i, 0) : i - 9,
        0,
        i + 1,
        0,
        8,
        i ? 'stud' : 'clip',
      ]),
    } as unknown as Extract<Act, { do: 'stamp' }>['kit'],
    { size } = w.h.sim.build.parts
  assert.equal(await w.ask(bo, { do: 'stamp', kit, turns: 0, at: [-5, w.h.sim.terrain.heightAt(-5, 5), 5] }), '')
  assert.equal(w.h.sim.build.parts.size, size + 301)
  w.run(3)
  // Taken back and put back as fast as the line carries it: each time is three hundred pieces of work for the host.
  const said: (string | null)[] = []
  for (let i = 0; i < 24; i++) void bo.net.ask({ do: i % 2 ? 'redo' : 'undo' }).then(a => said.push(a))
  w.run(1)
  await new Promise(done => setTimeout(done, 0))
  const refused = said.filter(a => /too much/.test(a ?? '')).length
  assert.equal(said.length, 24)
  assert.ok(refused >= 8 && refused <= 12, `${refused} of 24 were refused`)
  w.run(8)
  // And asks without end: the first get an answer, and after that the host keeps its breath.
  const from = w.host.sent,
    heard: unknown[] = []
  for (let i = 0; i < 200; i++) void bo.net.ask({ do: 'press', seat: -1, n: 1 }).then(a => heard.push(a))
  w.run(0.5)
  await new Promise(done => setTimeout(done, 0))
  assert.ok(heard.length >= 100 && heard.length <= 135, `${heard.length} of 200 were answered`)
  assert.ok(w.host.sent > from)
})
test('a world too big for the line is sent when there is room, and always in the end', async () => {
  const w = await world(1, 'island', 0, start),
    [bo] = w.players,
    from = w.host.sent
  // The line breaks and mends over and over, and each time the whole world is due.
  const { line } = w.host as unknown as { line: { add(n: number, now: number): number } },
    { clock } = w.host as unknown as { clock: number }
  line.add(3e6, clock)
  for (let i = 0; i < 200; i++) w.cuts[0](false)
  w.h.sim.build.remove([...w.h.sim.build.parts.values()].at(-1)!)
  w.run(0.5)
  assert.ok(w.host.sent - from < 5000, `${w.host.sent - from}`)
  w.run(3)
  same(w.h.sim, bo.sim)
})
test('a host that sends nonsense cannot bring a guest’s page down', async () => {
  const w = await world(1),
    [bo] = w.players,
    hear = (m: unknown) => (bo.net as unknown as { hear(m: unknown): void }).hear(m),
    others = bo.sim.others.size
  // Things that are said to have happened, and are nothing.
  for (const seen of [
    [null],
    [5],
    [{ type: 'stamp', ids: 5 }],
    [{ type: 'release', jacks: [null] }],
    [{ type: 'move', from: 7 }],
  ])
    assert.doesNotThrow(() => hear({ k: 'world', t: 0, patch: null, seen }), JSON.stringify(seen))
  // A list of more people than a world has places: each would be given a figure and a body.
  hear({ k: 'people', list: Array.from({ length: 2000 }, (_, i) => ({ id: i + 5, name: 'x' })) })
  hear({ k: 'people', list: [{ id: 0, name: 'Ann' }, { id: 1e6 }, { id: -3 }] })
  assert.equal(bo.sim.others.size, others)
  // A world of more pieces than any world that runs is not built: the guest leaves.
  const { def: _, ...brick } = { def: '', id: 0, color: 0, ground: 0, pos: [0, 60, 0], quat: [0, 0, 0, 1] },
    parts = Array.from({ length: WORLD + 1 }, (_, i) => ({ ...brick, def: 'brick-2x4', id: 1e6 + i, groups: [5e5] })),
    patch = { gone: [], groups: [{ id: 5e5, t: [0, 0, 0], r: [0, 0, 0, 1], fixed: true }], parts, edges: [] }
  assert.ok(!isPatch(patch), 'more than one message may hold')
  const began = performance.now(),
    size = bo.sim.build.parts.size
  for (let i = 0; i < 9 && !bo.news.includes('over'); i++)
    hear({ k: 'world', t: 0, patch: { ...patch, parts: parts.slice(i * 5000, (i + 1) * 5000) }, seen: [] })
  assert.ok(bo.news.includes('over'), 'it left')
  assert.ok(bo.sim.build.parts.size - size <= WORLD, `and built no more than a world: ${bo.sim.build.parts.size}`)
  assert.ok(performance.now() - began < 60_000)
})
test('a blast or a blow that a host tells of is no bigger than any is', () => {
  const b = { me: 0, sites: [] } as never,
    none = () => undefined
  assert.equal((hearTale(b, { type: 'boom', at: [0, 0, 0], r: 1e300 } as never, none) as { r: number }).r, 30)
  assert.equal((hearTale(b, { type: 'boom', at: [0, 0, 0], r: -5 } as never, none) as { r: number }).r, 0)
  assert.equal((hearTale(b, { type: 'boom', at: [0, 0, 0], r: NaN } as never, none) as { r: number }).r, 0)
  assert.equal((hearTale(b, { type: 'boom', at: [0, 0, 0], r: 4 } as never, none) as { r: number }).r, 4)
})
test('a color that is only the name of something is no color', () => {
  const part = {
      id: 1,
      def: 'brick-2x4',
      color: 1 as unknown,
      ground: 1,
      pos: [0, 0, 0],
      quat: [0, 0, 0, 1],
      groups: [1],
    },
    patch = (color: unknown) => ({ gone: [], groups: [], edges: [], parts: [{ ...part, color }] })
  assert.ok(isPatch(patch(1)))
  for (const c of ['length', 'map', '1', 1.5, -1, null]) assert.ok(!isPatch(patch(c)), String(c))
})
