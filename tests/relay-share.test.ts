// The day’s traffic: that the relay stops when it is used up, and that no address can use it up for everyone.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { WebSocket as Socket } from 'ws'
import { CLOSED } from '../relay/server.ts'
import { raw, relay, until, visitor, yard } from './relays.ts'

test('it stops when it has sent its share for the day, closing open worlds too', async t => {
  const { r, url } = await relay(t, { daily: 0.000001, share: 1 }),
    y = await yard(url),
    a = await visitor(url, y.code)
  await until(() => y.wires.length, 'arrival')
  y.wires[0].send(Array.from({ length: 4000 }, () => Math.random()).join())
  await until(() => a.heard.length, 'it to arrive')
  await until(() => r.sent > 1000, 'it to be counted')
  // With a line and a code, because a page cannot read why it got no line.
  assert.equal(await raw(url, '{"does":"host"}'), CLOSED.busy)
  await until(() => a.was.closed === 1 && r.worlds.size === 0, 'open world shut down once daily cap is crossed')
})
test('one address cannot use up the day for everyone', async t => {
  const { r, url } = await relay(t, { daily: 0.004, secret: 's' }),
    from = (ip: string) => ({ 'x-snapyard-origin': 's', 'x-forwarded-for': ip })
  const host = async (ip: string) => {
    const s = new Socket(url, { headers: from(ip) }),
      got: string[] = [],
      was = { closed: 0 }
    s.on('close', n => {
      was.closed = n
    })
    s.on('message', d => got.push(String(d)))
    s.on('open', () => s.send('{"does":"host"}'))
    await until(() => got.length, 'a world')
    return { s, was, code: (JSON.parse(got[0].slice(1)) as { code: string }).code, got }
  }
  const bad = await host('1.1.1.1'),
    good = await host('2.2.2.2'),
    g = new Socket(url, { headers: from('3.3.3.3') })
  g.on('open', () => g.send(JSON.stringify({ does: 'join', code: bad.code })))
  await until(() => bad.got.includes('+1'), 'a guest')
  for (let i = 0; i < 12; i++) bad.s.send('m1 ' + 'x'.repeat(100_000))
  await until(() => bad.was.closed === CLOSED.busy, 'the greedy one to be closed')
  assert.equal(await raw(url, '{"does":"host"}', from('1.1.1.1')), CLOSED.busy)
  assert.deepEqual([good.was.closed, r.worlds.size], [0, 1])
  assert.match(String(await raw(url, '{"does":"host"}', from('2.2.2.2'))), /^w/)
})
test('as the day runs out those who have sent the most stop first, and the rest play on', async t => {
  const { r, url } = await relay(t, { daily: 0.004, share: 0.25, secret: 's' }),
    from = (ip: string) => ({ headers: { 'x-snapyard-origin': 's', 'x-forwarded-for': ip } })
  /** A world with one guest, and what that guest has heard. */
  const pair = async (ip: string) => {
    const y = await yardAt(url, from(ip)),
      g = new Socket(url, from(`${ip}0`)),
      heard: string[] = []
    let here = false
    y.s.on('message', d => {
      here ||= String(d) === '+1'
    })
    g.on('message', d => heard.push(String(d)))
    g.on('open', () => g.send(JSON.stringify({ does: 'join', code: y.code })))
    await until(() => here, 'a guest')
    // The world that they came for, which counts as the guest's. All that is sent from here on is the host's.
    y.s.send('m1 ' + 'w'.repeat(33_000))
    return { ...y, heard, send: (n: number) => y.s.send('m1 ' + 'x'.repeat(n)) }
  }
  // Three use up all that one address may: three quarters of the day between them.
  const first = [await pair('1.1.1.1'), await pair('2.2.2.2'), await pair('6.6.6.6')]
  for (const y of first) for (let i = 0; i < 12; i++) y.send(100_000)
  await until(() => first.every(y => y.was.closed === CLOSED.busy), 'all three to have used their share')
  await until(() => r.sent > 3e6, 'it to be counted')
  // From here on half as much is allowed, and less as it goes: the next is stopped by what the first three could still send.
  const light = await pair('4.4.4.4'),
    next = await pair('3.3.3.3')
  light.send(100_000)
  for (let i = 0; i < 6; i++) next.send(100_000)
  await until(() => next.was.closed === CLOSED.busy, 'the next to be stopped sooner')
  assert.ok(r.sent < 0.004e9, 'and the day is not used up')
  light.send(7)
  await until(() => light.heard.some(m => m.endsWith('xxxxxxx') && m.length < 20), 'the one who sent little to play on')
  assert.equal(light.was.closed, 0)
  assert.match(String(await raw(url, '{"does":"host"}', from('5.5.5.5').headers)), /^w/, 'and others can open a world')
})
test('nor by sending as a guest, or by leaving and coming back', async t => {
  const { r, url } = await relay(t, { daily: 0.02, secret: 's' }),
    from = (ip: string) => ({ headers: { 'x-snapyard-origin': 's', 'x-forwarded-for': ip } }),
    y = await yardAt(url, from('2.2.2.2'))
  const visit = (ip: string) =>
    new Promise<Socket | number>(done => {
      const s = new Socket(url, from(ip))
      s.on('open', () => s.send(JSON.stringify({ does: 'join', code: y.code })))
      s.once('message', () => done(s))
      s.on('close', done)
    })
  // Everything they may send at once, then out and in again.
  let last: Socket | number = 0,
    laps = 0
  while (laps < 10 && typeof (last = await visit('1.1.1.1')) !== 'number') {
    last.send('m' + 'x'.repeat(1.5e6))
    last.send('q')
    await new Promise(done => (last as Socket).once('close', done))
    laps++
  }
  assert.deepEqual([last, laps], [CLOSED.busy, 1], 'coming back is no fresh start')
  assert.ok(r.sent < 0.02e9)
  const g = await visit('3.3.3.3')
  assert.ok(typeof g !== 'number', 'others can still come')
  assert.equal(y.was.closed, 0)
  const greedy = await relay(t, { daily: 0.004, secret: 's' }),
    z = await yardAt(greedy.url, from('2.2.2.2')),
    s = new Socket(greedy.url, from('1.1.1.1'))
  let shut = 0
  s.on('close', n => {
    shut = n
  })
  s.on('open', () => {
    s.send(JSON.stringify({ does: 'join', code: z.code }))
    for (let i = 0; i < 12; i++) s.send('m' + 'x'.repeat(i ? 100_000 : 1))
  })
  await until(() => shut, 'the greedy guest to be closed')
  assert.deepEqual([shut, z.was.closed, greedy.r.worlds.size], [CLOSED.busy, 0, 1])
})
/** A host that we can give an address. */
async function yardAt(url: string, how: object) {
  const s = new Socket(url, how),
    was = { closed: 0 }
  s.on('close', n => {
    was.closed = n
  })
  s.on('open', () => s.send('{"does":"host"}'))
  const code = await new Promise<string>(done =>
    s.once('message', d => done((JSON.parse(String(d).slice(1)) as { code: string }).code)),
  )
  return { s, code, was }
}
