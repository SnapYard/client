import { TEMPLE_RULES } from '../src/net/temple.ts'
// Everything that a guest says to a host: the knock, where they stand and what their hands do, and what happens when the line is cut.
import assert from 'node:assert/strict'
import { mock, test } from 'node:test'
import { startLook } from '../src/core/look.ts'
import { IDLE } from '../src/core/vehicle.ts'
import { knock } from '../src/net/guest.ts'
import { packStance, VERSION, WORKS_RULES, WORKS_MISMATCH, type Up } from '../src/net/messages.ts'
import type { Ending, Wire } from '../src/net/wire.ts'
import { kindOf, startOf, still, visiting } from './ends.ts'

const FRAME = 1 / 60
/** Somebody in a world, a while after they came. `frames` plays that many and gives what was said meanwhile. */
async function inside(island = 'island') {
  const g = visiting(island)
  await g.enter(startOf(island))
  const frames = (n: number, each?: (i: number) => void) => {
    g.said.length = 0
    for (let i = 0; i < n; i++) {
      each?.(i)
      g.run(FRAME)
      g.net.tick(FRAME)
    }
    return g.said.slice()
  }
  frames(30)
  g.log.length = 0
  return { ...g, frames }
}
const stanceIn = (m: Up) => (m as number[]).slice(1)

test('somebody who stands still says nothing, and one who walks says where thirty times a second', async () => {
  const g = await inside()
  assert.deepEqual(g.frames(120), [])
  const walk = g.frames(60, i => (g.me.stance = still(i)))
  assert.ok(Math.abs(walk.length - 30) <= 1, `${walk.length} in a second`)
  assert.ok(
    walk.every(s => s.drop),
    'the next one is as good',
  )
  // Where they stopped goes once more, for certain.
  const rest = g.frames(60)
  assert.deepEqual(
    rest.map(s => [s.drop, stanceIn(s.m)]),
    [[false, packStance(g.me.stance, true)]],
  )
  const times = [...walk, ...rest].map(s => (s.m as number[])[0])
  assert.ok(times.every((t, i) => !i || t > times[i - 1]))
})

test('the first word on a line goes for certain', async () => {
  const g = visiting()
  await g.enter(startOf())
  g.said.length = 0
  g.net.tick(FRAME)
  assert.deepEqual(
    g.said.map(s => [s.drop, stanceIn(s.m)]),
    [[false, packStance(g.me.stance, true)]],
  )
})

test('hands on the controls are told of in the same frame, for certain, and held ones now and then', async () => {
  const g = await inside(),
    drive = (throttle: number) => (g.me.stance = { ...still(), seat: 5, controls: { ...IDLE, throttle } })
  for (const throttle of [0, 0.5, 1]) {
    const said = g.frames(1, () => drive(throttle))
    assert.deepEqual(
      said.map(s => [s.drop, stanceIn(s.m)]),
      [[false, packStance(g.me.stance, true)]],
    )
  }
  const held = g.frames(180)
  assert.ok(held.length >= 4 && held.length <= 7, `${held.length} words in three seconds`)
  assert.ok(held.every(s => !s.drop))
  assert.equal(g.frames(1, () => (g.me.stance = still())).length, 1, 'and so is getting up')
})

test('in a battle the hands go, and may be left out', async () => {
  const g = await inside('training-ground'),
    said = g.frames(60)
  assert.ok(Math.abs(said.length - 30) <= 1, `${said.length} in a second`)
  assert.ok(said.every(s => s.drop && kindOf(s.m) === 'hands'))
})

test('football is played by asking, and nobody says where they stand', async () => {
  const g = await inside('blitz-bay')
  assert.deepEqual(
    g.frames(60, i => (g.me.stance = still(i))),
    [],
  )
})

test('clothes and asks go for certain, and are numbered', async () => {
  const g = await inside(),
    look = startLook()
  g.said.length = 0
  g.net.wear(look)
  void g.net.ask({ do: 'undo' })
  void g.net.ask({ do: 'redo' })
  assert.deepEqual(g.said, [
    { m: { k: 'look', look }, drop: false },
    { m: { k: 'act', n: 1, a: { do: 'undo' } }, drop: false },
    { m: { k: 'act', n: 2, a: { do: 'redo' } }, drop: false },
  ])
})

