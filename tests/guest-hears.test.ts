// Everything that a host can say to a guest, and what the guest's copy of the world makes of it. A new kind of message gets a test here.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Quaternion, Vector3 } from 'three'
import type { Part, Told } from '../src/core/build.ts'
import { OUTFITS, startLook } from '../src/core/look.ts'
import { packStance } from '../src/net/messages.ts'
import { happening } from '../src/net/telling.ts'
import { brick, startOf, still, visiting } from './ends.ts'
import { seatOf, start } from './worlds.ts'

const nothing = { gone: [], groups: [], parts: [], edges: [] }
const someone = (id: number, name: unknown, look: unknown = startLook()) => ({ id, name, look })
/** In a world with one piece that stands and one that is loose. The clock of the world is at 10 seconds. */
async function inside(island = 'island') {
  const s = startOf(island, sim => {
    sim.time = 10
    brick(sim, 3)
    brick(sim, 9, true)
  })
  const g = visiting(island),
    at = await g.enter(s),
    events: Told[] = []
  g.sim.build.listeners.push(e => events.push(e))
  const [stands, loose] = g.sim.build.parts.values()
  /** Another piece like the one that stands, as a host tells of it. */
  const more = (id: number) => ({
    ...nothing,
    groups: s.patch.groups.filter(o => o.fixed),
    parts: [{ ...s.patch.parts[0], id }],
  })
  /** Tells where everything is, a thirtieth of a second after the last time, and lets that much go by. */
  let t = 10
  const now = (...rows: unknown[]) => {
    t += 1 / 30
    g.tell([Math.round(t * 1e4), ...rows])
    g.run(1 / 30)
  }
  g.log.length = g.said.length = 0
  return { ...g, start: s, at, events, stands, loose, more, now }
}

test('a guest asks for the world, and is in it when it has come', async () => {
  const s = startOf('island', sim => {
      sim.time = 10
      sim.build.rules.clips = false
      brick(sim, 3)
    }),
    g = visiting()
  brick(g.sim, 50)
  let at: Vector3 | null = null
  void g.net.enter().then(v => (at = v))
  assert.deepEqual(g.said, [{ m: { k: 'ready' }, drop: false }])
  await null
  assert.equal(at, null)
  g.tell(s)
  await null
  assert.deepEqual(at!.toArray(), s.at)
  assert.deepEqual(
    [...g.sim.build.parts.keys()],
    s.patch.parts.map(p => p.id),
    'and nothing is left of what stood here before',
  )
  assert.deepEqual([g.sim.build.rules.clips, g.sim.build.actor, g.sim.mirror], [false, 1, g.net])
  g.sim.step()
  assert.ok(Math.abs(g.sim.time - 10) < 0.2, 'by the clock of the host')
})

test('a world that cannot be read is left at once, and that is said once', async () => {
  const good = startOf()
  for (const bad of [
    { patch: null },
    { patch: { ...good.patch, parts: [{}] } },
    { t: null },
    { at: [0, 0] },
    { at: [0, 2e4, 0] },
  ]) {
    const g = visiting(),
      { warn } = console
    console.warn = () => {}
    void g.net.enter()
    g.tell({ ...good, ...bad })
    console.warn = warn
    assert.deepEqual(g.log, ['closed', 'over versions'], JSON.stringify(bad).slice(0, 80))
    g.wire.closed('closed')
    g.said.length = 0
    g.net.wear(startLook())
    assert.deepEqual([g.log.length, g.said.length], [2, 0], 'nothing more is said on that line')
  }
  // The same where the island has a game that the word about the world leaves out.
  for (const [island, k] of [
    ['blitz-bay', 'football'],
    ['rivet-works', 'engineering'],
  ] as const) {
    const g = visiting(island)
    void g.net.enter()
    g.tell({ ...startOf(island), [k]: undefined })
    assert.deepEqual(g.log, ['closed', 'over versions'], island)
  }
})

