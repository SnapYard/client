// The relay's dashboard: who may see it, what it counts, and what it remembers.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises'
import { request } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import { WebSocket as Socket } from 'ws'
import { watcherCommands } from '../relay/aws/set-watchers.ts'
import { makePage } from '../relay/dashboard.ts'
import { History, KEPT, type Minute } from '../relay/history.ts'
import { DEFAULTS } from '../relay/options.ts'
import { Rooms } from '../relay/rooms.ts'
import { releaseOf, Status } from '../relay/status.ts'
import { isHere, readWatcher, Watchers } from '../relay/watchers.ts'
import { raw, relay, until, visitor, yard } from './relays.ts'

type Numbers = ReturnType<Status['read']>
const folder = async (t: TestContext) => {
  const dir = await mkdtemp(join(tmpdir(), 'status-'))
  t.after(() => rm(dir, { recursive: true }))
  return dir
}
/** The whole answer to one call as it came, byte for byte but for the time. */
const whole = (port: number, path: string, headers: Record<string, string> = {}, method = 'GET', host = '127.0.0.1') =>
  new Promise<string>((done, no) => {
    const q = request({ host, port, path, method, headers, agent: false }, r => {
      const parts: Buffer[] = []
      r.on('data', (d: Buffer) => parts.push(d))
      r.on('end', () => {
        const heads = r.rawHeaders.map((h, i) => (r.rawHeaders[i - 1] === 'Date' ? '' : h))
        done([r.httpVersion, r.statusCode, r.statusMessage, ...heads, Buffer.concat(parts).toString()].join('\n'))
      })
    })
    q.on('error', no)
    q.end()
  })
const numbers = async (port: number, path = '/status.json') =>
  (await (await fetch(`http://127.0.0.1:${port}${path}`)).json()) as Numbers
const why = (s: Numbers, name: string) => s.refused.find(r => r.why === name)!.all
const limit = (s: Numbers, name: string) => s.limits.find(l => l.name === name)!
const minute = (at: number, some: Partial<Minute> = {}): Minute => ({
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
})