test('after a cut whoever waits for an answer is told, and clothes and place are said again', async () => {
  const g = await inside(),
    heard: string[] = []
  void g.net.ask({ do: 'undo' }).then(why => heard.push(why))
  g.said.length = 0
  g.wire.gap()
  await null
  assert.match(heard.join(), /dropped/)
  assert.deepEqual(g.said, [], 'clothes that never changed the host knows from the start')
  assert.deepEqual(
    g.frames(1).map(s => s.drop),
    [false],
    'where they stand, though they have not moved',
  )
  const look = startLook()
  g.net.wear(look)
  g.said.length = 0
  g.wire.gap()
  assert.deepEqual(g.said, [{ m: { k: 'look', look }, drop: false }])
  // An answer that comes after all is to nobody.
  g.tell({ k: 'done', n: 1, why: 'late' })
  await null
  assert.equal(heard.length, 1)
})

test('a line that is cut while the world is on its way asks for it again', () => {
  const g = visiting()
  void g.net.enter()
  g.said.length = 0
  g.wire.gap()
  assert.deepEqual(g.said, [{ m: { k: 'ready' }, drop: false }])
})

test('the end is told once, and is no news to somebody who left', async () => {
  const g = await inside()
  g.wire.closed('removed')
  g.wire.closed('lost')
  assert.deepEqual(g.log, ['over removed'])
  assert.deepEqual(
    g.frames(10, i => (g.me.stance = still(i))),
    [],
  )
  const h = await inside()
  h.net.leave()
  h.wire.closed()
  assert.deepEqual(h.log, ['closed'])
  const v = await inside()
  v.wire.closed()
  assert.deepEqual(v.log, ['over closed'])
})

/** A door that somebody knocks at, with the test behind it. */
function door(name = 'Bo') {
  const said: string[] = []
  let closed = 0
  const wire: Wire = {
    send: text => said.push(text),
    hear: () => {},
    closed: () => {},
    gap: () => {},
    close: () => closed++,
  }
  const look = startLook(),
    met = knock(wire, name, look, 50)
  met.catch(() => {})
  return { wire, said, met, look, tell: (m: unknown) => wire.hear(JSON.stringify(m)), closed: () => closed }
}
const { island } = visiting().sim.terrain
const welcome = { k: 'welcome', heart: TEMPLE_RULES, id: 2, name: ' Bo\n2 ', island }

test('a knock says who we are, and is over with a welcome', async () => {
  const d = door()
  assert.deepEqual(d.said, [
    JSON.stringify({ k: 'hi', version: VERSION, heart: TEMPLE_RULES, works: WORKS_RULES, name: 'Bo', look: d.look }),
  ])
  // What is no answer is waited out.
  for (const text of ['', '{', 'null', '[5]', '{"k":"start"}', '{"k":"toString"}']) d.wire.hear(text)
  d.wire.gap()
  assert.deepEqual(d.said, [d.said[0], d.said[0]], 'after a cut it is said again')
  d.tell(welcome)
  const w = await d.met
  assert.deepEqual([w.wire, w.id, w.name, w.island.id], [d.wire, 2, 'Bo 2', 'island'])
  assert.equal(d.closed(), 0)
})

test('whoever is not let in hears why, in words', async () => {
  const cases: [(d: ReturnType<typeof door>) => void, RegExp, number][] = [
    [d => d.tell({ k: 'no', why: 'Full' }), /^Full$/, 1],
    [d => d.tell({ k: 'no', why: 5 }), /didn’t work/, 1],
    [d => d.tell({ k: 'no', why: 'x'.repeat(5000) }), /^x{50,200}$/, 1],
    [d => d.tell({ ...welcome, id: 'two' }), /something wrong with it/, 1],
    [d => d.tell({ ...welcome, island: { id: 'island' } }), /something wrong with it/, 1],
    [d => d.wire.closed('closed'), /has closed/, 0],
    [d => d.wire.closed('day 5' as Ending), /5 hours/, 0],
  ]
  const { warn } = console
  console.warn = () => {}
  for (const [answer, why, closed] of cases) {
    const d = door()
    answer(d)
    await assert.rejects(d.met, { message: why })
    assert.equal(d.closed(), closed, `${why}`)
  }
  console.warn = warn
  const works = visiting('rivet-works').sim.terrain.island,
    d = door()
  d.tell({ ...welcome, island: works, works: WORKS_RULES + 1 })
  await assert.rejects(d.met, { message: WORKS_MISMATCH })
})

test('nobody waits for ever at a door', async () => {
  mock.timers.enable({ apis: ['setTimeout'] })
  try {
    const d = door()
    mock.timers.tick(49)
    assert.equal(d.closed(), 0)
    mock.timers.tick(1)
    assert.equal(d.closed(), 1)
    await assert.rejects(d.met, /Nobody answered/)
    // Once they are let in the time is no longer counted.
    const e = door()
    e.tell(welcome)
    await e.met
    mock.timers.tick(1000)
    assert.equal(e.closed(), 0)
  } finally {
    mock.timers.reset()
  }
})