test('after a dropped connection the world comes again and replaces everything', async () => {
  const g = await inside(),
    { build } = g.sim
  g.tell({ k: 'emotes', list: [[0, { move: 'dance', yaw: 0, pitch: 0, start: 9 }]] })
  // A change that waits for its time is forgotten: the world that comes has it already, or never will.
  g.tell({ k: 'world', t: 99, patch: { ...nothing, gone: [g.loose.id] }, seen: [] })
  g.tell({ ...g.start, t: 20, patch: { ...g.start.patch, parts: [g.start.patch.parts[1]] } })
  assert.deepEqual([...build.parts.keys()], [g.loose.id])
  assert.equal(g.sim.emotes.playing.size, 0)
  g.run(1)
  g.tell([100e4])
  g.run(2)
  assert.ok(build.parts.has(g.loose.id))
  assert.deepEqual(g.log, [])
})

test('people come, change and go, and we are not one of them', async () => {
  const g = await inside(),
    names = () => [...g.net.people.values()].map(p => p.name)
  g.tell({ k: 'people', list: [someone(0, 'Ann'), someone(1, 'Bo'), someone(2, ' Cy\n ')] })
  assert.deepEqual(g.log.splice(0), ['+Ann already', '+Cy already'], 'those who were here before us')
  assert.deepEqual([...g.sim.others.keys()], [0, 2])
  const other = g.sim.others.get(2)
  g.tell({
    k: 'people',
    list: [someone(0, 'Anna'), someone(1, 'Bo'), someone(2, 'Cy', OUTFITS.at(-1)!.look), someone(3, 5)],
  })
  assert.deepEqual(g.log.splice(0), ['renamed Anna', 'dressed Cy', '+Player 4'], 'and the same again is no news')
  assert.deepEqual(names(), ['Anna', 'Cy', 'Player 4'])
  assert.equal(g.sim.others.get(2), other, 'the figure stays the same one')
  g.tell({ k: 'people', list: [someone(1, 'Bo'), someone(3, 'Di')] })
  assert.deepEqual(g.log.splice(0), ['renamed Di', '-Anna', '-Cy'])
  assert.deepEqual([...g.sim.others.keys()], [3])
  // No list, one that is too long, and people who cannot be.
  for (const list of [null, 'x', Array.from({ length: 5 }, (_, i) => someone(i, 'x'))]) g.tell({ k: 'people', list })
  assert.deepEqual(g.log, [])
  g.tell({ k: 'people', list: [someone(3, 'Di'), null, someone(4, 'x'), someone(-1, 'x'), someone(1.5, 'x')] })
  assert.deepEqual([g.log, names()], [[], ['Di']])
})

test('in a battle the others are their heroes and have no figure besides', async () => {
  const g = visiting('training-ground')
  await g.enter(startOf('training-ground'))
  g.tell({ k: 'people', list: [someone(0, 'Ann')] })
  assert.deepEqual([g.log, g.sim.others.size], [['+Ann already'], 0])
})

test('an answer goes to whoever asked, once', async () => {
  const g = await inside(),
    heard: string[] = [],
    ask = () => void g.net.ask({ do: 'undo' }).then(why => heard.push(why))
  for (let i = 0; i < 4; i++) ask()
  assert.deepEqual(
    g.said.map(s => [(s.m as { n: number }).n, s.drop]),
    [1, 2, 3, 4].map(n => [n, false]),
  )
  const settle = () => new Promise(done => setImmediate(done))
  g.tell({ k: 'done', n: 2, why: 'Because' })
  g.tell({ k: 'done', n: 2, why: 'Again' })
  g.tell({ k: 'done', n: 77, why: 'Nobody asked' })
  await settle()
  assert.deepEqual(heard.splice(0), ['Because'])
  g.tell({ k: 'done', n: 1, why: '' })
  g.tell({ k: 'done', n: 3, why: { not: 'words' } })
  g.tell({ k: 'done', n: 4, why: 'x'.repeat(5000) })
  await settle()
  assert.deepEqual([heard[0], heard[1]], ['', 'That didn’t work'])
  assert.ok(heard[2].length < 200)
  g.tell({ k: 'out' })
  assert.deepEqual(g.log, ['out'])
})

