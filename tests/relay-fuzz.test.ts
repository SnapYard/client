// Garbage and bad manners from strangers, and two people in a world of their own who must not notice any of it.
// What is sent is made from a seed. FUZZ_SEED=<number> makes it again as it was: a failure says which.
import assert from 'node:assert/strict'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { LISTED, LONGEST, PACE } from '../relay/options.ts'
import { aimOf } from '../relay/router/hello.ts'
import { CLOSED, serve } from '../relay/server.ts'
import { relay, until } from './relays.ts'
import { cell, router } from './routers.ts'
import { ask, type Caller, caller, type Dice, fuzz, joins, link, nap, quiet, tcp } from './strangers.ts'

/** Values that no field should have, as they would stand in the JSON. */
const WRONG = [
  ...['null', 'true', 'false', '0', '-1', '-0', '1.5', '1e400', '-1e400', '9'.repeat(200), '""', '" "', '"\\u0000"'],
  ...['[]', '{}', '[[]]', '["a"]', '{"length":3}', '{"toString":1}', '{"toString":null,"valueOf":null}'],
  ...['{"__proto__":{"does":"host"}}', '{"constructor":{"prototype":{"a":1}}}', '"__proto__"', '"constructor"'],
  ...['"toString"', '"\\ud800"', `"${'x'.repeat(300)}"`, `${'['.repeat(120)}${']'.repeat(120)}`],
  ...['NaN', 'undefined', '-', '"', '\u0000'],
]
/** Every kind of first word, right in all but one field, for each wrong value of each field. And some that are wrong all over. */
function firstWords(d: Dice, world: { code: string; key: string }, party: { link: string; key: string }) {
  const q = JSON.stringify,
    kinds = [
      { does: '"host"', group: '"some-group"' },
      { does: '"host"', code: q(world.code), key: '"not-the-key"' },
      { does: '"host"', party: q(party.link), seat: '"not-the-key"' },
      { does: '"join"', code: q(world.code), who: q(`browser-${d.below(1e6)}`), seat: '"x"' },
      { does: '"join"', code: q(world.code), key: '"not-the-key"' },
      { does: '"party"', party: q(party.link), island: '"island"', who: '"browser-0"', key: '"x"' },
    ] as Record<string, string>[],
    text = (m: Record<string, string>) => `{${Object.entries(m).map(([k, v]) => `"${k}":${v}`)}}`,
    all: (string | Buffer)[] = []
  for (const kind of kinds)
    for (const field of Object.keys(kind)) for (const wrong of WRONG) all.push(text({ ...kind, [field]: wrong }))
  const fields = ['does', 'code', 'key', 'group', 'party', 'seat', 'who', 'island', '__proto__', 'constructor']
  for (let i = 0; i < 120; i++) {
    const m = { ...d.pick(kinds) }
    for (let n = 1 + d.below(4); n > 0; n--) m[d.pick(fields)] = d.pick(WRONG)
    all.push(text(m))
  }
  for (const w of WRONG) all.push(w)
  for (let i = 0; i < 40; i++) all.push(d.bytes(d.below(700)), d.bytes(d.below(500)).toString('latin1'))
  all.push('', 'q', 'm1 x', '['.repeat(100_000), `{"does":"host","group":"${'g'.repeat(1e6)}"}`)
  return all
}
/** Says each of them on a line of its own. All are answered, or closed: nobody is left waiting. */
async function sayAll(url: string, d: Dice, words: (string | Buffer)[]) {
  for (let i = 0; i < words.length; i += 40) {
    const some = words.slice(i, i + 40).map(w => ({ w, c: caller(url, d.ip(), w) }))
    for (const { w, c } of some)
      await until(() => c.got.length || c.end, `an answer to ${String(w).slice(0, 200)}`, 5000)
    for (const { c } of some)
      if (d.chance(0.5)) c.s.terminate()
      else c.s.close()
  }
}