test('a watcher is an address or a range, in either family and however it is written', () => {
  const said = (s: string) => readWatcher(s).text
  assert.equal(said(' 203.0.113.7 '), '203.0.113.7')
  assert.equal(said('203.0.113.0/24'), '203.0.113.0/24')
  assert.equal(said('203.0.113.7/32'), '203.0.113.7')
  assert.equal(said('2001:DB8:0:0::1'), '2001:db8::1')
  assert.equal(said('::ffff:203.0.113.7'), '203.0.113.7')
  assert.equal(said('::ffff:203.0.113.0/120'), '203.0.113.0/24')
  for (const bad of [
    '',
    'home',
    '203.0.113',
    '203.0.113.256',
    '203.0.113.07',
    '203.0.113.7/33',
    '203.0.113.7/',
    '203.0.113.7/-1',
    '203.0.113.7 198.51.100.1',
    '1.2.3.4;reboot',
    '2001:db8::/129',
    '::ffff:1.2.3.4/90',
    'fe80::1%en0',
  ])
    assert.throws(() => readWatcher(bad), /Not an? (address|range)/, bad)
  for (const wide of ['0.0.0.0/0', '10.0.0.0/8', '::/0', '2001::/16', '::ffff:0:0/96'])
    assert.throws(() => readWatcher(wide), /Too wide/, wide)
  assert.ok(isHere('127.0.0.1') && isHere('::1') && isHere('::ffff:127.0.0.1'))
  assert.ok(!isHere('128.0.0.1') && !isHere('::2') && !isHere('127.0.0.1.example') && !isHere('?'))
})
test('the list skips lines that make no sense, and is read again when it changes', async t => {
  const file = join(await folder(t), 'watchers'),
    w = new Watchers(file, 30)
  t.after(() => w.close())
  await w.open()
  assert.ok(!w.has('203.0.113.7') && !w.has('127.0.0.1'), 'no file, nobody')
  await writeFile(file, '# me\n203.0.113.7 # home\r\n\nrubbish\n0.0.0.0/0\n::/0\n198.51.100.0/24\n2001:db8:1::/56\n')
  await until(() => w.has('203.0.113.7'), 'the new list')
  for (const yes of ['::ffff:203.0.113.7', '::ffff:cb00:7107', '198.51.100.255', '2001:db8:1:ff::9'])
    assert.ok(w.has(yes), yes)
  for (const no of ['203.0.113.8', '198.51.101.0', '2001:db8:1:100::9', '::ffff:203.0.113.8', '', '?', 'unknown'])
    assert.ok(!w.has(no), no)
  await writeFile(file, '198.51.100.1\n')
  await until(() => !w.has('203.0.113.7') && w.has('198.51.100.1'), 'the change')
  await rm(file)
  await until(() => !w.has('198.51.100.1'), 'nobody once the file is gone')
})
test('whoever is not a watcher gets what an unknown address gets, whatever they claim', async t => {
  const file = join(await folder(t), 'watchers'),
    me = '203.0.113.7',
    secret = 'let-me-in'
  await writeFile(file, `${me}\n`)
  const { r } = await relay(t, { secret, watchers: file, origins: ['https://snapyard.org'] }),
    proxied = (from: string, key = secret) => ({ 'x-snapyard-origin': key, 'x-forwarded-for': from })
  const nobody: [string, Record<string, string>][] = [
    ['no secret', {}],
    ['a claim without the secret', { 'x-forwarded-for': me }],
    ['a claim with a wrong secret', proxied(me, 'let-me-on')],
    ['a claim with an empty secret', proxied(me, '')],
    ['somebody else', proxied('203.0.113.8')],
    ['a claim that the proxy added to', proxied(`${me}, 198.51.100.9`)],
    ['this computer, through the proxy', proxied('127.0.0.1')],
    ['other names for a claim', { ...proxied('198.51.100.9'), forwarded: `for=${me}`, 'x-real-ip': me }],
    ['nonsense', proxied('203.0.113.7/24')],
  ]
  for (const [who, headers] of nobody) {
    const unknown = await whole(r.port, '/no-such-thing', headers)
    assert.match(unknown, /^1\.1\n404\n/)
    for (const path of ['/status', '/status.json', '/status.json?since=5'])
      assert.equal(await whole(r.port, path, headers), unknown, `${who}: ${path}`)
  }
  assert.match(await whole(r.port, '/status', proxied(me)), /^1\.1\n200\n/)
  assert.match(await whole(r.port, '/status.json', proxied(`198.51.100.9, ${me}`)), /^1\.1\n200\n/)
  assert.match(await whole(r.port, '/status.json', proxied(`::ffff:${me}`)), /^1\.1\n200\n/)
  // Nor is there anything but the two addresses, and only to look at.
  for (const path of ['/status/', '/status?x', '/statusx', '/status.json?since=x', '/status.json?a=1', '/status.html'])
    assert.equal(await whole(r.port, path, proxied(me)), await whole(r.port, '/no-such-thing', proxied(me)), path)
  for (const method of ['POST', 'HEAD', 'OPTIONS', 'DELETE'])
    assert.equal(
      await whole(r.port, '/status', proxied(me), method),
      await whole(r.port, '/no-such-thing', proxied(me), method),
      method,
    )
})
test('without a proxy this computer may look, but nothing that only passes through it', async t => {
  const { r } = await relay(t),
    at = `localhost:${r.port}`,
    no = await whole(r.port, '/no-such-thing')
  assert.match(await whole(r.port, '/status'), /^1\.1\n200\n/)
  assert.match(await whole(r.port, '/status', { host: at }), /^1\.1\n200\n/)
  assert.equal(await whole(r.port, '/status', { 'x-forwarded-for': '127.0.0.1' }), no)
  assert.equal(await whole(r.port, '/status', { forwarded: 'for=127.0.0.1' }), no)
  assert.equal(await whole(r.port, '/status', { host: 'rebound.example' }), no)
  assert.equal(await whole(r.port, '/status', { host: `${at}.example` }), no)
})
test('the numbers follow what happens, and looking changes nothing for players', async t => {
  const { r, url } = await relay(t, { guests: 1, calls: 12, looks: 2 }),
    before = await numbers(r.port)
  assert.deepEqual([before.now.worlds, before.now.hosts, before.now.guests], [0, 0, 0])
  const y = await yard(url),
    a = await visitor(url, y.code)
  await until(() => y.wires.length === 1, 'arrival')
  assert.equal(await raw(url, JSON.stringify({ does: 'join', code: y.code })), 4002)
  assert.equal(await raw(url, '{"does":"join","code":"nowhere"}'), 4001)
  assert.equal(await raw(url, 'hello?'), 4006)
  const lone = await yard(url)
  y.wires[0].send('brick '.repeat(50_000))
  await until(() => a.heard.length, 'the bricks')
  a.wire.send('x'.repeat(20_000))
  await until(() => y.heard.length, 'the answer')
  let s = before
  await until(() => (void numbers(r.port).then(n => (s = n)), s.now.out > 20_000 && s.now.in > 20_000), 'the traffic')
  assert.deepEqual([s.now.worlds, s.now.hosts, s.now.guests, s.now.listed], [2, 2, 1, 0])
  assert.deepEqual(s.now.spread, [0, 1, 1])
  assert.deepEqual([why(s, 'full'), why(s, 'gone'), why(s, 'nonsense')], [1, 1, 1])
  assert.deepEqual([limit(s, 'worlds').used, limit(s, 'worlds').most], [2, DEFAULTS.worlds])
  assert.equal(limit(s, 'connections').used, 3)
  assert.ok(limit(s, 'traffic').used > 300_000 && limit(s, 'share').used >= 300_000)
  // However often somebody looks, it is not counted as a call, as traffic, or against the list of games.
  const sent = r.sent
  for (let i = 0; i < 40; i++) await numbers(r.port)
  assert.ok(r.sent - sent < 2000, `${r.sent - sent} bytes`)
  const list = async () => (await fetch(`http://127.0.0.1:${r.port}/list`)).status
  assert.deepEqual([await list(), await list(), await list()], [200, 200, 429])
  for (let i = 0; i < 20; i++) await raw(url, '{"does":"join","code":"guess"}')
  s = await numbers(r.port)
  assert.equal(why(s, 'looks'), 1)
  assert.ok(why(s, 'calls') > 0)
  assert.equal(s.refused.find(x => x.why === 'calls')!.hour, why(s, 'calls'))
  lone.door.close()
  a.wire.close()
  await until(() => r.worlds.size === 1 && y.left.length, 'them to leave')
  s = await numbers(r.port)
  assert.deepEqual([s.now.worlds, s.now.guests], [1, 0])
})
test('strangers and a used-up day are counted at the door', async t => {
  const { r, url } = await relay(t, { origins: ['https://snapyard.org'], daily: 0 })
  assert.equal(await raw(url, '{"does":"host"}'), 403)
  assert.equal((await fetch(`http://127.0.0.1:${r.port}/list`)).status, 403)
  // Saying no counts toward the day too, and here the day is nothing: so the first refusal used it up.
  assert.equal(
    (await fetch(`http://127.0.0.1:${r.port}/list`, { headers: { origin: 'https://snapyard.org' } })).status,
    503,
  )
  assert.equal(await raw(url, '{"does":"host"}', { origin: 'https://snapyard.org' }), 4005)
  const s = await numbers(r.port)
  assert.deepEqual([why(s, 'origin'), why(s, 'day')], [2, 2])
})
test('the history is by the minute and the day, and never more than it should be', () => {
  const h = new History('')
  for (let at = 0; at < 40 * 1440; at++) h.add(minute(at, { players: at % 7, out: 10 }))
  assert.equal(h.minutes.length, KEPT.minutes)
  assert.equal(h.days.length, KEPT.days)
  assert.deepEqual([h.days.at(-1)!.out, h.days.at(-1)!.peak, h.days.at(-1)!.players], [14_400, 10, 6])
  const last = h.minutes.at(-1)!.at
  assert.equal(h.since(last - 2).minutes.length, 2)
  assert.equal(h.since(last).minutes.length, 0)
  // The same minute again adds up. A clock set back drops what is in the future, and a long pause what is too old.
  h.add(minute(last, { players: 9, out: 5 }))
  assert.deepEqual([h.minutes.at(-1)!.out, h.minutes.at(-1)!.players, h.minutes.length], [15, 9, KEPT.minutes])
  h.add(minute(last - 60))
  assert.equal(h.minutes.at(-1)!.at, last - 60)
  h.add(minute(last + 100 * 1440))
  assert.deepEqual([h.minutes.length, h.days.length], [1, 1])
})
test('the history outlives a restart, and a file that is damaged, old or huge does no harm', async t => {
  const file = join(await folder(t), 'history.json'),
    now = 30_000_000,
    read = async (text?: string) => {
      if (text !== undefined) await writeFile(file, text)
      const h = new History(file)
      await h.load(now * 60_000)
      return h
    }
  const h = await read()
  assert.ok(h.kept, 'a missing file is made')
  h.add(minute(now - 1, { players: 3, out: 7 }))
  h.add(minute(now, { players: 4, out: 8 }))
  await Promise.all([h.save(), h.save()])
  assert.equal((await stat(file)).mode & 0o777, 0o600)
  const good = await readFile(file, 'utf8'),
    again = await read()
  assert.deepEqual([again.minutes, again.days], [h.minutes, h.days])
  for (const bad of [
    '',
    good.slice(0, -20),
    'null',
    '[]',
    '{"version":1}',
    good.replace('"version":1', '"version":99'),
    '{"version":1,"minuteColumns":5,"minutes":7,"dayColumns":["at"],"days":{}}',
    ' '.repeat(KEPT.file + 1),
  ]) {
    const x = await read(bad)
    assert.deepEqual([x.minutes, x.days, x.kept], [[], [], true], bad.slice(0, 60))
  }
  // From before some columns were kept, with rows that are broken, repeated, from the future or long past.
  const old = await read(
    JSON.stringify({
      version: 1,
      minuteColumns: ['at', 'gone', 'players'],
      minutes: [
        [now, 1, 5],
        [now, 1, 6],
        [now - 3, 1, 2],
        [now - 2, 1],
        [now - 1, 1, '<b>'],
        [now + 9, 1, 1],
        [5, 1, 1],
      ],
      dayColumns: ['at', 'players'],
      days: [[Math.floor(now / 1440), -1], null],
    }),
  )
  assert.deepEqual(old.minutes, [minute(now - 3, { players: 2 }), minute(now, { players: 5 })])
  assert.deepEqual(old.days, [])
  const lost = new History(join(file, 'not-a-folder'))
  await lost.load()
  lost.add(minute(now))
  await lost.save()
  assert.deepEqual([lost.kept, lost.minutes.length], [false, 1], 'it goes on without its file')
})
test('a relay that stops and starts again still knows how busy it was', async t => {
  const history = join(await folder(t), 'history.json'),
    first = await relay(t, { history }),
    y = await yard(first.url)
  await visitor(first.url, y.code)
  await new Promise(done => setTimeout(done, 1200))
  await first.r.stop()
  const { r } = await relay(t, { history }),
    s = await numbers(r.port),
    row = (columns: readonly string[], values: number[]) => Object.fromEntries(columns.map((c, i) => [c, values[i]]))
  const last = row(s.history.minuteColumns, s.history.minutes.at(-1)!),
    today = row(s.history.dayColumns, s.history.days.at(-1)!)
  assert.deepEqual([last.players, last.worlds, today.players, s.history.kept], [2, 1, 2, true])
  assert.ok(last.out > 0 && today.out > 0)
})
test('nothing in the answers says who plays, or how to join them', async t => {
  const dir = await folder(t),
    note = 'Rosalind’s castle',
    who = `browser-${randomBytes(6).toString('hex')}`,
    history = join(dir, 'history.json'),
    address = '198.51.100.23',
    me = '203.0.113.7',
    headers = { 'x-snapyard-origin': 's', 'x-forwarded-for': address }
  await writeFile(join(dir, 'watchers'), me)
  const { r, url } = await relay(t, { secret: 's', watchers: join(dir, 'watchers'), history }),
    got: string[] = [],
    guest: string[] = [],
    host = new Socket(url, { headers }),
    keep = (s: Socket, into: string[]) => s.on('message', d => into.push(String(d)))
  keep(host, got).on('open', () => host.send('{"does":"host","group":"secret-group"}'))
  await until(() => got.length, 'a world')
  const { code, key } = JSON.parse(got[0].slice(1)) as { code: string; key: string }
  host.send(`p${note}`)
  const g = new Socket(url, { headers })
  keep(g, guest).on('open', () => g.send(JSON.stringify({ does: 'join', code, who })))
  await until(() => guest.length, 'a guest')
  g.send('mhello from Ada')
  await until(() => got.some(m => m.includes('Ada')), 'a word')
  await raw(url, `{"does":"join","code":"${code}","key":"wrong"}`, headers)
  host.send('b1')
  await until(() => got.includes('-1'), 'the guest to go')
  await new Promise(done => setTimeout(done, 1100))
  const mine = { 'x-snapyard-origin': 's', 'x-forwarded-for': me },
    json = await whole(r.port, '/status.json', mine),
    page = await whole(r.port, '/status', mine)
  assert.match(json, /"worlds":1/)
  host.terminate()
  await r.stop()
  const kept = await readFile(history, 'utf8'),
    guestKey = (JSON.parse(guest[0].slice(1)) as { key: string }).key
  for (const secret of [code, key, guestKey, note, 'Rosalind', who, address, me, 'secret-group', 'Ada'])
    for (const text of [json, page, kept]) assert.ok(!text.includes(secret), secret)
  // More than that: apart from the release and why something was refused, there are only numbers.
  const words = new Set<string>(),
    walk = (v: unknown): void => {
      if (typeof v === 'string') words.add(v)
      else if (v && typeof v === 'object') Object.values(v).forEach(walk)
    }
  walk(JSON.parse(json.split('\n').at(-1)!))
  for (const w of words) assert.match(w, /^[a-z]*$/)
})
test('the page asks nobody else for anything, and puts nothing on itself as HTML', async t => {
  const { r } = await relay(t),
    answer = await fetch(`http://127.0.0.1:${r.port}/status`),
    policy = answer.headers.get('content-security-policy')!,
    text = await answer.text()
  assert.equal(answer.headers.get('cache-control'), 'no-store')
  assert.equal(answer.headers.get('set-cookie'), null)
  assert.match(policy, /^default-src 'none'; style-src 'sha256-[^' ]+'; script-src 'sha256-[^' ]+'; connect-src 'self'/)
  assert.ok(!/unsafe|\*/.test(policy))
  assert.equal(text, (await makePage()).body.toString())
  assert.ok(!/\b(innerHTML|outerHTML|insertAdjacentHTML|createContextualFragment|document\.write|eval)\b/.test(text))
  assert.ok(!/\/\*(style|script)\*\//.test(text) && text.match(/<\/script>/g)!.length === 1)
  assert.deepEqual([...new Set(text.match(/https?:\/\/[^'"\s]+/g))], ['http://www.w3.org/2000/svg'])
})
test('gathering costs next to nothing, even with every place taken', () => {
  const rooms = new Rooms(DEFAULTS),
    guests = new Map([1, 2, 3].map(n => [n, { socket: {} }]))
  for (let i = 0; i < DEFAULTS.worlds; i++)
    rooms.worlds.set(`${i}`, { text: 'x', host: { socket: {} }, guests } as never)
  const s = new Status({ rooms, callers: () => 0, connections: 1, reports: null, history: '' }),
    from = performance.now()
  for (let i = 1; i <= 3000; i++) s.tick(i * 60_000 + 1e12)
  const each = (performance.now() - from) / 3000
  // A second's work and a minute's together. Far above what it takes, for busy computers.
  assert.ok(each < 2, `${each} ms`)
  assert.ok(JSON.stringify(s.read()).length < 400_000)
  assert.ok(JSON.stringify(s.read(1e12)).length < 8000, 'and what the page asks for every time is small')
  void s.stop()
})
test('a release is known by its folder, and the list goes to the server as nothing but addresses', () => {
  assert.equal(releaseOf('/opt/snapyard/releases/20261226101500-1a2b3c4'), '20261226101500-1a2b3c4')
  assert.equal(releaseOf('/Users/somebody/snapyard/relay'), '')
  assert.equal(watcherCommands([]).length, 1)
  const sent = watcherCommands(['203.0.113.7', '::ffff:198.51.100.0/120', '2001:DB8:1::/56']).join('\n')
  assert.match(sent, /'203\.0\.113\.7' '198\.51\.100\.0\/24' '2001:db8:1::\/56' > /)
  assert.ok(!/systemctl|restart/.test(sent), 'nothing restarts')
  for (const bad of ["1.2.3.4'; reboot; '", '$(id)', 'nobody', '--help', '0.0.0.0/0', 'example.org'])
    assert.throws(() => watcherCommands(['203.0.113.7', bad]), Error, bad)
  for (const home of ['192.168.1.20', '10.0.0.5', '127.0.0.1', '172.20.0.0/16', '::1', 'fe80::1', 'fd00::/64'])
    assert.throws(() => watcherCommands([home]), /never sees/, home)
  execFileSync('bash', ['-n', '-c', sent])
  execFileSync('bash', ['-n', '-c', watcherCommands(['nobody']).join('\n')])
})