test('building on the ground shows at once, and what moves waits for its time with all that comes after', async () => {
  const g = await inside(),
    has = (id: number) => g.sim.build.parts.has(id)
  g.tell({ k: 'world', t: 10.5, patch: g.more(501), seen: [{ type: 'place', by: 2, id: 501, pos: [3, 30, 0] }] })
  assert.ok(has(501), 'although its time is not yet')
  assert.deepEqual(
    g.events.map(e => [e.type, e.by, (e as { part: Part }).part.id]),
    [['place', 2, 501]],
  )
  g.tell({
    k: 'world',
    t: 10.6,
    patch: { ...nothing, gone: [g.loose.id] },
    seen: [{ type: 'remove', by: 2, id: g.loose.id, pos: [9, 30, 0] }],
  })
  g.tell({ k: 'world', t: 10.7, patch: g.more(502), seen: [] })
  assert.deepEqual([has(g.loose.id), has(502)], [true, false], 'the second waits behind the first')
  g.events.length = 0
  for (let i = 0; i < 12; i++) g.now()
  assert.deepEqual([has(g.loose.id), has(502)], [true, false])
  for (let i = 0; i < 24; i++) g.now()
  assert.deepEqual([has(g.loose.id), has(502)], [false, true])
  assert.equal((g.events[0] as { part: Part }).part, g.loose, 'news of a piece that has just gone still has the piece')
  g.tell({ k: 'world', t: 11, patch: null, seen: 'nothing' })
  assert.deepEqual(g.log, [])
})

test('a change that cannot be read ends the visit, because from then on the two worlds would differ', async () => {
  for (const bad of [
    { t: 12, patch: { gone: 5 } },
    { t: 12, patch: { ...nothing, parts: [{ def: 'a piece of tomorrow' }] } },
    { t: 'x', patch: null },
    { t: null, patch: nothing },
  ]) {
    const g = await inside(),
      before = [...g.sim.build.parts.keys()]
    g.tell({ k: 'world', seen: [], ...bad })
    g.tell({ k: 'world', seen: [], ...bad })
    assert.deepEqual(g.log, ['closed', 'over versions'], JSON.stringify(bad))
    assert.deepEqual([...g.sim.build.parts.keys()], before)
  }
})

test('whatever happens in a world happens in its copies', async () => {
  const g = await inside(),
    pos = new Vector3(1, 2, 3),
    quat = new Quaternion(0, 0.6, 0, 0.8),
    part = g.stands,
    all: Told[] = [
      { type: 'place', by: 2, part, pos },
      { type: 'break', by: 2, part, pos },
      { type: 'pop', by: 2, part, pos },
      { type: 'stamp', by: 2, parts: [part, g.loose] },
      { type: 'release', by: 2, parts: [], free: true, jacks: [{ pos, quat, color: 4 }] },
      { type: 'lift', by: 2, from: new Map([[part.id, { pos, quat }]]) },
      { type: 'move', by: 2, from: new Map([[part.id, { pos, quat }]]) },
      { type: 'impact', by: 2, pos, impulse: 500 },
      { type: 'raze', by: 2, pos },
      { type: 'home', by: 2, pos },
      { type: 'pull', by: 2, rig: 'a/b', outcome: 'up', on: [['brick-2x4', 1, 3]] },
    ]
  g.tell({ k: 'world', t: 10, patch: null, seen: all.map(happening) })
  assert.deepEqual(g.events, all)
  // Of a list with something wrong in it the rest is told all the same.
  g.events.length = 0
  g.tell({
    k: 'world',
    t: 10,
    patch: null,
    seen: [
      { type: 'place', by: 2, id: 99_999, pos: [0, 0, 0] },
      { type: 'break', by: 2, id: part.id },
      { type: 'raze', by: 2, pos: [0, null, 0] },
      { type: 'home', by: 2, pos: [0, null, 0] },
      { type: 'party', by: 2, id: part.id, pos: [0, 0, 0] },
      happening(all[7]),
    ],
  })
  assert.deepEqual(g.events, [all[7]])
})

