// What makes a relay one of several: what it answers a router, how it drains, and how the numbers of several add up.
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { request } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { ASKS } from '../relay/cell.ts'
import { DAY, MINUTE, type Minute } from '../relay/history.ts'
import { AGAIN, DEFAULTS } from '../relay/options.ts'
import { readPlaces } from '../relay/router/cells.ts'
import { mergeLists, mergeStatus, type Numbers, Past } from '../relay/router/merge.ts'
import { Rooms } from '../relay/rooms.ts'
import { CLOSED } from '../relay/server.ts'
import { Status } from '../relay/status.ts'
import { joinParty } from '../src/net/party.ts'
import { open } from '../src/net/relay.ts'
import { raw, relay, until, visitor, yard } from './relays.ts'
import { cell, router, SECRET } from './routers.ts'

const link = () => randomBytes(12).toString('hex')
/** The whole answer to one call but for the time, to tell whether two answers are the same. */
const whole = (port: number, path: string, headers: Record<string, string> = {}, method = 'GET') =>
  new Promise<string>((done, no) => {
    const q = request({ host: '127.0.0.1', port, path, method, headers, agent: false }, r => {
      const parts: Buffer[] = []
      r.on('data', (d: Buffer) => parts.push(d))
      r.on('end', () => {
        const heads = r.rawHeaders.map((h, i) => (r.rawHeaders[i - 1] === 'Date' ? '' : h))
        done([r.statusCode, ...heads, Buffer.concat(parts).toString()].join('\n'))
      })
    })
    q.on('error', no)
    q.end()
  })

