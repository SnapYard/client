// What one address may take of the relay: its share of the day, its pace over minutes, and the places. Fair play at its busiest notices none of it.
import assert from 'node:assert/strict'
import { EventEmitter } from 'node:events'
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test, type TestContext } from 'node:test'
import type { WebSocket } from 'ws'
import { nearly } from '../relay/day.ts'
import { unfinished } from '../relay/frames.ts'
import { DEFAULTS, type Options, PACE } from '../relay/options.ts'
import { Rooms } from '../relay/rooms.ts'
import { CLOSED } from '../relay/server.ts'
import { allowanceOf, forgetSome, noPlace } from '../relay/share.ts'
import { fullToday } from '../src/net/full.ts'
import { list } from '../src/net/relay.ts'
import { raw, relay, until, visitor, yard } from './relays.ts'

/**
 * Bytes a second that leave the relay for three guests: with 80 foes at Beacon Keep, which is the most there can be at once, and in ten
 * minutes of football, with some to spare.
 */
const TABLE = { most: 180_000, usual: 100_000 }
const HOUR = 3600

/** A line without a network: it takes whatever is sent at once, and notes how it was closed. */
class Line extends EventEmitter {
  readyState = 1
  isPaused = false
  pauses = 0
  code = 0
  reason = ''
  heard: string[] = []
  _socket = {
    bytesWritten: 0,
    bytesRead: 0,
    writableLength: 0,
    destroyed: false,
    write: (b: Buffer) => (this._socket.bytesWritten += b.length),
  }
  send(text: string) {
    this.heard.push(text)
    this._socket.bytesWritten += text.length + 2
  }
  close(code: number, reason = '') {
    if (this.readyState === 3) return
    this.readyState = 3
    this.code = code
    this.reason = reason
    this.emit('close', code)
  }
  terminate() {
    this.close(1006)
  }
  ping() {
    this.emit('pong')
  }
  pause() {
    this.isPaused = true
    this.pauses++
  }
  resume() {
    this.isPaused = false
  }
  say(text: string | Buffer) {
    this.emit('message', Buffer.from(text), false)
  }
}
/** A relay's rooms with a clock of our own. */
function rooms(t: TestContext, some: Partial<Options> = {}) {
  let now = 1000
  t.mock.timers.enable({ apis: ['setTimeout'] })
  t.mock.method(performance, 'now', () => now)
  const r = new Rooms({ ...DEFAULTS, ...some })
  r.day.begin(now, true)
  const call = (address: string, hello: object) => {
    const line = new Line()
    r.greet(line as unknown as WebSocket, address)
    line.say(JSON.stringify(hello))
    return line
  }
  /** A world with guests from these addresses, or nothing if it was refused. */
  const table = (address: string, guests: string[]) => {
    const host = call(address, { does: 'host' })
    if (host.readyState !== 1) return { host, guests: [], all: '' }
    const { code } = JSON.parse(host.heard[0].slice(1)) as { code: string },
      came = guests.map(g => call(g, { does: 'join', code }))
    return { host, guests: came, all: `m${came.map((_, i) => i + 1).join()} ` }
  }
  let ticks = 0
  const seconds = (n: number) => {
    now += n * 1000
    t.mock.timers.tick(n * 1000)
    r.lines.beat(now, ++ticks % 10 === 0, false)
    if (ticks % 60 === 0) r.forgive()
  }
  return { r, call, table, seconds }
}
const text = (all: string, bytes: number) => Buffer.from(all + 'x'.repeat(bytes))