const ids = [
  '',
  '0',
  '1',
  '2',
  '1,2,3',
  '1,1,1',
  '-1',
  '01',
  '1e1',
  '0x1',
  ' 1',
  '1.5',
  'NaN',
  '1,',
  ',',
  '9'.repeat(30),
]
/** Something for a host, a guest or a member of a party to say once they are in. Mostly almost right. */
function word(d: Dice): string | Buffer {
  const rest = () =>
    d.pick(['', ' ', ' x', '\u0000', '☃'.repeat(d.below(50)), 'x'.repeat(d.below(3000)), d.pick(WRONG)])
  const n = d.below(100)
  if (n < 2) return d.bytes(d.below(200))
  if (n < 3) return ''
  if (n < 70) return `${d.pick([...'mmmddxbtlpzw~+-.:P'])}${d.pick(ids)}${rest()}`
  if (n < 80) return `t${d.pick(['island', 'desert', '..', '__proto__', 'A', '-'.repeat(60)])}`
  if (n < 81) return 'x'.repeat(100_000)
  return d.bytes(d.below(60)).toString('latin1') || 'm'
}
/** Worlds and parties whose people talk nonsense to each other. */
async function nonsense(url: string, d: Dice) {
  for (let round = 0; round < 25; round++) {
    const host = caller(url, d.ip(), '{"does":"host"}')
    await host.in()
    const { code, key } = host.told(),
      l = link(d),
      comes = `{"does":"party","party":"${l}","island":"island"}`,
      all = [host, caller(url, d.ip(), joins(code)), caller(url, d.ip(), joins(code)), caller(url, d.ip(), comes)]
    // One who talks before they have joined, and all in one breath.
    all.push(
      caller(url, d.ip(), String(word(d)) || 'm', joins(code), 'mx'),
      caller(url, d.ip(), joins(code), 'mx', 'q', 'mx'),
    )
    all.push(caller(url, d.ip(), comes, 'tdesert', 'z'))
    for (let i = 0; i < 12; i++) {
      for (const c of all) for (let n = d.below(4); n > 0; n--) c.say(word(d))
      if (d.chance(0.15)) all.push(caller(url, d.ip(), JSON.stringify({ does: 'host', code, key })))
      if (d.chance(0.15)) d.pick(all).s.terminate()
      await nap(2)
    }
    for (const c of all)
      if (d.chance(0.5)) c.s.terminate()
      else c.s.close(d.pick([1000, 3000, 4999]))
  }
}

const HELLO = (ip: string, more = '') =>
  `GET / HTTP/1.1\r\nHost: x\r\nX-Snapyard-Origin: s\r\nX-Forwarded-For: ${ip}\r\nConnection: Upgrade\r\nUpgrade: websocket\r\n` +
  `Sec-WebSocket-Version: 13\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n${more}\r\n`