test('a cell answers a router on this computer that says the secret, and nobody else that there is anything', async t => {
  const c = await cell(t),
    lone = (await relay(t, { secret: SECRET })).r,
    open = (await relay(t, { cell: true })).r,
    { r } = await router(t, [c]),
    unknown = await whole(c.port, '/no-such-thing'),
    paths = ['/cell/load', '/cell/has?code=x', '/cell/status', '/cell/drain']
  assert.match(unknown, /^404\n/)
  const nobody: [string, Record<string, string>][] = [
    ['no secret', {}],
    ['a guess', { [ASKS]: 'a-guess' }],
    ['an empty secret', { [ASKS]: '' }],
    ['the secret where a web server says it, which it does for everybody', { 'x-snapyard-origin': SECRET }],
  ]
  for (const [who, headers] of nobody)
    for (const path of paths)
      for (const method of ['GET', 'POST'])
        assert.equal(await whole(c.port, path, headers, method), unknown, `${who}: ${method} ${path}`)
  const said = { [ASKS]: SECRET }
  for (const [method, path] of [
    ['POST', '/cell/load'],
    ['GET', '/cell/drain'],
    ['GET', '/cell/'],
    ['GET', '/cell/loads'],
    ['DELETE', '/cell/has'],
  ])
    assert.equal(await whole(c.port, path, said, method), unknown, `${method} ${path}`)
  // A relay that was not started as a cell answers none of it, whoever asks, and neither does a cell without a secret.
  for (const path of paths) {
    assert.equal(await whole(lone.port, path, said), await whole(lone.port, '/no-such-thing', said), path)
    assert.equal(await whole(open.port, path, { [ASKS]: '' }), await whole(open.port, '/no-such-thing'), path)
  }
  // Nor does a router pass such a call on from outside.
  for (const path of paths) assert.match(await whole(r.port, path, said), /^404\n/, path)
  const ask = async (path: string, method = 'GET') =>
    (await (await fetch(`http://127.0.0.1:${c.port}${path}`, { method, headers: said })).json()) as {
      has?: boolean
      status?: Numbers
      load: object
    }
  const free = { worlds: DEFAULTS.worlds, parties: DEFAULTS.parties }
  assert.deepEqual(await ask('/cell/load'), { load: { draining: false, worlds: 0, parties: 0, connections: 0, free } })
  const y = await yard(`ws://127.0.0.1:${r.port}`),
    id = link(),
    friend = await joinParty(`ws://127.0.0.1:${r.port}`, id, 'island', 'browser-1')
  t.after(() => friend.leave())
  const load = {
    draining: false,
    worlds: 1,
    parties: 1,
    connections: 2,
    free: { worlds: free.worlds - 1, parties: free.parties - 1 },
  }
  assert.deepEqual(await ask(`/cell/has?code=${y.code}`), { has: true, load })
  assert.deepEqual(await ask(`/cell/has?party=${id}`), { has: true, load })
  assert.deepEqual(await ask(`/cell/has?code=${id}`), { has: false, load }, 'a party is not a world')
  assert.deepEqual(await ask('/cell/has'), { has: false, load })
  const { status } = await ask('/cell/status?since=99999999999')
  assert.deepEqual([status!.now.worlds, status!.now.parties, status!.history.minutes], [1, 1, []])
  assert.equal(c.draining, false)
  assert.deepEqual(await ask('/cell/drain', 'POST'), { load: { ...load, draining: true } })
  assert.equal(c.draining, true)
})
test('a relay that drains begins nothing new, and whoever is on it plays on until the last has gone', async t => {
  const { r, url } = await relay(t),
    y = await yard(url),
    id = link(),
    lead = await joinParty(url, id, 'island', 'browser-1'),
    first = await open(url, 'island', { party: id, seat: lead.key })
  let done = ''
  void r.drain().then(why => (done = why))
  void r.drain(0)
  assert.equal(r.draining, true)
  // The page calls again when it hears this, and behind a router that call goes to another relay.
  assert.equal(AGAIN, 1013)
  assert.equal(await raw(url, '{"does":"host"}'), AGAIN)
  assert.equal(await raw(url, '{"does":"host","group":"island"}'), AGAIN)
  assert.equal(await raw(url, JSON.stringify({ does: 'party', party: link(), island: 'island' })), AGAIN)
  // What is wrong anyway is still said to be wrong.
  assert.equal(await raw(url, JSON.stringify({ does: 'host', party: link(), seat: 'x' })), CLOSED.gone)
  assert.equal(await raw(url, '{"does":"join","code":"nowhere"}'), CLOSED.gone)
  assert.equal(await raw(url, '{"does":"party","party":"short","island":"island"}'), CLOSED.nonsense)
  // Its worlds can be joined, come back to after a dropout, and are on the list.
  const a = await visitor(url, y.code)
  await until(() => y.wires.length === 1, 'arrival')
  ;(y.door as unknown as { trip(): void }).trip()
  await until(() => y.gaps.length === 1 && a.was.gaps === 1, 'the host to come back')
  y.door.list!('still open')
  await until(() => r.worlds.get(y.code)!.text, 'the list')
  assert.equal(((await (await fetch(`http://127.0.0.1:${r.port}/list`)).json()) as unknown[]).length, 1)
  // Its parties take whoever comes by their link, and go on to their next island: a party cannot go to another relay.
  const second = await joinParty(url, id, 'island', 'browser-2')
  assert.deepEqual([second.state.me, second.state.code], [2, first.code])
  lead.move('desert')
  await until(() => second.state.island === 'desert' && second.state.code === null, 'the move')
  const next = await open(url, 'desert', { party: id, seat: lead.key })
  await until(() => second.state.code === next.code, 'the next world')
  assert.deepEqual([r.worlds.size, r.parties.size], [2, 1])
  // It stops by itself when the last world and the last party have gone, and not before.
  y.door.close()
  next.door.close()
  second.leave()
  await new Promise(wait => setTimeout(wait, 1200))
  assert.deepEqual([r.worlds.size, r.parties.size, done], [0, 1, ''])
  lead.leave()
  await until(() => done, 'it to stop', 3000)
  assert.equal(done, 'empty')
  assert.equal(await raw(url, '{"does":"host"}'), 1006, 'nothing listens there any more')
})
test('a draining relay closes what is left when its time is up, as a stop does', async t => {
  const { r, url } = await relay(t, { drain: 1 / 120 }),
    y = await yard(url),
    a = await visitor(url, y.code),
    from = performance.now()
  let closed = false
  y.door.closed = () => (closed = true)
  assert.equal(await r.drain(), 'limit')
  assert.ok(performance.now() - from > 450, 'not before its time')
  await until(() => closed && a.was.closed === 1, 'both to be told that the island has closed')
  assert.equal(r.worlds.size, 0)
  // Stopping it again, as a test or a signal would, does no harm.
  await r.stop()
})
test('lists of open games from several cells are one list, and a list that makes no sense is left out', () => {
  const one = [{ code: 'a', free: 2, text: 'A' }],
    two = [
      { code: 'b', free: 1, text: 'B' },
      { code: 'c', free: 3, text: 'C' },
    ]
  assert.deepEqual(JSON.parse(mergeLists([JSON.stringify(one), '{', JSON.stringify(two), 'null'], false)), [
    two[0],
    one[0],
    two[1],
  ])
  assert.equal(mergeLists([], false), '[]')
  const full = (open: object[], more: [string, number][]) => JSON.stringify({ open, more })
  assert.deepEqual(
    JSON.parse(
      mergeLists(
        [
          full(one, [
            ['island', 4],
            ['desert', 2],
          ]),
          full(two, [['island', 3]]),
          '[]',
        ],
        true,
      ),
    ),
    {
      open: [two[0], one[0], two[1]],
      more: [
        ['island', 7],
        ['desert', 2],
      ],
    },
  )
  assert.deepEqual(readPlaces('5201, 127.0.0.1:5202\n[::1]:5203 # the third\n\nrelay.internal:80,x,70000,1.2.3.4'), {
    places: [
      { host: '127.0.0.1', port: 5201 },
      { host: '127.0.0.1', port: 5202 },
      { host: '::1', port: 5203 },
      { host: 'relay.internal', port: 80 },
    ],
    wrong: ['x', '70000', '1.2.3.4'],
  })
})
test('the numbers of several cells add up to those of one relay', () => {
  const read = () => {
    const status = new Status({
        rooms: new Rooms(DEFAULTS),
        callers: () => 0,
        connections: 100,
        reports: null,
        history: '',
      }),
      s = status.read()
    void status.stop()
    return s
  }
  const a = read(),
    b = read(),
    limit = (s: Numbers, name: string) => s.limits.find(l => l.name === name)!
  Object.assign(a, { uptime: 500, release: '20261226101500-1a2b3c4', dayLeft: 40_000 })
  Object.assign(b, { uptime: 20, release: '20261227101500-5d6e7f8', dayLeft: 86_000 })
  Object.assign(a.now, { worlds: 3, hosts: 3, guests: 5, connections: 9, in: 100, out: 4000, spread: [0, 1, 2] })
  Object.assign(b.now, { worlds: 1, hosts: 1, guests: 3, connections: 4, in: 10, out: 600, spread: [0, 0, 0, 0, 1] })
  Object.assign(limit(a, 'traffic'), { used: 7e9 })
  Object.assign(limit(b, 'traffic'), { used: 1e9 })
  Object.assign(limit(a, 'lines'), { used: 3 })
  Object.assign(limit(b, 'lines'), { used: 20 })
  a.refused.find(r => r.why === 'full')!.all = 2
  b.refused.find(r => r.why === 'full')!.all = 5
  b.refused.find(r => r.why === 'full')!.hour = 1
  b.refused.push({ why: 'a-reason-of-a-newer-version' as never, hour: 1, all: 1 })
  a.reports = { kept: 12, most: 2000 }
  b.reports = { kept: 14, most: 2000 }
  Object.assign(a.process, { memory: 100, heap: 10, busy: 0.4, delay: { usual: 1, worst: 30 } })
  Object.assign(b.process, { memory: 80, heap: 8, busy: 0.1, delay: { usual: 2, worst: 9 } })
  const history = { ...a.history, kept: true },
    self = { memory: 50, heap: 5, busy: 0.2, delay: { usual: 0.5, worst: 12 } },
    s = mergeStatus([a, b], history, self, 1)
  assert.deepEqual(s.cells, { all: 2, draining: 1 })
  // Of the cell that started last: it is the one that new worlds go to.
  assert.deepEqual([s.release, s.uptime, s.dayLeft], ['20261227101500-5d6e7f8', 20, 40_000])
  assert.deepEqual(
    [s.now.worlds, s.now.hosts, s.now.guests, s.now.connections, s.now.in, s.now.out, s.now.spread],
    [4, 4, 8, 13, 110, 4600, [0, 1, 2, 0, 1]],
  )
  // What is for everybody is added up, limit and all, because each cell has its own. What is for each address is the nearest to its limit.
  assert.deepEqual(limit(s, 'traffic'), { name: 'traffic', used: 8e9, most: 2 * DEFAULTS.daily * 1e9, each: false })
  assert.deepEqual(limit(s, 'worlds').most, 2 * DEFAULTS.worlds)
  assert.deepEqual(limit(s, 'lines'), { name: 'lines', used: 20, most: DEFAULTS.perAddress, each: true })
  assert.deepEqual(
    s.limits.map(l => l.name),
    a.limits.map(l => l.name),
  )
  assert.deepEqual(
    s.refused.find(r => r.why === 'full'),
    { why: 'full', hour: 1, all: 7 },
  )
  assert.deepEqual(s.refused.at(-1), { why: 'a-reason-of-a-newer-version', hour: 1, all: 1 })
  assert.equal(s.refused.length, a.refused.length + 1)
  assert.deepEqual(s.reports, { kept: 14, most: 2000 }, 'they share a folder')
  // Memory is all of them with the router. Busy and late are the worst of them, the router too.
  assert.deepEqual(s.process, { memory: 230, heap: 23, busy: 0.4, delay: { usual: 2, worst: 30 } })
  assert.equal(mergeStatus([b], history, { ...self, busy: 0.9 }, 0).process.busy, 0.9)
  assert.equal(s.history, history)
  assert.equal(
    mergeStatus(
      [
        { ...a, reports: null },
        { ...b, reports: null },
      ],
      history,
      self,
      0,
    ).reports,
    null,
  )
})
test('the history behind a router is what the cells counted in each minute, each minute once', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'past-')),
    file = join(dir, 'history.json'),
    row = (at: number, some: Partial<Minute> = {}): Minute => ({
      at,
      players: 0,
      worlds: 0,
      out: 0,
      in: 0,
      refused: 0,
      delay: 0,
      busy: 0,
      memory: 0,
      ...some,
    }),
    of = (rows: Minute[], columns: readonly string[] = MINUTE) => ({
      kept: false,
      minuteColumns: columns as typeof MINUTE,
      minutes: rows.map(m => columns.map(n => (m as Record<string, number>)[n])),
      dayColumns: DAY,
      days: [],
    }),
    day = 20_000 * 1440,
    now = (day + 10) * 60_000 + 7000
  t.after(() => rm(dir, { recursive: true }))
  const past = new Past(file)
  await past.history.load(now)
  assert.equal(past.last, -1)
  const old = of([
      row(day + 7, { players: 3, worlds: 1, out: 100, in: 10, refused: 1, delay: 5, busy: 0.2, memory: 50 }),
      row(day + 8, { players: 4, worlds: 2, out: 300, in: 30, delay: 2, busy: 0.5, memory: 50 }),
      row(day + 10, { players: 9, out: 999 }),
    ]),
    // A cell of an older version, whose columns are in another order and one short.
    young = of(
      [row(day + 8, { players: 2, worlds: 1, out: 50, in: 5, refused: 2, delay: 9, busy: 0.1, memory: 40 })],
      ['out', 'at', 'players', 'worlds', 'in', 'refused', 'delay', 'busy'],
    )
  past.note([old, young], now)
  assert.deepEqual(past.history.minutes, [
    row(day + 7, { players: 3, worlds: 1, out: 100, in: 10, refused: 1, delay: 5, busy: 0.2, memory: 50 }),
    row(day + 8, { players: 6, worlds: 3, out: 350, in: 35, refused: 2, delay: 9, busy: 0.5, memory: 50 }),
  ])
  assert.equal(past.last, day + 8, 'the minute that is still running is not noted')
  // Asked again, the cells say the same, and a minute that is noted stays as it is.
  past.note([old, young], now)
  past.note([of([row(day + 10, { players: 1, out: 20 }), row(day + 9, { players: 5, out: 10 })])], now + 60_000)
  assert.deepEqual(
    past.history.minutes.map(m => [m.at - day, m.players, m.out]),
    [
      [7, 3, 100],
      [8, 6, 350],
      [9, 5, 10],
      [10, 1, 20],
    ],
  )
  // A day has the most that there were at once, and all that was sent.
  assert.deepEqual(past.history.days, [{ at: 20_000, players: 6, worlds: 3, out: 480, in: 45, refused: 3, peak: 350 }])
  // It is kept where a lone relay keeps its history, and so goes on from that.
  await past.history.save()
  const again = new Past(file)
  await again.history.load(now + 120_000)
  assert.equal(again.last, day + 10)
  assert.equal((JSON.parse(await readFile(file, 'utf8')) as { version: number }).version, 1)
})
test('the dashboard of a router is for those who may watch, as that of a relay is', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'watch-')),
    file = join(dir, 'watchers'),
    history = join(dir, 'history.json'),
    me = '203.0.113.7',
    cells = [await cell(t), await cell(t)]
  t.after(() => rm(dir, { recursive: true }))
  await writeFile(file, `${me}\n`)
  // By itself, as on somebody's own computer: that computer may look, and nothing that only passes through it.
  const front = await router(t, cells, { history }),
    no = await whole(front.r.port, '/no-such-thing')
  assert.match(await whole(front.r.port, '/status'), /^200\n/)
  assert.match(await whole(front.r.port, '/status.json?since=5'), /^200\n/)
  assert.equal(await whole(front.r.port, '/status', { 'x-forwarded-for': '127.0.0.1' }), no)
  assert.equal(await whole(front.r.port, '/status.json', { forwarded: 'for=127.0.0.1' }), no)
  assert.equal(await whole(front.r.port, '/status', { host: 'rebound.example' }), no)
  // Behind a web server: whoever the web server says is on the list, and nobody who only says so themselves.
  const behind = await router(t, cells, { behind: true, watchers: file }),
    proxied = (from: string, key = SECRET) => ({ 'x-snapyard-origin': key, 'x-forwarded-for': from }),
    unknown = await whole(behind.r.port, '/no-such-thing')
  for (const [who, headers] of [
    ['no secret', {}],
    ['a claim without the secret', { 'x-forwarded-for': me }],
    ['a claim with a wrong secret', proxied(me, 'a-guess')],
    ['somebody else', proxied('203.0.113.8')],
    ['a claim that the web server added to', proxied(`${me}, 198.51.100.9`)],
    ['this computer', proxied('127.0.0.1')],
  ] as [string, Record<string, string>][])
    for (const path of ['/status', '/status.json', '/status.json?since=5'])
      assert.equal(await whole(behind.r.port, path, headers), unknown, `${who}: ${path}`)
  assert.match(await whole(behind.r.port, '/status', proxied(me)), /^200\n/)
  assert.match(await whole(behind.r.port, '/status.json', proxied(`198.51.100.9, ${me}`)), /^200\n/)
  // Numbers only, of both cells, with the history that the router keeps.
  const s = JSON.parse((await whole(front.r.port, '/status.json')).split('\n').at(-1)!) as ReturnType<
    typeof mergeStatus
  >
  assert.deepEqual([s.cells, s.history.kept, s.history.minutes], [{ all: 2, draining: 0 }, true, []])
  await front.r.stop()
  assert.equal((JSON.parse(await readFile(history, 'utf8')) as { version: number }).version, 1)
})
