// Where the router takes each caller: worlds, parties and the list over several relays.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { WebSocket as Socket } from 'ws'
import type { mergeStatus } from '../relay/router/merge.ts'
import { joinParty } from '../src/net/party.ts'
import { call, directory, list, open } from '../src/net/relay.ts'
import { until, visitor, yard } from './relays.ts'
import { cell, cellOf, eventually, link, router } from './routers.ts'

test('a world opened through the router is joined through it, on the cell that has it', async t => {
  const cells = [await cell(t), await cell(t)],
    { url, notes } = await router(t, cells)
  assert.deepEqual(
    notes,
    cells.map(c => `Cell 127.0.0.1:${c.port} answers`),
  )
  for (let i = 0; i < 4; i++) {
    const y = await yard(url),
      a = await visitor(url, y.code),
      b = await visitor(url, y.code),
      here = cellOf(cells, y.code)
    await until(() => y.wires.length === 2, 'both to arrive')
    assert.equal(cells[here].worlds.get(y.code)!.guests.size, 2, 'on the cell that has the world')
    assert.equal(cells[1 - here].worlds.has(y.code), false)
    a.wire.send(`a ${i}`)
    b.wire.send('héllo ☃')
    await until(() => y.heard.length === 2, 'the host to hear')
    assert.deepEqual(y.heard.toSorted(), [`0:a ${i}`, '1:héllo ☃'])
    const big = 'brick '.repeat(300_000)
    y.door.all!(y.wires, big)
    y.wires[1].send('for b')
    await until(() => a.heard.length === 1 && b.heard.length === 2, 'guests to hear')
    assert.ok(a.heard[0] === big && b.heard[0] === big && b.heard[1] === 'for b')
  }
  assert.deepEqual(
    cells.map(c => c.worlds.size),
    [2, 2],
  )
})
test('new worlds go to the cell with the fewest connections', async t => {
  const cells = [await cell(t), await cell(t)],
    { url, r } = await router(t, cells),
    first = await yard(url),
    busy = cellOf(cells, first.code)
  for (let i = 0; i < 3; i++) await visitor(url, first.code)
  await until(() => r.cells.list[busy].load.connections === 4, 'the router to hear how busy it is')
  const more = [await yard(url), await yard(url), await yard(url)]
  assert.deepEqual(
    more.map(y => cellOf(cells, y.code)),
    [1 - busy, 1 - busy, 1 - busy],
    'the other cell until it is as busy',
  )
  // And one after the other when they are level, without waiting to be told: the router counts what it has sent.
  await until(() => r.cells.list[1 - busy].load.connections === 3, 'the router to hear')
  const next = [await yard(url), await yard(url), await yard(url), await yard(url)].map(y => cellOf(cells, y.code))
  assert.deepEqual(next.toSorted(), [0, 0, 1, 1])
  assert.notEqual(next[0], next[1])
})
test('everybody of one party reaches the same cell, also those who come in the same instant', async t => {
  const many = { worldsPerAddress: 99, perAddress: 999, calls: 999 },
    cells = [await cell(t, many), await cell(t, many)],
    { url } = await router(t, cells),
    has = (id: string) => cells.map(c => c.parties.has(id))
  let onBoth = 0
  for (let i = 0; i < 12; i++) {
    const id = link(),
      all = await Promise.all([1, 2, 3].map(n => joinParty(url, id, 'island', `browser-${n}`)))
    t.after(() => all.forEach(p => p.leave()))
    assert.equal(has(id).filter(Boolean).length, 1, 'one cell has the party')
    assert.deepEqual(all.map(p => p.state.me).toSorted(), [1, 2, 3], 'and all three are in it')
    assert.equal(all.filter(p => p.state.lead === p.state.me).length, 1)
    onBoth |= has(id)[0] ? 1 : 2
    // The leader's world is on the party's cell, and so is whoever follows there or comes later by the link.
    if (i % 4) continue
    const lead = all.find(p => p.state.lead === p.state.me)!,
      { code } = await open(url, 'island', { party: id, seat: lead.key }),
      other = all.find(p => p !== lead)!
    await until(() => other.state.code === code, 'the others to hear of the world')
    await call(url, code, 'browser-9', other.key)
    const late = await joinParty(url, id, 'island', 'browser-4')
    t.after(() => late.leave())
    assert.deepEqual([late.state.me, late.state.code], [4, code])
    assert.deepEqual(has(id), [cellOf(cells, code) === 0, cellOf(cells, code) === 1])
  }
  assert.equal(onBoth, 3, 'and parties are spread over the cells')
  // The same with bare lines that say their first words in one go.
  const id = link(),
    said: string[] = [],
    lines = Array.from({ length: 4 }, () => new Socket(url))
  for (const s of lines) {
    t.after(() => s.terminate())
    s.on('open', () => s.send(JSON.stringify({ does: 'party', party: id, island: 'island' })))
    s.on('message', d => String(d)[0] === 'P' && said.push(String(d)))
  }
  await until(() => said.length >= 4, 'all four to be told')
  assert.equal(has(id).filter(Boolean).length, 1)
  assert.deepEqual(said.map(p => (JSON.parse(p.slice(1)) as { me: number }).me).toSorted(), [1, 2, 3, 4], 'one party')
})
test('the list of open games has those of every cell, and the dashboard adds the cells up', async t => {
  const cells = [await cell(t), await cell(t)],
    { url, web } = await router(t, cells),
    yards = [await yard(url, 'island'), await yard(url, 'desert'), await yard(url, 'island')]
  yards.forEach((y, i) => y.door.list!(`world ${i}`))
  await visitor(url, yards[0].code)
  await visitor(url, yards[2].code)
  await visitor(url, yards[2].code)
  await eventually(async () => (await list(url)).length === 3, 'the list')
  assert.deepEqual(
    cells.map(c => c.worlds.size),
    [2, 1],
  )
  assert.deepEqual(
    (await list(url)).map(l => [l.text, l.free]),
    [
      ['world 2', 1],
      ['world 0', 2],
      ['world 1', 3],
    ],
    'the busiest first, whichever cell it is on',
  )
  // A full world is on no list, but its players are counted in the directory.
  await visitor(url, yards[2].code)
  await eventually(async () => (await directory(url)).open.length === 2, 'the full one to go')
  assert.deepEqual([...(await directory(url)).more], [['island', 4]])
  const answer = await fetch(`${web}/list`, { headers: { origin: 'https://a.example' } })
  assert.deepEqual(
    [answer.status, answer.headers.get('access-control-allow-origin'), answer.headers.get('content-type')],
    [200, '*', 'application/json'],
  )
  const s = (await (await fetch(`${web}/status.json`)).json()) as ReturnType<typeof mergeStatus>,
    limit = (name: string) => s.limits.find(l => l.name === name)!
  assert.deepEqual(s.cells, { all: 2, draining: 0 })
  assert.deepEqual(
    [s.now.worlds, s.now.hosts, s.now.guests, s.now.listed, s.now.connections, s.now.spread],
    [3, 3, 4, 3, 7, [0, 1, 1, 0, 1]],
  )
  assert.deepEqual([limit('worlds').used, limit('worlds').most], [3, 400])
  assert.deepEqual([limit('connections').used, limit('lines').used], [7, 6])
  assert.match(await (await fetch(`${web}/status`)).text(), /<title>/)
  assert.equal(await (await fetch(`${web}/healthz`)).text(), 'ok\n')
})