/** One frame, as wrong as you like: the first byte, the length as it is claimed, and the payload with a mask of zeros. */
const frame = (first: number, payload: Buffer, claimed = payload.length, masked = true) => {
  const head = claimed < 126 ? Buffer.from([first, claimed]) : Buffer.alloc(10)
  if (claimed >= 126) {
    head.set([first, 127])
    head.writeBigUInt64BE(BigInt(claimed), 2)
  }
  if (masked) head[1] |= 128
  return Buffer.concat([head, masked ? Buffer.alloc(4) : Buffer.alloc(0), payload])
}
/** Callers who do not keep to HTTP or to WebSocket. What is left open after a moment is dropped. */
async function brokenLines(port: number, d: Dice) {
  const x = Buffer.from('x'),
    big = Number.MAX_SAFE_INTEGER,
    code = (n: number) => Buffer.from([n >> 8, n & 255]),
    frames = [
      frame(0x81, x, 1, false),
      ...[0xc1, 0xa1, 0x91, 0x83, 0x8b, 0x80, 0x01].map(b => frame(b, x)),
      ...[0x81, 0x82, 0x89, 0x88].flatMap(b => [frame(b, x, big), frame(b, x, 1e6), frame(b, Buffer.alloc(200))]),
      Buffer.from([0x81, 0xff, ...Array<number>(12).fill(255)]),
      ...[0, 999, 1005, 1006, 1015, 65535].map(n => frame(0x88, code(n))),
      frame(0x88, x),
      frame(0x81, Buffer.from([0xc3, 0x28, 0xff])),
      Buffer.concat(Array.from({ length: 200 }, (_, i) => frame(i ? 0 : 1, x))),
      Buffer.concat(Array.from({ length: 300 }, () => frame(0x89, x))),
    ],
    asks = [
      'GET / HTTP/1.1\r\n\r\n',
      `${'x'.repeat(100_000)}`,
      `GET /${'y'.repeat(20_000)} HTTP/1.1\r\nHost: x\r\n\r\n`,
      'CONNECT x:1 HTTP/1.1\r\nHost: x\r\n\r\n',
      'GET http://[ HTTP/1.1\r\nHost: x\r\n\r\n',
      'GET /cell/has?code=%zz HTTP/1.1\r\nHost: x\r\n\r\n',
      'GET /status.json?since=-1 HTTP/1.1\r\nHost: x\r\nX-Forwarded-For: ::ffff:1.2.3.4%x\r\nX-Snapyard-Origin: s\r\n\r\n',
      'POST /report HTTP/1.1\r\nHost: x\r\nContent-Length: 99\r\n\r\nhalf',
      'GET /list HTTP/1.1\r\nHost: x\r\nTransfer-Encoding: chunked\r\n\r\nzz\r\n',
      ...['Sec-WebSocket-Extensions: ;;,=\r\n', 'Sec-WebSocket-Protocol: ,,\r\n', 'Sec-WebSocket-Key: x\r\n'].map(h =>
        HELLO(d.ip(), h),
      ),
      HELLO(d.ip()).replace('GET /', 'POST /list'),
      HELLO(d.ip()).replace('Version: 13', 'Version: -1'),
      HELLO('1'.repeat(5000)),
    ],
    sent = [
      ...asks.map(a => [a]),
      ...frames.map(f => [HELLO(d.ip()), f]),
      ...frames.map(f => [Buffer.concat([Buffer.from(HELLO(d.ip())), frame(0x81, Buffer.from('{"does":"host"}')), f])]),
      ...Array.from({ length: 40 }, () => [HELLO(d.ip()), d.bytes(1 + d.below(300))]),
      ...Array.from({ length: 10 }, () => [d.bytes(1 + d.below(300))]),
    ]
  await Promise.all(sent.map(parts => tcp(port, 300 + d.below(300), ...parts)))
}
/** Hundreds who come and go at once, each at another moment of coming in. */
async function storm(url: string, d: Dice, code: string) {
  const all = Array.from({ length: 400 }, (_, i) =>
    caller(url, `9.9.9.${i % 25}`, d.pick(['{"does":"host"}', joins(code), 'x', '{"does":"party"}'])),
  )
  await Promise.all(
    all.map(async c => {
      await nap(d.below(150))
      c.s.terminate()
    }),
  )
  await until(() => all.every(c => c.end), 'the storm to be over')
}
/** Hosts who vanish just when somebody comes, two who come with one key, and names that are taken. */
async function edges(url: string, d: Dice) {
  for (let i = 0; i < 24; i++) {
    const host = caller(url, d.ip(), '{"does":"host"}')
    await host.in()
    const { code, key } = host.told(),
      who = 'the-same-browser',
      a = caller(url, d.ip(), joins(code, { who })),
      b = caller(url, d.ip(), joins(code, { who }))
    if (i % 3 === 0) await Promise.all([a.in(), b.in()])
    else await nap(d.below(6))
    const how = d.pick(['q', 'x1', 'b1', 'drop', 'again'])
    if (how === 'drop') host.s.terminate()
    else if (how !== 'again') host.say(how)
    const c = caller(url, d.ip(), joins(code, { who })),
      back = how === 'again' ? caller(url, d.ip(), JSON.stringify({ does: 'host', code, key })) : null
    // Everybody hears something: that they are in, or why not.
    await until(() => [a, b, c].every(x => x.got.length || x.end), `an answer after "${how}"`)
    if (a.got.length && !a.end) {
      const twice = joins(code, { key: a.told().key }),
        [one, two] = [caller(url, d.ip(), twice), caller(url, d.ip(), twice)]
      await until(() => [one, two].every(x => x.got.length || x.end), 'both who have the same key')
      await until(() => [a, one, two].filter(x => !x.end).length <= 1, 'no more than one of them to be left')
      for (const x of [one, two]) x.s.terminate()
    }
    for (const x of [a, b, c, host, back]) x?.s.terminate()
  }
  assert.equal(await caller(url, d.ip(), joins('nosuchroom')).out('a world that is not there'), CLOSED.gone)
}

