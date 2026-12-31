// The day's traffic: near its end nobody new comes in, at its end everybody goes, and all of them are told the truth. And the list, which used much of it.
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { request } from 'node:http'
import { test } from 'node:test'
import { gunzipSync } from 'node:zlib'
import { dayWord } from '../relay/day.ts'
import { Door } from '../relay/door.ts'
import { Lists } from '../relay/listing.ts'
import { DEFAULTS } from '../relay/options.ts'
import { Rooms } from '../relay/rooms.ts'
import { CLOSED } from '../relay/server.ts'
import { dayOver, fullToday } from '../src/net/full.ts'
import { joinParty } from '../src/net/party.ts'
import { call, directory, list, open } from '../src/net/relay.ts'
import { raw, relay, until, visitor, yard } from './relays.ts'
import { cell, eventually, router } from './routers.ts'

const FULL = {
  message: 'Snapyard is full for today. Playing alone still works; shared play returns in about 24 hours.',
}
const LINK = 'abcdefghjkmnpqrstuvwx'

test('near the end of the day nobody new comes in, and those who play go on to the end of it', async t => {
  // A million bytes a day, and one address may send all of them.
  const { r, url } = await relay(t, { daily: 0.001, share: 100 }),
    y = await yard(url),
    a = await visitor(url, y.code),
    leader = await joinParty(url, LINK, 'island', 'browser-1'),
    member = await joinParty(url, LINK, 'island', 'browser-2')
  await until(() => y.wires.length === 1, 'arrival')
  const over: (string | undefined)[] = []
  y.door.closed = how => over.push(how)
  a.wire.closed = how => over.push(how)
  leader.over = (why, how) => over.push(how, why)
  y.wires[0].send('x'.repeat(920_000))
  await until(() => r.sent > 900_000, 'nine tenths to be gone')

  await assert.rejects(open(url), FULL)
  await assert.rejects(call(url, y.code), FULL)
  await assert.rejects(joinParty(url, LINK, 'island', 'browser-3'), FULL)
  await assert.rejects(joinParty(url, 'z'.repeat(25), 'island', 'browser-4'), FULL)
  await assert.rejects(list(url), FULL)
  await assert.rejects(directory(url), FULL)
  assert.equal(await raw(url, '{"does":"host"}'), CLOSED.busy, 'which an older page knows as busy')
  // Those who are in play on, come back after a dropout, and go with their party to its next island.
  y.wires[0].send('and on')
  await until(() => a.heard.includes('and on'), 'the game to go on')
  a.wire.trip()
  await until(() => a.was.gaps === 1 && y.gaps.length === 1, 'the guest to come back')
  const next = await open(url, 'island', { party: LINK, seat: leader.key })
  await assert.rejects(call(url, next.code, 'browser-5'), FULL)
  await call(url, next.code, 'browser-2', member.key)
  assert.deepEqual([over, r.worlds.size], [[], 2])

  y.wires[0].send('x'.repeat(200_000))
  await until(() => over.length === 4, 'everybody to be told')
  assert.deepEqual(over.toSorted(), [FULL.message, 'day 24', 'day 24', 'day 24'])
  assert.equal(r.worlds.size, 0)
  // And whoever calls after that hears it at once, not after trying for twelve seconds.
  const from = performance.now()
  await assert.rejects(open(url), FULL)
  await assert.rejects(call(url, y.code), FULL)
  await assert.rejects(list(url), FULL)
  assert.ok(performance.now() - from < 5000)
  assert.equal(r.worlds.size, 0)
})
test('a router passes on that the day is over', async t => {
  const c = await cell(t, { daily: 1e-9 }),
    { url } = await router(t, [c])
  await raw(`ws://127.0.0.1:${c.port}`, null).catch(() => {})
  await until(() => c.sent > 1, 'the day to be over')
  await assert.rejects(open(url), FULL)
  await assert.rejects(directory(url), FULL)
})
test('the hours are those until the day begins again, and only what the relay says is believed', () => {
  const day = { o: { daily: 1 }, sent: 0.95e9, dayFrom: 1000 },
    after = (h: number) => dayWord(day, 1000 + h * 36e5)
  assert.deepEqual([0, 0.5, 5.2, 23.5, 24.01].map(after), ['day 24', 'day 24', 'day 19', 'day 1', 'day 1'])
  assert.equal(dayWord({ ...day, sent: 0.89e9 }, 1000), '')
  assert.match(fullToday('day 1'), /returns in about an hour\.$/)
  assert.match(fullToday('day 7'), /returns in about 7 hours\.$/)
  for (const s of ['', 'day', 'day 0', 'day 25', 'day 7 or so', 'lost', '<b>']) assert.equal(dayOver(s), undefined, s)
  assert.deepEqual([fullToday(undefined), fullToday('closed')], ['', ''])
})
test('a day is over after its 24 hours and not before, and with it what each address has sent and reported', () => {
  const door = new Door(new Rooms(DEFAULTS)),
    { day } = door.rooms,
    from = day.dayFrom,
    seen = () => [day.sent, day.spent.size, day.topSpent, door.toldToday.size, day.dayFrom - from]
  day.send(500)
  day.charge('1.1.1.1', 400)
  door.toldToday.set('1.1.1.1', 8)
  door.forget(true, day.begin(from + 864e5 - 1))
  assert.deepEqual(seen(), [500, 1, 400, 1, 0])
  door.forget(false, day.begin(from + 864e5 + 1))
  assert.deepEqual(seen(), [0, 0, 0, 0, 864e5 + 1])
})