test('gestures are replaced by the list that comes, and a list that makes no sense changes nothing', async () => {
  const g = await inside(),
    play = { move: 'wave', yaw: 0.5, pitch: 0, start: 9.9 },
    playing = () => [...g.sim.emotes.playing.keys()]
  g.tell({ k: 'emotes', list: [[0, play]] })
  g.tell({ k: 'emotes', list: [[2, play]] })
  assert.deepEqual(playing(), [2])
  for (const list of [
    null,
    [[0, { ...play, move: 'toString' }]],
    [
      [0, play],
      [0, play],
    ],
  ])
    g.tell({ k: 'emotes', list })
  assert.deepEqual(playing(), [2])
  g.tell({ k: 'emotes', list: [] })
  assert.deepEqual(playing(), [])
})

test('a loose build goes where the host says, and stays there', async () => {
  const g = await inside(),
    { body, id } = g.loose.links[0].group,
    x = () => body.translation().x
  const lie = (to: number) => [id, to * 1000, 30_000, 0, 0, 0, 0, 1e4]
  for (let i = 0; i <= 30; i++) g.now(lie(9 + i / 10))
  assert.ok(x() > 11 && x() < 12.01, `at ${x()}, a little behind`)
  for (let i = 0; i < 20; i++) g.now()
  assert.ok(Math.abs(x() - 12) < 1e-3)
  // It has been still for a while: it does not drift from there to where it is next, as if it had been on its way all along.
  g.now(lie(13))
  g.run(0.02)
  assert.ok(x() < 12.5, `${x()}`)
  // One row that is nowhere does not spoil the others.
  g.now([...[id, 1e300, 0, 0, 0, 0, 0, 1e4], ...lie(13)])
  for (let i = 0; i < 20; i++) g.now()
  assert.ok(Math.abs(x() - 13) < 1e-3)
})

test('machines run as the host says, but for the hands on our own', async () => {
  const s = startOf('island', sim => {
      sim.time = 10
      start({ sim } as never)
    }),
    g = visiting()
  await g.enter(s)
  const seat = seatOf(g.sim),
    m = g.sim.vehicles.machineOf(seat)!,
    w = m.wheels[0],
    flags = 1 | (1 << 1) | (1 << 2) | (3 << 3) | (5 << 6),
    row = [m.frameLink.part.id, flags, 20, 310, 2500, 40, 75, 1, w.part.id, 125, 50, 30, 10],
    tell = (t: number) => g.tell([t * 1e4, 0, [[99_999, 0, 0, 0, 0, 0, 0, 0], ['x'], row]])
  tell(10.1)
  assert.deepEqual([m.aloft, m.steer, m.speed, m.rpm, m.gear, m.load], [true, 0.2, 3.1, 2500, 3, 0.4])
  assert.equal(m.occupied, true)
  assert.deepEqual(m.controls, { throttle: 0.75, steer: 0, brake: false, boost: true, turn: 0, on: 5 })
  assert.deepEqual([w.omega, w.steer, w.slip, w.contact], [12.5, 0.3, 0.1, true])
  g.run(1)
  assert.ok(Math.abs(w.lift - 0.05) < 1e-3, 'a wheel goes up and down by and by')
  const axle = g.sim.build.worldPose(w.part.links[0]).pos
  assert.ok(Math.abs(axle.y - w.point.y - w.part.def.wheel!.radius) < 1e-6, 'and meets the ground right under it')
  // Ours: how it goes is still for the host to say, and what we do with it is not.
  g.me.seat = seat
  const mine = (m.controls = { ...m.controls, throttle: -1 })
  m.occupied = false
  row[3] = 400
  tell(10.2)
  assert.deepEqual([m.controls, m.occupied, m.speed, m.auto], [mine, false, 4, 5])
})

