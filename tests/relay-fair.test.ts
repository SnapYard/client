// What nobody can do to the relay with a line or an address of their own: pings and pongs, places taken and left, the list, returns, refusals.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { WebSocket as Socket } from 'ws'
import { listing } from '../relay/listing.ts'
import { LATE, RETURNS } from '../relay/seats.ts'
import { CLOSED } from '../relay/server.ts'
import { raw, relay, until } from './relays.ts'
import { cell, router } from './routers.ts'

const at = (ip: string) => ({ 'x-snapyard-origin': 's', 'x-forwarded-for': ip })
/** A world whose host has an address of our choosing. */
async function worldAt(url: string, ip: string) {
  const s = new Socket(url, { headers: at(ip) }),
    got: string[] = []
  s.on('message', d => got.push(String(d)))
  s.on('open', () => s.send('{"does":"host"}'))
  await until(() => got.length, 'a world')
  return { got, code: (JSON.parse(got[0].slice(1)) as { code: string }).code }
}
/** Somebody who takes a place, and leaves it with a word of their own. Gives what they were told first, or the code their line closed with. */
const visit = (url: string, code: string, ip: string, key?: string) =>
  new Promise<number | string>(done => {
    const s = new Socket(url, { headers: at(ip) })
    s.on('open', () => s.send(JSON.stringify({ does: 'join', code, key })))
    s.on('message', d => {
      done(String(d))
      if (key) s.terminate()
      else s.send('q')
    })
    s.on('close', n => done(n))
    s.on('error', () => {})
  })

test('pongs that nobody asked for are cut off, and the answer to a ping counts as the address’s own', async t => {
  const { url } = await relay(t)
  const closed = (s: Socket) => {
    let code = 0
    s.on('close', n => (code = n))
    s.on('error', () => {})
    return () => code
  }
  const flood = new Socket(url),
    gone = closed(flood)
  flood.on('open', () => {
    for (let i = 0; i < 20; i++) flood.pong()
  })
  await until(gone, 'the flood of pongs to be cut off')
  // Two pings in a second are in order.
  const calm = new Socket(url),
    left = closed(calm)
  let answers = 0
  calm.on('pong', () => answers++)
  calm.on('open', () => {
    calm.ping('a')
    calm.ping('b')
    calm.pong()
  })
  await until(() => answers === 2, 'both answers')
  assert.equal(left(), 0)
  // Where one address may send 200 bytes a day, two answers of 122 bytes are too much: before, they were nobody's.
  const tight = await relay(t, { daily: 1e-5, share: 0.02 }),
    greedy = new Socket(tight.url),
    out = closed(greedy)
  greedy.on('open', () => {
    greedy.ping('x'.repeat(120))
    greedy.ping('y'.repeat(120))
  })
  await until(out, 'the greedy one to be cut off')
  assert.ok(tight.r.sent < 1000, 'and the day is not over for everybody else')
})

test('whoever takes place after place in a world is kept out for a while, though they leave before they are called late', async t => {
  const { url } = await relay(t, { secret: 's' }),
    y = await worldAt(url, '1.1.1.1')
  for (let n = 1; n <= LATE.places; n++) {
    assert.match(String(await visit(url, y.code, '2.2.2.2')), /^w/, `place ${n}`)
    await until(() => y.got.includes(`-${n}`), 'them to have left')
  }
  assert.equal(await raw(url, JSON.stringify({ does: 'join', code: y.code }), at('2.2.2.2')), CLOSED.busy)
  // Nobody else is, and those in the host's own house may come and go as they like.
  assert.match(String(await visit(url, y.code, '3.3.3.3')), /^w/)
  await until(() => y.got.includes(`-${LATE.places + 1}`), 'them to have left')
  for (let n = 2; n <= LATE.places + 3; n++) {
    assert.match(String(await visit(url, y.code, '1.1.1.1')), /^w/, `at home, ${n}`)
    await until(() => y.got.includes(`-${LATE.places + n}`), 'them to have left')
  }
})

test('a guest who keeps coming back is refused after a while, so that the host does not send its world for ever', async t => {
  const { url } = await relay(t, { secret: 's' }),
    y = await worldAt(url, '1.1.1.1'),
    s = new Socket(url, { headers: at('2.2.2.2') }),
    told: string[] = []
  s.on('message', d => told.push(String(d)))
  s.on('open', () => s.send(JSON.stringify({ does: 'join', code: y.code })))
  await until(() => told.length, 'a place')
  const { key } = JSON.parse(told[0].slice(1)) as { key: string }
  s.terminate()
  // With a key, `visit` drops its line without a word, as a bad network does, and the seat is kept.
  for (let n = 1; n <= RETURNS; n++) assert.match(String(await visit(url, y.code, '2.2.2.2', key)), /^w/, `return ${n}`)
  assert.equal(await visit(url, y.code, '2.2.2.2', key), CLOSED.busy)
  assert.equal(await visit(url, y.code, '2.2.2.2', 'not-the-key'), CLOSED.gone)
  assert.ok(y.got.filter(m => m === '~1').length === RETURNS && !y.got.includes('-1'), 'the seat is still theirs')
})