test('a house that has the biggest waves there are for twelve hours without a pause, and has the whole world sent again every hour, notices nothing', t => {
  const { r, table, seconds } = rooms(t),
    home = '1.1.1.1',
    { host, guests, all } = table(home, [home, home, home])
  const most = text(all, TABLE.most / 3),
    whole = text('m1 ', 1.6e6),
    said = text('m', 2700)
  for (let s = 0; s < 12 * HOUR; s++) {
    host.say(most)
    for (const g of guests) g.say(said)
    // The biggest world that guests can build, to each of them at once.
    if (s % HOUR === 0) for (let i = 0; i < 3; i++) host.say(whole)
    seconds(1)
  }
  for (const l of [host, ...guests]) assert.deepEqual([l.readyState, l.pauses], [1, 0])
  const used = r.day.spent.get(home)! / r.day.allowance
  assert.ok(r.day.spent.get(home)! > 6e9 && used < 0.95, `${used} of the share`)
})
test('so do six full tables behind one address, for a whole afternoon', t => {
  const { r, table, seconds } = rooms(t),
    tables = Array.from({ length: 6 }, () => table('1.1.1.1', ['1.1.1.1', '1.1.1.1', '1.1.1.1']))
  const usual = text(tables[0].all, TABLE.usual / 3)
  for (let s = 0; s < 4 * HOUR; s++) {
    for (const { host } of tables) host.say(usual)
    seconds(1)
  }
  for (const { host, guests } of tables)
    for (const l of [host, ...guests]) assert.deepEqual([l.readyState, l.pauses], [1, 0])
  assert.ok(!nearly(r.day))
})
test('the biggest worlds there are go to three guests who come one after another, at the pace the game sends them, untouched', t => {
  const { table, seconds } = rooms(t),
    { host } = table('1.1.1.1', ['2.2.2.2', '3.3.3.3', '4.4.4.4'])
  for (const id of [1, 2, 3]) {
    host.say(text(`m${id} `, 3.9e6))
    seconds(12)
  }
  assert.deepEqual([host.readyState, host.pauses], [1, 0])
})

/** Worlds from one address, sending all that the relay will take, until none is left. */
function spend(w: ReturnType<typeof rooms>, address: string) {
  const tables = Array.from({ length: 6 }, () => w.table(address, [address])).filter(x => x.host.readyState === 1)
  for (let s = 0; s < 1e5 && tables.some(x => x.host.readyState === 1); s++) {
    for (const { host, all } of tables) if (host.readyState === 1 && !host.isPaused) host.say(text(all, 390_000))
    w.seconds(1)
  }
  return tables
}
test('addresses that send all they can close the relay to themselves, and not to anybody else', t => {
  // A twentieth of a day's traffic, or this would take long.
  const w = rooms(t, { daily: DEFAULTS.daily / 20 }),
    fair = w.table('9.9.9.9', ['8.8.8.8'])
  let bad = 0
  for (; bad < 5; bad++) spend(w, `1.1.1.${bad}`)
  assert.ok(!nearly(w.r.day) && w.r.day.sent < 0.75 * w.r.o.daily * 1e9, `${w.r.day.sent}`)
  const no = w.call('1.1.1.1', { does: 'host' })
  assert.deepEqual([no.code, no.reason], [CLOSED.busy, 'day 24'])
  const party = { does: 'party', party: 'abcdefghjkmnpqrstuvwx', island: 'island' }
  assert.deepEqual([w.call('1.1.1.1', party).reason, w.call('2.2.2.2', party).readyState], ['day 24', 1])
  assert.equal(w.call('2.2.2.2', { does: 'host' }).readyState, 1)
  fair.host.say(text('m1 ', 100_000))
  assert.deepEqual([fair.host.readyState, fair.guests[0].readyState], [1, 1])
  // How many it takes, one after another, which is the cheapest way.
  while (!nearly(w.r.day) && bad < 100) spend(w, `1.1.1.${bad++}`)
  t.diagnostic(`${bad} addresses close the relay`)
  assert.ok(bad >= 16, `${bad} addresses`)
  assert.equal(fair.host.readyState, 1)
})
/** Somebody whose line drops and who calls again with their key. Gives the code that they were refused with, or 0. */
function comeback(w: ReturnType<typeof rooms>, address: string, code: string, old: Line) {
  const { key } = JSON.parse(old.heard[0].slice(1)) as { key: string }
  old.terminate()
  const line = w.call(address, { does: 'join', code, key })
  return { line, no: line.code }
}
const codeOf = (host: Line) => (JSON.parse(host.heard[0].slice(1)) as { code: string }).code