/** What the relay says of itself: people, connections, and the most of anything that it holds against one address. */
async function books(port: number) {
  const { status, body } = await ask(port, '/status.json', '203.0.113.9')
  assert.equal(status, 200)
  const { now: n, limits } = JSON.parse(body) as {
      now: Record<string, number>
      limits: { name: string; used: number }[]
    },
    used = (name: string) => limits.find(l => l.name === name)!.used
  return {
    ...{ worlds: n.worlds, hosts: n.hosts, guests: n.guests, away: n.away, listed: n.listed },
    ...{ parties: n.parties, inParties: n.inParties, connections: n.connections },
    ...{ lines: used('lines'), places: used('places'), waiting: used('waiting') },
    timers: process.getActiveResourcesInfo().filter(k => k === 'Timeout').length,
  }
}

fuzz('garbage from strangers harms nobody in another world, and leaves nothing behind', async (t, d) => {
  const dir = await mkdtemp(join(tmpdir(), 'snapyard-fuzz-'))
  t.after(() => rm(dir, { recursive: true }))
  await writeFile(join(dir, 'watchers'), '203.0.113.9\n')
  const { r, url } = await relay(t, {
      ...{ secret: 's', watchers: join(dir, 'watchers'), reports: join(dir, 'reports') },
      ...{ grace: 400, brief: 100, moving: 1500, still: 1000, calls: 1e6 },
    }),
    pair = await quiet(url)
  t.after(() => pair.stop())
  const before = await books(r.port)
  assert.deepEqual([before.worlds, before.guests, before.connections, before.lines, before.places], [1, 1, 2, 1, 1])

  // Some say nothing, and some stop in the middle of a word. They wait while the others make their noise.
  const began = performance.now(),
    silent = Array.from({ length: 30 }, () => caller(url, d.ip())),
    halfway = Array.from({ length: 5 }, () => caller(url, d.ip(), '{"does":"host"}'))
  await Promise.all(halfway.map(c => c.in()))
  for (const c of halfway) c.write(frame(0x81, Buffer.from('m1 '), 1000))

  const target = caller(url, d.ip(), '{"does":"host"}'),
    party = { link: link(d), key: '' },
    leader = caller(url, d.ip(), JSON.stringify({ does: 'party', party: party.link, island: 'island' }))
  await Promise.all([target.in(), leader.in()])
  party.key = leader.told().key
  await sayAll(url, d, firstWords(d, target.told(), party))
  await pair.check('after the first words')
  await nonsense(url, d)
  await pair.check('after the nonsense')
  assert.ok(Array.isArray(JSON.parse((await ask(r.port, '/list', d.ip())).body)), 'the list is still a list')
  await brokenLines(r.port, d)
  await pair.check('after the broken lines')
  await storm(url, d, target.told().code)
  await pair.check('after the storm')
  await edges(url, d)
  await pair.check('after the hosts who vanish')

  for (const c of silent) assert.equal(await c.out('the silent to be shown out', 14_000), CLOSED.nonsense)
  assert.ok(performance.now() - began < 25_000)
  for (const c of halfway) await c.out('those who stopped halfway to be cut off', 16_000)
  await pair.check('after the silent ones')

  target.s.terminate()
  leader.s.terminate()
  let after = await books(r.port)
  for (let i = 0; i < 100 && JSON.stringify(after) !== JSON.stringify(before); i++) {
    await nap(100)
    after = await books(r.port)
  }
  assert.deepEqual(after, before, 'only the quiet world is left')
  // Nor is anything held against an address that all of the storm came from: it gets every line and every world it may have.
  const again = Array.from({ length: 24 }, (_, i) => caller(url, '9.9.9.1', i < 6 ? '{"does":"host"}' : 'x'))
  await Promise.all(again.slice(0, 6).map(c => c.in()))
  for (const c of again.slice(6)) assert.equal(await c.out('nonsense to be refused'), CLOSED.nonsense)
  for (const c of again) c.s.terminate()
  await pair.check('at the end')
})