test('the others stand where they say, and worms and eagles go where the host’s go', async () => {
  const g = await inside()
  g.tell({ k: 'people', list: [someone(0, 'Ann')] })
  const eagle = g.sim.eagles.list[0]
  for (let i = 0; i < 20; i++)
    g.now(0, 0, 0, [[0, ...packStance(still(4, 31, 2))], ['x'], [7, 0]], [[50_000, 60_000, 70_000, 500, 0, 0, 900, 10]])
  assert.deepEqual(g.sim.others.get(0)!.pos.toArray(), [4, 31, 2])
  assert.deepEqual(eagle.pos.toArray(), [50, 60, 70])
  const s = startOf('desert', sim => (sim.time = 10)),
    d = visiting('desert')
  await d.enter(s)
  const worm = d.sim.worms.list[0],
    { head } = worm,
    x = head.x,
    along = Math.round(worm.s * 100)
  for (let i = 1; i <= 20; i++) {
    d.tell([
      (10 + i / 30) * 1e4,
      0,
      0,
      [
        [0, Math.round((x + 1) * 100), 0, 0, 100, along + i, 200, 50],
        [99, 0, 0, 0, 0, 0, 0, 0],
      ],
    ])
    d.run(1 / 30)
  }
  assert.ok(Math.abs(head.x - x - 1) < 0.02)
  assert.deepEqual([worm.out, worm.yaw, worm.pull], [2, 1, 0.5])
})

test('news of a game that this island does not have, and what is no message at all, changes nothing', async () => {
  const g = await inside(),
    before = [...g.sim.build.parts.keys()]
  for (const k of ['fight', 'match', 'football', 'workshop']) g.tell({ k, s: { t: 10 } })
  g.tell({ k: 'tales', t: 10, list: [{ type: 'boom' }] })
  g.tell({ k: 'dispatch', freight: {} })
  for (const k of [
    'constructor',
    'toString',
    '__proto__',
    'hi',
    'ready',
    'act',
    'welcome',
    'no',
    '',
    5,
    null,
    ['out'],
    {},
  ])
    g.tell({ k, list: [], s: {}, why: '' })
  for (const text of ['', '{', 'null', '5', '[]', '[null]', '["x",0]', '[1e999]', '[10,5,5,5,5,5]']) g.wire.hear(text)
  assert.deepEqual([g.log, g.said, [...g.sim.build.parts.keys()]], [[], [], before])
})

test('each game gets the word that is meant for it', async () => {
  const siege = visiting('siege-isles'),
    s = startOf('siege-isles')
  await siege.enter(s)
  const match = siege.sim.match!,
    score = structuredClone(s.match!)
  assert.deepEqual([match.me, match.of(1)?.name, match.places[0].name], [1, 'You', 'Ann'])
  score.p[0][2] = 9
  siege.tell({ k: 'match', s: score })
  assert.equal(match.places[0].points, 9)

  const works = visiting('rivet-works'),
    lab = works.sim.engineering!,
    w = startOf('rivet-works')
  await works.enter(w)
  const [[job, plan]] = w.engineering!
  works.tell({ k: 'workshop', s: [[job, { ...plan, version: 4 }]] })
  assert.equal(lab.benches.get(job)!.version, 4)
  works.tell({ k: 'dispatch', freight: { ...w.freight!, version: 3 } })
  assert.equal(lab.freight.version, 3)

  const keep = visiting('training-ground'),
    b = startOf('training-ground')
  await keep.enter(b)
  const { battle } = keep.sim
  assert.equal(battle!.of(1)?.body, keep.sim.character)
  for (const [i, health] of [7, 7, 7].entries()) {
    const fight = structuredClone(b.fight!)
    fight.t = 0.1 * (i + 1)
    fight.h[0][8] = health * 10
    keep.tell({ k: 'fight', s: fight })
  }
  keep.tell({ k: 'tales', t: 0.1, list: [{ type: 'boom', at: [0, 0, 0], r: 2 }] })
  keep.run(0.5)
  assert.equal(battle!.heroes[0].health, 7)
  assert.ok(battle!.news.some(n => n.type === 'boom'))
})