test('whoever makes a host send its world again and again uses up their own share, and not the host’s', t => {
  const w = rooms(t, { daily: 0.1 }),
    { host, guests } = w.table('1.1.1.1', ['2.2.2.2', '3.3.3.3']),
    code = codeOf(host),
    world = text('m1 ', 1e6)
  let bad = guests[0],
    sent = 0
  for (host.say(world); bad.readyState === 1 && sent < 100; sent++) {
    w.seconds(20)
    bad = comeback(w, '2.2.2.2', code, bad).line
    host.say(world)
  }
  assert.deepEqual([bad.code, bad.reason], [CLOSED.busy, 'day 24'])
  assert.equal(sent, 14, 'with the first, fifteen worlds are fifteen percent of the day')
  assert.ok((w.r.day.spent.get('1.1.1.1') ?? 0) < 1e6, `the host has used ${w.r.day.spent.get('1.1.1.1')}`)
  assert.deepEqual([host.readyState, guests[1].readyState], [1, 1])
  assert.equal(w.call('2.2.2.2', { does: 'join', code }).code, CLOSED.busy)
  assert.equal(w.call('4.4.4.4', { does: 'join', code }).readyState, 1)
  // What the host says after that is the host's own again, and so is a world for everybody because the host was away.
  host.say(text('m2 ', 50_000))
  const from = w.r.day.spent.get('1.1.1.1') ?? 0
  host.say(text('m2 ', 50_000))
  assert.ok(w.r.day.spent.get('1.1.1.1')! - from > 50_000)
})
test('one address with every line it may have cannot have worlds sent again without end', t => {
  const w = rooms(t),
    tables = Array.from({ length: 8 }, (_, i) => w.table(`1.1.1.${i}`, ['2.2.2.2', '2.2.2.2', '2.2.2.2'])),
    seats = tables.flatMap(({ host, guests }) => guests.map(line => ({ code: codeOf(host), line, next: 0 }))),
    other = w.table('8.8.8.8', ['9.9.9.9']),
    codes = new Set<number>()
  let back = 0
  // As often as one seat may for long, which would be 960 times in ten minutes, and every three seconds while it is refused.
  for (let s = 0; s < 600; s += 3) {
    for (const x of seats) {
      if (s < x.next) continue
      const { line, no } = comeback(w, '2.2.2.2', x.code, x.line)
      if (no) codes.add(no)
      else {
        back++
        x.line = line
        x.next = s + 15
      }
    }
    w.seconds(3)
  }
  t.diagnostic(`${back} came back in ten minutes`)
  assert.ok(back <= 600 && back > 96, `${back}`)
  assert.ok(codes.has(CLOSED.wait), 'they are told to wait')
  assert.equal(comeback(w, '9.9.9.9', codeOf(other.host), other.guests[0]).no, 0, 'nobody else has to')
})

/**
 * An hour of guests who all have one address, three to a world. `every` has the seconds between the drops of each, on average. Their pages
 * call again as src/net/relay.ts does, and the address may call 60 times a minute. Gives which of them lost their game.
 */