/** A world with guests in it, each from an address of their own. */
async function room(url: string, d: Dice, guests: number) {
  const host = caller(url, d.ip(), '{"does":"host"}')
  await host.in()
  const all: Caller[] = []
  for (let i = 0; i < guests; i++) {
    all.push(caller(url, d.ip(), joins(host.told().code)))
    await all[i].in()
  }
  return { host, guests: all, code: host.told().code }
}
/** The line closed because a frame was too large. While a sender still writes, they may see only that the line broke. */
const tooLarge = async (c: Caller, why: string) =>
  assert.ok([1009, 1006].includes(await c.out(why)), `${why}: ${c.end}`)

fuzz(
  'what one line may send has the limits that the code says, and whoever goes past one is shown out',
  async (t, d) => {
    const { url } = await relay(t, { secret: 's' }),
      pair = await quiet(url)
    t.after(() => pair.stop())
    // First words of 512 bytes, and no more.
    const long = (n: number) => `{"does":"host"${' '.repeat(n - 15)}}`
    const fits = caller(url, d.ip(), long(LONGEST.hello))
    await fits.in()
    await tooLarge(caller(url, d.ip(), long(LONGEST.hello + 1)), 'first words that are too long')

    // The longest frame arrives whole, a few bytes short of it for a host's, since what goes on to a guest has a header too.
    const a = await room(url, d, 1)
    a.guests[0].say(`m${'g'.repeat(LONGEST.guest - 1)}`)
    await until(() => a.host.got.some(m => m.length === LONGEST.guest + 2), 'the longest frame of a guest')
    a.host.say(`m1 ${'h'.repeat(LONGEST.host - 21)}`)
    await until(() => a.guests[0].got.some(m => m.length === LONGEST.host - 20), 'the longest frame of a host')
    const b = await room(url, d, 1)
    b.guests[0].say('g'.repeat(LONGEST.guest + 1))
    await tooLarge(b.guests[0], 'a frame too large for a guest')
    assert.equal(b.host.end, 0, 'which is not the host’s fault')
    b.host.say('h'.repeat(LONGEST.host + 1))
    await tooLarge(b.host, 'a frame too large for a host')

    // Frames a second, and bytes. The host of a flooding guest plays on, and the guests of a flooding host hear that it is over.
    const c = await room(url, d, 3)
    for (let i = 0; i < PACE.guest.frames * 10; i++) c.guests[0].say('mx')
    assert.equal(await c.guests[0].out('a flood of frames from a guest'), CLOSED.away)
    const through = c.host.got.filter(m => m === 'm1 x').length
    assert.ok(through >= PACE.guest.frames * 3 && through < PACE.guest.frames * 6, `${through} went through`)
    for (let i = 0; i < 4; i++) c.guests[1].say(`m${'x'.repeat(1e6)}`)
    assert.equal(await c.guests[1].out('a flood of bytes from a guest'), CLOSED.away)
    assert.equal(c.host.end + c.guests[2].end, 0)
    for (let i = 0; i < PACE.host.frames * 10; i++) c.host.say(d.pick(['m9 x', 'd3 x', 'x9', 'zzz', 'p']))
    assert.equal(await c.host.out('a flood of frames from a host'), CLOSED.away)
    assert.equal(await c.guests[2].out('their guest to be told'), CLOSED.over)
    const e = await room(url, d, 0)
    const heavy = `m1 ${'x'.repeat(3e6)}`
    for (let i = 0; i < 2; i++) e.host.say(heavy)
    await nap(100)
    assert.equal(e.host.end, 0, 'six million bytes at once are allowed')
    for (let i = 0; i < 2; i++) e.host.say(heavy)
    assert.equal(await e.host.out('a flood of bytes from a host, though nobody is there to hear it'), CLOSED.away)
    for (const [n, how] of [
      [8, 'calm'],
      [LISTED.text, 'calm'],
      [LISTED.text + 1, 'out'],
    ] as const) {
      const h = await room(url, d, 0)
      h.host.say(`p${'t'.repeat(n)}`)
      if (how === 'out') assert.equal(await h.host.out('a text too long for the list'), CLOSED.away)
      else await nap(30)
      assert.equal(h.host.end, how === 'out' ? CLOSED.away : 0)
    }
    // Nonsense, pings, and a message in too many pieces.
    for (const bad of [Buffer.from('mx'), '']) {
      const f = await room(url, d, 1)
      f.guests[0].say(bad)
      assert.equal(await f.guests[0].out('a guest’s nonsense'), CLOSED.nonsense)
      f.host.say(bad)
      assert.equal(await f.host.out('a host’s nonsense'), CLOSED.nonsense)
    }
    const g = await room(url, d, 2)
    for (let i = 0; i < 10; i++) g.guests[0].s.ping()
    assert.equal(await g.guests[0].out('a flood of pings'), 1006)
    g.guests[1].write(Buffer.concat(Array.from({ length: 80 }, (_, i) => frame(i ? 0 : 1, Buffer.from('m')))))
    assert.equal(await g.guests[1].out('a message in 80 pieces'), 1008)
    // Members of a party say 40 words a minute, of 64 bytes.
    const comes = () => JSON.stringify({ does: 'party', party: link(d), island: 'island' }),
      [p, q] = [caller(url, d.ip(), comes()), caller(url, d.ip(), comes())]
    await Promise.all([p.in(), q.in()])
    for (let i = 0; i < 40; i++) p.say('tdesert')
    await nap(100)
    assert.equal(p.end, 0)
    p.say('tdesert')
    assert.equal(await p.out('one word too many'), CLOSED.away)
    q.say(`t${'x'.repeat(64)}`)
    await tooLarge(q, 'a word that is too long')
    await pair.check('after the floods')
  },
)

