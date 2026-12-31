// The relays behind a router: one that drains, is gone, is silent or comes back, and the router stopping itself.
import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { type AddressInfo, connect, createServer, type Socket as Line } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { WebSocket as Socket } from 'ws'
import { AGAIN } from '../relay/options.ts'
import { route } from '../relay/router.ts'
import { CLOSED } from '../relay/server.ts'
import { joinParty } from '../src/net/party.ts'
import { call, list } from '../src/net/relay.ts'
import { raw, until, visitor, yard } from './relays.ts'
import { cell, cellOf, eventually, link, router, SECRET, wait } from './routers.ts'

test('a draining cell takes nothing new, keeps what it has, and says when it is done', async t => {
  const cells = [await cell(t), await cell(t)],
    [old, young] = cells,
    { url, r, notes } = await router(t, cells),
    y = await yard(url),
    a = await visitor(url, y.code)
  assert.equal(cellOf(cells, y.code), 0)
  let done = ''
  void old.drain().then(why => (done = why))
  assert.ok(old.draining && !young.draining)
  // At once, before the router has heard of it: the cell itself says to call again, and that call goes elsewhere.
  const z = await yard(url)
  assert.equal(cellOf(cells, z.code), 1)
  await until(() => r.cells.list[0].load.draining, 'the router to hear')
  // It says so when every cell has answered that look, which is a moment after this one has.
  await until(() => notes.includes(`Cell 127.0.0.1:${old.port} is draining`), 'the router to say so')
  for (let i = 0; i < 3; i++) assert.equal(cellOf(cells, (await yard(url)).code), 1, 'new worlds go to the other')
  // The old world plays on, and somebody new can still join it.
  const b = await visitor(url, y.code)
  await until(() => y.wires.length === 2, 'the newcomer')
  a.wire.send('still here')
  b.wire.send('just came')
  y.door.all!(y.wires, 'welcome')
  await until(() => y.heard.length === 2 && a.heard.length && b.heard.length, 'word both ways')
  // Cut off, they come back to it too.
  a.wire.trip()
  await until(() => a.was.gaps === 1, 'one to come back')
  assert.deepEqual([old.worlds.size, old.worlds.get(y.code)!.guests.size, done], [1, 2, ''])
  y.door.close()
  await until(() => done, 'the cell to say that it is done')
  assert.equal(done, 'empty')
  assert.deepEqual([a.was.closed, b.was.closed], [1, 1])
  await until(() => notes.includes(`Cell 127.0.0.1:${old.port} does not answer`), 'the router to notice')
  assert.equal(cellOf(cells, (await yard(url)).code), 1)
  await assert.rejects(call(url, y.code), /isn’t open/)
})
test('a cell that is not there is passed over, and nothing waits for it', async t => {
  const cells = [await cell(t), await cell(t)],
    gone = await cell(t),
    silent = createServer(() => {}),
    held: Line[] = []
  silent.on('connection', s => held.push(s))
  await new Promise<void>(done => silent.listen(0, '127.0.0.1', done))
  t.after(() => {
    held.forEach(s => s.destroy())
    silent.close()
  })
  await gone.stop()
  const { url, web, r, notes } = await router(t, [gone, silent.address() as AddressInfo, ...cells]),
    from = performance.now()
  assert.deepEqual(
    r.cells.list.map(c => c.up),
    [false, false, true, true],
  )
  assert.equal(notes.filter(n => n.endsWith('does not answer')).length, 2)
  const yards = [await yard(url), await yard(url), await yard(url), await yard(url)]
  assert.deepEqual(yards.map(y => cellOf(cells, y.code)).toSorted(), [0, 0, 1, 1])
  await visitor(url, yards[0].code)
  assert.equal(await raw(url, '{"does":"join","code":"nowhere"}'), CLOSED.gone)
  yards[1].door.list!('here')
  await eventually(async () => (await list(url)).length === 1, 'the list')
  assert.equal(((await (await fetch(`${web}/status.json`)).json()) as { now: { worlds: number } }).now.worlds, 4)
  assert.ok(performance.now() - from < 3000, `${performance.now() - from} ms`)
  // With no cell at all a caller hears what a relay says that is closing down.
  await Promise.all(cells.map(c => c.stop()))
  await until(() => r.cells.list.every(c => !c.up), 'the router to notice')
  assert.equal(await raw(url, '{"does":"host"}'), 503)
  assert.deepEqual(
    [
      (await fetch(`${web}/list`)).status,
      (await fetch(`${web}/healthz`)).status,
      (await fetch(`${web}/status.json`)).status,
    ],
    [503, 503, 503],
  )
  // And one that comes back is used again.
  const back = await cell(t)
  await r.set([back].map(c => ({ host: '127.0.0.1', port: c.port })))
  assert.equal(cellOf([back], (await yard(url)).code), 0)
})
/** A line to a cell that can go silent without closing, as a cell does that is too busy to answer. */
async function deadly(t: TestContext, port: number) {
  let dead = false
  const server = createServer(a => {
    const b = connect(port, '127.0.0.1')
    for (const [x, y] of [
      [a, b],
      [b, a],
    ]) {
      x.on('data', d => dead || y.write(d))
      x.on('error', () => {})
      x.on('close', () => y.destroy())
      t.after(() => x.destroy())
    }
  })
  await new Promise<void>(done => server.listen(0, '127.0.0.1', done))
  t.after(() => server.close())
  return { port: (server.address() as AddressInfo).port, die: (now: boolean) => (dead = now) }
}
test('while a cell does not answer, nobody is told that their world on it is gone', async t => {
  const cells = [await cell(t), await cell(t)],
    slow = await deadly(t, cells[0].port),
    { url, r } = await router(t, [slow, cells[1]], { patience: 150, lost: 1200 }),
    y = await yard(url),
    hello = JSON.stringify({ does: 'join', code: y.code })
  assert.equal(cellOf(cells, y.code), 0)
  slow.die(true)
  await until(() => !r.cells.list[0].up, 'the router to notice')
  // Asked for a world that the silent cell may have, the router drops the line: the page calls again. Not 4001, which ends it for good.
  assert.equal(await raw(url, hello), 1006)
  assert.equal(await raw(url, '{"does":"join","code":"nowhere"}'), 1006)
  assert.equal(cellOf(cells, (await yard(url)).code), 1, 'new worlds go on meanwhile')
  slow.die(false)
  await until(() => r.cells.list[0].up, 'it to answer again')
  assert.match(String(await raw(url, hello)), /^w/, 'and the world was there all along')
  // One that stays silent for long has lost everybody anyway, and is taken for gone.
  slow.die(true)
  await until(() => !r.cells.list[0].up, 'the router to notice')
  await wait(1300)
  assert.equal(await raw(url, hello), CLOSED.gone)
})
test('the router can stop and start: everybody is back in their place a moment later', async t => {
  const cells = [await cell(t), await cell(t)],
    places = cells.map(c => ({ host: '127.0.0.1', port: c.port })),
    first = await route({ port: 0, host: '127.0.0.1', secret: SECRET, cells: places, every: 40 }),
    url = `ws://127.0.0.1:${first.port}`,
    yards = [await yard(url), await yard(url)],
    guests = [await visitor(url, yards[0].code), await visitor(url, yards[1].code)],
    party = await joinParty(url, link(), 'island', 'browser-1')
  let over = ''
  party.over = why => (over = why)
  await until(() => yards.every(y => y.wires.length === 1), 'arrivals')
  await first.stop()
  await wait(300)
  const second = await route({ port: first.port, host: '127.0.0.1', secret: SECRET, cells: places, every: 40 })
  t.after(() => second.stop())
  await until(() => yards.every(y => y.gaps.length) && guests.every(g => g.was.gaps), 'everybody to come back')
  guests.forEach((g, i) => g.wire.send(`still ${i}`))
  yards.forEach((y, i) => y.wires[0].send(`world ${i}`))
  await until(() => yards.every(y => y.heard.length) && guests.every(g => g.heard.length), 'word both ways')
  assert.deepEqual(
    [yards.map(y => y.heard), guests.map(g => g.heard)],
    [
      [['0:still 0'], ['0:still 1']],
      [['world 0'], ['world 1']],
    ],
  )
  assert.deepEqual([yards.map(y => y.left), guests.map(g => g.was.closed), over], [[[], []], [0, 0], ''])
  assert.deepEqual(
    cells.map(c => [c.worlds.size, c.parties.size]).toSorted(),
    [
      [1, 0],
      [1, 1],
    ].toSorted(),
  )
  party.leave()
})
test('the cells are read from a file, again whenever it changes, and nobody is cut off by that', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'cells-')),
    file = join(dir, 'cells'),
    cells = [await cell(t), await cell(t)]
  t.after(() => rm(dir, { recursive: true }))
  await writeFile(file, `# the first\n${cells[0].port}\nrubbish\n`)
  const { url, r, notes } = await router(t, [], { file }),
    y = await yard(url),
    a = await visitor(url, y.code)
  assert.deepEqual([r.cells.list.map(c => c.name), notes[0]], [[`127.0.0.1:${cells[0].port}`], 'Not a cell: rubbish'])
  await writeFile(file, `127.0.0.1:${cells[1].port}  # the next, and the first is no longer listed\n`)
  await until(() => r.cells.list[0]?.port === cells[1].port && r.cells.list[0].up, 'the new list')
  assert.equal(cellOf(cells, (await yard(url)).code), 1)
  a.wire.send('still on the old one')
  await until(() => y.heard.length, 'the old world to go on')
  assert.deepEqual([y.left, a.was], [[], { gaps: 0, closed: 0 }])
  await rm(file)
  await until(() => !r.cells.list.length, 'no file, no cells')
  assert.equal(await raw(url, '{"does":"host"}'), 503)
  assert.equal(AGAIN, 1013)
})
test('a line that breaks says nothing about its cell: the next caller is taken as before', async t => {
  // The router looks at its cell once, at the start: what it thinks of the cell after that, it thinks because of the lines.
  const c = await cell(t, { worldsPerAddress: 99, perAddress: 999, calls: 999 }),
    { url, r } = await router(t, [c], { every: 600_000 })
  for (let i = 0; i < 25; i++) {
    const s = new Socket(url)
    await new Promise<void>(met => {
      s.on('open', () => s.send('{"does":"host"}'))
      s.once('message', () => met())
    })
    // The cell cuts the line while the caller is still talking, so that words arrive for a line that is no longer there.
    const talk = setInterval(() => {
      for (let n = 0; n < 20 && s.readyState === Socket.OPEN; n++) s.send(`m1 ${'x'.repeat(300)}`)
    }, 0)
    c.cut()
    await new Promise(closed => s.once('close', closed))
    clearInterval(talk)
    assert.equal(r.cells.list[0].up, true, `after ${i + 1} broken lines`)
  }
  assert.equal((await yard(url)).code.length, 10)
})