function hourOf(w: ReturnType<typeof rooms>, every: number[]) {
  let seed = 7
  const random = () => (seed = (seed * 48_271) % 2_147_483_647) / 2_147_483_647,
    guests = Array.from({ length: every.length / 3 }, (_, i) =>
      w.table(`1.1.1.${i}`, ['2.2.2.2', '2.2.2.2', '2.2.2.2']),
    ).flatMap(({ host, guests }) => guests.map(line => ({ code: codeOf(host), line }))),
    soon = (i: number, now: number) => now - Math.log(random()) * every[i],
    all = guests.map((g, i) => ({ ...g, drop: soon(i, 0), since: -1, tries: 0, call: 0 })),
    lost = new Set<number>()
  let calls = 0
  for (let now = 0; now < HOUR; now += 0.25) {
    if (now % 60 === 0) calls = 0
    for (const [i, g] of all.entries()) {
      if (lost.has(i)) continue
      if (g.since < 0) {
        if (now < g.drop) continue
        g.line.terminate()
        Object.assign(g, { since: now, tries: 0, call: now + 0.25 })
      } else if (now >= g.call) {
        const { line, no } = ++calls > 60 ? { line: g.line, no: CLOSED.wait } : comeback(w, '2.2.2.2', g.code, g.line)
        if (!no) Object.assign(g, { line, since: -1, drop: soon(i, now) })
        else if (no !== CLOSED.wait || now - g.since > 28) lost.add(i)
        else g.call = now + Math.min(3, 0.25 * 2 ** ++g.tries)
      }
    }
    w.seconds(0.25)
  }
  return [...lost]
}
test('a school of 24 behind one address, whose lines each drop about once a minute, loses nobody in an hour', t => {
  assert.deepEqual(hourOf(rooms(t), Array<number>(24).fill(60)), [])
})
test('three bad phones do not cost nine steady neighbors behind the same address their games', t => {
  assert.deepEqual(hourOf(rooms(t), [14, 14, 14, ...Array<number>(9).fill(300)]), [])
})
test('a guest whose line drops every fifteen seconds for an hour always gets straight back in, and one with a worse line soon does', t => {
  const w = rooms(t),
    { host, guests } = w.table('1.1.1.1', ['2.2.2.2']),
    code = codeOf(host)
  let line = guests[0]
  for (let s = 0; s < HOUR; s += 15) {
    const again = comeback(w, '2.2.2.2', code, line)
    assert.equal(again.no, 0, `after ${s} seconds`)
    line = again.line
    w.seconds(15)
  }
  // Every seven seconds is more than a room gives one seat for long. The page calls again every three seconds, for 28.
  let longest = 0
  for (let n = 0; n < 60; n++) {
    let waited = 0
    for (;;) {
      const again = comeback(w, '2.2.2.2', code, line)
      if (!again.no) {
        line = again.line
        break
      }
      assert.equal(again.no, CLOSED.wait)
      waited += 3
      w.seconds(3)
    }
    longest = Math.max(longest, waited)
    w.seconds(7)
  }
  t.diagnostic(`the longest wait was ${longest} seconds`)
  assert.ok(longest > 0 && longest <= 15, `${longest}`)
})
test('a share is whole for the first half of the day’s traffic, and never less than an eighth', () => {
  const at = (sent: number) => allowanceOf({ o: { daily: 60, share: 0.2 }, sent: sent * 60e9 }) / 12e9
  assert.deepEqual([0, 0.5, 0.625, 0.75, 0.95].map(at), [1, 1, 0.5625, 0.125, 0.125])
})
test('whoever sends more than any game for minutes is slowed down and not cut off, and their pace comes back', t => {
  const { table, seconds } = rooms(t),
    { host, guests } = table('1.1.1.1', ['2.2.2.2']),
    much = text('m1 ', 39_000)
  /** Tries for 390 kB a second, and gives what got through in one. */
  const flood = (n: number) => {
    const from = guests[0]._socket.bytesWritten
    for (let s = 0; s < n * 10; s++) {
      if (!host.isPaused) host.say(much)
      seconds(0.1)
    }
    return (guests[0]._socket.bytesWritten - from) / n
  }
  assert.ok(flood(60) > 380_000, 'a minute of it is let through')
  flood(120)
  const slowed = flood(600)
  assert.ok(slowed < PACE.host.steady * 1.1 && slowed > PACE.host.steady * 0.8, `${slowed}`)
  assert.equal(host.readyState, 1)
  seconds(60)
  const { pauses } = host
  flood(30)
  assert.equal(host.pauses, pauses)
})
test('what somebody sends while they are slowed down waits at their end, and not in the relay', async t => {
  const was = { ...PACE.host }
  t.after(() => Object.assign(PACE.host, was))
  Object.assign(PACE.host, { bytes: 1e9, burst: 1e9, frames: 1e6, steady: 1e6, saved: 1e6 })
  const { r, url } = await relay(t),
    y = await yard(url),
    a = await visitor(url, y.code)
  await until(() => y.wires.length, 'arrival')
  const host = r.worlds.get(y.code)!.host,
    word = 'x'.repeat(100_000)
  for (let i = 0; i < 300; i++) y.wires[0].send(word)
  let most = 0
  const from = performance.now()
  await until(() => {
    most = Math.max(most, host.under!.readableLength + unfinished(host.socket!) + host.under!.writableLength)
    return performance.now() - from > 3000
  }, 'three seconds')
  assert.ok(most < 1e6, `${most} bytes wait here`)
  assert.ok(a.heard.length > 10 && a.heard.length < 100, `${a.heard.length} of 300 have come`)
  assert.deepEqual([a.was, y.left], [{ gaps: 0, closed: 0 }, []])
})
test('the page tells somebody whose share is gone when they can play again, in the list too', async t => {
  const { url } = await relay(t, { daily: 0.001 })
  const y = await yard(url)
  await visitor(url, y.code)
  await until(() => y.wires.length, 'arrival')
  const over = new Promise<string | undefined>(done => (y.door.closed = done))
  y.wires[0].send('x'.repeat(200_000))
  assert.match(fullToday(await over), /full for today.*about 24 hours/)
  await assert.rejects(list(url), { message: fullToday('day 24') })
  assert.equal(await raw(url, '{"does":"host"}'), CLOSED.busy)
})
test('the last places are for those who have none', t => {
  assert.deepEqual(
    [noPlace(179, 200, 5, 6), noPlace(180, 200, 1, 6), noPlace(199, 200, 0, 6), noPlace(200, 200, 0, 6)],
    [false, true, false, true],
  )
  assert.deepEqual(
    [noPlace(199, 200, 1, 6, true), noPlace(3, 200, 6, 6, true), noPlace(1, 2, 1, 6)],
    [false, true, false],
  )
  const { call, r } = rooms(t),
    host = { does: 'host' }
  for (let i = 0; i < 40; i++) for (let n = 0; n < 6; n++) call(`1.1.1.${i}`, host)
  assert.equal(r.worlds.size, 190, 'thirty have six each, and ten have one of the last twenty')
  assert.equal(call('2.2.2.2', host).readyState, 1)
})
test('only so many addresses are remembered, and those who sent the most are never forgotten', () => {
  const spent = new Map(Array.from({ length: 1000 }, (_, i) => [`a${i}`, i] as const))
  forgetSome(spent, 1000)
  assert.equal(spent.size, 1000)
  forgetSome(spent, 100)
  assert.ok(spent.size <= 50 && spent.size > 40 && spent.get('a999') === 999 && !spent.has('a0'), `${spent.size}`)
})
test('one address sends less than a tenth of the reports that a day takes', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'reports-'))
  t.after(() => rm(dir, { recursive: true }))
  const { r } = await relay(t, { reports: dir, reportsPerAddress: 100, secret: 's' })
  const send = async (ip: string) =>
    (
      await fetch(`http://127.0.0.1:${r.port}/report`, {
        method: 'POST',
        body: 'x',
        headers: { 'x-snapyard-origin': 's', 'x-forwarded-for': ip },
      })
    ).status
  const said: number[] = []
  for (let i = 0; i < 20; i++) said.push(await send('1.1.1.1'))
  assert.ok(said.filter(s => s === 204).length < 20 && said.at(-1) === 429, said.join())
  assert.equal(await send('2.2.2.2'), 204)
})