fuzz('what one address may have, and all of them together, has the limits that the code says', async (t, d) => {
  const { r, url } = await relay(t, { secret: 's' }),
    pair = await quiet(url),
    many = (n: number, ip: string, first: () => string) => Array.from({ length: n }, () => caller(url, ip, first())),
    comes = () => JSON.stringify({ does: 'party', party: link(d), island: 'island' })
  t.after(() => pair.stop())
  /** How many got in, once all of them have heard. */
  const inside = async (all: Caller[], no: number) => {
    await until(() => all.every(c => c.got.length || c.end), 'all of them to hear')
    assert.deepEqual([...new Set(all.filter(c => c.end).map(c => c.end))], [no])
    return all.filter(c => !c.end).length
  }
  assert.equal(
    await inside(
      many(12, '5.0.0.1', () => '{"does":"host"}'),
      CLOSED.busy,
    ),
    6,
  )
  assert.equal(await inside(many(12, '5.0.0.2', comes), CLOSED.busy), 6)
  const { code } = await room(url, d, 0)
  assert.equal(
    await inside(
      Array.from({ length: 9 }, () => caller(url, d.ip(), joins(code))),
      CLOSED.full,
    ),
    3,
  )
  // Lines at once, calls a minute, looks at the list a minute. The minute can turn in between, so a few more are no fault.
  const lines = Array.from({ length: 40 }, () => caller(url, '5.0.0.3'))
  await until(() => lines.filter(c => c.end === 429).length >= 16, 'the lines past the 24th to be refused')
  assert.equal(lines.filter(c => c.s.readyState === 1).length, 24)
  const count = async (n: number, one: () => Promise<number>) => {
    const all: number[] = []
    for (let i = 0; i < n; i++) all.push(await one())
    return (code: number) => all.filter(c => c === code).length
  }
  const calls = await count(140, () => caller(url, '5.0.0.4', 'x').out('an answer'))
  assert.ok(
    calls(CLOSED.nonsense) >= 60 && calls(CLOSED.nonsense) <= 120 && calls(429) >= 20,
    `of 140 calls ${calls(CLOSED.nonsense)} were let in, ${calls(429)} refused and ${calls(1006)} not answered`,
  )
  const looks = await count(200, () => ask(r.port, '/list', '5.0.0.5').then(a => a.status))
  const told = `of 200 looks ${looks(200)} were answered, ${looks(429)} refused and ${looks(0)} not answered`
  assert.equal(looks(200) + looks(429), 200, told)
  assert.ok(looks(200) >= 90 && looks(200) <= 180 && looks(429) >= 20, told)
  const others = await count(640, () => ask(r.port, '/nothing', '5.0.0.6').then(a => a.status))
  assert.ok(others(404) >= 300 && others(404) <= 600 && others(0) >= 40)
  assert.equal((await ask(r.port, '/list', '5.0.0.7')).status, 200, 'and somebody else is answered as ever')
  await pair.check('after the crowds')

  // In all: as many worlds, parties and lines as there is room for.
  const small = await serve({ port: 0, host: '127.0.0.1', secret: 's', worlds: 2, parties: 1 })
  t.after(() => small.stop())
  const there = `ws://127.0.0.1:${small.port}`,
    crowd = (n: number, first?: () => string) =>
      Array.from({ length: n }, (_, i) => caller(there, `6.0.0.${i}`, ...(first ? [first()] : [])))
  const worlds = crowd(5, () => '{"does":"host"}'),
    parties = crowd(5, comes)
  assert.equal(await inside(worlds, CLOSED.busy), 2)
  assert.equal(await inside(parties, CLOSED.busy), 1)
  const most = (2 + 1) * 4 + 64,
    rest = crowd(most + 10)
  await until(() => rest.every(c => c.end || c.s.readyState === 1), 'all to be answered')
  assert.equal(rest.filter(c => c.s.readyState === 1).length, most - 3)
  assert.equal(rest.filter(c => c.end === 503).length, 13)
})