test('nobody fills the list of open games by themselves', () => {
  const seat = (address: string) => ({ socket: {}, address }),
    world = (code: string, address: string, guests: string[]) => ({
      code,
      text: code,
      group: '',
      address,
      host: { socket: {} },
      guests: new Map(guests.map((g, i) => [i + 1, seat(g)])),
    })
  // Ten addresses with six worlds each, and a guest of their own in every one. Sixty fit on the list.
  const theirs = Array.from({ length: 60 }, (_, i) => world(`x${i}`, `10.0.0.${i % 10}`, [`10.0.0.${i % 10}`])),
    real = world('real', '8.8.8.8', []),
    busier = world('busier', '9.9.9.9', ['7.7.7.7'])
  const codes = (JSON.parse(listing([...theirs, real, busier], 3).list) as { code: string }[]).map(w => w.code)
  assert.equal(codes.length, 60)
  // A world with a guest from elsewhere is the busiest there is, and the one with only its host comes before their third.
  assert.equal(codes[0], 'busier')
  assert.ok(codes.indexOf('real') <= 21, `real is at ${codes.indexOf('real')}`)
  for (let a = 0; a < 10; a++)
    assert.ok(codes.filter(c => theirs.find(w => w.code === c)?.address === `10.0.0.${a}`).length <= 6)
  // Guests from elsewhere still put a world first, whoever has it.
  const full = world('theirs-but-busy', '10.0.0.1', ['1.2.3.4', '1.2.3.5'])
  assert.equal((JSON.parse(listing([...theirs, real, full], 3).list) as { code: string }[])[0].code, 'theirs-but-busy')
})

test('what is refused or not there counts too, and an address that keeps asking is hung up on', async t => {
  const { r } = await relay(t),
    web = `http://127.0.0.1:${r.port}`,
    before = r.sent
  for (let n = 0; n < 300; n++)
    assert.equal((await fetch(`${web}/${n % 2 ? 'healthz' : 'nothing'}`)).status, n % 2 ? 200 : 404)
  assert.equal(r.sent - before, 300 * 300)
  await assert.rejects(fetch(`${web}/nothing`))
  await assert.rejects(fetch(`${web}/healthz`))
  // The games go on for that address: only what it asks for nothing is not answered.
  assert.match(String(await raw(`ws://127.0.0.1:${r.port}`, '{"does":"host"}')), /^w/)
  // A router does the same with what it answers by itself.
  const front = await router(t, [await cell(t)])
  for (let n = 0; n < 300; n++) assert.equal((await fetch(`${front.web}/healthz`)).status, 200)
  await assert.rejects(fetch(`${front.web}/healthz`))
})

/** Says all of this at once after the first words, and gives the code that the line closed with. */
const pour = (url: string, ip: string, first: object, words: string[]) =>
  new Promise<number>(done => {
    const s = new Socket(url, { headers: at(ip) })
    s.on('open', () => s.send(JSON.stringify(first)))
    s.once('message', () => {
      for (const w of words) s.send(w)
    })
    s.on('close', n => done(n))
    s.on('error', () => {})
  })

test('whoever has just sent a great deal gets no fresh start by leaving and calling again', async t => {
  const { url } = await relay(t, { secret: 's' }),
    host = { does: 'host' }
  // Less than would have them shown out, and more than half of it.
  const much = `m1 ${'x'.repeat(3e6)}`
  assert.equal(await pour(url, '4.4.4.4', host, [much, much, 'q']), CLOSED.over)
  assert.equal(await raw(url, JSON.stringify(host), at('4.4.4.4')), CLOSED.busy)
  assert.match(String(await raw(url, JSON.stringify(host), at('5.5.5.5'))), /^w/, 'somebody else may open one')
  const y = await worldAt(url, '1.1.1.1'),
    join = { does: 'join', code: y.code }
  assert.equal(await pour(url, '6.6.6.6', join, [`m${'x'.repeat(1.5e6)}`, 'q']), CLOSED.over)
  assert.equal(await raw(url, JSON.stringify(join), at('6.6.6.6')), CLOSED.busy)
  assert.match(String(await raw(url, JSON.stringify(join), at('7.7.7.7'))), /^w/, 'somebody else may come')
})

test('a flood of words that do nothing is still a flood', async t => {
  const { url } = await relay(t, { secret: 's' }),
    y = await worldAt(url, '1.1.1.1'),
    flood = (word: string) => Array.from({ length: 2000 }, () => word)
  // One that the relay does not know, one that names nobody, and one that lists the world.
  for (const [n, word] of ['z', 'x9', 'phello'].entries())
    assert.equal(await pour(url, `4.4.4.${n}`, { does: 'host' }, flood(word)), CLOSED.away, word)
  assert.equal(await pour(url, '6.6.6.6', { does: 'join', code: y.code }, flood('z')), CLOSED.away)
})