/** Asks as a browser does, and gives the answer as it came over the line. */
const look = (port: number, headers: Record<string, string>) =>
  new Promise<{ zipped: boolean; body: Buffer }>((yes, no) => {
    request({ port, host: '127.0.0.1', path: '/list', headers }, r => {
      const parts: Buffer[] = []
      r.on('data', (d: Buffer) => parts.push(d))
      r.on('end', () => yes({ zipped: r.headers['content-encoding'] === 'gzip', body: Buffer.concat(parts) }))
    })
      .on('error', no)
      .end()
  })
test('the list goes out zipped to those who can read that, and a router can read it too', async t => {
  const { r, url } = await relay(t),
    words = JSON.stringify({ i: 'four-forts', n: 'Four Forts', h: 'Ann', s: 'About to start' })
  for (let i = 0; i < 5; i++) (await yard(url)).door.list!(words)
  await until(() => [...r.worlds.values()].every(w => w.text), 'them to be listed')
  const plain = await look(r.port, {}),
    small = await look(r.port, { 'accept-encoding': 'gzip, deflate, br' })
  assert.deepEqual([plain.zipped, small.zipped], [false, true])
  assert.deepEqual(gunzipSync(small.body), plain.body)
  assert.ok(small.body.length < plain.body.length / 2, `${small.body.length} of ${plain.body.length}`)
  assert.equal((await list(url)).length, 5)
  const c = await cell(t),
    far = await router(t, [c]),
    y = await yard(far.url)
  for (let i = 0; i < 3; i++) (await yard(far.url)).door.list!(words)
  y.door.list!(words)
  await eventually(async () => (await directory(far.url)).open.length === 4, 'the router to read its cell’s list')
})
test('one list is made for everybody who looks in the same second, until a host says something new', t => {
  let now = 5000,
    made = 0
  t.mock.method(performance, 'now', () => now)
  const lists = new Lists(),
    codes = Array.from({ length: 80 }, () => randomBytes(5).toString('hex')),
    worlds = {
      *[Symbol.iterator]() {
        made++
        for (let i = 0; i < 80; i++)
          yield {
            code: codes[i],
            text: JSON.stringify({ i: 'siege-isles', n: 'Siege Isles', h: `Player ${i}`, s: `Round ${i % 7}` }),
            group: 'siege-isles',
            address: `10.0.0.${i}`,
            host: { socket: {} },
            guests: new Map(),
          }
      },
    },
    read = () => lists.read(worlds, 3, true, true)
  const first = read()
  for (let i = 0; i < 1000; i++) assert.equal(read().body, first.body)
  assert.equal(made, 1)
  now += 1000
  read()
  lists.stale()
  read()
  assert.equal(made, 3)
  const whole = lists.read(worlds, 3, true, false)
  assert.ok(first.zipped && !whole.zipped && first.body.length * 3 < whole.body.length)
  t.diagnostic(`a full list is ${whole.body.length} bytes, and ${first.body.length} zipped`)
})