fuzz('a router takes the same garbage, and one caller’s request never reaches into another’s', async (t, d) => {
  const cells = [await cell(t, { calls: 1e6 }), await cell(t, { calls: 1e6 })],
    { r, url } = await router(t, cells, { patience: 3000 }),
    pair = await quiet(url)
  t.after(() => pair.stop())
  const target = caller(url, d.ip(), '{"does":"host"}')
  await target.in()
  await sayAll(
    url,
    d,
    firstWords(d, target.told(), { link: link(d), key: 'x' }).filter(() => d.chance(0.3)),
  )
  await pair.check('after the first words')
  await brokenLines(r.port, d)
  await pair.check('after the broken lines')
  const look = (more = '', body = '') =>
    tcp(r.port, 3000, `GET /list HTTP/1.1\r\nHost: x\r\nConnection: close\r\n${more}\r\n${body}`)
  // The bytes after such a request were once taken for the beginning of whatever the router asked that cell next.
  for (const more of ['Trailer: x\r\n', 'Content-Length: 40\r\n', 'Expect: 100-continue\r\n']) {
    const no = /^Content/.test(more) ? 'x'.repeat(40) : ''
    assert.match(await look(more, no), /HTTP\/1\.1 200/, more)
    for (let i = 0; i < 3; i++) assert.match(await look(), /^HTTP\/1\.1 200/, `whoever comes after ${more}`)
  }
  for (let i = 0; i < 20_000; i++) {
    const b = d.bytes(d.below(40))
    if (d.chance(0.7)) b.set([d.pick([0x81, 0x89, 0x8a]), 128 + d.below(128)].slice(0, b.length))
    aimOf(b)
  }
  await pair.check('at the end')
})
